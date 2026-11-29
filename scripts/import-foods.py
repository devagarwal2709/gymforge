"""Import USDA bulk releases and GymForge Indian foods in one PostgreSQL transaction."""
import argparse
import collections
import csv
import hashlib
import io
import math
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
import urllib.request
from urllib.parse import parse_qs, unquote, urlsplit
import zipfile

DATA = Path(__file__).resolve().parents[1] / "server" / "foods"
RELEASES = [
    ("sr_legacy_food", "2018-04", "b80817294b8850530aaedf2e515c02593b1824f763a0ff356e5c2081643e6fd0"),
    ("foundation_food", "2025-04-24", "56a169d02b6db1fdad7887f10bc01001cbb06393f0fae722c4afec20d3741a2d"),
]
UNITS = set("G MG UG KCAL KJ IU MCG_RE MG_ATE PH MG_GAE UMOL_TE SP_GR".split())


def archive_rows(archive, table):
    path = next(n for n in archive.namelist() if n.endswith("/" + table + ".csv"))
    with archive.open(path) as stream:
        yield from csv.DictReader(io.TextIOWrapper(stream, encoding="utf-8-sig"))


def load_release(path, kind, foods, nutrients, warnings):
    with zipfile.ZipFile(path) as archive:
        for row in archive_rows(archive, "nutrient"):
            unit = row["unit_name"].upper()
            code = row["id"]
            expected = {"1003": "G", "1004": "G", "1005": "G", "1008": "KCAL"}.get(code)
            if expected and unit != expected:
                raise ValueError(f"Incorrect unit for macronutrient {code}: {unit}")
            if unit not in UNITS or (code in nutrients and nutrients[code][1] != unit):
                raise ValueError(f"Unexpected nutrient unit for {code}: {unit}")
            nutrients[code] = (row["name"], unit)
        categories = {r["id"]: r["description"] for r in archive_rows(archive, "food_category")}
        units = {r["id"]: r["name"] for r in archive_rows(archive, "measure_unit")}
        selected = {}
        for row in archive_rows(archive, "food"):
            if row["data_type"] != kind:
                continue
            fid = row["fdc_id"]
            if ("USDA", fid) in foods:
                raise ValueError(f"Duplicate FDC food {fid}")
            food = dict(name=row["description"], category=categories.get(row["food_category_id"]),
                        values={}, portions={}, provenance="FDC " + fid)
            selected[fid] = foods["USDA", fid] = food
        if not selected:
            raise ValueError(f"Missing {kind} rows")
        for row in archive_rows(archive, "food_nutrient"):
            food = selected.get(row["fdc_id"])
            if food is None or not row["amount"]:
                continue
            code, value = row["nutrient_id"], float(row["amount"])
            if code not in nutrients or code in food["values"]:
                raise ValueError(f"Unknown or duplicate nutrient {code} for {row['fdc_id']}")
            if not math.isfinite(value) or value < 0:
                warnings["invalid nutrient amounts omitted"] += 1
                continue
            food["values"][code] = value
        for row in archive_rows(archive, "food_portion"):
            food = selected.get(row["fdc_id"])
            if food is None:
                continue
            unit = units.get(row["measure_unit_id"], "")
            parts = [row["amount"], unit if unit.lower() not in ("undetermined", "undetermined unit") else "",
                     row["modifier"], row["portion_description"]]
            label = " ".join(p.strip() for p in parts if p.strip())
            grams = float(row["gram_weight"] or 0)
            if label and math.isfinite(grams) and grams > 0:
                if label in food["portions"] and food["portions"][label] != grams:
                    label += f" ({grams:g} g)"
                food["portions"][label] = grams


def lines(file):
    for line in (DATA / file).read_text(encoding="utf-8-sig").splitlines():
        if line and not line.startswith("#"):
            yield line.split("|")


def add_indian(foods, nutrients):
    def add(name, values, portions, provenance, category):
        key = ("GymForge India", re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-"))
        if key in foods:
            raise ValueError(f"Duplicate Indian food {name}")
        foods[key] = dict(name=name, category=category, values=values, portions=portions, provenance=provenance)

    for fid, name in lines("indian-ingredients.txt"):
        item = foods["USDA", fid]
        add(name, item["values"], item["portions"], item["provenance"], "Indian ingredient")
    for name, formula in lines("indian-recipes.txt"):
        ingredients = []
        for pair in formula.split():
            fid, weight = pair.split(":")
            grams = float(weight)
            if not math.isfinite(grams) or grams <= 0:
                raise ValueError(f"Invalid recipe weight in {name}")
            ingredients.append((foods["USDA", fid]["values"], grams))
        total = sum(g for _, g in ingredients)
        common = set.intersection(*(set(values) for values, _ in ingredients))
        values = {code: round(sum(v[code] * g for v, g in ingredients) / total, 6)
                  for code in common if nutrients[code][1] not in ("PH", "SP_GR")}
        add(name, values, {"1 recipe serving": total}, "GymForge recipe v1", "Indian recipe estimate")


def copy_rows(sql, table, rows):
    sql.write(f"COPY {table} FROM STDIN;\n")
    for row in rows:
        def escape(value):
            if value is None:
                return r"\N"
            return str(value).replace("\\", r"\\").replace("\t", r"\t").replace("\n", r"\n").replace("\r", r"\r")
        sql.write("\t".join(map(escape, row)) + "\n")
    sql.write("\\.\n")


def stage(sql, foods, nutrients):
    sql.write("""BEGIN;
SELECT pg_advisory_xact_lock(677012);
CREATE TEMP TABLE f(source text, sid text, name text, category text, PRIMARY KEY(source,sid)) ON COMMIT DROP;
CREATE TEMP TABLE n(code text PRIMARY KEY, name text, unit text) ON COMMIT DROP;
CREATE TEMP TABLE v(source text,sid text,code text,val float8,provenance text) ON COMMIT DROP;
CREATE TEMP TABLE p(source text,sid text,label text,grams float8) ON COMMIT DROP;
""")
    copy_rows(sql, "n", ((c, *fields) for c, fields in nutrients.items()))
    copy_rows(sql, "f", ((*key, f["name"], f["category"]) for key, f in foods.items()))
    copy_rows(sql, "v", ((*key, c, v, f["provenance"]) for key, f in foods.items() for c, v in f["values"].items()))
    copy_rows(sql, "p", ((*key, label, g) for key, f in foods.items() for label, g in f["portions"].items()))
    sql.write("""
INSERT INTO nutrients SELECT * FROM n ON CONFLICT(code) DO UPDATE SET name=excluded.name,unit=excluded.unit;
INSERT INTO foods(source,source_id,name,category) SELECT * FROM f ON CONFLICT(source,source_id)
DO UPDATE SET name=excluded.name,category=excluded.category
WHERE (foods.name,foods.category) IS DISTINCT FROM (excluded.name,excluded.category);
CREATE TEMP TABLE ids ON COMMIT DROP AS SELECT f.source,f.sid,foods.id FROM f
JOIN foods ON (foods.source,foods.source_id)=(f.source,f.sid);
CREATE TEMP TABLE incoming_values ON COMMIT DROP AS SELECT id,code,val,provenance FROM v JOIN ids USING(source,sid);
CREATE UNIQUE INDEX ON incoming_values(id,code);
CREATE TEMP TABLE incoming_portions ON COMMIT DROP AS SELECT id,label,grams FROM p JOIN ids USING(source,sid);
CREATE UNIQUE INDEX ON incoming_portions(id,label);
ANALYZE incoming_values;
ANALYZE incoming_portions;
DELETE FROM food_nutrients x USING ids WHERE x.food_id=ids.id AND NOT EXISTS
  (SELECT 1 FROM incoming_values i WHERE (i.id,i.code)=(x.food_id,x.code));
DELETE FROM food_portions x USING ids WHERE x.food_id=ids.id AND NOT EXISTS
  (SELECT 1 FROM incoming_portions i WHERE (i.id,i.label)=(x.food_id,x.label));
INSERT INTO food_nutrients SELECT * FROM incoming_values ON CONFLICT(food_id,code)
DO UPDATE SET amount_per_100g=excluded.amount_per_100g,source=excluded.source
WHERE (food_nutrients.amount_per_100g,food_nutrients.source) IS DISTINCT FROM (excluded.amount_per_100g,excluded.source);
INSERT INTO food_portions SELECT * FROM incoming_portions ON CONFLICT(food_id,label)
DO UPDATE SET grams=excluded.grams WHERE food_portions.grams<>excluded.grams;
COMMIT;
""")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--archives", nargs=2, metavar=("SR_ZIP", "FOUNDATION_ZIP"))
    args = parser.parse_args()
    db = os.getenv("DATABASE_URL", "")
    if not db.startswith(("postgresql://", "postgres://")):
        raise SystemExit("Set DATABASE_URL to the direct PostgreSQL connection URL first.")
    url = urlsplit(db)
    if not url.hostname or not url.path.strip("/"):
        raise SystemExit("The database URL must include a host and database name.")
    params = parse_qs(url.query)
    connection = {"PGHOST": url.hostname, "PGPORT": str(url.port or 5432),
                  "PGDATABASE": unquote(url.path[1:]), "PGCLIENTENCODING": "UTF8"}
    if url.username:
        connection["PGUSER"] = unquote(url.username)
    if url.password:
        connection["PGPASSWORD"] = unquote(url.password)
    for param, setting in [("sslmode", "PGSSLMODE"), ("channel_binding", "PGCHANNELBINDING")]:
        if param in params:
            connection[setting] = params[param][0]
    if params.get("schema", ["public"]) != ["public"]:
        raise SystemExit("The food importer expects the public schema.")
    candidates = sorted(Path("C:/Program Files/PostgreSQL").glob("*/bin/psql.exe"), reverse=True)
    psql = shutil.which("psql") or next(iter(candidates), None)
    if not psql:
        raise SystemExit("Install the PostgreSQL command-line tools (psql).")
    foods, nutrients, warnings = {}, {}, collections.Counter()
    with tempfile.TemporaryDirectory() as folder:
        for i, (kind, release, checksum) in enumerate(RELEASES):
            filename = f"FoodData_Central_{kind}_csv_{release}.zip"
            path = Path(args.archives[i]) if args.archives else Path(folder) / filename
            if not args.archives:
                urllib.request.urlretrieve("https://fdc.nal.usda.gov/fdc-datasets/" + filename, path)
            if hashlib.sha256(path.read_bytes()).hexdigest() != checksum:
                raise ValueError(f"Archive checksum differs for {filename}")
            load_release(path, kind, foods, nutrients, warnings)
        add_indian(foods, nutrients)
        for food in foods.values():
            v = food["values"]
            if all(code in v for code in ("1003", "1004", "1005", "1008")):
                expected = 4 * (v["1003"] + v["1005"]) + 9 * v["1004"]
                if abs(v["1008"] - expected) > max(20, v["1008"] * 0.20):
                    warnings["energy differences flagged; source value retained"] += 1
        with tempfile.TemporaryFile(mode="w+", encoding="utf8", newline="\n", dir=folder) as sql:
            stage(sql, foods, nutrients)
            sql.seek(0)
            subprocess.run([str(psql), "-X", "-q", "-w", "-v", "ON_ERROR_STOP=1"], stdin=sql,
                           env={**os.environ, **connection}, check=True)
    print(f"Imported {len(foods)} foods. Validation: {dict(warnings)}")


if __name__ == "__main__":
    main()

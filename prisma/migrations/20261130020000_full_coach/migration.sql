ALTER TABLE ai_messages ADD COLUMN proposal JSONB;
CREATE TABLE kb_chunks (id TEXT PRIMARY KEY, source TEXT NOT NULL, text TEXT NOT NULL, embedding REAL[] NOT NULL CHECK(cardinality(embedding)=8));
-- Eight editorial topic dimensions. Both implementations rank by cosine similarity.
DO $outer$
BEGIN
 IF EXISTS (SELECT FROM pg_available_extensions WHERE name='vector') THEN
   CREATE EXTENSION IF NOT EXISTS vector;
   EXECUTE 'CREATE FUNCTION coach_similarity(a real[], b real[]) RETURNS float8 LANGUAGE sql IMMUTABLE STRICT AS $$ SELECT 1 - (a::vector <=> b::vector) $$';
 ELSE
   EXECUTE 'CREATE FUNCTION coach_similarity(a real[], b real[]) RETURNS float8 LANGUAGE sql IMMUTABLE STRICT AS $$ SELECT sum(x*y)::float8 / nullif(sqrt(sum(x*x)::float8*sum(y*y)::float8),0) FROM unnest(a,b) AS t(x,y) $$';
 END IF;
END $outer$;
INSERT INTO kb_chunks VALUES
 ('loads','GymForge · Workout progression','Compare the same lift across sessions. Check the weight, reps and effort together. When all prescribed sets reach the top of the rep range at a manageable effort, check the next suggested load in Workout.',ARRAY[1,0,0,0,0,0,0,0]),
 ('return','GymForge · Training check-in','After two missed scheduled sessions, open Plan on your next training day. Easy return keeps the warm-up and gives you one set each of up to two lifts. Rest days preserve your streak.',ARRAY[0,1,0,0,0,0,0,0]),
 ('portions','GymForge · Food diary','Choose the food with the same preparation as your portion. Weigh cooked rice against a cooked-rice entry. A household measure works when the catalogue lists its gram weight. Missing nutrients appear as unknown.',ARRAY[0,0,1,0,0,0,0,0]),
 ('swaps','GymForge · Meal swaps','Open a meal in Nutrition and choose Swap meal. The choices respect saved diet and allergy settings and keep daily energy and protein within the plan tolerances. Saving a swap updates the shopping list.',ARRAY[0,0,0,1,0,0,0,0]),
 ('effort','GymForge · Logging effort','RPE records how hard a working set felt on a scale of one to ten. Log the actual reps and weight first. Compare effort across similar sets before deciding whether to change the load.',ARRAY[0,0,0,0,1,0,0,0]),
 ('trend','GymForge · Body progress','Compare multiple weigh-ins using the seven-day averages. Confirm a food day only after logging everything eaten and drunk. Body progress explains the data behind an adaptive target before you apply it.',ARRAY[0,0,0,0,0,1,0,0]),
 ('schedule','GymForge · Workout scheduling','Your weekly split follows the training days selected in onboarding. Session duration helps determine how many exercises fit. A workout already started keeps its original prescription.',ARRAY[0,0,0,0,0,0,1,0]),
 ('adherence','GymForge · Weekly review','The training check-in compares completed sessions with scheduled sessions across fourteen days. Rest days are excluded. A streak freeze bridges a missed session without counting it as completed.',ARRAY[0,0,0,0,0,0,0,1]);

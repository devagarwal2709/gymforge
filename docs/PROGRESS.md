# GymForge — progress, decisions, backlog

Update this file at the end of every checkpoint. Last updated: Nov 2026, after checkpoint 5 implementation.

## Checkpoint status

| # | Checkpoint | Status |
|---|---|---|
| 1 | React conversion (6 pages, routing) | DONE |
| 2 | Full exercise library (876 exercises, search, filters, detail pages) | DONE |
| 3 | Backend and database (Express + PostgreSQL + Prisma) | DONE |
| 4 | Login and accounts (register, login, logout, password reset) | DONE (+ polish: strong passwords, logout confirmation) |
| 5 | Server-side data (profile, workouts, favourites synced to account) | Implemented, live verification pending |
| 6 | Better onboarding + accurate BMR / macro engine | todo |
| 7 | Go live (deploy API, DB, frontend; real emails; CI) | todo |
| 8 | AI coach (lite) — after this the project is "resume-ready" | todo |
| 9 | Smart workout generator | todo |
| 10 | Progression, PRs, deloads, mid-session swaps | todo |
| 11 | Workout history and charts | todo |
| 12 | Food database (USDA + curated Indian foods) | todo |
| 13 | Food search and meal logging | todo |
| 14 | Daily nutrient breakdown (micronutrients) | todo |
| 15 | Custom diet plans (veg / non-veg / allergies) | todo |
| 16 | Meal swaps and shopping list | todo |
| 17 | Body progress tracking + adaptive calorie targets | todo |
| 18 | Behavioural coaching (adherence, reminders, weekly review) | todo |
| 19 | AI coach (full) | todo |
| 20 | Security, monitoring, backups, offline logging | todo |

## What exists today

Frontend pages: Home, Onboarding (6 questions, saved through the account data layer), Plan (split by days/week, streak card, nutrition snapshot),
Workout (tap and undo sets, reps and weight modal, rest timer, same-day resume), Exercises (server-side search,
muscle/equipment/level filters, favourites filter, "show more"), Exercise (876 detail pages from the API with images + similar exercises;
hand-written guide for squat; video slot), Nutrition (macros from profile, food guide, what-to-ignore), Auth (login / register /
forgot / reset, live password checklist). Nav shows Log in / Log out (with confirmation modal).

Backend: see `AGENTS.md` §6 for files. Endpoints:
- `GET /api/v1/health` → `{status:"ok", db:"up"}` (503 if DB down)
- `GET /api/v1/exercises?q&muscle&equipment&level&slugs&limit(≤100,def 30)&offset` → `{items:[{slug,name,level,equipment,primary}], total, limit, offset}`
- `GET /api/v1/exercises/meta` → `{muscles[], equipment[], levels[], total}`
- `GET /api/v1/exercises/:slug` → full exercise + `similar:[{slug,name}]` (404 if unknown)
- `POST /api/v1/auth/register|login` `{email,password}` → `{user:{id,email}}` + cookies (409 `EMAIL_TAKEN`, 401 `INVALID_CREDENTIALS`)
- `POST /api/v1/auth/refresh`, `/logout`, `/forgot {email}`, `/reset {token,password}`
- `GET /api/v1/me` returns the user, profile and import eligibility. `PATCH /api/v1/me` saves profile answers.
- `POST /api/v1/me/local-import` saves the import or skip decision and copies browser data only when the account is empty.
- `GET /api/v1/sessions?from&to` reads sessions by local date. `POST /api/v1/sessions` starts a session, `PATCH /api/v1/sessions/:id` saves notes, and `POST /api/v1/sessions/:id/sets` records a set or undoes it.
- `GET /api/v1/exercises/favourites` lists saved exercises. `POST` and `DELETE /api/v1/exercises/:slug/favourite` save or remove one.

Database tables (Prisma): `exercises` (slug unique, name, level, force, mechanic, category, equipment, primaryMuscles[], secondaryMuscles[],
instructions[], images[]), `users` (email unique, passwordHash), `refresh_tokens` (tokenHash unique, expiresAt, revokedAt),
`password_resets` (tokenHash unique, expiresAt, usedAt). Checkpoint 5 adds `profiles`, `workout_sessions`, `session_sets`, and
`user_favourites`, plus an import decision timestamp on `users`. Migrations: `init`, `auth`, `server_side_data`.

Checkpoint 5 passed the frontend build, JavaScript syntax checks, Prisma schema validation, and a schema-to-schema migration
comparison. Browser storage helpers and API handlers were checked with sample data and an in-memory database stand-in.
The live Postgres migration, seed, API, and browser checks are pending. Verify account data after clearing browser storage,
from a second browser, and as a guest. Check Import and Skip with separate empty accounts and confirm that accounts with
server data get no import prompt.

## Known gaps / tech debt (fix at the checkpoint noted)

- Calorie math is a placeholder: `kg * 22 * 1.55` ± goal adjustment; ignores age, sex, height, activity → fix at **#6**.
- Onboarding answers for equipment, experience and injuries are collected but unused → fix at **#6 / #9**.
- Workout page uses the fixed "Full Body A" demo. The week number changes at **#6**, and workouts come from the plan at **#9**.
- Only the squat has a hand-written guide (steps, cues, mistakes, alternative); the other four workout lifts link into the library search → ongoing / **#9** (curate ~60 core movements).
- Exercise images are hot-linked from `raw.githubusercontent.com/yuhonas/free-exercise-db`; rights must be verified before a commercial launch → **#7**.
- HashRouter URLs (`/#/plan`) → switch to clean URLs with an SPA fallback when deploying → **#7**.
- No email sending; the reset link prints in the API console → **#7**.
- No rate limiting, helmet, CSRF hardening beyond SameSite=Lax + JSON-only bodies → **#20**.
- No tests yet → Vitest at **#6**; Playwright for the core journey later.
- `npm audit` reports vulnerabilities in dev tooling (Vite dev server) → review at **#7**; do not use `npm audit fix --force`.
- Footer text still says "Phase 3 · React" (cosmetic).
- 401 lines in the network tab on page load when logged out are expected (the app asks `/me`, then tries `/auth/refresh`).

## Decisions log

- Own auth (argon2id + JWT access + rotating refresh in httpOnly cookies) instead of a managed service (TRD open decision #2 → decided).
- PostgreSQL + Prisma 6; exercise muscles stored as string arrays for now (TRD suggests join tables; revisit if filtering needs it).
- Exercise search uses case-insensitive `contains` per word (876 rows is small); `pg_trgm` later if search quality or scale needs it.
- Frontend uses JavaScript, HashRouter, and React state with a small shared data layer.
- Express 4, Zod 3, Prisma 6 pinned deliberately.
- Passwords require upper + lower + number + symbol + 8 chars (owner's preference over NIST-style length-only).
- Logout asks for confirmation (owner's preference).
- The owner keeps MySQL installed; the project uses PostgreSQL only.
- Guests keep browser saves. Signed-in users read and write account data via `src/lib/accountData.jsx`.
- Any signed-in account with browser data and no account data gets one import choice. Import and Skip are saved in the account.
  Import is atomic, preserves existing server records, and leaves the browser copy untouched. Older sets keep unknown reps empty.
- Workout date keys are recalculated on load and save. An open workout switches to the new date at local midnight.
- Favourites use library slugs. The workout's old short favourites are mapped when read or imported.
- The seed upserts by slug and deletes only entries absent from the dataset. A removed exercise's slug stays in historical set logs.
- Workout taps and undo stay in place. The weight modal now collects actual reps, prefilled with the prescribed count.
  Separate edit/delete controls are deferred to checkpoint 10.

## Backlog (owner's custom requests — park here, attach to the right checkpoint)

- **Real password-reset emails** → #7 (needs a live URL + email service; a temporary Gmail SMTP app-password setup can be done earlier on request).
- **Own demo videos** → slot already exists: add `slug: 'https://youtube…'` entries to `src/data/videos.js` (no code change needed).
- **Veg / non-veg / eggetarian / vegan preference + allergies in the profile** → collect at #6, enforce in the diet generator at #15 (hard constraints).
- **Indian food data** → #12 (confirm licences for IFCT 2017 and Indian Nutrient Databank, otherwise hand-build ~150 curated foods/dishes with source marked).
- Hosting choice and free-tier terms → decide with the owner at #7 (terms change; check current ones).
- (Add new requests here with the checkpoint they attach to.)

## Open decisions (from the TRD)

1. Hosting for #7 and when/if to migrate to AWS (owner holds AWS Cloud Foundations + Architecting certificates — a good IaC portfolio piece later).
2. Indian food data licences (NIN / INDB authors).
3. LLM provider and monthly cost cap (before #8).
4. Exercise images: dataset images vs own/commissioned (before public launch).
5. Languages: English only at launch, or Hindi too.
6. Public launch vs portfolio-only (affects privacy and health-guidance obligations).

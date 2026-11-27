# Deploy GymForge

Render runs the Vite build and Express API on one HTTPS origin. Neon hosts PostgreSQL, and Resend delivers password-reset email. App links continue to use the existing hash routes.

## First deployment

1. In Neon, create a PostgreSQL project near the Render region you plan to use. Copy the direct connection string with TLS enabled into Render as the service's DATABASE_URL.
2. In Resend, verify a sender domain you control. Create a sending API key and save it in Render as RESEND_API_KEY. Set RESET_EMAIL_FROM to an address on that domain, for example GymForge <reset@example.com>.
3. Commit and push the deployment changes. In Render, create a Blueprint from the GitHub repository and select the branch containing render.yaml. Enter the database and email settings when prompted. The Blueprint generates JWT_SECRET.
4. Use the Render HTTPS address shown on the service page. If you add a custom domain, set APP_URL to that domain's HTTPS origin with no path. Render supplies its own URL automatically when APP_URL is absent.
5. Open /api/v1/health on the deployed address and confirm the database reports up. Register with an address you control, log out and back in, open Exercises, and request a password reset. Open the delivered link and confirm the new password works.

Render Free sleeps after 15 minutes of inactivity. Neon and Resend have separate free allowances. A Resend sender domain requires domain ownership and DNS access. [Render Free](https://render.com/docs/free) · [Neon plans](https://neon.com/pricing) · [Resend plans](https://resend.com/pricing) · [Resend domain setup](https://resend.com/docs/dashboard/domains/introduction)

## Deploys and database updates

GitHub Actions checks JavaScript syntax, runs Vitest, builds the frontend, applies migrations to a temporary PostgreSQL database, and checks the production app and API. Render deploys after the linked branch's checks pass. At startup the app applies pending Prisma migrations and seeds an empty exercise library. To update an already seeded library, run node server/seed.js in a process configured with the intended database connection.

Exercise instructions remain available in production. Exercise photos are omitted because the upstream repository's software license does not establish provenance for each individual photo. [Upstream license](https://github.com/yuhonas/free-exercise-db/blob/main/LICENSE.md)

## Checkpoint 7 verification

The production build, migrations, 876-exercise bootstrap, login, and secure cookie settings passed against disposable PostgreSQL. The password-reset flow passed with a simulated Resend response, including the cooldown, a concurrent token reuse attempt, and login with the new password. Verify real delivery from the deployed service after the sender domain is configured.

The dependency audit prompted updates to Zod, React Router, Vite, and Vitest. Four reported entries remain in the Prisma 6 CLI dependency chain, stemming from advisories for DeepmergeTS and Effect. Keep the migration toolchain on trusted project input. [DeepmergeTS advisory](https://github.com/advisories/GHSA-ggr8-5vv4-36mx) · [Effect advisory](https://github.com/advisories/GHSA-7589-6fvf-x4pw)

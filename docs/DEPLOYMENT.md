# Deploy GymForge

Render runs the Vite build and Express API on one HTTPS origin. Neon hosts PostgreSQL, and Brevo delivers password-reset email. App links continue to use the existing hash routes.

## First deployment

1. In Neon, create a PostgreSQL project near the Render region you plan to use. Copy the direct connection string with TLS enabled into Render as the service's DATABASE_URL.
2. In Brevo, verify an email address you already control and create an API key. In Render, set BREVO_API_KEY to that key and BREVO_SENDER_EMAIL to the verified email address.
3. Commit and push the deployment changes. In Render, create a Blueprint from the GitHub repository and select the branch containing render.yaml. Enter the database and email settings when prompted. The Blueprint generates JWT_SECRET.
4. Use the Render HTTPS address shown on the service page. If you add a custom domain, set APP_URL to that domain's HTTPS origin with no path. Render supplies its own URL automatically when APP_URL is absent.
5. Open /api/v1/health on the deployed address and confirm the database reports up. Register with an address you control, log out and back in, open Exercises, and request a password reset. Open the delivered link and confirm the new password works.

Render Free sleeps after 15 minutes of inactivity. Neon and Brevo have separate free allowances. Brevo can temporarily use its own sending address when your verified email is on a free provider. [Render Free](https://render.com/docs/free) · [Neon plans](https://neon.com/pricing) · [Brevo free plan](https://help.brevo.com/hc/en-us/articles/208580669-FAQs-What-are-the-limits-of-the-Free-plan) · [Brevo sender rules](https://help.brevo.com/hc/en-us/articles/14925263522578-Comply-with-Gmail-Yahoo-and-Microsoft-s-requirements-for-email-senders)

## Switch an existing deployment to Brevo

1. In Brevo, open **Settings → Senders, Domains, IPs → Senders → Add a sender**. Use GymForge as the name and enter an email address you can check. Enter the verification code Brevo sends. [Brevo sender setup](https://help.brevo.com/hc/en-us/articles/208836149-Create-a-new-sender-From-name-and-From-email)
2. In Brevo, open **Settings → SMTP & API → API Keys & MCP → Generate API key**. Give the key access to send transactional email. Copy it to the Render service's **Environment** page as BREVO_API_KEY. Under BREVO_SENDER_EMAIL, enter the verified address alone, for example you@gmail.com. Add both settings before pushing the provider switch. [Brevo API keys](https://help.brevo.com/hc/en-us/articles/209467485-Create-and-manage-your-API-keys)
3. Push the updated code and wait for Render to deploy it. Register with an inbox different from the sender address, request a reset, and sign in with the new password.
4. After the test succeeds, remove RESEND_API_KEY and RESET_EMAIL_FROM from the Render service's Environment page. The Blueprint leaves old environment variables in place until you remove them. [Render environment variable reference](https://render.com/docs/blueprint-spec)

## Deploys and database updates

GitHub Actions checks JavaScript syntax, runs Vitest, builds the frontend, applies migrations to a temporary PostgreSQL database, and checks the production app and API. Render deploys after the linked branch's checks pass. At startup the app applies pending Prisma migrations and seeds an empty exercise library. To update an already seeded library, run node server/seed.js in a process configured with the intended database connection.

Exercise instructions remain available in production. Exercise photos are omitted because the upstream repository's software license does not establish provenance for each individual photo. [Upstream license](https://github.com/yuhonas/free-exercise-db/blob/main/LICENSE.md)

## Checkpoint 7 verification

The production build, migrations, 876-exercise bootstrap, login, and secure cookie settings passed against disposable PostgreSQL. The password-reset flow passed with a simulated Brevo response, including the cooldown, a concurrent token reuse attempt, and login with the new password. Real delivery needs a test from the deployed app after Brevo sender setup.

The dependency audit prompted updates to Zod, React Router, Vite, and Vitest. Four reported entries remain in the Prisma 6 CLI dependency chain, stemming from advisories for DeepmergeTS and Effect. Keep the migration toolchain on trusted project input. [DeepmergeTS advisory](https://github.com/advisories/GHSA-ggr8-5vv4-36mx) · [Effect advisory](https://github.com/advisories/GHSA-7589-6fvf-x4pw)

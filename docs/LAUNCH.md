# Checkpoint 20 deployment

## Publish the app

From GymForge-Codex in PowerShell:

```powershell
npm.cmd install
powershell -ExecutionPolicy Bypass -File .\scripts\deploy-foods.ps1 -MigrationOnly
git push origin main
```

At the migration prompt copy the direct owner URL in Neon with pooling off, return to PowerShell and press Enter. Vercel deploys the push. Keep the owner URL private for migrations. No food seed or new hosting service is required.

## Database permissions

In the Neon SQL Editor for the production database, run the contents of `scripts/runtime-role.sql` as the owner. In a trusted psql session connected as owner, run these lines once. The password prompts hide your input. Use unique passwords.

```sql
CREATE ROLE gymforge_app LOGIN;
GRANT gymforge_runtime TO gymforge_app;
\password gymforge_app
CREATE ROLE gymforge_backup LOGIN;
GRANT pg_read_all_data TO gymforge_backup;
\password gymforge_backup
```

Set Vercel's Production DATABASE_URL to the pooled URL for gymforge_app and redeploy. Verify login, set logging and Coach. Use the direct backup-role URL for backups. Keep both roles separate from the owner. The runtime role has read access to the catalogues, insert access for new USDA food-cache entries, and write access to account data. Rerun the grant script after adding tables.

## Daily backup

The GitHub workflow uses GitHub Actions and seven days of encrypted artifact storage. Check your account's usage limits before enabling it. A public repository can expose artifacts to readers. Keep the private decryption key offline. Losing that key makes the backups unreadable.

1. On your own computer with GnuPG installed, run `gpg --full-generate-key`. Choose an encryption-capable key, add a passphrase, and keep a secure offline copy of the private key.
2. Run `gpg --armor --export YOUR_KEY_FINGERPRINT`. Copy the complete public block.
3. In GitHub open **Settings → Environments**, create **database-backup**, then add environment secrets **BACKUP_PUBLIC_KEY** (the public block) and **BACKUP_DATABASE_URL** (the direct read-only connection string).
4. Open **Actions → Encrypted database backup → Run workflow**. Verify it succeeds and download the encrypted artifact. Future runs are scheduled daily at 02:37 UTC. Watch for failure notifications.
5. Extract the downloaded ZIP. On your trusted machine decrypt the file: `gpg --output gymforge.dump --decrypt gymforge.dump.gpg`. Restore only into a newly created, empty test database using `pg_restore --exit-on-error --no-owner --no-acl --dbname=YOUR_EMPTY_TEST_DATABASE gymforge.dump`. Supply the connection through a local PostgreSQL service entry or password prompt. Never point this command at the live database.
6. Compare account, workout-set and migration counts against the backup time. Test a representative account in the isolated copy; disable outbound email and AI there. Securely retire that temporary database and plaintext dump after the drill. Respect account deletions before ever bringing restored data back online.

## Monitoring and launch review

In Vercel **Logs**, use the X-Request-ID response header to find a failed request. Logs include duration and HTTP status. To use Sentry, add a project DSN as the server-side Production variable **SENTRY_DSN** and redeploy. Sentry receives a generic failure and request ID. Verify delivery in a staging project. Choosing a hosted monitoring plan and reviewing its costs are owner decisions.

Before public launch, complete a privacy review covering operator identity, grievance contact, children's data, consent withdrawal, backup retention and processor agreements. Add the operator's real contact details to the privacy notice. The account export and deletion controls are in the site footer under **Privacy and account**. See the [Indian Digital Personal Data Protection Act](https://www.meity.gov.in/static/uploads/2024/02/Digital-Personal-Data-Protection-Act-2023-1.pdf).

## Offline smoke test

Log in on your own device and open today's scheduled Workout while online. In browser DevTools switch Network to Offline, log a set, and refresh the same tab. Its checkmark should survive. Set Network to Online, leave the tab open, and verify the set in History in a second browser. Reloading with no signal requires a previously installed app shell. First-time visits and new workout days need a connection. Session adjustments and deletions need a connection. Clearing site storage before sync discards pending sets.

# Run from the GymForge project folder. The URL is used only by the child processes.
$ErrorActionPreference = 'Stop'
$secret = Read-Host 'Paste the direct Neon connection URL and press Enter' -AsSecureString
$previous = $env:DATABASE_URL
try {
  $env:DATABASE_URL = [System.Net.NetworkCredential]::new('', $secret).Password.Trim()
  if ($env:DATABASE_URL -notmatch '^postgres(?:ql)?://') { throw 'Expected the direct PostgreSQL connection URL.' }
  npm.cmd run db:deploy
  if ($LASTEXITCODE -ne 0) { throw 'Migration failed. The import has not started.' }
  python scripts/import-foods.py
  if ($LASTEXITCODE -ne 0) { throw 'Food import failed. You can run this command again.' }
} finally {
  $env:DATABASE_URL = $previous
  $secret.Dispose()
}

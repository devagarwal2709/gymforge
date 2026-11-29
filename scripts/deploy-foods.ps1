# Run from the GymForge project folder. The URL is used only by the child processes.
param([switch]$MigrationOnly)
$ErrorActionPreference = 'Stop'
Write-Host 'In Neon, turn Connection pooling off and click Copy snippet for the connection string.'
[void](Read-Host 'Return here and press Enter to read it from your clipboard')
$previous = $env:DATABASE_URL
try {
  $env:DATABASE_URL = ([string](Get-Clipboard -Raw)).Trim()
  if ($env:DATABASE_URL -notmatch '^postgres(?:ql)?://[^\s]+$') { throw 'The clipboard must contain just the connection string starting with postgresql://. Run the script again and copy the URL after the prompt appears.' }
  npm.cmd run db:deploy
  if ($LASTEXITCODE -ne 0) { throw 'Migration failed. The import has not started.' }
  if ($MigrationOnly) { return }
  python scripts/import-foods.py
  if ($LASTEXITCODE -ne 0) { throw 'Food import failed. You can run this command again.' }
} finally {
  $env:DATABASE_URL = $previous
}

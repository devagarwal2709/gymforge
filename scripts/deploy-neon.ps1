param([switch]$Refresh)

$ErrorActionPreference = 'Stop'
$credentialFolder = Join-Path $env:LOCALAPPDATA 'LiftStreak'
$credentialFile = Join-Path $credentialFolder 'neon-migration-url.txt'
$saving = $Refresh -or -not (Test-Path -LiteralPath $credentialFile -PathType Leaf)

if ($saving) {
  $secret = Read-Host 'Paste the direct Neon migration URL, then press Enter' -AsSecureString
} else {
  try { $secret = (Get-Content -LiteralPath $credentialFile -Raw).Trim() | ConvertTo-SecureString }
  catch { throw 'Cannot unlock the saved Neon URL. Run npm run db:production -- -Refresh.' }
}

$connection = [System.Net.NetworkCredential]::new('', $secret).Password.Trim()
$target = $null
if (-not [Uri]::TryCreate($connection, [UriKind]::Absolute, [ref]$target) -or
    $target.Scheme -notin @('postgres', 'postgresql') -or
    $target.Host -notmatch '\.neon\.tech$' -or $target.Host -match '-pooler\.' -or
    [string]::IsNullOrEmpty($target.UserInfo) -or $target.AbsolutePath -eq '/') {
  throw 'Use a direct Neon connection URL with pooling off. To replace a saved URL, run npm run db:production -- -Refresh.'
}

$priorDatabaseUrl = $env:DATABASE_URL
Push-Location (Join-Path $PSScriptRoot '..')
try {
  $env:DATABASE_URL = $connection
  npm.cmd run db:deploy
  if ($LASTEXITCODE -ne 0) { throw 'Neon migration failed. If you rotated the credential, rerun with -Refresh.' }
  if ($saving) {
    [void](New-Item -ItemType Directory -Force -Path $credentialFolder)
    $secret | ConvertFrom-SecureString | Set-Content -LiteralPath $credentialFile -Encoding ASCII
    Write-Host 'Saved encrypted Neon connection for this Windows user.'
  }
} finally {
  $env:DATABASE_URL = $priorDatabaseUrl
  Pop-Location
}

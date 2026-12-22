# Copies the live Supabase database to a folder on this PC. Read-only for the live project. Needs Docker Desktop running.
#   powershell -ExecutionPolicy Bypass -File scripts/backup-database.ps1
# Steps, restore and care of the files: docs/Backup_And_Restore.md. The password is asked for and never saved.
param(
  [string]$Connection,
  [string]$OutRoot = (Join-Path $env:USERPROFILE "SyorpassBackups"),
  [string]$Image = "postgres:17-alpine"
)
$ErrorActionPreference = "Stop"

$repo = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot ".."))
$OutRoot = [IO.Path]::GetFullPath($OutRoot)
if (($OutRoot + "\").StartsWith($repo + "\", [StringComparison]::OrdinalIgnoreCase)) {
  throw "Backups hold people's private data and this project is public. Choose a folder outside $repo."
}

if (-not $Connection) {
  Write-Host "In Supabase: Connect > Session pooler. Copy the address that starts with postgresql://"
  $Connection = Read-Host "Paste it here"
}
# The password part is dropped if it was pasted; it is asked for separately so it never shows on screen.
$Connection = $Connection.Trim() -replace '^(postgres(?:ql)?://[^:/@]+):.*@', '$1@'
if ($Connection -notmatch '^postgres(ql)?://[^@\s]+@[^@\s]+/\w+') { throw "That does not look like a postgresql:// address." }

$askedPassword = -not $env:PGPASSWORD
if ($askedPassword) {
  $secure = Read-Host "Database password" -AsSecureString
  $env:PGPASSWORD = [Net.NetworkCredential]::new("", $secure).Password
}

$partial = Join-Path $OutRoot ("unfinished-" + (Get-Date -Format "yyyy-MM-dd_HHmmss"))
New-Item -ItemType Directory -Force $partial | Out-Null
try {
  # Accounts first: every other table points at them. The edits make the file loadable into a new Supabase project, where
  # the public schema already exists and Supabase's own admin role cannot be changed.
  $steps = 'set -e; ' +
    'pg_dump -d "$DB" --data-only --table=auth.users --table=auth.identities > /out/1-accounts.sql; ' +
    'pg_dump -d "$DB" --no-owner --schema=public --schema=private > /tmp/app.sql; ' +
    'sed -e "s/^CREATE SCHEMA /CREATE SCHEMA IF NOT EXISTS /" -e "/^COMMENT ON SCHEMA public /d" -e "/^ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin /d" /tmp/app.sql > /out/2-app.sql; ' +
    'for f in /out/1-accounts.sql /out/2-app.sql; do grep -q "PostgreSQL database dump complete" $f; done; ' +
    'psql -d "$DB" -At -F " " -c "select (select count(*) from auth.users), (select count(*) from public.attempts), (select count(*) from public.attempt_answers)" > /out/counts.txt'
  $env:DB = $Connection
  & docker run --rm -e PGPASSWORD -e DB -v "${partial}:/out" $Image sh -c $steps.Replace('"', '\"')
  if ($LASTEXITCODE -ne 0) { throw "The backup did not finish. Nothing was changed in Supabase. The message above says why." }
  $done = Join-Path $OutRoot ("syorpass-" + (Split-Path $partial -Leaf).Substring(11))
  Rename-Item $partial (Split-Path $done -Leaf)
} catch {
  Remove-Item -Recurse -Force $partial -ErrorAction SilentlyContinue
  throw
} finally {
  $env:DB = $null
  if ($askedPassword) { $env:PGPASSWORD = $null }
}

# Deleted accounts must not live on in old copies (privacy.html says about 60 days).
Get-ChildItem $OutRoot -Directory |
  Where-Object { $_.Name -match '^syorpass-(\d{4}-\d{2}-\d{2})_\d{6}$' -and [datetime]$Matches[1] -lt (Get-Date).AddDays(-60) } |
  ForEach-Object { Remove-Item -Recurse -Force $_.FullName; Write-Host "Removed old backup $($_.Name)" }

Write-Host "Backup finished: $done"
$people, $attempts, $answers = (Get-Content (Join-Path $done "counts.txt")) -split " "
Write-Host "Inside: $people accounts, $attempts runs, $answers answers"
Write-Host "Private: names, emails and answers are inside. Do not upload, share or commit this folder."

param(
  [Parameter(Mandatory = $true)]
  [string]$Root
)

$ErrorActionPreference = 'Stop'

$pgBin = Join-Path $Root 'runtime\pgsql\bin'
$pgData = Join-Path $env:ProgramData 'POS Platform\pgdata'
$logDir = Join-Path $env:ProgramData 'POS Platform\logs'

if (-not (Test-Path (Join-Path $pgBin 'initdb.exe'))) {
  throw "PostgreSQL binaries are missing from $pgBin"
}

New-Item -ItemType Directory -Force -Path $pgData | Out-Null
New-Item -ItemType Directory -Force -Path $logDir | Out-Null

$initDb = Join-Path $pgBin 'initdb.exe'
$pgCtl = Join-Path $pgBin 'pg_ctl.exe'
$psql = Join-Path $pgBin 'psql.exe'

if (-not (Test-Path (Join-Path $pgData 'PG_VERSION'))) {
  Write-Host 'Initializing local PostgreSQL cluster...'
  & $initDb -D $pgData -U postgres -A trust --encoding=UTF8 --locale=C --no-instructions
  if ($LASTEXITCODE -ne 0) {
    throw "initdb failed with exit code $LASTEXITCODE"
  }
}

function Invoke-Psql {
  param(
    [string]$Database,
    [string[]]$Arguments
  )

  & $psql -h 127.0.0.1 -p 5433 -U postgres -d $Database -v ON_ERROR_STOP=1 @Arguments
  if ($LASTEXITCODE -ne 0) {
    throw "psql failed for $Database with exit code $LASTEXITCODE"
  }
}

try {
  Write-Host 'Starting PostgreSQL for one-time initialization...'
  & $pgCtl -D $pgData -o '-p 5433 -c listen_addresses=127.0.0.1' -w start
  if ($LASTEXITCODE -ne 0) {
    throw "pg_ctl start failed with exit code $LASTEXITCODE"
  }

  $databaseExists = & $psql -h 127.0.0.1 -p 5433 -U postgres -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname = 'pos'"
  if ($databaseExists -ne '1') {
    & $psql -h 127.0.0.1 -p 5433 -U postgres -d postgres -c 'CREATE DATABASE pos'
    if ($LASTEXITCODE -ne 0) {
      throw "CREATE DATABASE failed with exit code $LASTEXITCODE"
    }
  }

  Write-Host 'Creating least-privilege application roles...'
  Invoke-Psql -Database 'pos' -Arguments @('-f', (Join-Path $Root 'sql\installer-roles.sql'))

  $migrations = Get-ChildItem -Path (Join-Path $Root 'migrations') -Recurse -Filter 'migration.sql' | Sort-Object FullName
  foreach ($migration in $migrations) {
    Write-Host "Applying migration: $($migration.Directory.Name)"
    Invoke-Psql -Database 'pos' -Arguments @('-f', $migration.FullName)
  }

  Write-Host 'Granting tenant DML to the application role...'
  Invoke-Psql -Database 'pos' -Arguments @('-f', (Join-Path $Root 'sql\app-role.sql'))
  Invoke-Psql -Database 'pos' -Arguments @('-c', 'GRANT pos_app TO pos_app_login;')

  Write-Host 'Seeding demo workspace and license...'
  Invoke-Psql -Database 'pos' -Arguments @('-f', (Join-Path $Root 'sql\seed.sql'))

  Write-Host 'Database initialization complete.'
}
finally {
  Write-Host 'Stopping temporary PostgreSQL instance...'
  & $pgCtl -D $pgData -m fast -w stop | Out-Null
}

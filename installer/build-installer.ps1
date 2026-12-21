[CmdletBinding()]
param(
  [switch]$SkipDownloads,
  [switch]$SkipBuild,
  [string]$Iscc = "$env:LOCALAPPDATA\Programs\Inno Setup 6\ISCC.exe"
)

$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
$payload = Join-Path $PSScriptRoot 'payload'
$downloads = Join-Path $payload 'downloads'
$staged = Join-Path $payload 'staged'
$output = Join-Path $PSScriptRoot 'output'

$nodeZipUrl = 'https://nodejs.org/dist/latest-v24.x/node-v24.24.0-win-x64.zip'
$nodeZipHash = '97cde0e6f2bfc44422cdb37ea507ca06f257b8bd70852ee532d44684e46561fc'
$postgresZipUrl = 'https://get.enterprisedb.com/postgresql/postgresql-17.12-4-windows-x64-binaries.zip'
$postgresZipHash = 'a8cc32b7b87f849fe02f53a07a08f5f3fea1941bd607d347f1454e0502806a08'
$winSwUrl = 'https://github.com/winsw/winsw/releases/download/v2.15.0/WinSW-x64.exe'
$winSwHash = '224bc2a25e9a7897cd465fa77e1e042d8fe317e48ab45c6f8ae1f15452f8f99a'

function Assert-Hash {
  param(
    [string]$Path,
    [string]$ExpectedHash
  )

  $actualHash = (Get-FileHash -Algorithm SHA256 -Path $Path).Hash.ToLowerInvariant()
  if ($actualHash -ne $ExpectedHash.ToLowerInvariant()) {
    throw "SHA256 mismatch for $Path (expected $ExpectedHash, got $actualHash)"
  }
}

function Get-PayloadFile {
  param(
    [string]$Url,
    [string]$Path,
    [string]$ExpectedHash
  )

  if (Test-Path $Path) {
    Assert-Hash -Path $Path -ExpectedHash $ExpectedHash
    Write-Host "Using cached payload: $Path"
    return
  }

  if ($SkipDownloads) {
    throw "Missing payload and -SkipDownloads was set: $Path"
  }

  New-Item -ItemType Directory -Force -Path (Split-Path -Parent $Path) | Out-Null
  Write-Host "Downloading $Url"
  & curl.exe -fL --retry 3 --output $Path $Url
  if ($LASTEXITCODE -ne 0) {
    throw "Download failed for $Url"
  }
  Assert-Hash -Path $Path -ExpectedHash $ExpectedHash
}

function Expand-PayloadZip {
  param(
    [string]$Zip,
    [string]$Destination,
    [string]$StripRootFolder
  )

  if (Test-Path $Destination) {
    Remove-Item -Recurse -Force $Destination
  }
  New-Item -ItemType Directory -Force -Path $Destination | Out-Null

  if ([string]::IsNullOrWhiteSpace($StripRootFolder)) {
    & tar.exe -xf $Zip -C $Destination
    if ($LASTEXITCODE -ne 0) {
      throw "Failed to extract $Zip"
    }
    return
  }

  $extractRoot = Join-Path $downloads "extract-$StripRootFolder"
  if (Test-Path $extractRoot) {
    Remove-Item -Recurse -Force $extractRoot
  }
  New-Item -ItemType Directory -Force -Path $extractRoot | Out-Null
  & tar.exe -xf $Zip -C $extractRoot
  if ($LASTEXITCODE -ne 0) {
    throw "Failed to extract $Zip"
  }

  $sourceRoot = Join-Path $extractRoot $StripRootFolder
  if (-not (Test-Path $sourceRoot)) {
    throw "Expected folder $StripRootFolder was not found in $Zip"
  }
  Copy-Item -Path (Join-Path $sourceRoot '*') -Destination $Destination -Recurse -Force
}

function Copy-StagedDirectory {
  param(
    [string]$Source,
    [string]$Destination
  )

  if (-not (Test-Path $Source)) {
    throw "Missing build output: $Source"
  }
  if (Test-Path $Destination) {
    Remove-Item -Recurse -Force $Destination
  }
  Copy-Item -Path $Source -Destination $Destination -Recurse -Force
}

New-Item -ItemType Directory -Force -Path $payload, $downloads, $output | Out-Null
if (Test-Path $staged) {
  Remove-Item -Recurse -Force $staged
}
New-Item -ItemType Directory -Force -Path $staged | Out-Null

$nodeZip = Join-Path $downloads 'node-v24.24.0-win-x64.zip'
$postgresZip = Join-Path $downloads 'postgresql-17.12-4-windows-x64-binaries.zip'
$winSwExe = Join-Path $downloads 'WinSW-x64.exe'

Get-PayloadFile -Url $nodeZipUrl -Path $nodeZip -ExpectedHash $nodeZipHash
Get-PayloadFile -Url $postgresZipUrl -Path $postgresZip -ExpectedHash $postgresZipHash
Get-PayloadFile -Url $winSwUrl -Path $winSwExe -ExpectedHash $winSwHash

Write-Host 'Extracting payloads...'
Expand-PayloadZip -Zip $nodeZip -Destination (Join-Path $staged 'runtime\node') -StripRootFolder 'node-v24.24.0-win-x64'
Expand-PayloadZip -Zip $postgresZip -Destination (Join-Path $staged 'runtime\pgsql') -StripRootFolder 'pgsql'

if (-not $SkipBuild) {
  Write-Host 'Building required applications...'
  & pnpm.cmd exec nx run-many -t build --projects=api,web,pos-desktop,kitchen-display --skip-nx-cache --output-style=static
  if ($LASTEXITCODE -ne 0) {
    throw "Build failed with exit code $LASTEXITCODE"
  }
}

$tauriExe = Join-Path $root 'apps\pos-desktop\src-tauri\target\release\pos-desktop.exe'
if (-not (Test-Path $tauriExe)) {
  throw "Missing Tauri executable: $tauriExe. Build it first with: pnpm exec tauri build --no-bundle"
}

Write-Host 'Staging application files...'
Copy-StagedDirectory -Source (Join-Path $root 'apps\api\dist') -Destination (Join-Path $staged 'api')
Copy-StagedDirectory -Source (Join-Path $root 'dist\apps\web\browser') -Destination (Join-Path $staged 'web')
Copy-StagedDirectory -Source (Join-Path $root 'dist\apps\pos-desktop\browser') -Destination (Join-Path $staged 'pos')
Copy-StagedDirectory -Source (Join-Path $root 'dist\apps\kitchen-display\browser') -Destination (Join-Path $staged 'kitchen')
Copy-StagedDirectory -Source (Join-Path $root 'prisma\migrations') -Destination (Join-Path $staged 'migrations')

New-Item -ItemType Directory -Force -Path (Join-Path $staged 'pos-desktop'), (Join-Path $staged 'sql'), (Join-Path $staged 'scripts'), (Join-Path $staged 'winsw'), (Join-Path $staged 'config') | Out-Null
Copy-Item -Path $tauriExe -Destination (Join-Path $staged 'pos-desktop\POS Platform.exe') -Force
Copy-Item -Path $winSwExe -Destination (Join-Path $staged 'winsw\WinSW-x64.exe') -Force
Copy-Item -Path (Join-Path $root 'prisma\sql\app-role.sql') -Destination (Join-Path $staged 'sql\app-role.sql') -Force
Copy-Item -Path (Join-Path $PSScriptRoot 'scripts\initialize.ps1') -Destination (Join-Path $staged 'scripts\initialize.ps1') -Force

$dbPassword = ([guid]::NewGuid().ToString('N') + [guid]::NewGuid().ToString('N'))
$jwtSecret = ([guid]::NewGuid().ToString('N') + [guid]::NewGuid().ToString('N'))
$databaseUrl = "postgresql://pos_app_login:$dbPassword@127.0.0.1:5433/pos?schema=public"

[IO.File]::WriteAllLines(
  (Join-Path $staged 'config\installer.env'),
  @(
    "DATABASE_URL=$databaseUrl",
    "JWT_ACCESS_SECRET=$jwtSecret",
    'PORT=3333',
    "DB_PASSWORD=$dbPassword"
  )
)

$rolesSql = @"
DO `$roles$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'pos_app') THEN
    CREATE ROLE pos_app NOLOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE;
  END IF;
END `$roles$;

DO `$login$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'pos_app_login') THEN
    CREATE ROLE pos_app_login LOGIN INHERIT NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE PASSWORD '$dbPassword';
  ELSE
    ALTER ROLE pos_app_login WITH LOGIN INHERIT PASSWORD '$dbPassword';
  END IF;
END `$login$;

GRANT pos_app TO pos_app_login;
"@
[IO.File]::WriteAllText((Join-Path $staged 'sql\installer-roles.sql'), $rolesSql)

$apiTemplate = Get-Content -Raw (Join-Path $PSScriptRoot 'templates\pos-api.xml')
$apiConfig = $apiTemplate.Replace('{{DATABASE_URL}}', $databaseUrl).Replace('{{JWT_ACCESS_SECRET}}', $jwtSecret)
[IO.File]::WriteAllText((Join-Path $staged 'winsw\pos-api.xml'), $apiConfig)
Copy-Item -Path (Join-Path $PSScriptRoot 'templates\pos-postgres.xml') -Destination (Join-Path $staged 'winsw\pos-postgres.xml') -Force

Write-Host 'Generating seed SQL...'
& node (Join-Path $PSScriptRoot 'generate-seed.mjs') $root
if ($LASTEXITCODE -ne 0) {
  throw "Seed generation failed with exit code $LASTEXITCODE"
}

if (-not (Test-Path $Iscc)) {
  throw "Inno Setup compiler not found: $Iscc"
}

Write-Host 'Compiling installer...'
& $Iscc (Join-Path $PSScriptRoot 'pos.iss') "/O$output" '/Fpos-platform-setup'
if ($LASTEXITCODE -ne 0) {
  throw "Inno Setup compilation failed with exit code $LASTEXITCODE"
}

$installer = Join-Path $output 'pos-platform-setup.exe'
$hash = (Get-FileHash -Algorithm SHA256 -Path $installer).Hash.ToLowerInvariant()
Write-Host "Installer: $installer"
Write-Host "SHA256: $hash"

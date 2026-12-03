# Arcane Poker - Local Launcher
param(
    [ValidateRange(1, 65535)]
    [int]$Port = 8000,
    [switch]$RebuildFrontend,
    [switch]$NoBrowser,
    [switch]$Lab,
    [switch]$Powers,
    [switch]$AudioLab
)

$ErrorActionPreference = "Stop"
$Python = Join-Path $PSScriptRoot '.venv\Scripts\python.exe'
if (-not (Test-Path -LiteralPath $Python)) {
    throw '[ERRO] Ambiente .venv ausente. Consulte a instalacao no README.'
}

$LaunchArgs = @((Join-Path $PSScriptRoot 'scripts\start_lab.py'))
if ($PSBoundParameters.ContainsKey('Port')) { $LaunchArgs += @('--port', $Port) }
if ($RebuildFrontend) { $LaunchArgs += '--rebuild-frontend' }
if ($NoBrowser) { $LaunchArgs += '--no-browser' }
if ($Lab) { $LaunchArgs += '--lab' }
if ($Powers) { $LaunchArgs += '--powers' }
if ($AudioLab) { $LaunchArgs += '--audiolab' }
& $Python -X utf8 @LaunchArgs
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

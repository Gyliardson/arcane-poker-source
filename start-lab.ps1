# Arcane Poker — Strategic Gameplay Lab P01.1
param(
    [ValidateRange(1, 65535)]
    [int]$Port = 8000,
    [switch]$RebuildFrontend,
    [switch]$NoBrowser,
    [switch]$Powers
)

$ErrorActionPreference = "Stop"
$Root = $PSScriptRoot
$Python = Join-Path $Root '.venv\Scripts\python.exe'
if (-not (Test-Path -LiteralPath $Python)) {
    throw '[ERRO] Ambiente .venv ausente. Instale as dependências conforme o README antes de iniciar o laboratório.'
}

$LabArgs = @((Join-Path $Root 'scripts\start_lab.py'))
if ($PSBoundParameters.ContainsKey('Port')) { $LabArgs += @('--port', $Port) }
if ($RebuildFrontend) { $LabArgs += '--rebuild-frontend' }
if ($NoBrowser) { $LabArgs += '--no-browser' }
if ($Powers) { $LabArgs += '--powers' } else { $LabArgs += '--lab' }
& $Python -X utf8 @LabArgs
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

$ErrorActionPreference = 'Stop'

if (![Environment]::Is64BitProcess) {
    throw 'Use 64-bit PowerShell to build the x64 msimg32.dll proxy.'
}

$node = (Get-Command node -ErrorAction Stop).Source
& $node (Join-Path $PSScriptRoot 'tools\build.mjs') @args
if ($LASTEXITCODE -ne 0) {
    throw "Build failed with exit code $LASTEXITCODE."
}

& (Join-Path $PSScriptRoot 'installer\build.ps1')

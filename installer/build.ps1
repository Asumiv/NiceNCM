param([ValidatePattern('^[A-Za-z0-9._-]+\.exe$')][string]$OutputName = 'NiceNCM-Installer.exe')
$ErrorActionPreference = 'Stop'
if ($OutputName -match '\.\.') {
    throw 'OutputName must not contain "..".'
}
$compiler = Join-Path $env:windir 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
$dll = Join-Path $PSScriptRoot '..\build\msimg32.dll'
if (-not (Test-Path -LiteralPath $dll -PathType Leaf)) {
    throw "Missing $dll. Build msimg32.dll first with node tools\build.mjs or .\build.ps1."
}
$output = Join-Path $PSScriptRoot "..\build\$OutputName"
$wpf = Join-Path (Split-Path $compiler) "WPF"
$pkg = Get-Content -LiteralPath (Join-Path $PSScriptRoot '..\package.json') -Raw -Encoding UTF8 | ConvertFrom-Json
$plugin = Get-Content -LiteralPath (Join-Path $PSScriptRoot '..\plugins\NiceNCM\manifest.json') -Raw -Encoding UTF8 | ConvertFrom-Json
$version = $pkg.version
if ($version -cnotmatch '^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$' -or $plugin.version -cne $version) {
    throw 'The installer and plugin require the same stable version in package.json and manifest.json.'
}
$windowsVersion = "$version.0"
[xml]$appManifest = Get-Content -LiteralPath (Join-Path $PSScriptRoot 'app.manifest') -Raw -Encoding UTF8
$identity = $appManifest.SelectSingleNode("/*[local-name()='assembly']/*[local-name()='assemblyIdentity']")
if (-not $identity -or $identity.GetAttribute('version') -cne $windowsVersion) {
    throw "installer/app.manifest must use assembly version $windowsVersion."
}
$versionSource = Join-Path $PSScriptRoot '..\build\InstallerVersion.g.cs'
@"
using System.Reflection;
[assembly: AssemblyVersion("$windowsVersion")]
[assembly: AssemblyFileVersion("$windowsVersion")]
[assembly: AssemblyInformationalVersion("$version")]
"@ | Set-Content -LiteralPath $versionSource -Encoding UTF8
& $compiler /nologo "/win32manifest:$PSScriptRoot\app.manifest" "/resource:$PSScriptRoot\NiceNCM.ico,NiceNCM.ico" "/win32icon:$PSScriptRoot\NiceNCM.ico" "/lib:$wpf" /r:PresentationCore.dll,PresentationFramework.dll,WindowsBase.dll,System.Xaml.dll "/resource:$PSScriptRoot\Window.xaml,Window.xaml" /codepage:65001 /target:winexe /platform:x64 /optimize+ "/resource:$dll,msimg32.dll" "/out:$output" (Join-Path $PSScriptRoot 'Installer.cs') $versionSource
if ($LASTEXITCODE -ne 0) { throw 'Installer build failed.' }
Get-Item -LiteralPath $output




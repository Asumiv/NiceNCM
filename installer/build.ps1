param([ValidatePattern('^[A-Za-z0-9_-]+\.exe$')][string]$OutputName = 'NiceNCM-Installer.exe')
$ErrorActionPreference = 'Stop'
$compiler = Join-Path $env:windir 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
$dll = Join-Path $PSScriptRoot '..\build\msimg32.dll'
$output = Join-Path $PSScriptRoot "..\build\$OutputName"
$wpf = Join-Path (Split-Path $compiler) "WPF"
& $compiler /nologo "/resource:$PSScriptRoot\NiceNCM.ico,NiceNCM.ico" "/win32icon:$PSScriptRoot\NiceNCM.ico" "/lib:$wpf" /r:PresentationCore.dll,PresentationFramework.dll,WindowsBase.dll,System.Xaml.dll "/resource:$PSScriptRoot\Window.xaml,Window.xaml" /codepage:65001 /target:winexe /platform:x64 /optimize+ "/resource:$dll,msimg32.dll" "/out:$output" (Join-Path $PSScriptRoot 'Installer.cs')
if ($LASTEXITCODE -ne 0) { throw 'Installer build failed.' }
Get-Item -LiteralPath $output




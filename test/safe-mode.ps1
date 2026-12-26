# Run with Windows PowerShell 5.1 -STA, after .\build.ps1 --check-safe-mode.
# Click only the recovery button in the real (unshown) WPF installer.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName PresentationFramework
$root = Split-Path $PSScriptRoot -Parent
$package = Join-Path $root 'build\NiceNCM-Installer.exe'
$probe = Join-Path $root 'build\safe-mode-probe.exe'
$payload = Join-Path $root 'build\msimg32.dll'
function Expect($condition, $description) { if (-not $condition) { throw $description } }
foreach ($file in @($package, $probe, $payload)) { Expect (Test-Path -LiteralPath $file -PathType Leaf) "Missing $file" }
[void][Reflection.Assembly]::LoadFrom($package)
$parent = [IO.Path]::GetFullPath([IO.Path]::GetTempPath())
$base = [IO.Path]::Combine($parent, 'NiceNCM-recovery-' + [Guid]::NewGuid().ToString('N'))
[void][IO.Directory]::CreateDirectory($base)
function CheckGate($dir, $expected) {
    & (Join-Path $dir 'cloudmusic.exe')
    Expect ($LASTEXITCODE -eq $expected) "Unexpected gate result $LASTEXITCODE (expected $expected)"
}
function ClickSafe($window) {
    $button = $window.FindName('SafeMode')
    Expect $button.IsEnabled 'Recovery button unexpectedly disabled'
    $button.RaiseEvent((New-Object System.Windows.RoutedEventArgs([Windows.Controls.Primitives.ButtonBase]::ClickEvent)))
}
$windows = @()
try {
    $client = Join-Path $base 'selected client'
    $other = Join-Path $base 'second client'
    foreach ($dir in @($client,$other)) {
        [void][IO.Directory]::CreateDirectory($dir)
        [IO.File]::Copy($probe, (Join-Path $dir 'cloudmusic.exe'))
        [IO.File]::Copy($probe, (Join-Path $dir 'cloudmusic.dll'))
        [IO.File]::Copy($payload, (Join-Path $dir 'msimg32.dll'))
    }
    $configDir = Join-Path $client 'NiceNCM\Plugins\untouched'
    [void][IO.Directory]::CreateDirectory($configDir)
    $config = Join-Path $configDir 'settings.json'
    [IO.File]::WriteAllText($config, '{"test":"preserve"}')
    $hash = (Get-FileHash -LiteralPath (Join-Path $client 'msimg32.dll')).Hash
    $flag = Join-Path $client 'NiceNCM.safe-mode'
    # Make this independent of the account's legacy one-shot troubleshooting setting.
    $oldDisable = $env:NICENCM_DISABLED
    try {
        $env:NICENCM_DISABLED = '1'
        CheckGate $client 22
    } finally { $env:NICENCM_DISABLED = $oldDisable }
    $env:NICENCM_DISABLED = $null
    CheckGate $client 0
    $w = [Installer]::CreateWindow($client,$false); $windows += $w
    ClickSafe $w
    Expect ([IO.Directory]::Exists($flag)) 'Entering safe mode did not persist the flag'
    CheckGate $client 22
    CheckGate $other 0
    # Restart under a supported DLL which isn't byte-identical to this package.
    $otherDll = Join-Path $other 'msimg32.dll'
    $append = [IO.File]::Open($otherDll, 'Append', 'Write', 'None')
    try { $append.WriteByte(0) } finally { $append.Dispose() }
    $w2 = [Installer]::CreateWindow($other,$false); $windows += $w2
    Expect $w2.FindName('SafeMode').IsEnabled 'Compatible different binary was not recognized'
    # New installer instance reads the persisted state. Nonempty marker is never removed.
    $w = [Installer]::CreateWindow($client,$false); $windows += $w
    Expect ($w.FindName('SafeMode').Content -eq '退出安全模式（恢复主题和插件）') 'Wrong action after restart'
    $keep = Join-Path $flag 'keep.txt'
    [IO.File]::WriteAllText($keep, 'not ours')
    ClickSafe $w
    Expect ([IO.File]::ReadAllText($keep) -eq 'not ours') 'A nonempty marker was altered'
    CheckGate $client 22
    [IO.File]::Delete($keep)
    ClickSafe $w
    CheckGate $client 0
    Expect ((Get-FileHash -LiteralPath (Join-Path $client 'msimg32.dll')).Hash -eq $hash) 'Mode switch changed DLL'
    Expect ([IO.File]::ReadAllText($config) -eq '{"test":"preserve"}') 'Plugin settings changed'
    [IO.File]::WriteAllText($flag, 'foreign file')
    $w = [Installer]::CreateWindow($client,$false); $windows += $w
    Expect (-not $w.FindName('SafeMode').IsEnabled) 'A conflicting file must not be mutated'
    CheckGate $client 22
    Expect ([IO.File]::ReadAllText($flag) -eq 'foreign file') 'Conflicting file was modified'
    # A valid client directory alone must not claim an unrelated/older installation supports safe mode.
    [IO.File]::Copy($probe, (Join-Path $other 'msimg32.dll'), $true)
    $w = [Installer]::CreateWindow($other,$false); $windows += $w
    Expect (-not $w.FindName('SafeMode').IsEnabled) 'Unknown DLL incorrectly advertised recovery'
    # The only identifier in this inert old-version fixture is its version marker.
    # Recovery can be armed before upgrading, without claiming it is already active.
    [IO.File]::WriteAllText((Join-Path $other 'msimg32.dll'), '{"slug":"NiceNCM","version":"0.15.0"}')
    $w = [Installer]::CreateWindow($other,$false); $windows += $w
    Expect ($w.FindName('SafeMode').Content -eq '预设安全模式（安装本版后生效）') 'Old DLL should only offer pre-arming'
    ClickSafe $w
    Expect ($w.FindName('Status').Text.Contains('当前旧版不会生效')) 'Pre-arming overstated old-version support'
    Write-Output 'PASS: installer enter/exit, persistent gate, isolation, foreign marker, nonempty marker, settings and DLL preservation, unsupported installation.'
} finally {
    $env:NICENCM_DISABLED = $oldDisable
    foreach ($w in $windows) { $w.Close() }
    $testDir = [IO.Path]::GetFullPath($base)
    if ([IO.Path]::GetDirectoryName($testDir) -eq $parent.TrimEnd('\') -and
        [IO.Path]::GetFileName($testDir) -match '^NiceNCM-recovery-[0-9a-f]{32}$') {
        Remove-Item -LiteralPath $testDir -Recurse -Force
    }
}

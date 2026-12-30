# Windows PowerShell 5.1 -STA after .\build.ps1 --check-safe-mode.
# Exercise file operations and unshown WPF windows, never launch a client.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName PresentationFramework
$build = Join-Path (Split-Path -Parent $PSScriptRoot) 'build'
$package = Join-Path $build 'NiceNCM-Installer.exe'
$payload = Join-Path $build 'msimg32.dll'
$probe = Join-Path $build 'safe-mode-probe.exe'
[void][Reflection.Assembly]::LoadFrom($package)
$apply = [Installer].GetMethod('ApplyFiles', [Reflection.BindingFlags]'Static,NonPublic')
$operationType = $apply.GetParameters()[1].ParameterType
$root = [IO.Path]::GetFullPath([IO.Path]::GetTempPath())
$fixture = Join-Path $root ('NiceNCM-install-' + [guid]::NewGuid().ToString('N'))
$windows = New-Object System.Collections.ArrayList

function Assert-InstallerTest($condition, $description) {
    if (!$condition) { throw $description }
}
function New-InstallerFixture($name) {
    $dir = Join-Path $fixture $name
    [void][IO.Directory]::CreateDirectory($dir)
    [IO.File]::Copy($probe, (Join-Path $dir 'cloudmusic.exe'))
    [IO.File]::Copy($probe, (Join-Path $dir 'cloudmusic.dll'))
    return $dir
}
function Invoke-InstallerTest($dir, $action, [Action[double]]$progress = $null, [bool]$forceIfStillRunning = $false) {
    $operation = [Enum]::Parse($operationType, $action)
    [void]$apply.Invoke($null, [object[]]@($dir.PSObject.BaseObject, $operation, $progress, $forceIfStillRunning))
}
function Assert-InstallerRefusal($dir, $action, [Action[double]]$progress = $null) {
    try { Invoke-InstallerTest $dir $action $progress }
    catch {
        if ($_.Exception.GetBaseException() -is [IO.IOException]) { return }
        throw
    }
    throw "Unexpectedly allowed $action on $dir"
}
function Get-InstallerTestWindow($dir, $auto = $false) {
    $window = [Installer]::CreateWindow($dir, $auto)
    [void]$windows.Add($window)
    return $window
}
function Get-FixtureHash($file) {
    return (Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash
}
try {
    $dir = New-InstallerFixture 'selected client'
    $other = New-InstallerFixture 'other client'
    $target = Join-Path $dir 'msimg32.dll'
    $backup = $target + '.NiceNCM.bak'
    $stamp = $backup + '.sha256'
    $foreignHash = Get-FixtureHash $probe
    $payloadHash = Get-FixtureHash $payload
    $otherTarget = Join-Path $other 'msimg32.dll'
    $inactive = Get-InstallerTestWindow (Join-Path $fixture 'missing') $true
    Assert-InstallerTest (!$inactive.FindName('Install').IsEnabled) 'Invalid auto-update directory selected another installation'
    Assert-InstallerRefusal $dir 'AutoUpdate'
    Invoke-InstallerTest $other 'Install'
    Assert-InstallerTest ((Get-FixtureHash $otherTarget) -eq $payloadHash) 'Fresh install failed'
    Assert-InstallerTest (!(Test-Path -LiteralPath ($otherTarget + '.NiceNCM.bak'))) 'Fresh install created a spurious backup'

    [IO.File]::Copy($probe, $target)
    Assert-InstallerRefusal $dir 'Uninstall'
    Assert-InstallerRefusal $dir 'AutoUpdate'
    Assert-InstallerTest ((Get-FixtureHash $target) -eq $foreignHash) 'An automatic action modified the foreign file'
    $before = Get-InstallerTestWindow $dir
    Assert-InstallerTest ($before.Title -ceq 'NiceNCM Installer') 'Unexpected installer title'
    Assert-InstallerTest (!$before.FindName('Remove').IsEnabled -and !$before.FindName('RestoreOriginal').IsEnabled) 'Unsafe actions on foreign file'
    Invoke-InstallerTest $dir 'Install'
    Assert-InstallerTest ((Get-FixtureHash $target) -eq $payloadHash) 'Wrong installed bytes'
    Assert-InstallerTest ((Get-FixtureHash $backup) -eq $foreignHash -and [IO.File]::ReadAllText($stamp) -eq $foreignHash) 'Backup does not match original'
    $settings = Join-Path $dir 'NiceNCM\Plugins\test-settings.txt'
    [IO.File]::WriteAllText($settings, 'keep')
    $installed = Get-InstallerTestWindow $dir
    Assert-InstallerTest ($installed.FindName('RestoreOriginal').IsEnabled -and $installed.FindName('RestoreOriginal').Visibility -eq 'Visible') 'No recovery action'
    $storeProp = [Windows.UIElement].GetProperty('EventHandlersStore', [Reflection.BindingFlags]'Instance,NonPublic')
    $store = $storeProp.GetValue($installed.FindName('RestoreOriginal'))
    $restoreHandlers = if ($store) { $store.GetRoutedEventHandlers([Windows.Controls.Primitives.ButtonBase]::ClickEvent) } else { @() }
    Assert-InstallerTest ($restoreHandlers.Length -ge 1) 'RestoreOriginal button is missing Click handler'
    [IO.File]::AppendAllText($target, 'older build')
    Invoke-InstallerTest $dir 'AutoUpdate'
    Assert-InstallerTest ((Get-FixtureHash $backup) -eq $foreignHash -and (Get-FixtureHash $target) -eq $payloadHash) 'Update changed backup'
    [IO.File]::AppendAllText($backup, 'corrupt')
    $broken = Get-InstallerTestWindow $dir
    Assert-InstallerTest (!$broken.FindName('RestoreOriginal').IsEnabled) 'Enabled recovery of a damaged backup'
    Assert-InstallerRefusal $dir 'Restore'
    Assert-InstallerTest ((Get-FixtureHash $target) -eq $payloadHash) 'Failed recovery changed the installed DLL'
    [IO.File]::Copy($probe, $backup, $true)
    Invoke-InstallerTest $dir 'Restore'
    Assert-InstallerTest ((Get-FixtureHash $target) -eq $foreignHash) 'Did not recover original'
    Assert-InstallerRefusal $dir 'Restore'
    Invoke-InstallerTest $dir 'Install'
    Invoke-InstallerTest $dir 'Uninstall'
    Assert-InstallerTest (!(Test-Path -LiteralPath $target) -and (Get-FixtureHash $backup) -eq $foreignHash) 'Uninstall damaged backup'
    Invoke-InstallerTest $dir 'Restore'
    Assert-InstallerTest ((Get-FixtureHash $target) -eq $foreignHash -and [IO.File]::ReadAllText($settings) -eq 'keep') 'Recovery after uninstall lost files'
    [IO.File]::AppendAllText($target, 'new plugin')
    $changedHash = Get-FixtureHash $target
    Assert-InstallerRefusal $dir 'Install'
    Assert-InstallerTest ((Get-FixtureHash $backup) -eq $foreignHash -and (Get-FixtureHash $target) -eq $changedHash) 'Collision overwrote a file'
    Assert-InstallerTest ((Get-FixtureHash $otherTarget) -eq $payloadHash) 'Other client was affected'

    $conflict = New-InstallerFixture 'conflicting path'
    $path = Join-Path $conflict 'msimg32.dll'
    [IO.File]::Copy($probe, $path)
    [void][IO.Directory]::CreateDirectory($path + '.NiceNCM.bak')
    Assert-InstallerRefusal $conflict 'Install'
    Assert-InstallerTest ((Get-FixtureHash $path) -eq $foreignHash) 'Unexpected directory was replaced'
    $interrupted = New-InstallerFixture 'interrupted backup'
    $sourceFile = Join-Path $interrupted 'msimg32.dll'
    [IO.File]::Copy($probe, $sourceFile)
    Assert-InstallerRefusal $interrupted 'Install' { param($step) if ($step -eq 0.65) { [IO.File]::Delete($sourceFile + '.NiceNCM.bak') } }
    Assert-InstallerTest ((Get-FixtureHash $sourceFile) -eq $foreignHash) 'Backup removed during install, original lost'
    Assert-InstallerRefusal $other 'Uninstall' { param($step) if ($step -eq 0.65) { [IO.File]::Copy($probe, $otherTarget, $true) } }
    Assert-InstallerTest ((Get-FixtureHash $otherTarget) -eq $foreignHash) 'Changed file was deleted'
    $running = New-InstallerFixture 'running test process'
    $dummy = Join-Path $running 'cloudmusic.exe'
    Assert-InstallerTest ((Get-FixtureHash $dummy) -eq $foreignHash) 'Unexpected test executable'
    $unselected = New-InstallerFixture 'unselected running process'
    $peer = $null
    $process = Start-Process -FilePath $dummy -ArgumentList '--wait-installer' -WindowStyle Hidden -PassThru
    try {
        $peer = Start-Process -FilePath (Join-Path $unselected 'cloudmusic.exe') -ArgumentList '--wait-installer' -WindowStyle Hidden -PassThru
        $timer = [Diagnostics.Stopwatch]::StartNew()
        Invoke-InstallerTest $running 'Install' $null $true
        Assert-InstallerTest ($timer.ElapsedMilliseconds -ge 4000) 'Skipped the graceful shutdown interval'
        Assert-InstallerTest ($process.WaitForExit(500) -and $process.ExitCode -ne 0) 'The selected client was not automatically closed'
        Assert-InstallerTest (!$peer.HasExited) 'The installer closed another client'
        Assert-InstallerTest ((Get-FixtureHash (Join-Path $running 'msimg32.dll')) -eq $payloadHash) 'Install did not finish after force close'
    } finally {
        [void]$process.WaitForExit(10000)
        $process.Dispose()
        if ($peer) { [void]$peer.WaitForExit(10000); $peer.Dispose() }
    }
    Write-Output 'PASS: English title, install, automatic update guard, backup, recovery, uninstall, invalid backup, collision, automatic force close, settings and client isolation.'
} finally {
    foreach ($window in $windows) { $window.Close() }
    $path = [IO.Path]::GetFullPath($fixture)
    if ([IO.Path]::GetDirectoryName($path) -eq $root.TrimEnd('\') -and
        [IO.Path]::GetFileName($path) -match '^NiceNCM-install-[0-9a-f]{32}$' -and (Test-Path -LiteralPath $path)) {
        Remove-Item -LiteralPath $path -Recurse -Force
    }
}

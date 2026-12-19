# Run with Windows PowerShell 5.1. With no arguments this is read-only.
param(
    [ValidateSet('status','play','pause','seek')][string]$Action = 'status',
    [long]$PositionMs = 0
)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$managerType = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType=WindowsRuntime]
$asTask = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
    $_.Name -eq 'AsTask' -and $_.IsGenericMethod -and $_.GetParameters().Count -eq 1 -and
    $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'
} | Select-Object -First 1
function Get-AsyncResult($op, [type]$type) {
    $job = $asTask.MakeGenericMethod($type).Invoke($null, @($op))
    return $job.GetAwaiter().GetResult()
}
$manager = Get-AsyncResult ($managerType::RequestAsync()) $managerType
$music = @($manager.GetSessions() | Where-Object { $_.SourceAppUserModelId -match '(?i)(^|[\\/])cloudmusic(\.exe)?$' })
if ($music.Count -ne 1) { throw "Expected one CloudMusic session, found $($music.Count)." }
$session = $music[0]
if ($Action -eq 'seek') {
    if ($PositionMs -lt 0 -or $PositionMs -gt $session.GetTimelineProperties().MaxSeekTime.TotalMilliseconds) {
        throw 'Seek outside current timeline'
    }
    Get-AsyncResult ($session.TryChangePlaybackPositionAsync($PositionMs * 10000L)) ([bool])
} elseif ($Action -eq 'play') {
    Get-AsyncResult ($session.TryPlayAsync()) ([bool])
} elseif ($Action -eq 'pause') {
    Get-AsyncResult ($session.TryPauseAsync()) ([bool])
}
if ($Action -ne 'status') { Start-Sleep -Milliseconds 850 }
$props = Get-AsyncResult ($session.TryGetMediaPropertiesAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties, Windows.Media.Control, ContentType=WindowsRuntime])
$timeline = $session.GetTimelineProperties()
$info = $session.GetPlaybackInfo()
[PSCustomObject]@{
    TitlePresent = !!$props.Title
    ArtistPresent = !!$props.Artist
    HasThumbnail = !!$props.Thumbnail
    Status = $info.PlaybackStatus.ToString()
    CanSeek = $info.Controls.IsPlaybackPositionEnabled
    PositionMs = $timeline.Position.TotalMilliseconds
    DurationMs = $timeline.EndTime.TotalMilliseconds
    Updated = $timeline.LastUpdatedTime.LocalDateTime.ToString('HH:mm:ss.fff')
} | Format-List

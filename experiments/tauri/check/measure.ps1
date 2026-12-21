# Requires PowerShell 7 and an unobscured Windows 11 desktop. No DevTools or automation driver.
param(
    [string]$Electron, [string]$Tauri,
    [Parameter(Mandatory)][string]$Output,
    [ValidateRange(1,10)][int]$Rounds=4, [ValidateRange(0,10)][int]$Restores=2
)
$ErrorActionPreference='Stop'
if (!$Electron -and !$Tauri){throw 'Provide an executable'}
Add-Type -Path (Join-Path $PSScriptRoot 'AtelierProbe.cs')
$null=New-Item -ItemType Directory -Force -Path $Output
$folder=(Resolve-Path -LiteralPath $Output).Path
$profiles=@{}
$bins=@{}
foreach ($item in @(@('electron', $Electron),@('tauri', $Tauri))){
    if (!$item[1]) {continue}
    $bins[$item[0]]=(Resolve-Path -LiteralPath $item[1]).Path
    $profiles[$item[0]]=Join-Path $folder ('bench-'+$item[0]+'-'+[guid]::NewGuid().ToString('N'))
}
function Measure-AtelierMemory([int]$RootId) {
    $all=Get-CimInstance Win32_Process -Property ProcessId,ParentProcessId,Name,CreationDate
    $byId=@{}
    foreach ($entry in $all){$byId[[int]$entry.ProcessId]=$entry}
    $rootProcess=$byId[$RootId]
    if (!$rootProcess -or !$rootProcess.CreationDate) {throw 'Cannot locate the test process'}
    # Windows may reuse a terminated process ID while an older descendant is still running.
    $ids=@($RootId)
    do {
        $sub=@($all | Where-Object {
            $_.ParentProcessId -in $ids -and $_.ProcessId -notin $ids -and
            $_.CreationDate -and $_.CreationDate -ge $byId[[int]$_.ParentProcessId].CreationDate
        } | Select-Object -ExpandProperty ProcessId)
        $ids+=$sub
    } while($sub.Count)
    $names=@($rootProcess.Name)
    if ($rootProcess.Name -eq 'serein-tauri-lab.exe') {$names+='msedgewebview2.exe'}
    $other=@($all | Where-Object { $_.ProcessId -in $ids -and $_.Name -notin $names })
    if($other.Count) {throw 'Unexpected executable in the test process tree. Do not use this sample.'}
    $perf=@(Get-CimInstance Win32_PerfFormattedData_PerfProc_Process -Property IDProcess,WorkingSetPrivate,PrivateBytes |
        Where-Object {$_.IDProcess -in $ids})
    if ($perf.Count -ne $ids.Count -or $ids.Count -lt 3) {throw 'Incomplete process tree, retry after processes settle'}
    [pscustomobject]@{
        processes=$ids.Count
        webview=@($all | Where-Object {$_.ProcessId -in $ids -and $_.Name -eq 'msedgewebview2.exe'}).Count
        privateWorkingSet=($perf | Measure-Object WorkingSetPrivate -Sum).Sum
        privateBytes=($perf | Measure-Object PrivateBytes -Sum).Sum
    }
}
function Measure-AtelierRun([string]$Kind,[int]$Round) {
    $start=[Diagnostics.ProcessStartInfo]::new($bins[$Kind])
    $start.UseShellExecute=$false
    $start.CreateNoWindow=$true
    $start.WorkingDirectory=Split-Path -Parent $bins[$Kind]
    if($Kind -eq 'electron'){$start.ArgumentList.Add('--user-data-dir='+$profiles[$Kind])}
    else {
        $start.Environment['WEBVIEW2_USER_DATA_FOLDER']=$profiles[$Kind]
        $null=$start.Environment.Remove('WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS')
    }
    $sw=[Diagnostics.Stopwatch]::StartNew()
    $p=[Diagnostics.Process]::Start($start)
    try {
        $timing=[AtelierProbe]::Visible($p.Id,$sw)
        $h=[AtelierProbe]::Find($p.Id)
        if ($h -eq [IntPtr]::Zero -or $timing[0] -lt 0) {throw "$Kind first paint could not be observed: $timing"}
        Start-Sleep -Milliseconds 1700
        $idleColor=[AtelierProbe]::Scan($h)
        $idleShadow=[AtelierProbe]::Shadow($h)
        # Match the visible state on both hosts before measuring idle memory.
        [AtelierProbe]::State($h,6)
        Start-Sleep -Milliseconds 550
        [AtelierProbe]::State($h,9)
        Start-Sleep -Milliseconds 2700
        $afterColor=[AtelierProbe]::Scan($h)
        $afterShadow=[AtelierProbe]::Shadow($h)
        if ($afterColor -lt 2) {throw "No visible UI after the common restore, got $afterColor"}
        $samples=@(foreach($i in 1..3){
            Measure-AtelierMemory $p.Id
            if($i -lt 3){Start-Sleep -Milliseconds 1200}
        })
        Write-Host "$Kind $Round preview pixels before and after restore: $idleColor / $afterColor"
        $region=[AtelierProbe]::Region($h)
        $shadow=[AtelierProbe]::Shadow($h)
        $restore=@(for($i=0;$i -lt $Restores;$i++){
            [AtelierProbe]::State($h,6)
            Start-Sleep -Milliseconds 580
            $sw.Restart()
            $null=[AtelierProbe]::ShowWindowAsync($h,9)
            $null=[AtelierProbe]::SetForegroundWindow($h)
            $r=[AtelierProbe]::Visible($p.Id,$sw)
            if ($r[0] -lt 0) {throw "$Kind failed to restore: $r"}
            if ($r[2] -lt 0) {Write-Warning "Unobservable restore for $Kind $Round ($r) $([AtelierProbe]::Inspect($h))"}
            Start-Sleep -Milliseconds 550
            [pscustomobject]@{visibleMs=$r[0];probeMs=$r[1];themeMs=$r[2];unpainted=$r[3];settled=[AtelierProbe]::Scan($h)}
        })
        [AtelierProbe]::State($h,3)
        Start-Sleep -Milliseconds 350
        $max=[AtelierProbe]::Region($h)
        $maxShadow=[AtelierProbe]::Shadow($h)
        [AtelierProbe]::State($h,9)
        Start-Sleep -Milliseconds 420
        $normal=[AtelierProbe]::Region($h)
        $normalShadow=[AtelierProbe]::Shadow($h)
        if ($Round -eq 1) {
            [AtelierProbe]::Size($h,900,600)
            [AtelierProbe]::Size($h,1440,900)
            [AtelierProbe]::Size($h,1200,800)
        }
        $null=[AtelierProbe]::PostMessage($h,0x0010,[IntPtr]::Zero,[IntPtr]::Zero)
        if (!$p.WaitForExit(7000) -or $p.ExitCode -ne 0) {throw "$Kind close failed"}
        [pscustomobject]@{
            kind=$Kind;round=$Round;visibleMs=$timing[0];probeMs=$timing[1];themeMs=$timing[2]
            visibleThemePoints=@($idleColor,$afterColor);initialShadow=@($idleShadow,$afterShadow)
            memory=$samples;shadows=@($shadow,$maxShadow,$normalShadow);regions=@($region,$max,$normal);restore=$restore
        }
    } finally {
        if (!$p.HasExited) {
            $null=$p.CloseMainWindow()
            if (!$p.WaitForExit(3000)) {$p.Kill($true)}
        }
        $p.Dispose()
    }
}
$results=@()
for($round=1;$round -le $Rounds;$round++){
    $order=if ($round%2) {@('electron','tauri')}else{@('tauri','electron')}
    foreach ($kind in $order) {
        if (!$bins.ContainsKey($kind)){continue}
        $row=Measure-AtelierRun $kind $round
        $results+=$row
        $results | ConvertTo-Json -AsArray -Depth 6 | Set-Content -LiteralPath (Join-Path $folder 'measurements.json') -Encoding utf8
        $row | ConvertTo-Json -Depth 6 -Compress
        Start-Sleep -Milliseconds 950
    }
}

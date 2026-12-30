# Run in an interactive Windows desktop, e.g. pwsh -File tests/native-visible.ps1 -Exe '.../Serein Native.exe' -Resize
# Sample the presented client area only. A working UIA tree or GL framebuffer
# does not mean the desktop compositor received the frame. No images are saved.
param([Parameter(Mandatory)][string]$Exe, [switch]$Resize)
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Drawing
Add-Type @'
using System;
using System.Runtime.InteropServices;
public class SereinDisplayProbe {
[DllImport("user32.dll")] public static extern bool GetClientRect(IntPtr h,out System.Drawing.Rectangle r);
[DllImport("user32.dll")] public static extern bool ClientToScreen(IntPtr h,ref System.Drawing.Point p);
[DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr h,IntPtr after,int x,int y,int w,int height,uint flags);
[DllImport("user32.dll")] public static extern IntPtr WindowFromPoint(System.Drawing.Point p);
}
'@ -ReferencedAssemblies System.Drawing.Primitives

function Measure-Client([IntPtr]$Handle) {
    $r = [Drawing.Rectangle]::Empty
    $pos = [Drawing.Point]::Empty
    if (![SereinDisplayProbe]::GetClientRect($Handle,[ref]$r) -or $r.Width -lt 300 -or $r.Height -lt 250) {return}
    if (![SereinDisplayProbe]::ClientToScreen($Handle,[ref]$pos)) {return}
    $bitmap = [Drawing.Bitmap]::new($r.Width,$r.Height)
    $g = [Drawing.Graphics]::FromImage($bitmap)
    try {
        $g.CopyFromScreen($pos,[Drawing.Point]::Empty,$r.Size)
        $samples = 0
        $colors = [Collections.Generic.HashSet[int]]::new()
        for ($x=10; $x -lt $r.Width-10; $x+=17) {
            for ($y=10; $y -lt $r.Height-10; $y+=17) {
                $point = [Drawing.Point]::new(($pos.X+$x),($pos.Y+$y))
                if ([SereinDisplayProbe]::WindowFromPoint($point) -ne $Handle) {continue}
                $samples++
                [void]$colors.Add($bitmap.GetPixel($x,$y).ToArgb())
            }
        }
        if ($samples -ge 400) {
            [pscustomobject]@{ Width=$r.Width; Height=$r.Height; Samples=$samples; Colors=$colors.Count }
        }
    } finally {
        $g.Dispose()
        $bitmap.Dispose()
    }
}

$profileDir = Join-Path ([IO.Path]::GetTempPath()) ("serein-view-"+[guid]::NewGuid())
$proc = Start-Process -FilePath (Resolve-Path $Exe).Path -ArgumentList "--data-dir `"$profileDir`"" -PassThru
try {
    foreach ($phase in @('launch','resize')) {
        if ($phase -eq 'resize') {
            if (!$Resize) {break}
            if (![SereinDisplayProbe]::SetWindowPos($hwnd,0,0,0,930,600,22)) {throw 'Resize failed'}
        }
        $deadline = [DateTime]::UtcNow.AddSeconds(10)
        $consecutive = 0
        do {
            Start-Sleep -Milliseconds 300
            $proc.Refresh()
            if ($proc.HasExited) {throw "Unexpected exit during $phase"}
            $hwnd = $proc.MainWindowHandle
            $sample = Measure-Client $hwnd
            if ($sample -and $sample.Colors -ge 15) {$consecutive++} else {$consecutive=0}
        } while ($consecutive -lt 2 -and [DateTime]::UtcNow -lt $deadline)
        if (!$sample) {throw "No visible client area during $phase. Check window occlusion."}
        "$phase $($sample.Width)x$($sample.Height) samples=$($sample.Samples) colors=$($sample.Colors)"
        if ($consecutive -lt 2) {throw "Blank or unstable client area during $phase"}
    }
} finally {
    if (!$proc.HasExited) {
        [void]$proc.CloseMainWindow()
        [void]$proc.WaitForExit(2000)
    }
    $proc.Dispose()
}

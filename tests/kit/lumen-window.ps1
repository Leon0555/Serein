param(
    [Parameter(Mandatory)][int]$AppPid,
    [Parameter(Mandatory)][string]$Executable,
    [ValidateSet('inspect', 'restore', 'resize')][string]$Action = 'inspect',
    [string]$HitPoints
)
$ErrorActionPreference = 'Stop'
$process = Get-Process -Id $AppPid
if ($process.Path -ne $Executable -or $process.ProcessName -ne 'serein-lumen') { throw 'Expected the Lumen test child' }
Add-Type -TypeDefinition @'
using System;
using System.Text;
using System.Runtime.InteropServices;

public static class LumenWindow {
    delegate bool Visit(IntPtr hwnd, IntPtr param);
    [DllImport("user32.dll")] static extern bool EnumWindows(Visit visit, IntPtr param);
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr hwnd, out uint pid);
    [DllImport("user32.dll")] static extern int GetWindowTextW(IntPtr hwnd, [MarshalAs(UnmanagedType.LPWStr)] StringBuilder title, int size);
    [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr hwnd);
    [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr hwnd);
    [DllImport("user32.dll")] public static extern bool IsZoomed(IntPtr hwnd);
    [DllImport("user32.dll")] public static extern bool ShowWindowAsync(IntPtr hwnd, int cmd);
    [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr hwnd, IntPtr after, int x, int y, int width, int height, uint flags);
    [DllImport("user32.dll")] public static extern uint GetDpiForWindow(IntPtr hwnd);

    struct Point { public int x, y; }
    [DllImport("user32.dll")] static extern bool ClientToScreen(IntPtr hwnd, ref Point point);
    [DllImport("user32.dll")] static extern bool ScreenToClient(IntPtr hwnd, ref Point point);
    [DllImport("user32.dll")] static extern IntPtr ChildWindowFromPointEx(IntPtr hwnd, Point point, uint flags);
    [DllImport("user32.dll")] static extern IntPtr SendMessageTimeoutW(IntPtr hwnd, uint msg,
        IntPtr wparam, IntPtr lparam, uint flags, uint timeout, out IntPtr result);

    // A page-level hover can bypass WebView2's non-client hit test. Ask Windows
    // which window owns this point without taking over the desktop cursor.
    public static int HitTest(IntPtr main, int x, int y) {
        const uint WM_NCHITTEST = 0x84, SMTO_ABORTIFHUNG = 2;
        const uint CWP_SKIPINVISIBLE = 1, CWP_SKIPDISABLED = 2;
        var p = new Point { x = x, y = y };
        if (!ClientToScreen(main, ref p)) throw new Exception("Cannot locate Lumen");
        var target = main;
        // Stay within the sample even if another application covers it.
        // WebView2's draggable region is a transparent child, so keep it.
        while (true) {
            var pt = p;
            if (!ScreenToClient(target, ref pt)) throw new Exception("Cannot locate Lumen child");
            var child = ChildWindowFromPointEx(target, pt, CWP_SKIPINVISIBLE | CWP_SKIPDISABLED);
            if (child == IntPtr.Zero) throw new Exception("Test point outside Lumen");
            if (child == target) break;
            target = child;
        }
        var coords = new IntPtr((p.x & 0xffff) | (p.y << 16));
        if (SendMessageTimeoutW(target, WM_NCHITTEST, IntPtr.Zero, coords, SMTO_ABORTIFHUNG, 1000, out var result) == IntPtr.Zero)
            throw new Exception("Lumen hit test timed out");
        return result.ToInt32();
    }

    public static IntPtr Find(uint id, string name) {
        IntPtr found = IntPtr.Zero;
        EnumWindows((h, _) => {
            uint pid;
            GetWindowThreadProcessId(h, out pid);
            if (pid != id) return true;
            var title = new StringBuilder(128);
            GetWindowTextW(h, title, 128);
            if (title.ToString() != name) return true;
            found = h;
            return false;
        }, IntPtr.Zero);
        return found;
    }
}
'@
$main = [LumenWindow]::Find($AppPid, 'Lumen')
if ($main -eq [IntPtr]::Zero) { throw 'Lumen window not found' }
$shadow = [LumenWindow]::Find($AppPid, 'Serein window shadow')
if ($Action -eq 'restore') {
    [void][LumenWindow]::ShowWindowAsync($main, 9)
} elseif ($Action -eq 'resize') {
    $dpi = [LumenWindow]::GetDpiForWindow($main) / 96
    if (-not [LumenWindow]::SetWindowPos($main, [IntPtr]::Zero, 0, 0, [int](1024*$dpi), [int](700*$dpi), 0x16)) {
        throw 'Unable to resize the sample'
    }
}
$hits = @{}
if ($HitPoints) {
    $points = ConvertFrom-Json -InputObject $HitPoints -AsHashtable
    foreach ($name in $points.Keys) {
        $hits[$name] = [LumenWindow]::HitTest($main, $points[$name][0], $points[$name][1])
    }
}
[ordered]@{
    hits = $hits
    visible = [LumenWindow]::IsWindowVisible($main)
    iconic = [LumenWindow]::IsIconic($main)
    maximized = [LumenWindow]::IsZoomed($main)
    shadow = [LumenWindow]::IsWindowVisible($shadow)
} | ConvertTo-Json -Compress

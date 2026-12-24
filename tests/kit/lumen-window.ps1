param(
    [Parameter(Mandatory)][int]$AppPid,
    [Parameter(Mandatory)][string]$Executable,
    [ValidateSet('inspect', 'restore', 'resize')][string]$Action = 'inspect'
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
[ordered]@{
    visible = [LumenWindow]::IsWindowVisible($main)
    iconic = [LumenWindow]::IsIconic($main)
    maximized = [LumenWindow]::IsZoomed($main)
    shadow = [LumenWindow]::IsWindowVisible($shadow)
} | ConvertTo-Json -Compress

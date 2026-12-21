# Native caption buttons and the outer shadow are not included in DevTools screenshots.
# Put a temporary, solid backing surface behind our own window. Refuse to capture if
# any other visible application overlaps that rectangle.
param([int]$OwnerId,[string]$Target)
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
Add-Type -TypeDefinition @'
using System;
using System.Text;
using System.Runtime.InteropServices;
public static class SereinCapture {
  public struct Rect {public int x, y, r, b;}
  public struct Pt {public int x, y;}
  delegate bool EnumProc(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc cb, IntPtr l);
  [DllImport("user32.dll")] static extern int GetWindowThreadProcessId(IntPtr h, out int id);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] static extern IntPtr GetWindow(IntPtr h,uint cmd);
  [DllImport("user32.dll")] static extern int GetWindowLongW(IntPtr h,int idx);
  [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h,out Rect r);
  [DllImport("user32.dll")] static extern bool GetClientRect(IntPtr h,out Rect r);
  [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s,int n);
  [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr h,int attr,out int value,int size);
  [DllImport("user32.dll")] static extern bool ClientToScreen(IntPtr h,ref Pt p);
  [DllImport("user32.dll")] public static extern IntPtr SetThreadDpiAwarenessContext(IntPtr v);
  [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr h,IntPtr behind,int x,int y,int w,int height,uint flags);
  [DllImport("user32.dll")] static extern IntPtr GetDC(IntPtr h);
  [DllImport("user32.dll")] static extern int ReleaseDC(IntPtr h,IntPtr dc);
  [DllImport("gdi32.dll")] static extern bool BitBlt(IntPtr dst,int x,int y,int w,int h,IntPtr src,int sx,int sy,uint op);
  public static bool ReadSurface(IntPtr dst,int x,int y,int w,int h){
      var dc=GetDC(IntPtr.Zero);
      try { return BitBlt(dst,0,0,w,h,dc,x,y,0x40CC0020); } // SRCCOPY | CAPTUREBLT
      finally { ReleaseDC(IntPtr.Zero,dc); }
  }
  [DllImport("user32.dll")] public static extern bool ShowWindowAsync(IntPtr h, int cmd);
  public static IntPtr Find(int pid) {
    IntPtr result=IntPtr.Zero;
    EnumWindows((h,l)=>{
      int id;
      GetWindowThreadProcessId(h,out id);
      if(id==pid){
        Rect box;
        GetClientRect(h,out box);
        if(GetWindow(h,4)!=IntPtr.Zero || (GetWindowLongW(h,-20)&0x20)!=0 || box.r!=1200 || box.b!=800)return true;
        var title=new StringBuilder(96);
        GetWindowText(h,title,96);
        if(title.ToString().StartsWith("Serein Atelier")) {result=h;return false;}
      }
      return true;
    },IntPtr.Zero);
    return result;
  }
  public static Rect Frame(IntPtr h) {
    var p=new Pt();
    Rect c;
    if(!ClientToScreen(h,ref p) || !GetClientRect(h,out c))throw new Exception("Frame is unavailable");
    return new Rect{x=p.x-64,y=p.y-64,r=p.x+c.r+64,b=p.y+c.b+64};
  }
  public static bool Clear(IntPtr backing,IntPtr host,int pid,Rect a) {
    bool seen=false,ready=false;
    EnumWindows((h,l)=>{
      if(h==backing){ready=seen;return false;}
      if(h==host)seen=true;
      if(!IsWindowVisible(h)||IsIconic(h))return true;
      int id;
      GetWindowThreadProcessId(h,out id);
      if(id==pid)return true;
      int cloaked;
      if(DwmGetWindowAttribute(h,14,out cloaked,4)==0 && cloaked!=0)return true;
      Rect r;
      if(!GetWindowRect(h,out r)) return false;
      return r.x>=a.r||r.r<=a.x||r.y>=a.b||r.b<=a.y||r.r<=r.x||r.b<=r.y;
    },IntPtr.Zero);
    return ready;
  }
}
'@
$process=Get-Process -Id $OwnerId
if ($process.ProcessName -notin @('serein-tauri-lab','Serein Atelier')){throw 'Unexpected host'}
$old=[SereinCapture]::SetThreadDpiAwarenessContext([IntPtr](-4))
$backing=New-Object System.Windows.Forms.Form
try {
    $hostHandle=[SereinCapture]::Find($OwnerId)
    if($hostHandle -eq [IntPtr]::Zero) {throw 'Missing window'}
    # Use the same native minimize/restore cycle in both frames.
    $null=[SereinCapture]::ShowWindowAsync($hostHandle,6)
    Start-Sleep -Milliseconds 550
    $null=[SereinCapture]::ShowWindowAsync($hostHandle,9)
    Start-Sleep -Milliseconds 1050
    $a=[SereinCapture]::Frame($hostHandle)
    $w=$a.r-$a.x
    $height=$a.b-$a.y
    $backing.FormBorderStyle='None'
    $backing.ShowInTaskbar=$false
    $backing.StartPosition='Manual'
    $backing.BackColor=[System.Drawing.Color]::FromArgb(232,232,236)
    $backing.SetBounds($a.x,$a.y,$w,$height)
    $backing.Show()
    $backing.Refresh()
    $null=[SereinCapture]::SetWindowPos($hostHandle,[IntPtr]::Zero,0,0,0,0,3)
    $null=[SereinCapture]::SetWindowPos($backing.Handle,$hostHandle,$a.x,$a.y,$w,$height,16)
    $until=[DateTime]::UtcNow.AddMilliseconds(950)
    do { [System.Windows.Forms.Application]::DoEvents(); Start-Sleep -Milliseconds 18 } while ([DateTime]::UtcNow -lt $until)
    if(![SereinCapture]::Clear($backing.Handle,$hostHandle,$OwnerId,$a)){throw 'Window is obscured. No picture taken.'}
    $bitmap=New-Object System.Drawing.Bitmap($w,$height)
    $g=[System.Drawing.Graphics]::FromImage($bitmap)
    try {
        $dc=$g.GetHdc()
        try {
            if(![SereinCapture]::ReadSurface($dc,$a.x,$a.y,$w,$height)){throw 'Cannot read application surface'}
        } finally { $g.ReleaseHdc($dc) }
        $color=$bitmap.GetPixel(400,279)
        if ([Math]::Abs([int]$color.R - [int]$color.B) -lt 35) {throw 'Theme thumbnail was absent in the native frame.'}
        if(![SereinCapture]::Clear($backing.Handle,$hostHandle,$OwnerId,$a)){throw 'Window is obscured. No picture saved.'}
        $bitmap.Save($Target,[System.Drawing.Imaging.ImageFormat]::Png)
    } finally { $g.Dispose();$bitmap.Dispose() }
} finally {
    $backing.Close()
    $backing.Dispose()
    $null=[SereinCapture]::SetThreadDpiAwarenessContext($old)
}

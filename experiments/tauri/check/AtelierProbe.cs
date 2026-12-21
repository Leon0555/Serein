using System;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;

// Enumerate windows belonging only to the just-started process. Sample up to five
// points in its own theme thumbnails. Never store or capture other applications.
public static class AtelierProbe
{
    delegate bool EnumProc(IntPtr h, IntPtr l);
    [StructLayout(LayoutKind.Sequential)] struct Point { public int x,y; }
    [StructLayout(LayoutKind.Sequential)] struct Rect { public int x,y,r,b; }
    [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc cb, IntPtr l);
    [DllImport("user32.dll")] static extern int GetWindowThreadProcessId(IntPtr h, out int pid);
    [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
    [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h);
    [DllImport("user32.dll")] public static extern bool IsZoomed(IntPtr h);
    [DllImport("user32.dll")] static extern IntPtr GetAncestor(IntPtr h, int which);
    [DllImport("user32.dll")] static extern IntPtr WindowFromPoint(Point pt);
    [DllImport("user32.dll")] static extern bool GetClientRect(IntPtr h, out Rect r);
    [DllImport("user32.dll")] static extern bool ClientToScreen(IntPtr h, ref Point pt);
    [DllImport("user32.dll")] static extern IntPtr GetDC(IntPtr h);
    [DllImport("user32.dll")] static extern bool ReleaseDC(IntPtr h, IntPtr dc);
    [DllImport("gdi32.dll")] static extern uint GetPixel(IntPtr dc, int x, int y);
    [DllImport("user32.dll")] static extern IntPtr SetThreadDpiAwarenessContext(IntPtr value);
    [DllImport("user32.dll")] public static extern bool ShowWindowAsync(IntPtr h, int how);
    [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr h, uint msg, IntPtr wp, IntPtr lp);
    [DllImport("user32.dll")] static extern int GetWindowRgn(IntPtr h, IntPtr region);
    [DllImport("gdi32.dll")] static extern IntPtr CreateRectRgn(int l,int t,int r,int b);
    [DllImport("gdi32.dll")] static extern bool DeleteObject(IntPtr o);
    [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    public static string Inspect(IntPtr h) {
        Rect r;
        Point pt=new Point{x=0,y=0};
        GetClientRect(h,out r);ClientToScreen(h,ref pt);
        var s = new Point{x=pt.x+r.r*271/1000,y=pt.y+r.b*261/1000};
        var target=GetAncestor(WindowFromPoint(s),2);
        int id,hit; GetWindowThreadProcessId(h,out id);GetWindowThreadProcessId(target,out hit);
        return $"position {pt.x},{pt.y}, {r.r}x{r.b}, foreground={GetForegroundWindow()==h}, hit={target==h}, sameProcess={id==hit}, minimized={IsIconic(h)}";
    }
    public static IntPtr Find(int pid) {
        IntPtr target=IntPtr.Zero;
        EnumWindows((h,l)=>{
            int owner;
            GetWindowThreadProcessId(h,out owner);
            if(owner!=pid || !IsWindowVisible(h) || (GetWindowLongW(h,-20)&0x20)!=0 || GetWindow(h,4)!=IntPtr.Zero) return true;
            var title=new StringBuilder(128);
            GetWindowText(h,title,128);
            if(!title.ToString().StartsWith("Serein Atelier")) return true;
            target=h; return false;
        },IntPtr.Zero);
        return target;
    }
    [DllImport("user32.dll")] static extern IntPtr GetWindow(IntPtr h, uint cmd);
    [DllImport("user32.dll")] static extern int GetWindowLongW(IntPtr h, int index);
    [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h,out Rect r);
    [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr h,IntPtr z,int x,int y,int w,int height,uint flags);
    public static void Size(IntPtr h, int width, int height) {
        var was=SetThreadDpiAwarenessContext(new IntPtr(-4));
        try {
            Rect r,c;
            if(!GetWindowRect(h,out r) || !GetClientRect(h,out c) ||
                !SetWindowPos(h,IntPtr.Zero,0,0,width+r.r-r.x-c.r,height+r.b-r.y-c.b,0x16))
                throw new Exception("Cannot set client size");
            Thread.Sleep(380);
            if(!GetClientRect(h,out c) || c.r!=width || c.b!=height)
                throw new Exception($"Wanted {width}x{height}, got {c.r}x{c.b}");
        } finally {SetThreadDpiAwarenessContext(was);}
    }
    public static int Shadow(IntPtr h) {
        int style=0;
        EnumWindows((w,l)=>{
            if(GetWindow(w,4)==h && IsWindowVisible(w) && !IsIconic(h)){
                int ex=GetWindowLongW(w,-20);
                if((ex&0x20)!=0) style=ex;
            }
            return true;
        },IntPtr.Zero);
        return style;
    }
    public static int Region(IntPtr h) {
        var region=CreateRectRgn(0,0,0,0);
        try {return GetWindowRgn(h,region);} finally {DeleteObject(region);}
    }
    // -1 when hidden/covered. A desktop animation may hide the app until late in a restore.
    public static int Scan(IntPtr h) {
        Rect r;
        if (IsIconic(h) || !IsWindowVisible(h) || !GetClientRect(h,out r) || r.r<400) return -1;
        Point pt=new Point{x=0,y=0};
        if(!ClientToScreen(h,ref pt)) return -1;
        int count=0, valid=0;
        var dc=GetDC(IntPtr.Zero);
        try {
            foreach (int x in new int[]{271,428,590,735,877}) {
                Point s=new Point{x=pt.x+r.r*x/1000,y=pt.y+r.b*261/1000};
                if(GetAncestor(WindowFromPoint(s),2)!=h) continue;
                uint c=GetPixel(dc,s.x,s.y);
                if(c==0xffffffff) continue;
                valid++;
                int red=(int)(c&255), green=(int)((c>>8)&255), blue=(int)((c>>16)&255);
                if(Math.Max(red,Math.Max(green,blue))-Math.Min(red,Math.Min(green,blue))>30) count++;
            }
        } finally {ReleaseDC(IntPtr.Zero,dc);}
        return valid>=2 ? count : -1;
    }
    public static long[] Visible(int pid, Stopwatch sw) {
        var was=SetThreadDpiAwarenessContext(new IntPtr(-4));
        long first=-1, probe=-1, found=-1;
        int unpainted=0;
        try {
            while (sw.ElapsedMilliseconds<5500) {
                var h=Find(pid);
                if (h!=IntPtr.Zero && !IsIconic(h)) {
                    if(first<0)first=sw.ElapsedMilliseconds;
                    var pixels=Scan(h);
                    if(pixels>=0 && probe<0)probe=sw.ElapsedMilliseconds;
                    if(pixels>=2){found=sw.ElapsedMilliseconds;break;}
                    if(pixels>=0)unpainted++;
                }
                Thread.Sleep(8);
            }
            return new long[]{first,probe,found,unpainted};
        } finally {SetThreadDpiAwarenessContext(was);}
    }
    public static void State(IntPtr h,int how) {
        ShowWindowAsync(h,how);
        for(int i=0;i<160;i++){
            Thread.Sleep(20);
            if((how==6 && IsIconic(h)) || (how==3 && IsZoomed(h)) ||
                (how==9 && !IsIconic(h) && !IsZoomed(h))) return;
        }
        throw new Exception("Native window transition failed: "+how);
    }
}

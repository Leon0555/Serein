# Only the native Save As dialog of the isolated lab process can be driven.
param([Parameter(Mandatory)][int]$OwnerId,[Parameter(Mandatory)][string]$Target)
$ErrorActionPreference='Stop'
$check=Get-Process -Id $OwnerId
if ($check.ProcessName -notin @('serein-tauri-lab','Serein Atelier')) {throw 'Not the lab host'}
if ((Test-Path -LiteralPath $Target) -or [IO.Path]::GetFileName($Target) -notin @('probe.css','probe.json') -or
    [IO.Path]::GetFileName([IO.Path]::GetDirectoryName($Target)) -notlike 'profile-*') {
    throw 'Expected a new private test file'
}
Add-Type -TypeDefinition @'
using System;
using System.Text;
using System.Runtime.InteropServices;
public static class LabDialogs {
 delegate bool Proc(IntPtr h,IntPtr l);
 [DllImport("user32.dll")] static extern bool EnumWindows(Proc p,IntPtr l);
 [DllImport("user32.dll")] static extern int GetWindowThreadProcessId(IntPtr h,out int pid);
 [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern int GetClassName(IntPtr h,StringBuilder b,int n);
 [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
 [DllImport("user32.dll")] static extern bool EnumChildWindows(IntPtr h,Proc p,IntPtr l);
 [DllImport("user32.dll")] static extern int GetDlgCtrlID(IntPtr h);
 [DllImport("user32.dll",CharSet=CharSet.Unicode,EntryPoint="SendMessageW")] static extern IntPtr SetField(IntPtr h,uint m,IntPtr n,string value);
 [DllImport("user32.dll",CharSet=CharSet.Unicode,EntryPoint="SendMessageW")] static extern IntPtr ReadField(IntPtr h,uint m,IntPtr n,StringBuilder value);
 [DllImport("user32.dll")] static extern bool PostMessage(IntPtr h,uint msg,IntPtr a,IntPtr b);
 public static bool Save(int owner,string value) {
    var dialog=Find(owner);
    if(dialog==IntPtr.Zero)return false;
    IntPtr edit=IntPtr.Zero,ok=IntPtr.Zero;
    EnumChildWindows(dialog,(h,l)=>{
       int pid; GetWindowThreadProcessId(h,out pid);
       if(pid!=owner || !IsWindowVisible(h))return true;
       var cls=new StringBuilder(64);GetClassName(h,cls,64);
       if(GetDlgCtrlID(h)==1001 && cls.ToString()=="Edit")edit=h;
       if(GetDlgCtrlID(h)==1 && cls.ToString()=="Button")ok=h;
       return true;
    },IntPtr.Zero);
    if(edit==IntPtr.Zero || ok==IntPtr.Zero)return false;
    SetField(edit,12,IntPtr.Zero,value); // WM_SETTEXT
    var actual=new StringBuilder(2048);
    ReadField(edit,13,new IntPtr(actual.Capacity),actual);
    if(actual.ToString()!=value)throw new Exception("Unexpected file path in save dialog");
    return PostMessage(ok,0x00F5,IntPtr.Zero,IntPtr.Zero); // BM_CLICK
 }
 public static IntPtr Find(int owner){
   IntPtr dialog=IntPtr.Zero;
   EnumWindows((h,l)=>{
      int pid;GetWindowThreadProcessId(h,out pid);
      if(pid!=owner||!IsWindowVisible(h))return true;
      var s=new StringBuilder(128);GetClassName(h,s,128);
      if(s.ToString()=="#32770"){dialog=h;return false;}
      return true;
   },IntPtr.Zero);
   return dialog;
 }
}
'@
$until=[DateTime]::UtcNow.AddSeconds(6)
do {
    Start-Sleep -Milliseconds 270
    if ([LabDialogs]::Save($OwnerId,$Target)) {exit 0}
} while ([DateTime]::UtcNow -lt $until)
throw 'No native Save As dialog in this test process'

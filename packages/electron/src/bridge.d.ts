export type WindowMetrics={width:number;height:number;maximized:boolean;scale:number;shaped:boolean;shadow:boolean;snapped:boolean}
export type CloseAction='quit'|'tray'|'ask'
export type DesktopHost={
  role:'main'|'preview'
  settings:boolean
  commands:boolean
  tray?:'shown'|'hidden'
  closeAction?:CloseAction
  setTray?:(enabled:boolean)=>Promise<boolean>
  setCloseAction?:(next:CloseAction)=>Promise<CloseAction>
  /** Optional, process-local memory for a main window that may be recreated. */
  recovery?:{read:()=>Promise<string>;write:(value:string)=>Promise<void>}
  comparing:boolean
  edge:'native'|'16'|'18'|'20'
  style:(dark:boolean,edge:DesktopHost['edge'],language:string,tinted?:boolean)=>Promise<WindowMetrics>
  listen:(fn:(next:WindowMetrics)=>void)=>()=>void
  preview?:()=>Promise<boolean>
  saveText?:(name:string,format:string,text:string)=>Promise<'ok'|'cancel'|'error'>
}

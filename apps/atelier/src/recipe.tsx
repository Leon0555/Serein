import type { ComponentType } from 'react'
import { useSerein, type Notice } from '@serein/ui'
import { Usage } from './usage'
import BackupSettings from './recipes/backup'
import backupCode from './recipes/backup.tsx?raw'
import SyncPreferences from './recipes/sync'
import syncCode from './recipes/sync.tsx?raw'
import ExportProgress from './recipes/progress'
import progressCode from './recipes/progress.tsx?raw'
import ReadingList from './recipes/menu'
import menuCode from './recipes/menu.tsx?raw'

// Display the same source file that Vite builds for each running example.
const recipes={
  menu:{Example:ReadingList,code:menuCode,zh:'用 Enter 打开菜单，按 Esc 返回。聚焦星标后可用快捷键切换收藏。',en:'Use Enter to open and Esc to return. Focus the star for its local shortcut.'},
  progress:{Example:ExportProgress,code:progressCode,zh:'切换导出状态。遇到错误可以从原进度重试，示例不会操作本地文件。',en:'Try each state or retry from the last checkpoint. This preview never writes files.'},
  choice:{Example:SyncPreferences,code:syncCode,zh:'用多选确定范围，用单选决定时机。修改选择后可重新预览。',en:'Select folders and choose one sync policy. Preview again after changing a choice.'},
  backup:{Example:BackupSettings,code:backupCode,zh:'关闭自动备份会保留输入。试运行只预览计划，不会写入文件。',en:'Turning off backup preserves the draft. Test run only previews the schedule.'},
} satisfies Record<string,{Example:ComponentType;code:string;zh:string;en:string}>

export function isRecipe(key:string):key is keyof typeof recipes{
  return Object.hasOwn(recipes,key)
}

export function Recipe({name,notify}:{name:keyof typeof recipes;notify:Notice}){
  const {t}=useSerein()
  const {Example,code,zh,en}=recipes[name]
  return <div className="inspect-grid sr-recipe">
    <div className="stage"><Example/></div>
    <Usage code={code} tip={t(zh,en)} notify={notify}/>
  </div>
}

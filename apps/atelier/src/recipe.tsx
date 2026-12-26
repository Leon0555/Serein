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
import RecentFiles from './recipes/paging'
import pagingCode from './recipes/paging.tsx?raw'
import ImageAttachments from './recipes/attachments'
import attachmentsCode from './recipes/attachments.tsx?raw'
import ProjectTree from './recipes/tree'
import treeCode from './recipes/tree.tsx?raw'
import ReadingReminder from './recipes/schedule'
import scheduleCode from './recipes/schedule.tsx?raw'

import RecordFieldsExample from './recipes/fields'
import recordFieldsCode from './recipes/fields.tsx?raw'

import RecordsExample from './recipes/records'
import recordsCode from './recipes/records.tsx?raw'

import FiltersExample from './recipes/filters'
import filtersCode from './recipes/filters.tsx?raw'

import DecisionsExample from './recipes/decisions'
import decisionsCode from './recipes/decisions.tsx?raw'

// Display the same source file that Vite builds for each running example.
const recipes={
  decisions:{Example:DecisionsExample,code:decisionsCode,zh:"移到回收站后可连续撤销。首次清空会模拟失败，支持重试。仅使用示例文件。",en:"Undo individual moves to the trash. The first purge simulates a failure so you can retry. No real files change."},
  filters:{Example:FiltersExample,code:filtersCode,zh:"日期范围含首尾两天。输入关键词查找分类，清除条件可查看全部记录。",en:"Dates include both endpoints. Search for a category or clear the filters to show all records."},
  records:{Example:RecordsExample,code:recordsCode,zh:"右键或按 Shift+F10 查看详情。全选只作用于当前结果，修改筛选后会清空选择。",en:"Right-click a row or press Shift+F10 for details. Filtering clears the selection. Select all applies to the current results."},
  recordFields:{Example:RecordFieldsExample,code:recordFieldsCode,zh:"按 Enter 保存。首次保存模拟失败，重试可恢复，示例不会写入文件。",en:"Press Enter to save. The first attempt simulates a failure. Retry to recover. No files are written."},
  schedule:{Example:ReadingReminder,code:scheduleCode,zh:'选择或输入日期，按 24 小时制填写时间。这里只预览，不会创建提醒。',en:'Choose a date or type it in. The preview uses local 24-hour time. No reminder is scheduled.'},
  tree:{Example:ProjectTree,code:treeCode,zh:'用方向键展开、收起和移动，按 Enter 选择文件。',en:'Use Left and Right to fold folders, Up and Down to move, and Enter to select a file. Folding a folder keeps the selection.'},
  attachments:{Example:ImageAttachments,code:attachmentsCode,zh:'选择或拖入图片。只显示名称和大小，不读取或上传图片内容。',en:'Pick or drop images. This example uses only names and sizes. It never reads or uploads image contents.'},
  paging:{Example:RecentFiles,code:pagingCode,zh:'用页码或箭头翻页，末页只显示剩余文件。',en:'Pick a page or focus an arrow and press Enter. The last page shows only the remaining files.'},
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
  return <div className="inspect-grid sr-recipe" data-example={name}>
    <div className="stage"><Example/></div>
    <Usage code={code} tip={t(zh,en)} notify={notify}/>
  </div>
}

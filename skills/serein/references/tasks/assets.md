# 本地资源 · 导入、整理、恢复

新建使用 `--layout assets`。已有 React 工程先读 [素材库页面](../../../../apps/atelier/src/assets-example.tsx) 和 [附件](../../../../apps/atelier/src/recipes/attachments.tsx)，原生使用 [素材页](../../../../native/gallery/src/assets.rs)。沿用已有路由、数据和模板。目录与文件使用稳定 ID，切换目录或过滤后重新检查勾选项。

## 浏览器副本

- `FileInput` 返回用户选择的 File。用 `Array.isArray(value) ? value : value ? [value] : []` 统一单选与多选。导入前核对单项与总字节数、重名、类型和目录权限。浏览器不能凭绝对路径直接读取磁盘。
- 复用 `AssetLibrary`、`useAssetFilters`、`usePageSelection` 展示和勾选。使用稳定的文件 ID 移动，存储在 IndexedDB。把 Blob 和目录索引放在同一个读写事务，按版本拒绝旧标签页的过期写入。等事务 complete 才更新列表，abort 时保留待导入项与重试入口。不要把 File 直接 JSON 序列化。
- 预览文本只渲染字符串，图片按需创建对象 URL 并在切换或卸载后释放。先核对应用 CSP。未知格式只展示元数据。
- 一次性撤销可参考 `useAssetEditor`。跨刷新恢复需要持久化原目录、内容键和删除状态。示例 [批量迁移](restore.mjs) 只计算新列表，先检查全部对象，再统一提交。目录被删除或出现重名时要求重新选择，不能静默覆盖。

## 页内与跨页

`usePageSelection` 在页面键变化时清空勾选。只对当前页操作时沿用它，并明确写「全选本页」。跨页时单独保存稳定 ID，数量按整个选择集统计。切换目录和筛选时清空，普通翻页不清空。每次操作先从 IndexedDB 同一事务重读版本和目标记录，再用 [relocate](restore.mjs) 校验并写入。出错时保留勾选和待重试内容。

```tsx
import {useState} from 'react'
export function useCrossPageSelection() {
  const [ids, setIds] = useState(() => new Set<string>())
  function mark(pageIds: string[], checked: boolean) {
    setIds(previous => {
      const next = new Set(previous)
      for (const id of pageIds) {
        if (checked) next.add(id)
        else next.delete(id)
      }
      return next
    })
  }
  return {ids, mark, clear: () => setIds(new Set<string>())}
}
```

## 目录选择

```tsx
import {useState} from 'react'
import {Selector} from '@serein/ui'
export function Destination({folders}: {folders:{id:string; name:string}[]}) {
  const [id, setId] = useState<string | null>(null)
  return <Selector hasClear label="目标目录" options={folders.map(f => ({value:f.id,label:f.name}))}
    value={id} onChange={setId} />
}
```

按角色做交互测试时，先检查选择器在无障碍树中的名称与 `combobox` 角色。允许清空时 `hasClear` 和 `string | null` 配套。必选时使用非空字符串并提供有效初值。用两个同名、不同目录的样本验证导入、取消、跨页移动、回收站恢复、刷新后内容一致，以及一次事务失败后重试。

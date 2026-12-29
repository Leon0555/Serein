import { useState } from 'react'
import { AssetLibrary, useAssetEditor, useAssetFilters, type AssetFolder } from '@serein/layouts'
import { useSerein, type Notice } from '@serein/ui'
import data from '../../../templates/assets/library.json'

export function useItems() {
  const [current, navigate] = useState('brand')
  const filters = useAssetFilters()
  const { t } = useSerein()
  const editor = useAssetEditor(data.files.map(file => ({ ...file, name: t(file.name, file.en) })))
  const { selection } = editor
  return { current, navigate, filters, editor, selection, commands: editor.draft ? [] : [...filters.commands, ...selection.commands] }
}

type Folder = { id: string; label: string; en: string; children?: Folder[] }
export function Workspace({ records }: {
  records: ReturnType<typeof useItems>; notify?: Notice; layout?: string
}) {
  const { t } = useSerein()
  const folder = (item: Folder): AssetFolder => ({
    id: item.id, label: t(item.label, item.en), children: item.children?.map(folder),
  })
  return <AssetLibrary editor={records.editor} selection={records.selection} filters={records.filters} pageSize={3} root={folder(data.root)} current={records.current} onNavigate={records.navigate}
    files={records.editor.files}/>
}

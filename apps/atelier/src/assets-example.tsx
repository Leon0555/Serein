import { useState } from 'react'
import { AssetLibrary, useAssetFilters, type AssetFolder } from '@serein/layouts'
import { useSerein, type Notice } from '@serein/ui'
import data from '../../../templates/assets/library.json'

export function useItems() {
  const [current, navigate] = useState('brand')
  const filters = useAssetFilters()
  return { current, navigate, filters, commands: filters.commands }
}

type Folder = { id: string; label: string; en: string; children?: Folder[] }
export function Workspace({ records }: {
  records: ReturnType<typeof useItems>; notify?: Notice; layout?: string
}) {
  const { t } = useSerein()
  const folder = (item: Folder): AssetFolder => ({
    id: item.id, label: t(item.label, item.en), children: item.children?.map(folder),
  })
  return <AssetLibrary filters={records.filters} pageSize={3} root={folder(data.root)} current={records.current} onNavigate={records.navigate}
    files={data.files.map(file => ({ ...file, name: t(file.name, file.en) }))}/>
}

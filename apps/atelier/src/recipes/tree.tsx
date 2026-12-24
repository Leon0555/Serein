import { useState } from 'react'
import { FileText, Folder, Folders } from 'lucide-react'
import { SettingsCard, TreeList, useSerein, type TreeListItemData } from '@serein/ui'

export default function ProjectTree() {
  const {t,design} = useSerein()
  const [selected, select] = useState('notes')
  const groups = [
    {id:'docs', name:t('文稿','Documents'), files:[
      {id:'notes', name:t('设计笔记.md','Design notes.md')},
      {id:'check', name:t('发布清单.md','Checklist.md')},
    ]},
    {id:'refs', name:t('参考资料','References'), files:[
      {id:'type', name:t('排版手册.pdf','Typography.pdf')},
      {id:'color', name:t('配色指南.pdf','Color guide.pdf')},
    ]},
  ]
  const items: TreeListItemData[] = groups.map(group => ({
    id:group.id, label:group.name, isExpanded:group.id === 'docs',
    startContent:<Folder size={16} aria-hidden />,
    children:group.files.map(file => ({
      id:file.id, label:file.name, startContent:<FileText size={16} aria-hidden />,
      isSelected:selected === file.id, onClick:() => select(file.id),
    })),
  }))
  const group = groups.find(g => g.files.some(f => f.id === selected))
  const file = group?.files.find(f => f.id === selected)
  const density = {compact:'compact', standard:'balanced', relaxed:'spacious'} as const

  return <SettingsCard title={t('项目目录', 'Project folders')} icon={<Folders />}
    footer={<output>{group && file && group.name + ' / ' + file.name}</output>}>
    <TreeList aria-label={t('项目文件', 'Project files')}
      items={items} density={density[design.density]} />
  </SettingsCard>
}

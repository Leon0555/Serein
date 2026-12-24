import { useState } from 'react'
import { Files, Image, FileText } from 'lucide-react'
import { Badge, Pagination, Row, SettingsCard, useSerein } from '@serein/ui'

export default function RecentFiles() {
  const {t} = useSerein()
  const [page, go] = useState(1)
  const files = [
    [t('夏日色卡', 'Summer palette'), 'png', '1.2 MB'],
    [t('版式手册', 'Layout guide'), 'pdf', '840 KB'],
    [t('湖畔', 'By the lake'), 'png', '2.4 MB'],
    [t('展览海报', 'Exhibition'), 'pdf', '620 KB'],
    [t('封面', 'Cover'), 'png', '1.7 MB'],
    [t('行程单', 'Itinerary'), 'pdf', '52 KB'],
    [t('海岸线', 'Coastline'), 'png', '1.8 MB'],
    [t('书签', 'Bookmarks'), 'pdf', '216 KB'],
  ] as const
  const size = 3
  const first = (page - 1) * size
  const rows = files.slice(first, first + size)
  const title = t('最近文件', 'Recent files')

  return <SettingsCard title={title} icon={<Files />}
    action={<Badge label={t('共 ' + files.length + ' 项', files.length + ' files')} />}
    footer={<Pagination label={title} page={page} pageSize={size}
      totalItems={files.length} onChange={go} size="sm" />}>
    <ul style={{listStyle:'none', padding:0, margin:0, minHeight:'calc(3 * (var(--row) + 10px))'}}>
      {rows.map(([name,ext,bytes]) => <li key={name}>
        <Row icon={ext === 'png' ? <Image /> : <FileText />} label={name + '.' + ext}>
          <span style={{color:'var(--muted)', fontSize:'var(--caption-size)'}}>{bytes}</span>
        </Row>
      </li>)}
    </ul>
  </SettingsCard>
}

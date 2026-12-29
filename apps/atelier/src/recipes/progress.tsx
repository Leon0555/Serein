import { useRef, useState } from 'react'
import { PackageOpen } from 'lucide-react'
import { Badge, Banner, Button, ProgressBar, Segments, SettingsCard, Skeleton, Spinner, useSerein } from '@serein/ui'

export default function ExportProgress() {
  const {t} = useSerein()
  const task = useRef<HTMLElement>(null)
  const states = {
    queued:t('准备中', 'Queue'), active:t('导出中', 'Active'),
    error:t('失败', 'Error'), done:t('完成', 'Done'),
  }
  const [state, select] = useState<keyof typeof states>('active')
  const done = state === 'done', failed = state === 'error'
  const tone = failed ? 'error' : done ? 'success' : 'accent'

  return <SettingsCard focusRef={task} title={t('导出文稿', 'Export documents')} icon={<PackageOpen />}
    action={<Badge label={done ? '25 / 25' : state === 'queued' ? '0 / 25' : '16 / 25'}
      variant={tone === 'accent' ? 'neutral' : tone} />}>
    <Segments label={t('预览状态', 'Preview state')} values={states} value={state} onChange={select} />
    {state === 'queued' ? <>
      <Skeleton height={8} />
      <Spinner size="sm" label={t('正在整理文件', 'Preparing files')} />
    </> : <>
      <ProgressBar label={t('导出进度', 'Export progress')} hasValueLabel
        variant={tone} value={done ? 100 : 64} max={100} />
      {failed ? <Banner status="error" title={t('目标文件夹不可用', 'Folder unavailable')}
        endContent={<Button size="sm" label={t('重试', 'Retry')} onClick={() => {
          select('active')
          task.current?.focus()
        }} />} />
        : <output>{done ? t('已导出 25 个文件', '25 files exported') :
            t('正在导出第 17 个文件', 'Exporting file 17')}</output>}
    </>}
  </SettingsCard>
}

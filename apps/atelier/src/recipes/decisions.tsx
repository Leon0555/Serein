import { useRef, useState } from 'react'
import { FileText, Trash2 } from 'lucide-react'
import { Button, ConfirmDialog, Row, SettingsCard, Toast, useNotices, useSerein } from '@serein/ui'

export default function RecycleBin() {
  const {t} = useSerein()
  const files = [t('晚霞','Sunset'), t('潮汐','Tide'), t('青苔','Moss')]
  const [removed, move] = useState<number[]>([])
  const [trash, trashCount] = useState(0)
  const [asking, ask] = useState(false)
  const simulate = useRef(true)
  const {notify, toast, pending, dismiss, clear} = useNotices()
  function remove(id:number) {
    move(ids => [...ids,id])
    trashCount(n => n+1)
    notify(t('已移到回收站 · ','Moved to trash · ')+files[id], () => {
      move(ids => ids.filter(other => other !== id))
      trashCount(n => n-1)
    })
  }
  async function purge() {
    if (simulate.current) {
      simulate.current = false
      throw new Error('Preview')
    }
    clear()
    trashCount(0)
    notify(t('回收站已清空','Trash emptied'))
  }
  return <SettingsCard title={t('工作文件','Files')} icon={<FileText/>} footer={<>
    <span>{t('回收站 · ','Trash · ')}{trash}</span>
    <Button variant="ghost" isDisabled={!trash} label={t('清空回收站','Empty trash')} onClick={() => ask(true)} />
  </>}>
    {files.map((file,id) => removed.includes(id) ? null : <Row key={file} label={file}>
      <Button isIconOnly variant="ghost" icon={<Trash2/>}
        label={t('移到回收站 ','Move to trash ')+file} onClick={() => remove(id)} />
    </Row>)}
    {removed.length===files.length && <p>{t('暂无文件','No files')}</p>}
    {asking && <ConfirmDialog title={t('清空回收站？','Empty trash?')}
      description={trash === 1
        ? t('将永久删除「'+files[removed[removed.length-1]]+'」，无法恢复。', 'Permanently delete “'+files[removed[removed.length-1]]+'”? This cannot be undone.')
        : t('将永久删除回收站中的 '+trash+' 个文件，无法恢复。', 'These '+trash+' files will be permanently deleted. This cannot be undone.')}
      confirmLabel={t('永久删除','Delete permanently')}
      errorMessage={t('未能清空，请重试。','Could not empty the trash. Try again.')}
      onConfirm={purge} onClose={() => ask(false)} />}
    {toast && !asking && <Toast value={toast} dismiss={dismiss} pending={pending}/>}
  </SettingsCard>
}

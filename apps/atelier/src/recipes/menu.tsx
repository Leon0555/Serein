import { useState } from 'react'
import { BookOpen, Star } from 'lucide-react'
import { Button, DropdownMenu, Kbd, SettingsCard, StatusDot, Tooltip, useSerein } from '@serein/ui'

export default function ReadingList() {
  const {t} = useSerein()
  const [done, finish] = useState(false)
  const [saved, save] = useState(false)
  const status = done ? t('已完成', 'Finished') : t('阅读中', 'Reading')
  const action = saved ? t('取消收藏', 'Remove from favorites') : t('收藏', 'Add to favorites')
  const toggle = () => save(v => !v)

  return <SettingsCard title={t('阅读清单', 'Reading list')} icon={<BookOpen />}
    action={<Tooltip content={<>{action} <Kbd keys="mod+D" /></>}>
      <Button variant="ghost" label={action} isIconOnly
        icon={<Star fill={saved ? 'currentColor' : 'none'} />} onClick={toggle}
        onKeyDown={e => {
          if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd' && !e.altKey && !e.shiftKey) {
            e.preventDefault()
            if (!e.repeat && !e.nativeEvent.isComposing) toggle()
          }
        }} />
    </Tooltip>}
    footer={<>
      <output><StatusDot variant={done ? 'success' : 'accent'} label={status} /> {status}</output>
      <DropdownMenu button={{label:t('更多操作', 'Actions')}} items={[
        {label:done ? t('继续阅读', 'Resume reading') : t('标为完成', 'Mark as finished'),
          onClick:() => finish(!done)},
        {label:action, onClick:toggle},
      ]} />
    </>}>
    <strong>{t('设计中的设计', 'Designing Design')}</strong>
    <span>{t('原研哉', 'Kenya Hara')}</span>
  </SettingsCard>
}

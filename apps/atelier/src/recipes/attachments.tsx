import { useState } from 'react'
import { Images } from 'lucide-react'
import { FileInput, SettingsCard, useSerein } from '@serein/ui'

export default function ImageAttachments() {
  const {t} = useSerein()
  const [files, select] = useState<File[]>([])
  const bytes = files.reduce((sum, file) => sum + file.size, 0)
  const size = bytes < 1024 ? bytes + ' B' : bytes < 1024 * 1024
    ? Math.round(bytes / 1024) + ' KB' : (bytes / 1024 / 1024).toFixed(1) + ' MB'
  const count = t(files.length + ' 张图片', files.length === 1 ? '1 image' : files.length + ' images')

  return <SettingsCard title={t('图片附件', 'Image attachments')} icon={<Images />}
    description={t('最多 3 张，单张不超过 5 MB', 'Up to 3 images, 5 MB each')}
    footer={<output>{files.length ? count + ' · ' + size : t('尚未选择图片', 'No images selected')}</output>}>
    <FileInput label={t('选择图片', 'Choose images')} isLabelHidden mode="dropzone"
      placeholder={t('选择 PNG、JPG 或 WebP', 'Choose PNG, JPG or WebP')}
      accept=".png,.jpg,.jpeg,.webp" isMultiple maxSize={5 * 1024 * 1024} maxFiles={3}
      value={files} onChange={value => select(Array.isArray(value) ? value : value ? [value] : [])} />
  </SettingsCard>
}

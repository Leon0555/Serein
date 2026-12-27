import { useState } from 'react'
import { Button, Modal, Segments, useSerein, type Notice } from '@serein/ui'
import { CopyCode } from './exchange'
import catalog from '../../../templates/assets/components.json'
import react from '../../../templates/assets/navigation.tsx?raw'
import native from '../../../templates/assets/navigation.rs?raw'

type Renderer = 'react' | 'native'

export default function AssetGuide({close,notify}:{close:()=>void;notify:Notice}) {
  const {t}=useSerein()
  const [platform,select]=useState<Renderer>('react')
  const source=platform==='react'?react:native
  const info=catalog.scopes[platform]
  return <Modal title={t('素材库使用示例','Asset library examples')} close={close} width={700}>
    <div className="asset-guide">
      <div className="asset-guide-top">
        <Segments<Renderer> label={t('界面框架','UI framework')} values={{react:'React',native:t('Rust 原生','Rust native')}}
          value={platform} onChange={select}/>
        <code>{platform==='react' ? '@serein/ui · @serein/layouts' : info.package}</code>
      </div>
      <div className="asset-symbols">
        {catalog.items.map(item=><div key={item.id} title={t(item[platform].usage,item.en)}>
          <span>{t(item.title,item.en)}</span><code>{item[platform].symbol}</code>
        </div>)}
      </div>
      <p>{platform==='react'?t('在项目的 SereinProvider 内渲染 <Browse />。','Render <Browse /> inside your SereinProvider.'):
        t('可在新的原生工程中用作 src/main.rs。','Use as src/main.rs in a new native application.')}</p>
      <pre key={platform} className="code" tabIndex={0}>{source}</pre>
    </div>
    <div className="actions">
      <Button label={t('关闭','Close')} onClick={close}/>
      <CopyCode notify={notify} value={source}/>
    </div>
  </Modal>
}

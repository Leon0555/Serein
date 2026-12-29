import { useEffect, useState } from 'react'
import { Modal, Segments, useSerein } from '@serein/ui'
import { CopyCode } from './exchange'
import catalog from '../../../templates/assets/components.json'
import react from '../../../templates/assets/navigation.tsx?raw'
import native from '../../../templates/assets/navigation.rs?raw'

type Renderer = 'react' | 'native'

function ExampleCopy({source,pkg}:{source:string;pkg:string}) {
  const [feedback,show]=useState<{text:string} | null>(null)
  useEffect(()=>{
    if (!feedback) return
    const timer=window.setTimeout(()=>show(null),3000)
    return ()=>window.clearTimeout(timer)
  },[feedback])
  return <>
    <div className="asset-copy-note">
      {!feedback&&<code>{pkg}</code>}
      <span role="status">{feedback?.text}</span>
    </div>
    <CopyCode notify={text=>show({text})} value={source}/>
  </>
}

export default function AssetGuide({close}:{close:()=>void}) {
  const {t}=useSerein()
  const [platform,select]=useState<Renderer>('react')
  const source=platform==='react'?react:native
  const info=catalog.scopes[platform]
  const symbols=catalog.items.filter(item=>{
    const api=item[platform]
    return !('example' in api) || api.example===info.example
  })
  return <Modal title={t('素材库使用示例','Asset library examples')} close={close} width={700}>
    <div className="asset-guide">
      <div className="asset-guide-top">
        <Segments<Renderer> label={t('界面框架','UI framework')} values={{react:'React',native:t('Rust 原生','Rust native')}}
          value={platform} onChange={select}/>
        <ExampleCopy key={platform} source={source} pkg={platform==='react' ? '@serein/ui · @serein/layouts' : info.package}/>
      </div>
      <div className="asset-symbols">
        {symbols.map(item=><div key={item.id} title={t(item[platform].usage,item.en)}>
          <span>{t(item.title,item.en)}</span><code>{item[platform].symbol}</code>
        </div>)}
      </div>
      <p>{platform==='react'?t('在项目的 SereinProvider 内渲染 <Browse />。','Render <Browse /> inside your SereinProvider.'):
        t('可在新的原生工程中用作 src/main.rs。','Use as src/main.rs in a new native application.')}</p>
      <pre key={platform} className="code" tabIndex={0}>{source}</pre>
    </div>
  </Modal>
}

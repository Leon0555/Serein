import { Code2 } from 'lucide-react'
import { useSerein, type Notice } from '@serein/ui'
import { CopyCode } from './exchange'

export function Usage({code,tip,notify}:{code:string;tip:string;notify:Notice}){
  const {t}=useSerein()
  const heading=t('调用代码','Usage')
  return <section className="surface usage" aria-label={heading}>
    <div className="usage-label"><h2><Code2/>{heading}</h2><CopyCode value={code} notify={notify}/></div>
    <p className="subtle">{tip}</p>
    <pre className="code" tabIndex={0} aria-label={t('代码预览','Code preview')}><code>{code}</code></pre>
  </section>
}

// All user input is emitted as a string literal inside a JSX expression.
export const q=(value:unknown)=>JSON.stringify(value)
export const sample=(imports:string,body:string)=>imports+'\n\nexport default function Example() {\n'+body+'\n}\n'
export const useStateImport="import { useState } from 'react'\n"
export const uiImport=(names:string)=>"import { "+names+" } from '@serein/ui'"
export const iconImport=(name:string)=>"import { "+name+" } from 'lucide-react'\n"

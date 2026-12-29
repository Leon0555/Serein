import { existsSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { inspectNative } from './native.mjs'
import { readProject } from './version.mjs'

const targets=['desktop','react','tauri','native']
function source(release, { project, target }) {
  if (target && !targets.includes(target))
    throw Error('Expected --target desktop, react, tauri (React + Rust) or native (Rust GUI).')
  if (!project) {
    if (!target) throw Error('Specify --project or --target desktop, react, tauri (React + Rust) or native (Rust GUI).')
    return { source:'kit', target, version:target==='native'?release.nativeVersion:release.version }
  }
  const dir=resolve(project)
  let pin
  try {
    if (existsSync(join(dir,'serein.lock'))) {
      pin=inspectNative(dir)
    } else {
      pin=readProject(dir).pkg.serein
    }
  } catch {
    return {source:'unverified',target:target??null,version:null,
      note:'无法确认工程版本。请用 inspect <project> 核对，指定 --target 只能查看示例。'}
  }
  if (target && target!==pin.target) throw Error('Project target is '+pin.target+'. Check --target.')
  return {source:'project',target:pin.target,version:pin.version}
}

// No implied compatibility ranges. A component and a recipe can have different requirements.
export function components(release, query, options) {
  const result=source(release,options)
  const files=release.library()
  const catalog=JSON.parse(files.get('components.json'))
  const word=query?.trim().toLowerCase()
  const scope=result.target==='native'?'native':'react'
  const info=catalog.scopes[scope]
  const version=scope==='native'?release.nativeVersion:release.version
  const exampleStatus=result.version===version?'available':[info.baseline,'2.1.0'].includes(result.version)?'upgrade-required':'unverified'
  if (result.source==='project' && exampleStatus==='unverified')
    result.note='当前版本超出索引的核验范围。请先用 inspect <project> 核对。'
  const items=[]
  for (const item of catalog.items) {
    if (!result.target) break
    const {symbol,baseline,usage,package:pkg=info.package,example=info.example}=item[scope]
    const keys=[item.id,item.title,item.en,symbol,...item.aliases]
    if (word && !keys.some(k=>k.toLowerCase()===word)) continue
    if (!files.has(example)) throw Error('Missing example: '+example)
    const verified=[...(baseline?[info.baseline]:[]),...(item.previous?['2.1.0']:[]),version]
    const componentStatus=verified.includes(result.version)?'available':exampleStatus
    const module=scope==='native'?'serein_native::ui::'+symbol:pkg
    items.push({id:item.id,title:item.title,en:item.en,aliases:item.aliases,targets:info.targets,
      package:pkg,module,symbol,host:info.host,verified,componentStatus,usage,
      keyboard:item.keyboard,state:item.state,behavior:item.behavior,
      example:'assets/library/'+example,exampleVersion:version,exampleStatus})
  }
  if (items.some(i=>['selection','toolbar','context'].includes(i.id)&&i.componentStatus==='upgrade-required'))
    result.note='优先查询「数据表格」并复用已有勾选和行操作。确需新版工具栏时再确认升级，保留业务文件与宿主。'
  if (!items.length && result.target) result.note=[result.note,'本期索引未收录这个名称，框架仍可能提供相关能力。'].filter(Boolean).join(' ')
  return {...result,items}
}
export function describe({target,version,source,note,items}) {
  const status={available:'可用','upgrade-required':'需升级',unverified:'待核对'}
  const origin=source==='kit'?'当前套件':source==='project'?'项目锁定':'项目待核对'
  const lines=[[origin,target,version].filter(Boolean).join(' · ')]
  if (note) lines.push(note)
  for(const i of items) {
    lines.push('',i.title+' · '+i.symbol+' · '+i.module,
      '组件'+status[i.componentStatus]+'（核验版本 '+i.verified.join('、')+'）',i.host,i.usage,i.state,i.keyboard,i.behavior,
      '示例'+status[i.exampleStatus]+' · '+i.exampleVersion+' · '+i.example)
  }
  return lines.join('\n')
}

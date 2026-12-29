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
  return {source:'project',target:pin.target,version:pin.version,...(pin.charts?{charts:true}:{})}
}

// No implied compatibility ranges. A component and a recipe can have different requirements.
export function components(release, query, options) {
  const result=source(release,options)
  const files=release.library()
  const catalog=JSON.parse(files.get('components.json'))
  const word=query?.trim().toLowerCase()
  const matches=key=>key.toLowerCase()===word
  const guide=result.target && word && catalog.guides.find(g=>g.terms.some(matches))
  const scope=result.target==='native'?'native':'react'
  const info=catalog.scopes[scope]
  const version=scope==='native'?release.nativeVersion:release.version
  const knownPin=result.version===info.baseline || catalog.items.some(item=>item.priorVersions.includes(result.version))
  const exampleStatus=result.version===version?'available':knownPin?'upgrade-required':'unverified'
  if (result.source==='project' && exampleStatus==='unverified')
    result.note='当前版本超出索引的核验范围。请先用 inspect <project> 核对。'
  const items=[]
  const candidates=guide ? guide.ids.map(id=>catalog.items.find(item=>item.id===id)) : catalog.items
  for (const item of candidates) {
    if (!result.target) break
    const {symbol,baseline,usage,package:pkg=info.package,example=info.example}=item[scope]
    const keys=[item.id,item.title,item.en,symbol,...item.aliases]
    if (!guide && word && !keys.some(matches)) continue
    if (!files.has(example)) throw Error('Missing example: '+example)
    const verified=[...new Set([...(baseline?[info.baseline]:[]),...item.priorVersions,version])]
    const optional=item.optional==='charts'&&result.source==='project'&&!result.charts
    const componentStatus=optional?'optional':verified.includes(result.version)?'available':exampleStatus
    const module=scope==='native'?(item.optional==='charts'?'serein_charts::':'serein_native::ui::')+symbol:pkg
    items.push({id:item.id,title:item.title,en:item.en,aliases:item.aliases,targets:info.targets,
      ...(item.optional?{optional:item.optional}:{}),package:pkg,module,symbol,host:info.host,verified,componentStatus,usage,
      keyboard:item.keyboard,state:item.state,behavior:item.behavior,
      example:'assets/library/'+example,exampleVersion:version,exampleStatus:optional?'optional':exampleStatus})
  }
  if (items.some(i=>['selection','toolbar','context'].includes(i.id)&&i.componentStatus==='upgrade-required'))
    result.note='优先查询「数据表格」并复用已有勾选和行操作。确需新版工具栏时再确认升级，保留业务文件与宿主。'
  if (items.some(i=>i.componentStatus==='optional')&&word&&!guide)
    result.note='当前工程未引入图表。可用 --layout monitoring 新建独立样例，不要覆盖原工程。'
  const match=!result.target?'unverified':!word?'all':guide?(items.length?'related':'guide'):items.length?'exact':'none'
  const hint=guide ? guide[scope]??guide.note : match==='none' ? '本期索引未收录这个名称，框架仍可能提供相关能力。' : null
  if (hint) result.note=[result.note,hint].filter(Boolean).join(' ')
  return {...result,match,items}
}
export function describe({target,version,source,note,match,items}) {
  const status={optional:'可选，当前未安装',available:'可用','upgrade-required':'需升级',unverified:'待核对'}
  const origin=source==='kit'?'当前套件':source==='project'?'项目锁定':'项目待核对'
  const lines=[[origin,target,version].filter(Boolean).join(' · ')]
  if (note) lines.push(note)
  if (match==='related') lines.push('相关组件供参考，请按用途选择。')
  for(const i of items) {
    lines.push('',i.title+' · '+i.symbol+' · '+i.module,
      '组件'+status[i.componentStatus]+'（核验版本 '+i.verified.join('、')+'）',i.host,i.usage,i.state,i.keyboard,i.behavior,
      '示例'+status[i.exampleStatus]+' · '+i.exampleVersion+' · '+i.example)
  }
  return lines.join('\n')
}

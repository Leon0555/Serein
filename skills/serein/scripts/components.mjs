import {taskPlan,resolveAvailability} from './tasks.mjs'
import {lookup,moduleFor,primaryExample} from './public-api.mjs'
import { existsSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { newer } from './versions.mjs'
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
  const scope=result.target==='native'?'native':'react'
  const info=catalog.scopes[scope]
  const word=query?.trim()
  const registry=JSON.parse(files.get('symbols.json'))
  const choice=result.target?lookup(catalog,registry,JSON.parse(files.get('screens.json')),scope,result.target,word)
    :{match:'unverified',items:[]}
  const plan=result.target?taskPlan(word,result.target,choice):undefined
  if(plan){
    const ids=new Set(plan.steps.flatMap(s=>s.ids))
    // An exact screen or API is handled by lookup. For a sentence, return
    // only catalog items required for the task rather than unrelated term hits.
    choice.items=[...ids].map(id=>catalog.items.find(i=>i.id===id))
    choice.match=ids.size?'related':'guide'
    plan.mode=options.project?'integrate':'create'
    const start=options.project?'保留原工程、宿主与版本，按需接入。':
      plan.layout?'新工程可选 --layout '+plan.layout+'。':'新工程使用原生默认布局，省略 --layout。'
    choice.note=start+'见 '+plan.guide+'。'
  }
  const version=scope==='native'?release.nativeVersion:release.version
  const knownPin=result.version===info.baseline || catalog.items.some(item=>item.priorVersions.includes(result.version))
  const fallback=knownPin?'upgrade-required':'unverified'
  if (result.source==='project' && result.version!==version && !knownPin)
    result.note='当前版本超出索引的核验范围。请先用 inspect <project> 核对。'
  const items=[]
  for (const item of choice.items) {
    const {symbol,baseline,usage,package:pkg=info.package,example=info.example}=item[scope]
    if (!files.has(example)) throw Error('Missing example: '+example)
    const verified=[...new Set([...(baseline?[info.baseline]:[]),...item.priorVersions,version])]
    const optional=item.optional==='charts'&&result.source==='project'&&!result.charts
    const componentStatus=optional?'optional':verified.includes(result.version)?'available':
      item.olderStatus??fallback
    const exampleVerified=Object.entries(info.exampleVersions).filter(([,names])=>names.includes(example)).map(([v])=>v)
    exampleVerified.push(version)
    const exampleStatus=optional?'optional':exampleVerified.includes(result.version)?'available':componentStatus==='unverified'?'unverified':fallback
    const module=moduleFor(item[scope],scope,item,info)
    items.push({id:item.id,title:item.title,en:item.en,aliases:item.aliases,targets:info.targets,
      ...(item.optional?{optional:item.optional}:{}),package:pkg,module,symbol,host:info.host,verified,componentStatus,usage,
      keyboard:item.keyboard,state:item.state,behavior:item.behavior,
      example:'assets/library/'+example,exampleVersion:version,exampleVerified,exampleStatus})
  }
  if (items.some(i=>['selection','toolbar','context'].includes(i.id)&&i.componentStatus==='upgrade-required'))
    result.note='优先查询「数据表格」并复用已有勾选和行操作。确需新版工具栏时再确认升级，保留业务文件与宿主。'
  if(plan)resolveAvailability(plan,items)
  const {match,api}=choice
  const optional=items.some(i=>i.componentStatus==='optional')||(api?.module.includes('charts')&&result.source==='project'&&!result.charts)
  const task=!plan&&match==='related'?primaryExample(items):undefined
  const hints=[result.note,task?.note??choice.note]
  if(options.brief && items.length===1 && match==='exact') hints.push(items[0].usage)
  if(result.source==='project' && word && result.version && result.version!==version){
    if(items.some(i=>i.componentStatus==='available'&&i.exampleStatus!=='available'))
      hints.push('保留当前版本，先按 usage 使用已核验接口。整段示例另有版本要求。')
    if(items.some(i=>i.componentStatus==='unverified'))
      hints.push('保留宿主与锁定版本。请先 inspect 并核对该版本的公开接口，不要直接升级。')
    if(items.some(i=>i.exampleStatus==='available'))
      hints.push('可在现有工程中使用标记为可用的示例，保留当前宿主和版本。')
  }
  if(optional&&word) hints.push('当前工程未引入图表。可用 --layout monitoring 新建独立样例，不要覆盖原工程。')
  if(match==='none')hints.push('未收录这个名称。先核对目标宿主和导出名，再查 references/browse.md。')
  if(api) {
    const exact=items.find(i=>i.symbol===api.symbol||(api.kind==='method'&&api.symbol.startsWith(i.symbol+'::')))
    // A known release may predate a particular export. Never infer support for an unknown pin.
    const since=registry.introduced[api.path]
    if(since)api.since=since
    const checked=result.version===version || registry.verified.includes(result.version)
    api.status=optional?'optional':exact?.componentStatus??(!checked?'unverified':
      since&&newer(since,result.version)?'upgrade-required':'available')
    if(api.status==='upgrade-required' && since) {
      // The generic guide can describe APIs unavailable in this specific project.
      hints[1]=undefined
      hints.push(api.path+' 从 '+since+' 起可用。'+(api.symbol==='segment_row'?
        '当前项目可先用 segments，将标题置于整组选项上方，保留原版本。':
        '可沿用现有列表，仅在需要完整日志能力时再确认升级。'))
    }
  }
  result.note=hints.filter(Boolean).join(' ')||undefined
  const output={...result,...(plan?{plan}:{}),match,api,screen:choice.screen,...(task?{starter:task.starter}:{}),items}
  if(options.brief){
    output.items=items.map(({id,title,module,symbol,componentStatus,example,exampleStatus})=>
      ({id,title,module,symbol,componentStatus,example,exampleStatus}))
  }
  return output
}
export function describe({plan,target,version,source,note,match,api,screen,items}) {
  const status={optional:'可选，当前未安装',available:'可用','upgrade-required':'需升级',unverified:'待核对'}
  const origin=source==='kit'?'当前套件':source==='project'?'项目锁定':'项目待核对'
  const lines=[[origin,target,version].filter(Boolean).join(' · ')]
  if(screen)lines.push(({library:'Atelier · 组件库',layout:'Atelier · 布局示例',native:'Serein Native'})[screen.id.split('.')[0]]+' → '+screen.labels.join(' / '))
  if (api && match!=='exact') lines.push(api.path+' · '+api.kind+' · '+status[api.status])
  if (note) lines.push(note)
  if(plan) for(const step of plan.steps){
    const label={direct:'直接支持',compose:'组合支持',custom:'宿主或业务实现',unsupported:'平台不支持',unverified:'待核实'}
    lines.push(step.title+' · '+label[step.support]+(step.status&&step.status!=='available'?'（'+status[step.status]+'）':'')+'  '+step.action)
  }
  if (!plan && match==='related') lines.push('相关组件供参考，请按用途选择。')
  for(const i of items) {
    if(!i.usage) {
      lines.push(i.title+' · '+i.symbol+' · '+i.module+' · 组件'+status[i.componentStatus]+
        ' · 示例'+status[i.exampleStatus]+' · '+i.example)
      continue
    }
    lines.push('',i.title+' · '+i.symbol+' · '+i.module,
      '组件'+status[i.componentStatus]+'（核验版本 '+i.verified.join('、')+'）',i.host,i.usage,i.state,i.keyboard,i.behavior,
      '示例'+status[i.exampleStatus]+' · '+i.exampleVersion+' · '+i.example)
  }
  return lines.join('\n')
}

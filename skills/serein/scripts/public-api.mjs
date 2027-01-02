// Only nominate a complete task when the host confirmed the recipe works.
// An inline retry in the settings example also covers the general retry intent.
export function primaryExample(items) {
  if(items.length<2 || items.some(i=>i.exampleStatus!=='available'))return
  const has=id=>items.some(i=>i.id===id)
  if((has('settings')||has('autosave')) &&
    items.every(i=>['settings','switch','autosave','retry'].includes(i.id))){
    const item=items.find(i=>i.id!=='retry')
    return {starter:item.example,note:'先看 '+item.example+'，包含开关、自动保存和失败重试。示例只写入内存，接入时沿用项目的存储方式。'}
  }
  if(has('activity-log')&&items.every(i=>['activity-log','split','tabs','state','undo'].includes(i.id))){
    const {example}=items.find(i=>i.id==='activity-log')
    return {starter:example,note:'先看 '+example+'，包含可调分栏、记录草稿、移除撤销与日志跟随。'}
  }
  if((has('split')||has('edit-dialog')) && new Set(items.map(i=>i.example)).size===1){
    return {starter:items[0].example,note:'先看 '+items[0].example+'。列表、详情和编辑共用同一组文稿，取消后保留原记录。'}
  }
}

// Keep case and qualification until the export has been resolved. Button/button are different in Rust.
export function moduleFor(impl,scope,item,info){
  if(scope==='react')return impl.package??info.package
  return impl.module??(item.optional==='charts'?'serein_charts::':'serein_native::ui::')+impl.symbol
}

export function publicApi(registry,word,scope,target){
  if(!word)return []
  const matches=[]
  const native=scope==='native'
  const sep=native?'::':'.'
  for(const [pkg,kinds] of Object.entries(registry.packages)){
    if(native===pkg.startsWith('@'))continue
    if((pkg.startsWith('@serein/electron')&&target!=='desktop')||
       (pkg==='@serein/tauri'&&target!=='tauri')||
       (pkg==='@serein/ui/desktop'&&target==='react'))continue
    const name=word.startsWith(pkg+sep)?word.slice(pkg.length+sep.length):word
    for(const [kind,names] of Object.entries(kinds)){
      if(names.includes(name))matches.push({symbol:name,kind,module:pkg,path:pkg+sep+name})
    }
  }
  return matches
}

function surface(screens,scope,word){
  for(const group of scope==='native'?['native']:['library','layout']){
    for(const [key,page] of Object.entries(screens[group])){
      if(page.labels.some(s=>s.toLowerCase()===word))return {id:group+'.'+key,...page}
    }
  }
}

export function lookup(catalog,registry,screens,scope,target,query){
  const screen=query&&surface(screens,scope,query.trim().toLowerCase())
  const answer=resolve(catalog,registry,scope,target,query,screen)
  if(screen){
    answer.screen={id:screen.id,labels:screen.labels}
    answer.note??=screen.note
  }
  return answer
}

function resolve(catalog,registry,scope,target,query,screen){
  const raw=query?.trim()
  const word=raw?.toLowerCase()
  const items=catalog.items
  if(!word)return {match:'all',items}
  // IDs are portable across hosts; short API names may collide with them.
  if(raw.startsWith('id:') || (scope==='native' && raw==='number')){
    const id=raw.replace(/^id:/,'')
    const item=items.find(i=>i.id===id)
    if(!item)return {match:'none',items:[]}
    const impl=item[scope]
    const module=moduleFor(impl,scope,item,catalog.scopes[scope])
    const [api]=publicApi(registry,scope==='native'?module:module+'.'+impl.symbol,scope,target)
    return {match:'exact',items:[item],api}
  }
  const exact=key=>key.toLowerCase()===word
  const related=(ids,note,api)=>({
    match:ids.length?'related':'guide',note,api,items:ids.map(id=>items.find(i=>i.id===id))
  })
  const named=Object.entries(registry.aliases[scope]).find(([,terms])=>terms.some(exact))
  let matches=publicApi(registry,raw,scope,target)
  if(!matches.length && named)matches=publicApi(registry,named[0],scope,target)
  if(matches.length>1)return related([],'请用完整路径区分 '+matches.map(i=>i.path).join('、')+'。')
  if(matches.length){
    const [api]=matches
    const direct=items.filter(i=>i[scope].symbol===api.symbol&&moduleFor(i[scope],scope,i,catalog.scopes[scope])===
      (scope==='native'?api.path:api.module))
    if(direct.length)return {match:'exact',items:direct,api}
    const group=registry.related[scope].find(g=>g.names.includes(api.symbol))
    if(group)return related(group.ids,group.note,api)
    const reference=scope==='native'?'native':api.module.startsWith('@serein/tauri')?'tauri':'ui'
    const owner=api.kind==='type'?api.symbol.replace(/(Props|EntryError|Variant)$/,''):''
    const ids=items.filter(i=>i[scope].symbol===owner).map(i=>i.id)
    return related(ids,(api.kind==='type'?'类型声明。':'配套接口。')+'请查 references/'+reference+'.md 和当前项目的公开签名。',api)
  }
  if(scope==='native'&&word==='骨架屏')return related(['progress'],'原生暂无独立骨架屏。可用 spinner 或 progress 展示等待状态。')
  if(raw.includes('::')||raw.startsWith('@'))return {match:'none',items:[]}
  const direct=items.filter(i=>[i.id,i.title,i.en,i[scope].symbol,...i.aliases].some(exact))
  if(direct.length){
    const symbol=direct[0][scope].symbol
    const code=publicApi(registry,symbol,scope,target)
    return {match:'exact',items:direct,api:code.length===1?code[0]:undefined}
  }
  if(screen)return related(screen.ids,screen.note)
  const guide=catalog.guides.find(g=>g.terms.some(exact))
  if(guide)return {...related(guide.ids,guide[scope]??guide.note),curated:true}
  // Match explicit compound tasks without treating every mention of a log as an instruction.
  if(/(?:可折叠|可调宽|可拖动|可收起)分栏.*(?:页面|列表|工作区)/u.test(word))
    return related(['split','activity-log'],'记录检查示例演示列表折叠、调宽和恢复。')
  if(/日志.*(?:回到最新|暂停跟随|复制全部)|(?:回到最新|暂停跟随|复制全部).*日志/u.test(word))
    return related(word.includes('分栏')?['split','activity-log']:['activity-log'],'参见记录检查示例的操作日志。')
  const ids=items.filter(i=>i.terms?.some(t=>word.includes(t))).map(i=>i.id)
  if(ids.length>1)return related(ids.sort((a,b)=>Number(a==='retry')-Number(b==='retry')).slice(0,5),
    '按任务组合已有能力。先检查组件和示例版本，保留宿主的写入与权限逻辑。')
  // Strip a request prefix only if the remaining phrase is itself a known
  // task. A substring such as "开关" in "开关灯游戏" is not a component match.
  const requested=raw.match(/^(?:(?:请|帮我|请帮我)?(?:(?:为|给|在).{1,22}?)?(?:添加|增加|加入|新增|加上|加|插入|需要|实现)(?:一个|一个带|一张|一组|一个新的)?\s*|(?:please )?(?:add|create|use) (?:a |an )?)(.+)$/iu)?.[1]
  if(requested && requested.length<raw.length){
    const term=requested.trim().toLowerCase()
    const candidates=items.filter(i=>[i.id,i.title,i.en,...i.aliases].some(n=>n.toLowerCase()===term))
    if(candidates.length)return related(candidates.map(i=>i.id),'按用途匹配。请核对适用版本以及示例中的宿主接口。')
  }
  return {match:'none',items:[]}
}

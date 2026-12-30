// Build-time check only. The portable command has no TypeScript or Cargo dependency.
import assert from 'node:assert/strict'
import {existsSync, readFileSync, readdirSync} from 'node:fs'
import {createRequire} from 'node:module'
import {join,resolve} from 'node:path'

const root=resolve(import.meta.dirname,'..')
const read=file=>readFileSync(join(root,file),'utf8')
const ts=createRequire(join(root,'apps/atelier/package.json'))('typescript')

function scriptExports(emit){
  const entries=[]
  for(const name of readdirSync(join(root,'packages'))){
    const dir=join('packages',name)
    const manifest=join(dir,'package.json')
    if(!existsSync(join(root,manifest)))continue
    const pkg=JSON.parse(read(manifest))
    for(const [key,file] of Object.entries(pkg.exports)){
      if(!/\.[cm]?[tj]sx?$/.test(file))continue
      entries.push({module:pkg.name+(key==='.'?'':key.slice(1)),path:resolve(root,dir,file)})
    }
  }
  const program=ts.createProgram(entries.map(e=>e.path),{
    target:ts.ScriptTarget.ESNext,module:ts.ModuleKind.ESNext,moduleResolution:ts.ModuleResolutionKind.Bundler,
    jsx:ts.JsxEmit.ReactJSX,allowJs:true,skipLibCheck:true,types:[],resolveJsonModule:true,noEmit:true
  })
  const checker=program.getTypeChecker()
  for(const entry of entries){
    const source=program.getSourceFile(entry.path)
    const module=checker.getSymbolAtLocation(source)
    for(const sym of checker.getExportsOfModule(module)){
      const decl=sym.declarations?.[0]
      const inner=sym.flags&ts.SymbolFlags.Alias?checker.getAliasedSymbol(sym):sym
      assert.notEqual(inner.name,'unknown','Unresolved export '+entry.module+'.'+sym.name)
      const type=decl?.isTypeOnly||decl?.parent?.parent?.isTypeOnly||!(inner.flags&ts.SymbolFlags.Value)
      emit(entry.module,type?'type':'value',sym.name)
    }
  }
}

// Serein reexports named items from one adjacent module at a time. If that
// convention changes, fail the build rather than silently dropping a reexport.
function rustExports(emit){
  const entries={
    serein_native:'native/serein-native/src/lib.rs',
    'serein_native::ui':'native/serein-native/src/ui.rs',
    'serein_native::ui::motion':'native/serein-native/src/ui/motion.rs',
    serein_charts:'native/serein-charts/src/lib.rs'
  }
  const declared=body=>new Map([...body.matchAll(/^pub (?:async )?(fn|struct|enum|type|const|trait|mod|static|union)\s+(\w+)/gm)]
    .map(([,kind,name])=>[name,kind]))
  for(const [module,file] of Object.entries(entries)){
    const source=read(file)
    for(const [name,kind] of declared(source))emit(module,kind,name)
    for(const [,list] of source.matchAll(/^pub use ([^;]+);/gm)){
      if(list.startsWith('eframe::'))continue
      const spec=list.match(/^(\w+)::(?:\{([\w,\s]+)\}|(\w+))$/)
      assert.ok(spec,'Review Rust reexport '+list)
      const path=file.replace(/(?:\/lib)?\.rs$/,'')+'/'+spec[1]+'.rs'
      const items=declared(read(path))
      for(const name of (spec[2]??spec[3]).split(',').map(v=>v.trim()).filter(Boolean)){
        assert.ok(items.has(name),'Unresolved Rust export '+name+' in '+path)
        emit(module,items.get(name),name)
      }
    }
  }
}

export function checkExports(registry,catalog,screens){
  const names=new Set()
  const emit=(pkg,kind,name)=>names.add([pkg,kind,name].join(' '))
  scriptExports(emit)
  rustExports(emit)
  const ids=new Set(catalog.items.map(i=>i.id))
  const documented=[]
  for(const [pkg,kinds] of Object.entries(registry.packages)){
    for(const [kind,entries] of Object.entries(kinds)){
      for(const name of entries){
        if(kind==='method'){
          const [owner,method]=name.split('::')
          const file={Field:'forms',Split:'split',ActivityLog:'activity'}[owner]
          const code=read('native/serein-native/src/ui/'+file+'.rs')
          assert.ok(kinds.struct.includes(owner)&&code.includes('pub fn '+method+'('),'Missing method '+name)
        }else documented.push([pkg,kind,name].join(' '))
      }
    }
  }
  const missing=[...names].filter(k=>!documented.includes(k))
  const removed=documented.filter(k=>!names.has(k))
  assert.equal(new Set(documented).size,documented.length,'Duplicate public name')
  assert.ok(!missing.length&&!removed.length,'Review templates/assets/symbols.json\nNew: '+missing.join(', ')+'\nRemoved: '+removed.join(', '))
  for(const scope of ['native','react']){
    const symbols=new Set(Object.entries(registry.packages)
      .filter(([p])=>p.startsWith('@')===(scope==='react')).flatMap(([,kinds])=>Object.values(kinds).flat()))
    const owned=new Set()
    for(const relation of registry.related[scope]){
      for(const name of relation.names){
        assert.ok(symbols.has(name)&&!owned.has(name),'Missing or duplicate reference '+name)
        owned.add(name)
      }
      for(const id of relation.ids)assert.ok(ids.has(id),'Missing related task '+id)
    }
    const words=new Set()
    for(const [name,aliases] of Object.entries(registry.aliases[scope])){
      assert.ok(symbols.has(name),'Unknown alias target '+name)
      for(const alias of aliases){
        assert.ok(!words.has(alias),'Duplicate alias '+alias)
        words.add(alias)
      }
    }
  }
  const labels=new Set()
  for(const [group,entries] of Object.entries(screens)){
    for(const [key,page] of Object.entries(entries)){
      assert.match(key,/^[A-Za-z]\w*$/)
      assert.ok(page.note && page.labels.length===(group==='native'?1:2))
      for(const label of page.labels){
        const word=(group==='native'?'native:':'react:')+label.toLowerCase()
        assert.ok(label.trim()&&!labels.has(word),'Duplicate or empty page label '+label)
        labels.add(word)
      }
      for(const id of page.ids)assert.ok(ids.has(id),'Unknown screen destination '+key+' '+id)
    }
  }
}

import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, writeFileSync, readdirSync, mkdirSync, existsSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { spawnSync } from 'node:child_process'
import { join, resolve } from 'node:path'

const root=resolve(import.meta.dirname,'../..')
const scratch=mkdtempSync(join(tmpdir(),'Serein recovery '))
test.after(()=>rmSync(scratch,{recursive:true,force:true}))
const cli=join(root,JSON.parse(readFileSync(join(root,'.cache/serein-kit.json'))).folder,'scripts/serein.mjs')
const old=join(root,JSON.parse(readFileSync(join(root,'.cache/serein-test-kit.json'))).folder,'scripts/serein.mjs')
function run(tool,args,code=0,hook=''){
  const loader=hook?['--import','data:text/javascript,'+encodeURIComponent(`
    import fs from 'node:fs'
    import {basename} from 'node:path'
    import {syncBuiltinESMExports} from 'node:module'
    import {spawnSync} from 'node:child_process'
    const rename=fs.renameSync, write=fs.writeFileSync
    ${hook}
    syncBuiltinESMExports()
  `)]:[]
  const r=spawnSync(process.execPath,[...loader,tool,...args],{cwd:scratch,windowsHide:true,encoding:'utf8',timeout:30000})
  assert.equal(r.status,code,r.error?.message||r.stderr||r.stdout)
  return r.stdout||r.stderr
}
const fault=file=>`fs.renameSync=(a,b)=>{if(basename(b)===${JSON.stringify(file)})process.exit(73);return rename(a,b)}`
const read=(dir,name)=>readFileSync(join(dir,name),'utf8')
const preview=dir=>JSON.parse(run(cli,['recover',dir,'--dry-run','--json']))
const recover=dir=>JSON.parse(run(cli,['recover',dir,'--json']))
const inspect=dir=>JSON.parse(run(cli,['inspect',dir]))
function project(id){
  const dir=join(scratch,id)
  run(old,['create',dir,'--target','react'])
  return dir
}

test('killed upgrade and killed recovery are resumable, with no mutation on preview',()=>{
  const dir=project('restart')
  const snapshot=['package.json','pnpm-workspace.yaml','pnpm-lock.yaml'].map(k=>read(dir,k))
  run(cli,['upgrade',dir],73,fault('pnpm-lock.yaml'))
  assert.notEqual(read(dir,'package.json'),snapshot[0])
  assert.equal(JSON.parse(run(cli,['inspect',dir],1)).status,'recoverable')
  assert.equal(preview(dir).status,'recoverable')
  assert.notEqual(read(dir,'package.json'),snapshot[0])
  run(cli,['recover',dir],73,fault('package.json'))
  assert.equal(recover(dir).status,'recovered')
  assert.deepEqual(['package.json','pnpm-workspace.yaml','pnpm-lock.yaml'].map(k=>read(dir,k)),snapshot)
  assert.equal(inspect(dir).version,'1.0.0')
  assert.equal(preview(dir).status,'clean')
  run(cli,['upgrade',dir])
  const current=inspect(dir).version
  run(cli,['rollback',dir],73,fault('pnpm-lock.yaml'))
  recover(dir)
  assert.equal(inspect(dir).version,current)
  run(cli,['rollback',dir])
  assert.equal(inspect(dir).version,'1.0.0')
})

test('manual edits block the entire restore; unrelated work survives',()=>{
  const dir=project('conflict')
  run(cli,['upgrade',dir],73,fault('pnpm-lock.yaml'))
  const original=read(dir,'package.json'),ws=read(dir,'pnpm-workspace.yaml')
  writeFileSync(join(dir,'package.json'),original+' ')
  writeFileSync(join(dir,'notes.txt'),'leave this alone')
  const report=JSON.parse(run(cli,['recover',dir,'--json'],1))
  assert.equal(report.status,'conflict')
  assert.ok(report.conflicts.includes('package.json'))
  assert.equal(read(dir,'pnpm-workspace.yaml'),ws)
  assert.equal(read(dir,'package.json'),original+' ')
  writeFileSync(join(dir,'package.json'),original)
  recover(dir)
  assert.equal(read(dir,'notes.txt'),'leave this alone')
})

test('a live writer excludes a competing CLI even before the first manifest change',()=>{
  const dir=project('busy')
  run(cli,['upgrade',dir],0,`
    let checked=false
    fs.renameSync=(a,b)=>{
      if(!checked && basename(b)==="package.json"){
        checked=true
        const other=spawnSync(process.execPath,[process.argv[1],'upgrade',process.argv[3],'--json'],{encoding:'utf8',windowsHide:true})
        if(other.status!==1||JSON.parse(other.stdout).status!=='busy')throw Error('concurrent CLI entered')
      }
      return rename(a,b)
    }`)
  assert.notEqual(inspect(dir).version,'1.0.0')
})

test('failed create is retryable without partial output',()=>{
  for(const existing of [false,true]){
    const dir=join(scratch,'creation-'+existing)
    if(existing)mkdirSync(dir)
    run(cli,['create',dir,'--target','react'],1,`
      let n=0
      fs.writeFileSync=(...args)=>{if(++n===12)throw Error('disk full');return write(...args)}
    `)
    assert.deepEqual(existsSync(dir)?readdirSync(dir):[],[])
    assert.equal(existsSync(dir),existing)
    run(cli,['create',dir,'--target','react'])
    assert.equal(inspect(dir).target,'react')
  }
})

test('cold pnpm cache gives an actionable, redacted diagnosis and no silent network fallback',()=>{
  const dir=project('cold')
  const pkg=JSON.parse(read(dir,'package.json'))
  pkg.dependencies['customer-extra']='1.0.0'
  writeFileSync(join(dir,'package.json'),JSON.stringify(pkg))
  const before=read(dir,'package.json')
  const hook=`
    import child from 'node:child_process'
    child.execFileSync=(_,args)=>{
      const flags=args.join(' ')
      if(!flags.includes('--ignore-scripts')||!flags.includes('--ignore-pnpmfile'))throw Error('unsafe flags')
      const code=flags.includes('--offline')?'ERR_PNPM_NO_OFFLINE_META':'ERR_PNPM_FETCH_404'
      throw Object.assign(Error('fake pnpm error'),{stdout:Buffer.from(code+' customer-extra https://SECRET@example.test')})
    }
  `
  for(const online of [false,true]){
    const result=JSON.parse(run(cli,['upgrade',dir,'--dry-run','--json',...(online?['--allow-network']:[])],1,hook))
    assert.equal(result.code,online?'ERR_PNPM_FETCH_404':'ERR_PNPM_NO_OFFLINE_META')
    assert.match(result.reason,/customer-extra/)
    assert.doesNotMatch(result.reason,/SECRET/)
    if(!online)assert.match(result.reason,/--allow-network/)
  }
  assert.equal(read(dir,'package.json'),before)
})

test('modified recovery metadata never authorizes a restore',()=>{
  const dir=project('bad-journal')
  run(cli,['upgrade',dir],73,fault('pnpm-lock.yaml'))
  const before=read(dir,'package.json'),path=join(dir,'.serein-pending.json')
  const state=JSON.parse(readFileSync(path))
  state.payload+=' '
  writeFileSync(path,JSON.stringify(state))
  assert.equal(JSON.parse(run(cli,['recover',dir,'--json'],1)).status,'blocked')
  assert.equal(read(dir,'package.json'),before)
})

test('existing empty destination survives publication failure and keeps files from a different writer',()=>{
  const dir=join(scratch,'existing')
  mkdirSync(dir)
  const problem=run(cli,['create',dir,'--target','react'],1,`
    const link=fs.linkSync
    let count=0
    fs.linkSync=(a,b)=>{
      if(++count===5){
        write(process.argv[3]+'/user.txt','mine')
        throw Error('interrupted publication')
      }
      return link(a,b)
    }
  `)
  assert.match(problem,/interrupted publication/)
  assert.deepEqual(readdirSync(dir),['user.txt'])
  assert.equal(read(dir,'user.txt'),'mine')
})

test('unfinished brand changes block other writers and preserve original bytes',()=>{
  const dir=join(scratch,'brand')
  run(cli,['create',dir,'--target','tauri'])
  const config=read(dir,'project.json')
  run(cli,['brand',dir,'--name','Orchid'],73,fault('package.json'))
  assert.equal(JSON.parse(run(cli,['upgrade',dir,'--json'],1)).status,'recoverable')
  recover(dir)
  assert.equal(read(dir,'project.json'),config)
  assert.equal(JSON.parse(run(cli,['inspect',dir,'--json'])).target,'tauri')
})

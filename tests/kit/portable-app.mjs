// Launch the generated portable outside the project, where Node cannot climb
// to the development node_modules and hide a missing production dependency.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync, existsSync, rmSync} from 'node:fs'
import {createRequire} from 'node:module'
import {tmpdir} from 'node:os'
import {join, dirname, resolve, relative} from 'node:path'

export async function portableApp(folder, electron, runtime, {profile,inspect,env=process.env}={}) {
  const app=join(folder,'package.json')
  const manifest=JSON.parse(readFileSync(app,'utf8'))
  const dep='@test/desktop-label', leaf='desktop-caption'
  const write=(file,body)=>writeFileSync(file,typeof body==='string'?body:JSON.stringify(body))
  const parent=join(folder,'node_modules',dep)
  const child=join(parent,'node_modules',leaf)
  mkdirSync(child,{recursive:true})
  manifest.dependencies[dep]='1.0.0'
  manifest.sereinRuntimeFiles=['electron/data/labels.json']
  mkdirSync(join(folder,'electron/dev'),{recursive:true})
  mkdirSync(join(folder,'electron/data'),{recursive:true})
  for(const fixture of ['.env.local','dev/notes.txt','dev/unused.cjs'])write(join(folder,'electron',fixture),'unused test content')
  write(join(folder,'electron/data/labels.json'),{title:'custom data'})
  write(join(folder,'electron/metadata.cjs'),"module.exports = require('../package.json').serein.version")
  write(app,manifest)
  write(join(parent,'package.json'),{name:dep,version:'1.0.0',exports:{'./title':'./title.cjs'},dependencies:{[leaf]:'1.0.0'}})
  write(join(parent,'title.cjs'),"module.exports = require('desktop-caption')")
  write(join(child,'package.json'),{name:leaf,version:'1.0.0',main:'label.cjs'})
  write(join(child,'label.cjs'),"module.exports = require('./text.json').title")
  write(join(child,'text.json'),{title:'Offline title'})
  const main=join(folder,'electron/main.cjs')
  const original=readFileSync(main,'utf8')
  write(main,"globalThis.portableLabel = require('@test/desktop-label/title'); globalThis.kitVersion = require('./metadata.cjs')\n"+original)
  const pack=()=>execFileSync(process.execPath,['tools/portable.mjs'],{
    cwd:folder,windowsHide:true,env:{...env,ELECTRON_OVERRIDE_DIST_PATH:dirname(runtime)},stdio:'pipe'})
  pack()
  const output=join(folder,'release',manifest.name+'-'+manifest.version+'-win32-x64')
  const appRoot=join(output,'resources/app')
  for(const privateFile of ['.env.local','dev/notes.txt','dev/unused.cjs'])
    assert.ok(!existsSync(join(appRoot,'electron',privateFile)),'Unexpected development file in portable: '+privateFile)
  assert.ok(existsSync(join(appRoot,'electron','data','labels.json')))
  assert.equal(createRequire(join(appRoot,'electron/main.cjs'))('./metadata.cjs'),manifest.serein.version)
  const temp=resolve(tmpdir())
  const fresh=mkdtempSync(join(temp,'Serein-detached-'))
  const outside=join(fresh,'portable')
  try {
    cpSync(output,outside,{recursive:true})
    const entry=join(outside,'resources/app/electron/main.cjs')
    const from=createRequire(entry)
    assert.equal(from(dep+'/title'),'Offline title')
    assert.ok(!relative(outside,from.resolve(dep+'/title')).startsWith('..'))
    assert.ok(!existsSync(join(outside,'resources/app/node_modules/typescript')))
    const proc=await electron.launch({executablePath:join(outside,manifest.name+'.exe'),cwd:outside,
      args:['--user-data-dir='+(profile??join(fresh,'profile'))],env:{...env,NODE_PATH:''},timeout:30000})
    try {
      const page=await proc.firstWindow({timeout:14000})
      if(inspect)await inspect(page)
      else await page.getByText('共 7 项',{exact:true}).waitFor({timeout:9000})
      assert.deepEqual(await proc.evaluate(({app})=>[app.isPackaged,globalThis.portableLabel,globalThis.kitVersion]),[true,'Offline title',manifest.serein.version])
    } finally { await proc.close() }
    console.log('Detached Electron EXE: scoped export, transitive package and JSON loaded')
  } finally {
    if(dirname(fresh)===temp)rmSync(fresh,{recursive:true,force:true,maxRetries:4,retryDelay:300})
  }
  manifest.version='0.1.1'
  write(app,manifest)
  write(main,"require('missing-dependency')\n"+original)
  assert.throws(pack,/missing-dependency/)
  write(main,original)
  manifest.sereinRuntimeFiles=['electron/.env.local']
  write(app,manifest)
  assert.throws(pack,/Unsupported runtime file/)
  delete manifest.sereinRuntimeFiles
  write(app,manifest)
  assert.ok(!existsSync(join(folder,'release',manifest.name+'-0.1.1-win32-x64')))
}

// A normal Cargo client and a moved Skill project. No repository path in either project.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { basename, join, resolve, relative, isAbsolute, sep } from 'node:path'
import { tmpdir } from 'node:os'
import { cpSync, copyFileSync, mkdirSync, mkdtempSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { createRequire } from 'node:module'

const root = resolve(import.meta.dirname,'../..')
const area = mkdtempSync(join(tmpdir(),'Serein-cargo-'))
const read = path => readFileSync(path,'utf8')
const run = (cwd,command,args) => execFileSync(command,args,{
  cwd,encoding:'utf8',windowsHide:true,stdio:['ignore','pipe','inherit'],maxBuffer:32*1024*1024,
})
const config = JSON.parse(read(join(root,'.cache/serein-kit.json')))
const release = process.argv.includes('--release')
const fresh = process.argv.includes('--fresh')
const out = join(root,'.cache','cargo-apps')
const target = process.env.CARGO_BUILD_TARGET || run(area,'rustc',['-vV']).match(/^host: (\S+)/m)[1]
const dest = fresh ? join(area,'artifacts') : join(root,'native/target')
const flags = ['--locked','--offline','--target-dir',dest,...(release?['--release']:[])]
const inside = (parent,child) => {
  const name = relative(parent,child)
  return !isAbsolute(name) && name !== '..' && !name.startsWith('..'+sep)
}
assert(!inside(root,area),'Run with a temporary directory outside the workspace')
console.log('Isolated Cargo area',area)
mkdirSync(out,{recursive:true})

// The gallery's notices must cover both applications before we share any binary.
function graph(dir) {
  const metadata=JSON.parse(run(dir,'cargo',['metadata','--offline','--locked','--format-version','1','--filter-platform',target]))
  const names=new Set(metadata.resolve.nodes.map(n=>n.id))
  return metadata.packages.filter(p=>names.has(p.id))
}
const allowed = new Set(graph(join(root,'native/gallery')).map(p=>p.id))
function build(dir,name,output,localCount=2) {
  const packages=graph(dir)
  assert.equal(packages.filter(p=>!p.source).length,localCount)
  for(const pkg of packages) {
    if(pkg.source)assert(allowed.has(pkg.id),'Unreviewed dependency: '+pkg.name)
    else assert(inside(dir,pkg.manifest_path),'Local dependency outside application: '+pkg.name)
    assert(!/^(tauri|webview2|wry)([-_]|$)/i.test(pkg.name),pkg.name)
  }
  const lines=run(dir,'cargo',['build',...flags,'--message-format=json-render-diagnostics'])
  const app=lines.trim().split(/\r?\n/).map(line=>JSON.parse(line))
    .find(p=>p.target?.name===name && p.executable)
  assert(app && inside(dest,app.executable))
  const file=join(out,output)
  copyFileSync(app.executable,file)
  console.log(output,createHash('sha256').update(readFileSync(file)).digest('hex'),target)
}

const skill = join(area,'portable skill')
cpSync(join(root,config.folder),skill,{recursive:true})
const cli = (...args) => run(area,process.execPath,[join(skill,'scripts/serein.mjs'),...args])
const generated = join(area,'first location')
const client = join(area,'用户工程')
cli('create',generated,'--target','native','--name','Lumen','--id','serein-lumen-native','--theme','sunset')
renameSync(generated,client)
assert.equal(JSON.parse(cli('inspect',client)).version,config.nativeVersion)
console.log(run(client,'cargo',['test',...flags,'-q']).trim())
build(client,'serein-lumen-native','Lumen.exe')

if (target.includes('windows')) {
  const require=createRequire(join(root,'apps/atelier/package.json'))
  const {NtExecutable,NtExecutableResource,Resource}=require('resedit')
  const exe=NtExecutable.from(readFileSync(join(out,'Lumen.exe')))
  const {entries}=NtExecutableResource.from(exe)
  const groups=Resource.IconGroupEntry.fromEntries(entries)
  assert.equal(groups.length,1,'The generated Windows application needs its own icon group')
  // A group entry encodes 256 as zero. Check the actual embedded PNG dimensions.
  const sizes=groups[0].getIconItemsFromEntries(entries).map(icon=>{
    const bytes=Buffer.from(icon.bin)
    assert.equal(bytes.toString('hex',0,8),'89504e470d0a1a0a')
    const size=bytes.readUInt32BE(16)
    assert.equal(bytes.readUInt32BE(20),size)
    assert.equal(icon.width||256,size)
    return size
  })
  for(const size of [16,32,48,256])assert.ok(sizes.includes(size),'Missing Windows icon '+size)
}


const plain=join(area,'ordinary Cargo')
const crate=join(plain,'serein-native')
mkdirSync(join(plain,'src'),{recursive:true})
for(const name of ['src','examples','Cargo.toml','README.md'])
  cpSync(join(root,'native/serein-native',name),join(crate,name),{recursive:true})
copyFileSync(join(crate,'examples/minimal.rs'),join(plain,'src/main.rs'))
writeFileSync(join(plain,'Cargo.toml'),[
  '[package]','name = "plain"','version = "0.1.0"','edition = "2024"','[workspace]','[dependencies]',
  'serein-native = { path = "serein-native", version = "='+config.nativeVersion+'" }',
  '[profile.release]','opt-level = "s"','strip = true',''
].join('\n'))
copyFileSync(join(root,'native/Cargo.lock'),join(plain,'Cargo.lock'))
run(plain,'cargo',['metadata','--offline','--format-version','1','--filter-platform',target])
build(plain,'plain','Counter.exe')

const library=join(area,'素材库')
cli('create',library,'--target','native','--name','素材库','--id','serein-library','--layout','assets')
assert.equal(JSON.parse(cli('inspect',library)).version,config.nativeVersion)
build(library,'serein-library','Library.exe')

// Paste the indexed sample as the entire entry point of the plain Cargo app.
const browse=JSON.parse(cli('components','目录树','--project',library,'--json')).items[0]
// Distinct Cargo target: copying a source file can preserve an older timestamp on Windows.
mkdirSync(join(plain,'src/bin'))
copyFileSync(join(skill,browse.example),join(plain,'src/bin/browse.rs'))
build(plain,'browse','Browse.exe')
const records=JSON.parse(cli('components','数据表格','--project',library,'--json')).items[0]
copyFileSync(join(skill,records.example),join(plain,'src/bin/records.rs'))
build(plain,'records','Records.exe')
const basics=JSON.parse(cli('components','输入框','--project',library,'--json')).items[0]
copyFileSync(join(skill,basics.example),join(plain,'src/bin/basics.rs'))
for (const task of ['设置页，使用开关和自动保存，失败后允许重试','记录管理，分栏、空状态与编辑弹窗','记录检查，分栏与操作日志']) {
  const result=JSON.parse(cli('components',task,'--project',library,'--brief','--json'))
  const item=result.items.find(i=>i.example===result.starter)
  assert.equal(item.exampleStatus,'available')
  copyFileSync(join(skill,item.example),join(plain,'src/bin',basename(item.example)))
}
build(plain,'basics','Basics.exe')
assert(!readFileSync(join(out,'Browse.exe')).equals(readFileSync(join(out,'Counter.exe'))))

const monitor=join(area,'监控')
cli('create',monitor,'--target','native','--layout','monitoring','--id','serein-monitor')
const chart=JSON.parse(cli('components','环图','--project',monitor,'--json')).items[0]
mkdirSync(join(monitor,'src/bin'))
copyFileSync(join(skill,chart.example),join(monitor,'src/bin/charts.rs'))
// Build the embedded page and the standalone indexed sample in the same Cargo invocation.
build(monitor,'serein-monitor','Monitoring.exe',3)

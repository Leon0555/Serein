import { applyFiles, planSwitch, readHistory } from './changes.mjs'
import { validVersion, newer } from './versions.mjs'
import { createHash, randomUUID } from 'node:crypto'
import { join, dirname } from 'node:path'
import { lstatSync, readFileSync, readdirSync, renameSync, mkdirSync, writeFileSync } from 'node:fs'

const check = (ok, reason) => { if (!ok) throw Error(reason) }
export const vendor = version => 'vendor/serein-native-' + version
const reference = version => 'serein-native = { version = "=' + version + '", path = "' + vendor(version) + '" }'
const chartRef = version => 'serein-charts = { version = "=' + version + '", path = "' + vendor(version) + '/charts" }'
const read = file => {
  check(lstatSync(file).isFile(), 'Expected a regular file: ' + file)
  return readFileSync(file, 'utf8')
}
function directory(path) {
  check(lstatSync(path).isDirectory(), 'Expected an unlinked directory: ' + path)
  return path
}

// The digest travels with the app. Inspection and rollback need neither a kit nor Cargo.
export function fingerprint(dir, version) {
  check(validVersion(version), 'Invalid native version')
  directory(join(dir, 'vendor'))
  const root = directory(join(dir, vendor(version)))
  const hash = createHash('sha256')
  function visit(sub) {
    for (const name of readdirSync(join(root, sub)).sort()) {
      const rel = sub + name, path = join(root, rel)
      if (lstatSync(path).isDirectory()) visit(rel + '/')
      else hash.update(JSON.stringify([rel, read(path).replaceAll('\r\n','\n')]))
    }
  }
  visit('')
  return hash.digest('hex')
}

function dependency(lock,name='serein-native') {
  const blocks = lock.replaceAll('\r\n','\n').split('[[package]]\n').slice(1)
  const found = blocks.filter(block => block.startsWith('name = "'+name+'"\n'))
  check(found.length === 1 && !/^(source|checksum) =/m.test(found[0]), 'Expected one local '+name+' in Cargo.lock')
  return found[0].trim()
}

function verify(dir, toml, lock, pin, stagedHash) {
  const {target, version, sha256, charts} = pin
  check(target === 'native' && validVersion(version), 'Unexpected Serein native pin')
  check(toml.split(/\r?\n/).includes(reference(version)), 'Native dependency changed in Cargo.toml')
  check(dependency(lock).split('\n')[1] === 'version = "' + version + '"', 'Native version changed in Cargo.lock')
  check(charts===undefined || charts===true,'Invalid native chart option')
  check(/^serein-charts\s*=/m.test(toml)===!!charts,'Native chart option differs from Cargo.toml')
  if(charts){
    check(toml.split(/\r?\n/).includes(chartRef(version)),'Native chart dependency changed in Cargo.toml')
    check(dependency(lock,'serein-charts').split('\n')[1] === 'version = "' + version + '"','Native chart version changed in Cargo.lock')
  }
  check(sha256 === (stagedHash ?? fingerprint(dir, version)), 'Native library changed. Preserve your edits and review vendor before switching.')
  const name = toml.match(/^\[package\]\s+name = "([\w-]+)"/m)?.[1]
  check(name && lock.includes('name = "' + name + '"'), 'Expected a matching Cargo application')
  return { name, target, version, ...(charts ? {charts:true} : {}) }
}

export function inspectNative(dir) {
  directory(dir)
  return verify(dir, read(join(dir,'Cargo.toml')), read(join(dir,'Cargo.lock')), JSON.parse(read(join(dir,'serein.lock'))))
}

export function nativeApp(map, {name, id, theme}, options) {
  for (const key of Object.keys(options))
    check(['target','name','id','theme','icon'].includes(key) || (key === 'layout' && ['assets','monitoring'].includes(options.layout)), 'Unsupported native option: --' + key)
  check(!['build','deps','examples','incremental','test','bench'].includes(id),'Use a distinct --id outside Cargo output folders.')
  for (const key of ['Cargo.toml','Cargo.lock']) {
    const data = map.get(key).toString()
    const marker = 'name = "serein-starter"'
    check(data.split(marker).length === 2 && (id === 'serein-starter' || !data.includes('name = "' + id + '"')),
      'Use an --id distinct from Cargo dependencies.')
    map.set(key, data.replace(marker, 'name = "' + id + '"'))
  }
  map.set('project.json', JSON.stringify({name,theme},null,2) + '\n')
}


function stage(dir, {map, pin}) {
  const folder = vendor(pin.version)
  const path = join(dir,folder)
  if (lstatSync(path,{throwIfNoEntry:false})) {
    check(fingerprint(dir,pin.version) === pin.sha256,'Version collision at '+folder)
    return
  }
  const staging = join(dir,'vendor','.incoming-'+randomUUID())
  mkdirSync(staging)
  for (const [file,body] of map) {
    if (!file.startsWith(folder+'/')) continue
    const dest = join(staging,file.slice(folder.length+1))
    mkdirSync(dirname(dest),{recursive:true})
    writeFileSync(dest,body,{flag:'wx'})
  }
  // Windows can briefly lock a newly populated folder. Only retry the final rename,
  // before any project pin changes. Never replace a destination created by another run.
  for (let wait=25;;wait*=2) {
    try {
      renameSync(staging,path)
      return
    } catch (error) {
      if (process.platform!=='win32' || !['EPERM','EBUSY'].includes(error.code) ||
          wait>400 || lstatSync(path,{throwIfNoEntry:false})) throw error
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,wait)
    }
  }
}

const json = value => JSON.stringify(value,null,2)+'\n'
// Never run user-controlled build scripts, restore user files from a backup,
// or replace a whole application lock with the starter's dependency graph.
export function switchNative(dir, kit, dryRun=false) {
  directory(dir)
  const before = Object.fromEntries(['Cargo.toml','Cargo.lock','serein.lock'].map(file=>[file,read(join(dir,file))]))
  const toml=before['Cargo.toml'], lock=before['Cargo.lock']
  const pin = JSON.parse(before['serein.lock'])
  const {version} = verify(dir,toml,lock,pin)
  const plan=planSwitch(kit?'upgrade':'rollback','native',version,kit?.pin.version,
    pin.charts?['serein-native','serein-charts']:['serein-native'],dryRun)
  let next,previous
  if (kit) {
    next = kit.pin
    check(next.charts===pin.charts,'An upgrade must keep the native chart option.')
    if (next.version === version) {
      check(pin.sha256 === next.sha256,'Version collision. Native source differs.')
      return plan
    }
    check(newer(next.version,version),'Select a newer native kit or use rollback.')
    // Names in Cargo.lock alone cannot distinguish e.g. two different eframe pins.
    const manifest = read(join(dir,vendor(version),'Cargo.toml')).replaceAll('\r\n','\n')
    const incoming = kit.map.get(vendor(next.version)+'/Cargo.toml').toString().replaceAll('\r\n','\n')
    const desired = dependency(kit.map.get('Cargo.lock').toString())
    const previousVersion = 'version = "'+version+'"'
    const nextVersion = 'version = "'+next.version+'"'
    // 2.6.3 enables three more bindings in the same windows-sys 0.61.2 crate.
    // Accept only this exact additive delta. All other manifest and lock entries
    // must still match, including the chart package when present.
    const updated = manifest.replace(previousVersion,nextVersion)
    const beforeFrame = incoming.replace(
      '\n    "Win32_Graphics_Gdi", "Win32_UI_Shell", "Win32_UI_Input_KeyboardAndMouse", "Win32_UI_WindowsAndMessaging",',
      ' "Win32_UI_WindowsAndMessaging",')
    check((updated === incoming || updated === beforeFrame) &&
      dependency(lock).replace(previousVersion,nextVersion) === desired,
      'The native dependency graph changed. Review Cargo.lock manually.')
    if (pin.charts) {
      const chartManifest = read(join(dir,vendor(version),'charts/Cargo.toml')).replaceAll('\r\n','\n')
      const chartNext = kit.map.get(vendor(next.version)+'/charts/Cargo.toml').toString().replaceAll('\r\n','\n')
      check(chartManifest.replace(previousVersion,nextVersion)===chartNext &&
        dependency(lock,'serein-charts').replace(previousVersion,nextVersion)===dependency(kit.map.get('Cargo.lock').toString(),'serein-charts'),
        'The chart dependency graph changed. Review Cargo.lock manually.')
    }
    previous=readHistory(dir,plan)
    if(previous!==null) {
      const last=JSON.parse(previous)
      check([last.expected,last.before].some(entry=>entry?.version===version && entry.sha256===pin.sha256),
        'Existing restore point diverged. Archive '+plan.restorePoint+' before proceeding.')
    }
  } else {
    const state = JSON.parse(readHistory(dir,plan))
    check(state.expected.version === version && state.expected.sha256 === pin.sha256,
      'No matching native upgrade to roll back.')
    next = state.before
    check(newer(version,next.version),'Invalid native rollback version')
  }
  check(next.charts===pin.charts,'Different native chart option in history.')
  const eol = lock.includes('\r\n') ? '\r\n' : '\n'
  let manifest=toml, resolved=lock
  for(const [name,ref] of [['serein-native',reference],...(pin.charts?[['serein-charts',chartRef]]:[])]) {
    const entry = v => 'name = "'+name+'"'+eol+'version = "'+v+'"'
    manifest=manifest.replace(ref(version),ref(next.version))
    resolved=resolved.replace(entry(version),entry(next.version))
  }
  const after={'Cargo.toml':manifest,'Cargo.lock':resolved,'serein.lock':json(next)}
  const folder=vendor(next.version)
  const install=kit && !lstatSync(join(dir,folder),{throwIfNoEntry:false})
  verify(dir,manifest,resolved,next,install?kit.pin.sha256:undefined)
  if(kit) {
    before[plan.restorePoint]=previous
    after[plan.restorePoint]=json({before:pin,expected:next})
  }
  const edits=Object.keys(after).filter(key=>after[key]!==before[key])
  plan.to=next.version
  plan.changes=install?[folder+'/',...edits]:edits
  if(dryRun)return plan
  if(kit){
    mkdirSync(join(dir,'.serein'),{recursive:true})
    directory(join(dir,'.serein'))
    stage(dir,kit)
    verify(dir,manifest,resolved,next)
  }
  applyFiles(dir,before,after,edits,()=>inspectNative(dir))
  plan.status='applied'
  return plan
}

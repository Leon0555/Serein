import { useState, useRef, type ChangeEvent } from 'react'
import { createRoot } from 'react-dom/client'
import { BookOpen, Sun, Moon } from 'lucide-react'
import { decodeTheme, defaults, fileLimit, type Design } from '@serein/tokens'
import { decodeMotion, motion, motionSettings, type MotionRecipe } from '@serein/motion'
import { SereinProvider, Segments, Row, Button, Modal, TextInput, type ButtonProps, type ButtonVariant, Toast, useNotices, useAutosave, useSerein } from '@serein/ui'
import { CompactLayout, SplitLayout, useAppKeys, CommandMenu, AssetLibrary } from '@serein/layouts'
import '@serein/ui/styles.css'
import '@serein/layouts/styles.css'
import './style.css'

function Notebook(){
  const [split,change]=useState(false)
  const [show,open]=useState(false)
  const [count,save]=useState(0)
  const [commands,toggle]=useState(false)
  const menu=useAppKeys({commands})
  const {t}=useSerein()
  const [written,record]=useState<string[]>([])
  const attempts=useRef(0)
  const form=useAutosave('',async value=>{
    await new Promise(r=>setTimeout(r,180))
    if(!attempts.current++)throw Error('simulated')
    record(s=>[...s,value])
  },80)
  const variant: ButtonVariant = 'text'
  const shortcut: ButtonProps = {variant, label:commands?'Disable shortcuts':'Enable shortcuts'}
  const item=<>
    <TextInput label="Title" value={form.draft} onChange={v=>form.edit(v)}/>
    <output>{form.phase}</output>
    {form.phase==='error'&&<Button label="Retry" onClick={form.retry}/>}
    <p id="writes">{written.join(' / ')}</p>
    <div className="actions">
      <Button label={split?'Compact':'Split'} onClick={()=>change(!split)}/>
      <Button label="Save" onClick={()=>open(true)} variant="primary"/>
    </div>
  </>
  return <div className="browser-host">
    {split?<SplitLayout label="Notes" detailLabel="Edit" list={<h2>Notes</h2>}>{item}</SplitLayout>
      :<CompactLayout label={t('笔记','Field notes')} icon={<BookOpen/>}>{item}</CompactLayout>}
    <div className="actions">
      <Button {...shortcut} onClick={()=>toggle(!commands)}/>
      <Button label="Print" onClick={async()=>{await new Promise(r=>setTimeout(r,220));save(n=>n+1)}}/>
      <span id="printed">{count}</span>
    </div>
    {menu.open&&<CommandMenu close={()=>menu.show(false)} commands={[{id:'layout',label:'Change layout',run:()=>change(!split)}]}/>}
    {show&&<Modal close={()=>open(false)} title="Save note" size="sm"><Button label="Done" onClick={()=>open(false)}/></Modal>}
  </div>
}

// A second consumer of the public data contracts. The desktop shell and tools
// are deliberately excluded from this application's dependency graph.
function Appearance({apply}:{apply:(d:Design)=>void}){
  const {design,reduce}=useSerein()
  const [recipe,setMotion]=useState<MotionRecipe>()
  const [error,report]=useState('')
  const [busy,reading]=useState(false)
  const file=useRef<HTMLInputElement>(null)
  const [run,replay]=useState(0)
  async function load(event:ChangeEvent<HTMLInputElement>){
    const selected=event.currentTarget.files?.[0]
    event.currentTarget.value=''
    if(!selected||busy)return
    if(selected.size>fileLimit){report('File too large');return}
    reading(true)
    try{
      const content=await selected.text()
      const theme=decodeTheme(content)
      const motion=decodeMotion(content)
      if(theme.ok){apply(theme.value);report('')}
      else if(motion.ok){setMotion(motion.value);replay(count=>count+1);report('')}
      else report('Unsupported design file')
    }catch{report('Could not read file')}
    finally{reading(false)}
  }
  const effect=recipe?motionSettings(recipe,reduce||design.motion==='off'):undefined
  return <section className="surface restore" aria-label="Design files">
    <input type="file" hidden accept=".json,application/json" ref={file} aria-label="Import design" onChange={load}/>
    <Button label="Load design" onClick={()=>file.current?.click()} isLoading={busy}/>
    {effect&&recipe&&<>
      <motion.div id="replay" key={run} data-state={effect.off?'instant':'animated'} data-target={recipe.target}
        initial={effect.off?false:{scale:effect.scale,x:52*effect.travel}} animate={{scale:1,x:0}} transition={effect.transition}>
        <BookOpen/>{recipe.mode} · {recipe.speed}× · {recipe.duration} ms
      </motion.div>
      <Button label="Replay" onClick={()=>replay(count=>count+1)}/>
    </>}
    {error&&<p role="alert">{error}</p>}
  </section>
}
const folders={id:'root',label:'Root',children:[{id:'group',label:'Group',children:[{id:'leaf',label:'Leaf'}]}]}
function TreeProbe(){
  const [current,select]=useState('group')
  const [lines,setLines]=useState(false)
  return <>
    <button onClick={()=>setLines(!lines)}>Toggle guides</button>
    <AssetLibrary root={folders} current={current} onNavigate={select} files={[]}
      treeVariant={lines?'lineGuides':undefined}/>
  </>
}

function NoticeProbe(){
  const {toast,notify,dismiss,withdraw,pending}=useNotices()
  const owner=useRef({})
  const result=useRef<(ok:boolean)=>void>(()=>{})
  const [calls,count]=useState(0)
  const undo=()=>new Promise<boolean>(resolve=>{count(n=>n+1);result.current=resolve})
  return <div className="browser-host">
    <button onClick={()=>notify('Draft removed',undo)}>Remove</button>
    <button onClick={()=>notify('Other removed',undo)}>Another</button>
    <button onClick={()=>notify('Saved',undefined,owner.current)}>Feedback</button>
    <button onClick={()=>withdraw(owner.current)}>Withdraw</button>
    <button onClick={()=>result.current(true)}>Resolve</button>
    <button onClick={()=>result.current(false)}>Reject</button>
    <span id="operations">{calls}/{pending}</span>
    {toast&&<Toast value={toast} dismiss={dismiss} pending={pending}/>}
  </div>
}

function SegmentProbe(){
  const [density,setDensity]=useState<'compact'|'standard'|'relaxed'>('standard')
  const [light,setLight]=useState<'light'|'dark'>('light')
  return <>
    <Row label="Interface density">
      <Segments label="Density" values={{compact:'Compact',standard:'Standard',relaxed:'Comfortable'}}
        value={density} onChange={setDensity}/>
    </Row>
    <Segments compact label="Mode" values={{light:'Light',dark:'Dark'}}
      icons={{light:<Sun/>,dark:<Moon/>}} value={light} onChange={setLight}/>
  </>
}

function App(){
  const [design,set]=useState<Design>({...defaults,theme:'turquoise'})
  return <SereinProvider design={design} locale="en">
    {location.search==='?notices'?<NoticeProbe/>:location.search==='?tree'?<TreeProbe/>:location.search==='?segments'?<SegmentProbe/>:<>
      <Notebook/>
      <Appearance apply={set}/>
    </>}
  </SereinProvider>
}
createRoot(document.getElementById('root')!).render(<App/>)

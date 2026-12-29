import data from '../../../examples/fixtures/monitoring.json'

export type Scenario='normal'|'partial'|'empty'|'expired'|'failed'
export const stepMs=data.secondsPerMinute*1000
export const zone=data.zone
export const services=data.services
const frames=new Map(data.frames.map(row=>[row.minute,row.samples]))
export const first=Math.min(...frames.keys())
export const latest=Math.max(...frames.keys())
const cycle=latest-first+1

export type Counts={desktop:number;web:number;completed:number;failed:number;elapsed:number}
export function count(x:Counts){return x.desktop+x.web}
export function pending(x:Counts){return count(x)-x.completed-x.failed}
const zero=():Counts=>({desktop:0,web:0,completed:0,failed:0,elapsed:0})
function add(to:Counts,from:Counts){
  to.desktop+=from.desktop;to.web+=from.web
  to.completed+=from.completed;to.failed+=from.failed;to.elapsed+=from.elapsed
}

/** Replay on the sample clock. Replace this function for a real data source.
 * A missing service invalidates a minute so that every summary has the same coverage. */
export function summarize(start:number,end:number,mode:Scenario){
  const totals=zero(),byService=services.map(zero)
  const rows:{minute:number;value:Counts|null}[]=[]
  let gaps=0
  for(let minute=end;minute>=start;minute--){
    const absent=mode==='empty'||minute<first||(mode==='partial'&&minute===Math.floor((start+end)/2))
    const frame=absent?undefined:frames.get(first+(minute-first)%cycle)
    const indexed=new Map(frame?.map(s=>[s.id,s]))
    if(!services.every(s=>indexed.has(s.id))){
      gaps++;rows.push({minute,value:null});continue
    }
    const value=zero()
    services.forEach(({id},i)=>{
      const sample=indexed.get(id)!
      add(byService[i],sample);add(value,sample)
    })
    rows.push({minute,value});add(totals,value)
  }
  return {rows,byService,totals,gaps,empty:gaps===rows.length}
}

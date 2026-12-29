import type {Notice} from '@serein/ui'
import Monitoring from './monitoring'

// Keep the independent project's shell and settings while hosting the monitoring example.
export function useItems(){return {}}
export function Workspace(_props:{layout:string;notify:Notice;records:ReturnType<typeof useItems>}){
  return <Monitoring/>
}

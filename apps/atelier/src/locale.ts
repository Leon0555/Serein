import { useSerein } from '@serein/ui'
import { themes, modes, densities, motions, english, selected, type ThemeID } from '@serein/tokens'
export function useNames(){
  const {locale,t}=useSerein()
  const en=locale==='en'
  return {t,en, modes:en?english.modes:modes,densities:en?english.densities:densities,
    motions:en?english.motions:motions,theme:(id:ThemeID)=>en?english.themes[id]:selected(id).name}
}
// Crop offsets belong to the Atelier illustration, not to the palette data.
export const scenes:Record<ThemeID,{strip:number;left:string;extra:boolean}>=Object.fromEntries(
  themes.map(({id},i)=>[id,{strip:i%5,extra:i>=5,left:['44%','35%','21%','36%','58%'][i]??'50%'}])
) as Record<ThemeID,{strip:number;left:string;extra:boolean}>

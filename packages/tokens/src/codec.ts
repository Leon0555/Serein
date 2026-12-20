import {isDesign,isColors,type Design} from './design'

export const themeFormat='serein.theme'
export type FileIssue='too-large'|'syntax'|'format'|'version'|'palette'|'design'|'read'
export type Decode<T>={ok:true;value:T}|{ok:false;issue:FileIssue}
export const fileLimit=32*1024
export function decodeObject(source:string):Decode<Record<string,unknown>>{
  if(source.length>fileLimit)return {ok:false,issue:'too-large'}
  try{
    const obj=JSON.parse(source.replace(/^\uFEFF/,''))
    if(obj&&typeof obj==='object'&&!Array.isArray(obj))return {ok:true,value:obj}
    return {ok:false,issue:'format'}
  }catch{return {ok:false,issue:'syntax'}}
}

// Keep file format versions independent of the application version.
// Pick known fields explicitly. Neither CSS nor application state is imported.
function fields(d:Design):Design{
  const {theme,mode,density,card,control,motion,shadows,colors}=d
  return {theme,mode,density,card,control,motion,shadows,...(colors?{colors}:{})}
}
export function encodeTheme(d:Design) {
  if(!isDesign(d))throw Error('Invalid theme')
  return JSON.stringify({kind:themeFormat,version:2,...fields(d)},null,2)+'\n'
}
export function decodeTheme(source:string):Decode<Design>{
  const raw=decodeObject(source)
  if(!raw.ok)return raw
  const data=raw.value
  // Atelier 0.1 and 0.5 exported flat version 1 files with a redundant token map.
  const legacy=data.version===1&&data.kind===undefined
  if(!legacy&&data.kind!==themeFormat)return {ok:false,issue:'format'}
  if(!legacy&&data.version!==2)return {ok:false,issue:'version'}
  const allowed=['theme','mode','density','card','control','motion','shadows','version',
    ...(legacy?['tokens']:['kind','colors'])]
  if(Object.keys(data).some(k=>!allowed.includes(k)))return {ok:false,issue:'format'}
  if('colors'in data&&!isColors(data.colors))return {ok:false,issue:'palette'}
  if(!isDesign(data))return {ok:false,issue:'design'}
  return {ok:true,value:fields(data)}
}

import { decodeObject, type Decode, type Design } from '@serein/tokens'

export const speeds=[0.25,0.5,1,2] as const
export const targets=['mark','button','switch','nav','page'] as const
export type MotionRecipe={
  target:typeof targets[number]
  mode:Design['motion']
  speed:typeof speeds[number]
  duration:number
  stiffness:number
  damping:number
  scale:number
  travel:number
}
export const recipeDefaults:MotionRecipe={
  target:'mark',mode:'lively',speed:1,duration:540,stiffness:260,damping:24,scale:97,travel:90,
}
// Numeric controls, JSON validation and the second application share one contract.
export const limits={
  duration:[150,1200,10],stiffness:[60,600,5],damping:[8,60,1],scale:[75,100,1],travel:[0,100,1],
} as const
export type Parameter=keyof typeof limits
export const parameters=Object.keys(limits) as Parameter[]
function valid(input:unknown):input is MotionRecipe{
  if(!input||typeof input!=='object'||Array.isArray(input))return false
  const r=input as MotionRecipe
  return Object.keys(input).every(k=>Object.hasOwn(recipeDefaults,k))&&targets.includes(r.target)
    &&speeds.includes(r.speed)&&['lively','soft','off'].includes(r.mode)
    &&parameters.every(key=>{
      const [low,high,step]=limits[key],v=r[key]
      return Number.isInteger(v)&&v>=low&&v<=high&&(v-low)%step===0
    })
}
export function encodeMotion(recipe:MotionRecipe) {
  if(!valid(recipe))throw Error('Invalid motion recipe')
  return JSON.stringify({kind:'serein.motion',version:1,recipe},null,2)+'\n'
}
export function decodeMotion(source:string):Decode<MotionRecipe>{
  const data=decodeObject(source)
  if(!data.ok)return data
  const {kind,version,recipe}=data.value
  if(kind!=='serein.motion'||Object.keys(data.value).length!==3)return {ok:false,issue:'format'}
  if(version!==1)return {ok:false,issue:'version'}
  if(!valid(recipe))return {ok:false,issue:'design'}
  return {ok:true,value:recipe}
}

// Scale spring time without changing its damping ratio. A base duration is
// a tempo reference, not a promise that a physical spring settles on that tick.
export function motionSettings(r:MotionRecipe,reduce=false) {
  const off=reduce||r.mode==='off',soft=r.mode==='soft'
  const amount=off?0:soft?0.5:1
  const tempo=recipeDefaults.duration*r.speed/r.duration
  const transition=off?{duration:0}:soft?
    {type:'tween' as const,duration:r.duration/(1000*r.speed),ease:'easeOut' as const}:
    {type:'spring' as const,mass:1,stiffness:r.stiffness*tempo*tempo,damping:r.damping*tempo}
  return {transition,off,scale:1-(1-r.scale/100)*amount,travel:r.travel/100*amount}
}

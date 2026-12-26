import { defaults, themes } from './design'
import { designTokens, type DesignTokens, type ShadowLayer } from './tokens'

// Generate declarations and initializers together. Only the validated design
// fields are used. Preset names, labels and user-supplied keys never become code.
type Fields=Record<string,string|number|number[]|string[]>
const snake=(key:string)=>key.replace(/[A-Z]/g,c=>'_'+c.toLowerCase())
function field(value:Fields[string]):[string,string] {
  if(typeof value==='number')return Number.isInteger(value)?['u16',String(value)]:['f32',String(value)]
  if(typeof value==='string'){
    if(value.startsWith('#'))return ['u32','0x'+value.slice(1).toUpperCase()+(value.length===7?'FF':'')]
    return ["&'static str",JSON.stringify(value)]
  }
  if(typeof value[0]==='number')return ['[f32; '+value.length+']',
    '['+value.map(x=>Number.isInteger(x)?x+'.0':x).join(', ')+']']
  return ["&'static [&'static str]",'&'+JSON.stringify(value)]
}

function rustGroups() {
  const declarations=new Map<string,string>()
  function group(name:string,values:Fields) {
    const members=[],init=[]
    for(const [key,value] of Object.entries(values)){
      const [type,literal]=field(value)
      members.push('    pub '+snake(key)+': '+type+',')
      init.push('        '+snake(key)+': '+literal+',')
    }
    declarations.set(name,'#[derive(Clone, Copy, Debug)]\npub struct '+name+' {\n'+members.join('\n')+'\n}')
    return name+' {\n'+init.join('\n')+'\n    }'
  }
  return {group,declarations}
}

// Native projects ship one set of types. Combine the independent design axes
// using the same literal encoder as Atelier's single-design export.
export function rustCatalog() {
  const {group}=rustGroups()
  const header=rustDesign(designTokens(defaults))
  const schemes=themes.map(t=>{
    const value=designTokens({...defaults,theme:t.id})
    return '    ('+JSON.stringify(t.id)+', '+JSON.stringify(t.name)+', '+group('Colors',value.colors.light)+', '+group('Colors',value.colors.dark)+'),'
  })
  const sizes=(['compact','standard','relaxed'] as const).map(density=>
    '    '+group('Spacing',designTokens({...defaults,density}).spacing)+',')
  const speeds=(['lively','soft','off'] as const).map(motion=>
    '    '+group('Motion',designTokens({...defaults,motion}).motion)+',')
  return [header, 'pub const THEMES: &[(&str, &str, Colors, Colors)] = &[',...schemes,'];',
    'pub const SIZES: &[Spacing] = &[',...sizes,'];',
    'pub const SPEEDS: &[Motion] = &[',...speeds,'];',''].join('\n')
}

export function rustDesign(t:DesignTokens) {
  const {group,declarations}=rustGroups()
  const layers=(items:ShadowLayer[])=>'&['+items.map(item=>group('ShadowLayer',item)).join(', ')+']'
  const {kind,version,theme,density,mode}=t
  const data=`pub const DESIGN: Design = Design {
    kind: "${kind}",
    version: ${version},
    theme: "${theme}",
    mode: "${mode}",
    density: "${density}",
    light: ${group('Colors',t.colors.light)},
    dark: ${group('Colors',t.colors.dark)},
    typography: ${group('Typography',t.typography)},
    radius: ${group('Radius',t.radius)},
    spacing: ${group('Spacing',t.spacing)},
    motion: ${group('Motion',t.motion)},
    shadows: ${t.shadow.enabled},
    light_shadow: ${layers(t.shadow.light)},
    dark_shadow: ${layers(t.shadow.dark)},
};`
  return `// Serein design v1. Logical pixels, milliseconds and packed sRGB 0xRRGGBBAA.
// Use color.to_be_bytes() for [red, green, blue, alpha]. No external crates.
${[...declarations.values()].join('\n\n')}

#[derive(Clone, Copy, Debug)]
pub struct Design {
    pub kind: &'static str,
    pub version: u16,
    pub theme: &'static str,
    pub mode: &'static str,
    pub density: &'static str,
    pub light: Colors,
    pub dark: Colors,
    pub typography: Typography,
    pub radius: Radius,
    pub spacing: Spacing,
    pub motion: Motion,
    pub shadows: bool,
    pub light_shadow: &'static [ShadowLayer],
    pub dark_shadow: &'static [ShadowLayer],
}

${data}

#[derive(Clone, Copy, Debug)]
pub struct Appearance {
    pub dark: bool,
    pub colors: Colors,
    pub motion: Motion,
    pub shadow: &'static [ShadowLayer],
}

impl Design {
    pub fn resolve(&self, system_dark: bool, reduce_motion: bool) -> Appearance {
        let dark = match self.mode { "system" => system_dark, "dark" => true, _ => false };
        Appearance {
            dark,
            colors: if dark { self.dark } else { self.light },
            motion: if reduce_motion {
                Motion { preset: "off", duration_ms: 0, soft_ms: 0, ..self.motion }
            } else { self.motion },
            shadow: if !self.shadows { &[] } else if dark { self.dark_shadow } else { self.light_shadow },
        }
    }
}
`
}

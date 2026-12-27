// All Serein kits use a stable release or a numbered alpha, beta or rc.
export const validVersion = v => typeof v === 'string' && /^\d+\.\d+\.\d+(?:-(?:alpha|beta|rc)\.\d+)?$/.test(v)

export function newer(next, current) {
  const parts = v => {
    if (!validVersion(v)) throw Error('Invalid Serein version')
    const [release, suffix] = v.split('-')
    const [stage, n] = (suffix ?? 'stable.0').split('.')
    return [...release.split('.').map(Number), ['alpha','beta','rc','stable'].indexOf(stage), Number(n)]
  }
  const a = parts(next), b = parts(current)
  const i = a.findIndex((v,j)=>v !== b[j])
  return i !== -1 && a[i] > b[i]
}

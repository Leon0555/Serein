import { useEffect } from 'react'
import { name, serein } from '../package.json'

// The generated --id owns Web storage. A display name can change, an ID must
// stay unique per origin. Do not claim the unscoped data of an older project.
const web = serein.target === 'react'
export const storageKey = (kind: 'items' | 'preferences') =>
  (web ? 'serein.' + name : 'app') + '.' + kind + '.v1'

export function useStorageChange(key: string, reload: () => void) {
  useEffect(() => {
    const refresh = (event: StorageEvent) => {
      if ((event.key === key || event.key === null) && event.storageArea === localStorage) reload()
    }
    window.addEventListener('storage', refresh)
    return () => window.removeEventListener('storage', refresh)
  }, [key, reload])
}

// A storage event may arrive after a second tab has already submitted its edit.
// Serialize the entire read/modify/write, not just writes. Desktop owns its profile.
export const needsWebLocks = () => web && !navigator.locks?.request
export async function writeStorage<T>(key: string, operation: () => T): Promise<T> {
  if (!web) return operation()
  if (needsWebLocks()) throw Error('Web storage requires Web Locks (HTTPS or localhost).')
  return navigator.locks.request(key, operation)
}

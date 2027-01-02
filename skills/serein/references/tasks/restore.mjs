// Example records: {id, name, folder, originalFolder?, blobKey}. Persist the returned list atomically.
export function relocate(rows, ids, folders, operation, destination) {
  const selected = new Set(ids)
  if (!selected.size || !['move','trash','restore'].includes(operation)) throw Error('Invalid operation')
  const next = rows.map(row => {
    if (!selected.delete(row.id)) return row
    if ((operation === 'restore') !== (row.folder === 'trash')) throw Error('Selection changed')
    if (operation === 'trash') return {...row, originalFolder:row.folder, folder:'trash'}
    const folder = operation === 'restore' ? row.originalFolder : destination
    if (!folders.has(folder) || folder === 'trash') throw Error('Choose a valid folder')
    return {...row, folder, originalFolder:undefined}
  })
  if (selected.size) throw Error('Selection changed')
  const keys = new Set()
  for (const row of next) {
    if (row.folder === 'trash') continue
    const key = JSON.stringify([row.folder, row.name.trim().normalize().toLowerCase()])
    if (keys.has(key)) throw Error('Duplicate name')
    keys.add(key)
  }
  return next
}

// The host owns file permissions, output cleanup and stable IDs. One batch per controller.
// Pass display-only records into the queue. Keep paths in a private host map keyed by id.
export async function runBatch(rows, processOne, signal, publish) {
  for (const row of rows) {
    if (row.state !== 'waiting') continue
    if (signal.aborted) {
      row.state = 'canceled'
    } else {
      row.state = 'running'
      publish({...row})
      try {
        // Resolve only after the output is committed. A late cancel cannot undo a success.
        await processOne(row, signal)
        row.state = 'done'
      } catch (error) {
        row.state = signal.aborted && error?.name === 'AbortError' ? 'canceled' : 'failed'
      }
    }
    publish({...row})
  }
}

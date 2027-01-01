// Shared by the page and the background sync worker. Resolve only after a durable commit.
function transact(mode, operation) {
  return new Promise((resolve, reject) => {
    const connection = indexedDB.open('raftaar-records', 1)
    connection.onupgradeneeded = () => connection.result.createObjectStore('waiting', { keyPath: 'identifier' })
    connection.onerror = () => reject(connection.error)
    connection.onsuccess = () => {
      const database = connection.result
      const transaction = database.transaction('waiting', mode)
      const request = operation(transaction.objectStore('waiting'))
      transaction.oncomplete = () => resolve(request.result)
      transaction.onabort = () => reject(transaction.error)
      database.close()
    }
  })
}

export const storeRecord = record => transact('readwrite', store => store.put(record))
export const discardRecord = identifier => transact('readwrite', store => store.delete(identifier))

export async function waitingRecords(username) {
  const records = await transact('readonly', store => store.getAll())
  return records.filter(record => record.username === username).sort((first, second) => first.created - second.created)
}

export async function sendRecord(record) {
  const { vehicleId, kind, identifier, body } = record
  const response = await fetch(`/api/vehicles/${vehicleId}/records/${kind}/${identifier}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  })
  if (response.ok) return null
  const details = await response.json().catch(() => ({}))
  if (response.status === 401 || response.status === 429 || response.status >= 500) throw new Error('Sync temporarily unavailable')
  return details.error || 'Check the record and try again.'
}

export async function syncRecords(username) {
  let sent = 0
  for (const record of await waitingRecords(username)) {
    if (record.error) continue
    const error = await sendRecord(record)
    if (error) await storeRecord({ ...record, error })
    else {
      await discardRecord(record.identifier)
      sent++
    }
  }
  return sent
}

import type { CaptionLine } from './captions'

/** The single project kept in the browser so a reload never loses work. */
export interface SavedProject {
  file: Blob
  name: string
  type: string
  lines: CaptionLine[]
}

const DB_NAME = 'open-captions'
const STORE = 'project'
const KEY = 'current'

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1)
    request.onupgradeneeded = () => request.result.createObjectStore(STORE)
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

async function run<T>(mode: IDBTransactionMode, op: (store: IDBObjectStore) => IDBRequest<T>) {
  const db = await open()
  try {
    return await new Promise<T>((resolve, reject) => {
      const request = op(db.transaction(STORE, mode).objectStore(STORE))
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
  } finally {
    db.close()
  }
}

// Storage can be unavailable (private mode, blocked site data): never break the app.
export async function saveProject(project: SavedProject): Promise<void> {
  try {
    await run('readwrite', (s) => s.put(project, KEY))
  } catch {
    /* ignore */
  }
}

export async function loadProject(): Promise<SavedProject | null> {
  try {
    return (await run<SavedProject | undefined>('readonly', (s) => s.get(KEY))) ?? null
  } catch {
    return null
  }
}

export async function clearProject(): Promise<void> {
  try {
    await run('readwrite', (s) => s.delete(KEY))
  } catch {
    /* ignore */
  }
}

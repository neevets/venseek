const DB_NAME = 'vnc-dps'
const STORE = 'vault'

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1)
    req.onupgradeneeded = () => req.result.createObjectStore(STORE)
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

function idbGet<T>(db: IDBDatabase, id: string): Promise<T | undefined> {
  return new Promise((resolve, reject) => {
    const req = db.transaction(STORE, 'readonly').objectStore(STORE).get(id)
    req.onsuccess = () => resolve(req.result as T | undefined)
    req.onerror = () => reject(req.error)
  })
}

function idbPut(db: IDBDatabase, id: string, value: unknown): Promise<void> {
  return new Promise((resolve, reject) => {
    const req = db.transaction(STORE, 'readwrite').objectStore(STORE).put(value, id)
    req.onsuccess = () => resolve()
    req.onerror = () => reject(req.error)
  })
}

async function vaultKey(db: IDBDatabase): Promise<CryptoKey> {
  const existing = await idbGet<CryptoKey>(db, 'key')
  if (existing) return existing
  const fresh = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
  await idbPut(db, 'key', fresh)
  return fresh
}

type Sealed = { iv: string; ct: string }

function b64(buf: ArrayBuffer): string {
  return btoa(String.fromCharCode(...new Uint8Array(buf)))
}

function unb64(s: string): Uint8Array {
  return Uint8Array.from(atob(s), c => c.charCodeAt(0))
}

export async function saveKeys(keys: Record<string, string>): Promise<void> {
  const nonempty = Object.fromEntries(Object.entries(keys).filter(([, v]) => v))
  const db = await openDB()
  const key = await vaultKey(db)
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const ct = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    new TextEncoder().encode(JSON.stringify(nonempty)),
  )
  await idbPut(db, 'keys', { iv: b64(iv), ct: b64(ct) } satisfies Sealed)
}

export async function loadKeys(): Promise<Record<string, string>> {
  try {
    const db = await openDB()
    const key = await vaultKey(db)
    const sealed = await idbGet<Sealed>(db, 'keys')
    if (!sealed) return {}
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(sealed.iv) }, key, unb64(sealed.ct))
    return JSON.parse(new TextDecoder().decode(pt)) as Record<string, string>
  } catch {
    return {}
  }
}

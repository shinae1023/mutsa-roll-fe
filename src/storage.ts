// localStorage can throw (blocked site data, some private modes); the app then keeps working in memory.
const memory = new Map<string, string>()

export function load<T>(key: string): T | null {
  let raw: string | null | undefined
  try {
    raw = localStorage.getItem(key)
  } catch {
    raw = memory.get(key)
  }
  if (!raw) return null
  try {
    return JSON.parse(raw) as T
  } catch {
    return null
  }
}

export function save(key: string, value: unknown): void {
  const raw = JSON.stringify(value)
  memory.set(key, raw)
  try {
    localStorage.setItem(key, raw)
  } catch {
    // kept in memory only
  }
}

export function remove(key: string): void {
  memory.delete(key)
  try {
    localStorage.removeItem(key)
  } catch {
    // nothing stored
  }
}

export function removeByPrefix(prefix: string): void {
  const keys = new Set(memory.keys())
  try {
    for (let i = 0; i < localStorage.length; i++) keys.add(localStorage.key(i)!)
  } catch {
    // memory only
  }
  for (const key of keys) if (key.startsWith(prefix)) remove(key)
}

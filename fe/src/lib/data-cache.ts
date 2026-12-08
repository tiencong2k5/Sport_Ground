/** Small stale-while-revalidate cache for data already fetched by this tab/browser. */
export function readDataCache<T>(key: string, storage: 'local' | 'session' = 'session'): T | undefined {
  if (typeof window === 'undefined') return undefined
  try {
    const raw = (storage === 'local' ? window.localStorage : window.sessionStorage).getItem(key)
    return raw ? (JSON.parse(raw) as T) : undefined
  } catch {
    return undefined
  }
}

export function writeDataCache<T>(key: string, data: T, storage: 'local' | 'session' = 'session') {
  if (typeof window === 'undefined') return
  try {
    ;(storage === 'local' ? window.localStorage : window.sessionStorage).setItem(key, JSON.stringify(data))
  } catch {
    // Storage can be disabled or full. The network request still succeeds.
  }
}

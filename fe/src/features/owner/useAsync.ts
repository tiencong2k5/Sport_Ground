import { useCallback, useEffect, useState } from 'react'
import { errorMessage } from './owner.format'
import { getStoredAuthUser } from '../auth/auth.api'
import { readDataCache, writeDataCache } from '../../lib/data-cache'

interface AsyncState<T> {
  key: string
  data?: T
  error?: string
}

/**
 * Tải dữ liệu theo `key`; đổi key hoặc gọi `reload()` thì tải lại.
 * `loading` được suy ra từ việc kết quả hiện có có khớp key hiện tại hay không,
 * nên không cần setState đồng bộ trong effect.
 */
export function useAsync<T, K extends string = string>(key: K | null, load: (key: K) => Promise<T>) {
  const [version, setVersion] = useState(0)
  const ownerId = getStoredAuthUser()?.id ?? 'owner'
  const cacheKey = key === null ? null : `sport-ground:owner:${ownerId}:${key}`
  const [state, setState] = useState<AsyncState<T>>(() => {
    if (key === null || cacheKey === null) return { key: '' }
    const data = readDataCache<T>(cacheKey)
    return data === undefined ? { key: '' } : { key: `${key}#0`, data }
  })
  const requestKey = key === null ? null : `${key}#${version}`

  useEffect(() => {
    if (requestKey === null) return
    let active = true
    load(key!)
      .then((data) => {
        if (!active) return
        if (cacheKey) writeDataCache(cacheKey, data)
        setState({ key: requestKey, data })
      })
      .catch((error: unknown) => active && setState({ key: requestKey, error: errorMessage(error) }))
    return () => {
      active = false
    }
    // Loader identity is intentionally omitted; keyed requests and reload control fetching.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestKey])

  const reload = useCallback(() => setVersion((value) => value + 1), [])
  const isCurrent = state.key === requestKey
  const sameKey = key !== null && state.key.split('#')[0] === key
  const cachedData = cacheKey ? readDataCache<T>(cacheKey) : undefined
  return {
    // Giữ dữ liệu cũ trong lúc tải lại để giao diện không bị nháy.
    data: isCurrent || sameKey ? state.data : cachedData,
    error: isCurrent ? state.error : undefined,
    loading: requestKey !== null && !(isCurrent || cachedData !== undefined),
    reload,
  }
}

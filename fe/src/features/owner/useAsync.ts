import { useCallback, useEffect, useState } from 'react'
import { errorMessage } from './owner.format'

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
export function useAsync<T>(key: string | null, load: () => Promise<T>) {
  const [version, setVersion] = useState(0)
  const [state, setState] = useState<AsyncState<T>>({ key: '' })
  const requestKey = key === null ? null : `${key}#${version}`

  useEffect(() => {
    if (requestKey === null) return
    let active = true
    load()
      .then((data) => active && setState({ key: requestKey, data }))
      .catch((error: unknown) => active && setState({ key: requestKey, error: errorMessage(error) }))
    return () => {
      active = false
    }
    // `load` thay đổi theo mỗi lần render; chỉ tải lại khi key đổi.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestKey])

  const reload = useCallback(() => setVersion((value) => value + 1), [])
  const isCurrent = state.key === requestKey
  return {
    // Giữ dữ liệu cũ trong lúc tải lại để giao diện không bị nháy.
    data: state.data,
    error: isCurrent ? state.error : undefined,
    loading: requestKey !== null && !isCurrent,
    reload,
  }
}

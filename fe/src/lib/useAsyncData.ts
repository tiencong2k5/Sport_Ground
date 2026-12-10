import { useCallback, useEffect, useState } from 'react'

export interface AsyncDataState<T> {
  data: T | null
  loading: boolean
  error: string | null
}

/** Generic async hook for keyed data; stale results are ignored on key changes/unmount. */
export function useAsyncData<T>(key: string | null, load: (key: string) => Promise<T>) {
  const [revision, setRevision] = useState(0)
  const [state, setState] = useState<AsyncDataState<T>>({ data: null, loading: key !== null, error: null })

  useEffect(() => {
    if (key === null) {
      setState({ data: null, loading: false, error: null })
      return
    }
    let active = true
    setState((current) => ({ ...current, loading: current.data === null, error: null }))
    load(key)
      .then((data) => { if (active) setState({ data, loading: false, error: null }) })
      .catch((error: unknown) => {
        if (!active) return
        setState((current) => ({
          ...current,
          loading: false,
          error: error instanceof Error ? error.message : 'Không tải được dữ liệu.',
        }))
      })
    return () => { active = false }
  // Loader identity is intentionally omitted; key and explicit refresh control requests.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, revision])

  const reload = useCallback(() => setRevision((value) => value + 1), [])
  return { ...state, reload }
}

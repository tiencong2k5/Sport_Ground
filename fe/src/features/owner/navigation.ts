import { useEffect, useState } from 'react'

const readHash = () => window.location.hash.replace(/^#/, '') || '/'

/** Đường dẫn trong cổng chủ sân dùng hash, ví dụ /owner#/venues/abc */
export function useHashPath() {
  const [path, setPath] = useState(readHash)
  useEffect(() => {
    const onChange = () => setPath(readHash())
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])
  return path
}

export const navigate = (path: string) => {
  window.location.hash = path
}

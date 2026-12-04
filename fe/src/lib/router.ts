import { useEffect, useState } from 'react'

/** Router tối giản dựa trên hash (#/fields/:id, #/bookings) để không cần thêm thư viện */
function currentPath() {
  const hash = window.location.hash.replace(/^#/, '')
  return hash.startsWith('/') ? hash : '/'
}

export function useHashPath() {
  const [path, setPath] = useState(currentPath)
  useEffect(() => {
    const onChange = () => {
      const next = currentPath()
      setPath((previous) => {
        // Neo trong trang (#search) không đổi route thì giữ nguyên vị trí cuộn
        if (previous !== next) window.scrollTo({ top: 0 })
        return next
      })
    }
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])
  return path
}

export function navigate(path: string) {
  window.location.hash = path
}

export function matchPath(pattern: string, path: string) {
  const patternParts = pattern.split('/').filter(Boolean)
  const pathParts = path.split('?')[0].split('/').filter(Boolean)
  if (patternParts.length !== pathParts.length) return null
  const params: Record<string, string> = {}
  for (let index = 0; index < patternParts.length; index += 1) {
    const part = patternParts[index]
    if (part.startsWith(':')) {
      params[part.slice(1)] = decodeURIComponent(pathParts[index])
    } else if (part !== pathParts[index]) {
      return null
    }
  }
  return params
}

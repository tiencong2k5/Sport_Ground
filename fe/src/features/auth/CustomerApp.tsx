import { useEffect, useState } from 'react'
import { getCurrentUser, logout, type CurrentUser } from './auth.api'
import { RoleLoginPage } from './RoleLoginPage'
import './portal.css'
import App from '../../App'

export default function CustomerApp() {
  const [user, setUser] = useState<CurrentUser | null>(null)
  const [checking, setChecking] = useState(
    () => Boolean(sessionStorage.getItem('accessToken')),
  )

  useEffect(() => {
    if (!sessionStorage.getItem('accessToken')) {
      return
    }
    getCurrentUser()
      .then((current) => setUser(current))
      .catch(() => {
        logout()
      })
      .finally(() => setChecking(false))
  }, [])

  if (checking) return <div className="portal-loading">Đang kiểm tra phiên đăng nhập…</div>
  if (!user || !user.roles.includes('CUSTOMER')) {
    return <RoleLoginPage initialRole="CUSTOMER" />
  }

  return <App />

}

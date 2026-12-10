import { useEffect, useState } from 'react'
import { ApiError } from '../../lib/api'
import { getCurrentUser, getRoleHome, getStoredAuthUser, logout, useAppAuthVersion, type CurrentUser } from './auth.api'
import CustomerPortal from './CustomerPortal'
import { RoleLoginPage } from './RoleLoginPage'
import './portal.css'

export default function CustomerApp() {
  useAppAuthVersion()
  const [user, setUser] = useState<CurrentUser | null>(() => {
    const stored = getStoredAuthUser()
    return stored ? { userId: stored.id, email: stored.email, name: stored.name, phone: stored.phone, roles: stored.roles, status: stored.status ?? 'ACTIVE' } : null
  })
  const [storedUser] = useState(getStoredAuthUser)
  const [checking, setChecking] = useState(
    () => Boolean(sessionStorage.getItem('accessToken')) && !getStoredAuthUser(),
  )
  const [redirecting, setRedirecting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!sessionStorage.getItem('accessToken')) {
      return
    }
    if (storedUser) {
      if (!storedUser.roles.includes('CUSTOMER')) {
        setRedirecting(true)
        window.location.replace(getRoleHome(storedUser.roles))
      }
      return
    }
    getCurrentUser()
      .then((current) => {
        if (!current.roles.includes('CUSTOMER')) {
          setRedirecting(true)
          window.location.replace(getRoleHome(current.roles))
          return
        }
        setUser(current)
      })
      .catch((caught: unknown) => {
        if (caught instanceof ApiError && (caught.status === 401 || caught.status === 403)) {
          logout()
          return
        }
        setError(
          caught instanceof Error
            ? caught.message
            : 'Không thể xác minh phiên đăng nhập.',
        )
      })
      .finally(() => setChecking(false))
  }, [storedUser])

  if (checking || redirecting) return <div className="portal-loading">Đang kiểm tra phiên đăng nhập…</div>
  if (error) {
    return (
      <main className="portal-page">
        <section className="portal-card">
          <p className="portal-error" role="alert">{error}</p>
          <button className="portal-submit" onClick={() => window.location.reload()}>
            Thử lại
          </button>
        </section>
      </main>
    )
  }
  if (!user) {
    return <RoleLoginPage />
  }

  return <CustomerPortal />
}

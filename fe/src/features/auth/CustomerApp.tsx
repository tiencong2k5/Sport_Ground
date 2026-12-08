import { useEffect, useState } from 'react'
import { getCurrentUser, logout, type CurrentUser } from './auth.api'
import { RoleLoginPage } from './RoleLoginPage'
import './portal.css'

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

  return (
    <main className="portal-page">
      <section className="portal-card portal-welcome">
        <p className="portal-eyebrow">KHU VỰC KHÁCH HÀNG</p>
        <h1>Xin chào!</h1>
        <p>Đã đăng nhập bằng tài khoản <strong>{user.email}</strong>.</p>
        <p>Các chức năng tìm sân và quản lý lịch đặt sẽ xuất hiện tại đây.</p>
        <button
          className="portal-submit"
          onClick={() => {
            logout()
            setUser(null)
          }}
        >
          Đăng xuất
        </button>
      </section>
    </main>
  )
}

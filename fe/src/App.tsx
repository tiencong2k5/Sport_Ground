import { useEffect, useState } from 'react'
import { logout, useCurrentUser } from './features/auth/auth.api'
import { BookingHistoryPage } from './features/bookings/BookingHistoryPage'
import { FieldDetailPage } from './features/fields/FieldDetailPage'
import { FieldSearch } from './features/fields/FieldSearch'
import { getHealth } from './lib/health.api'
import { matchPath, useHashPath } from './lib/router'
import './App.css'

type ApiStatus = 'checking' | 'online' | 'offline'

const modules = [
  {
    number: '01',
    title: 'Tài khoản',
    description: 'Đăng ký, đăng nhập và phân quyền bằng JWT.',
    status: 'Sẵn sàng',
  },
  {
    number: '02',
    title: 'Danh sách sân',
    description: 'Khám phá sân theo bộ môn và địa điểm.',
    status: 'Tìm kiếm & lọc sân',
  },
  {
    number: '03',
    title: 'Đặt lịch',
    description: 'Tạo lịch đặt và kiểm tra trùng khung giờ.',
    status: 'API đã khởi tạo',
  },
]

function HomePage() {
  return (
    <>
      <section className="hero">
        <div className="hero-copy">
          <p className="eyebrow">NỀN TẢNG ĐẶT SÂN THỂ THAO</p>
          <h1>
            Sẵn sàng cho
            <br />
            <span>trận đấu tiếp theo?</span>
          </h1>
          <p className="hero-description">
            Khung dự án đã sẵn sàng. Các thành viên có thể phát triển từng
            module độc lập trên cùng nền tảng.
          </p>
          <a className="primary-link" href="#search">
            Tìm sân ngay <span aria-hidden="true">↓</span>
          </a>
        </div>
        <div className="hero-card" aria-label="Tổng quan kiến trúc">
          <div className="hero-card-top">
            <span className="court-icon" aria-hidden="true">◫</span>
            <span>SPORT GROUND / OVERVIEW</span>
          </div>
          <div className="court">
            <div className="court-center" />
            <div className="court-net" />
          </div>
          <div className="stack-row">
            <span>SPA</span><strong>React + Vite</strong>
            <span className="stack-arrow">→</span>
            <span>API</span><strong>NestJS + JWT</strong>
          </div>
        </div>
      </section>

      <FieldSearch />

      <section className="modules-section" id="modules">
        <div className="section-heading">
          <div>
            <p className="eyebrow">BẮT ĐẦU PHÁT TRIỂN</p>
            <h2>Các module nền tảng</h2>
          </div>
          <span className="module-count">03 MODULE</span>
        </div>
        <div className="module-grid">
          {modules.map((module) => (
            <article className="module-card" key={module.number}>
              <span className="module-number">{module.number}</span>
              <div>
                <h3>{module.title}</h3>
                <p>{module.description}</p>
              </div>
              <span className="module-status">{module.status}</span>
            </article>
          ))}
        </div>
      </section>
    </>
  )
}

function App() {
  const [apiStatus, setApiStatus] = useState<ApiStatus>('checking')
  const path = useHashPath()
  const user = useCurrentUser()
  const fieldRoute = matchPath('/fields/:id', path)
  const routeQuery = new URLSearchParams(path.split('?')[1] ?? '')

  useEffect(() => {
    let active = true
    getHealth()
      .then(() => {
        if (active) setApiStatus('online')
      })
      .catch(() => {
        if (active) setApiStatus('offline')
      })
    return () => {
      active = false
    }
  }, [])

  const statusLabel = {
    checking: 'Đang kiểm tra API',
    online: 'API đang hoạt động',
    offline: 'Chưa kết nối API',
  }[apiStatus]

  return (
    <main className="page-shell">
      <header className="topbar">
        <a className="brand" href="#/" aria-label="Sport Ground trang chủ">
          <span className="brand-mark">S</span>
          <span>sport<span className="brand-light">ground</span></span>
        </a>
        <div className="topbar-right">
          <nav className="role-links" aria-label="Cổng đăng nhập">
            <a href="/login?role=CUSTOMER">Khách đặt</a>
            <a href="/owner">Chủ sân</a>
            <a href="/admin">Admin</a>
          </nav>
          <span className={`api-status api-status--${apiStatus}`}>
            <span className="status-dot" />
            {statusLabel}
          </span>
          <a className="topbar-nav-link" href="#/bookings">
            Lịch sử đặt sân
          </a>
          {user && (
            <span className="topbar-user">
              {user.name}
              <button type="button" onClick={logout}>
                Đăng xuất
              </button>
            </span>
          )}
        </div>
      </header>

      {fieldRoute ? (
        <FieldDetailPage
          key={fieldRoute.id}
          fieldId={fieldRoute.id}
          initialDate={routeQuery.get('date') ?? undefined}
        />
      ) : matchPath('/bookings', path) ? (
        <BookingHistoryPage />
      ) : (
        <HomePage />
      )}

      <footer className="footer">
        <span>Sport Ground <span aria-hidden="true">·</span> Khung dự án nhóm</span>
        <span>React · NestJS · PostgreSQL</span>
      </footer>
    </main>
  )
}

export default App

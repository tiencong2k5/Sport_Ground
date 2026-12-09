import { BookingHistoryPage } from '../bookings/BookingHistoryPage'
import { FieldDetailPage } from '../fields/FieldDetailPage'
import { FieldSearch } from '../fields/FieldSearch'
import { ComplaintCenter } from '../complaints/ComplaintCenter'
import { logout, useCurrentUser } from './auth.api'
import { matchPath, useHashPath } from '../../lib/router'
import './CustomerPortal.css'
import { NotificationBell } from '../notifications/NotificationBell'

export default function CustomerPortal() {
  const path = useHashPath()
  const user = useCurrentUser()
  const fieldRoute = matchPath('/fields/:id', path)
  const routeQuery = new URLSearchParams(path.split('?')[1] ?? '')

  return (
    <main className="customer-portal">
      <header className="customer-portal-header">
        <a className="customer-brand" href="/customer#/" aria-label="Sport Ground trang khách">
          <span className="customer-brand-mark">S</span>
          <span>sport<span>ground</span></span>
        </a>
        <nav aria-label="Điều hướng khách hàng">
          <a href="/customer#/">Tìm sân</a>
          <a href="/customer#/bookings">Lịch đặt của tôi</a>
          <a href="/customer#/complaints">Khiếu nại</a>
        </nav>
        <div className="customer-account">
          <NotificationBell role="CUSTOMER" />
          <span>{user?.name}</span>
          <button type="button" onClick={() => { logout(); window.location.assign('/') }}>
            Đăng xuất
          </button>
        </div>
      </header>

      <div className="customer-portal-content">
        {fieldRoute ? (
          <FieldDetailPage
            key={fieldRoute.id}
            fieldId={fieldRoute.id}
            initialDate={routeQuery.get('date') ?? undefined}
          />
        ) : matchPath('/bookings', path) ? (
          <BookingHistoryPage />
        ) : matchPath('/complaints', path) ? (
          <ComplaintCenter mode="customer" />
        ) : (
          <>
            <section className="customer-welcome">
              <p className="customer-eyebrow">SPORT GROUND / KHÁCH HÀNG</p>
              <h1>Tìm sân, chọn giờ, sẵn sàng thi đấu.</h1>
              <p>Tìm sân phù hợp và xem lịch trống trước khi đặt.</p>
            </section>
            <FieldSearch />
          </>
        )}
      </div>
    </main>
  )
}

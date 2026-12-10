import { useEffect, useRef, useState } from 'react'
import { ApiError } from '../../lib/api'
import { getCurrentUser, getRoleHome, getStoredAuthUser, logout } from '../auth/auth.api'
import { RoleLoginPage } from '../auth/RoleLoginPage'
import { getOwnerBookings, getOwnerProfile, getOverview, type OwnerProfile } from './owner.api'
import { useHashPath } from './navigation'
import { errorMessage } from './owner.format'
import { readDataCache, writeDataCache } from '../../lib/data-cache'
import { BookingsPage } from './pages/BookingsPage'
import { DashboardPage } from './pages/DashboardPage'
import { FieldDetailPage } from './pages/FieldDetailPage'
import { OwnerAuthPage } from './pages/OwnerAuthPage'
import { OwnerStatusPage } from './pages/OwnerStatusPage'
import { LockedOwnerPage } from './pages/LockedOwnerPage'
import { ComplaintCenter } from '../complaints/ComplaintCenter'
import { RevenuePage } from './pages/RevenuePage'
import { SchedulePage } from './pages/SchedulePage'
import { VenueDetailPage } from './pages/VenueDetailPage'
import { VenuesPage } from './pages/VenuesPage'
import './owner.css'
import { NotificationBell } from '../notifications/NotificationBell'

const NAV = [
  { path: '/', label: 'Tổng quan', icon: '◧' },
  { path: '/venues', label: 'Cụm sân', icon: '▦' },
  { path: '/bookings', label: 'Đơn đặt sân', icon: '✓' },
  { path: '/schedule', label: 'Lịch sân', icon: '▤' },
  { path: '/revenue', label: 'Doanh thu', icon: '↗' },
  { path: '/complaints', label: 'Khiếu nại', icon: '⚑' },
  { path: '/profile', label: 'Hồ sơ chủ sân', icon: '◉' },
]

type Session =
  | { state: 'checking' }
  | { state: 'anonymous'; message?: string }
  | { state: 'locked'; lockedAt: string | null; reason: string | null }
  | { state: 'ready'; profile: OwnerProfile }

export default function OwnerApp() {
  // Bỏ phần query (?venue=...) — trang tự đọc nếu cần.
  const path = useHashPath().split('?')[0]
  const [session, setSession] = useState<Session>(initialSession)
  const bootstrapStarted = useRef(false)

  useEffect(() => {
    const section = path === '/' ? 'Tổng quan' : ({
      '/venues': 'Quản lý cụm sân',
      '/bookings': 'Đơn đặt sân',
      '/schedule': 'Lịch sân',
      '/revenue': 'Doanh thu',
      '/complaints': 'Khiếu nại',
      '/profile': 'Hồ sơ chủ sân',
    } as Record<string, string>)[path] ?? 'Quản lý sân'
    document.title = `${section} | SportBooking.vn`
  }, [path])

  useEffect(() => {
    if (bootstrapStarted.current) return
    if (session.state !== 'checking' && session.state !== 'ready') return
    bootstrapStarted.current = true
    const storedUser = getStoredAuthUser()
    if (storedUser && !storedUser.roles.includes('OWNER')) {
      window.location.replace(getRoleHome(storedUser.roles))
      return
    }
    if (storedUser?.roles.includes('OWNER') && path === '/') {
      const ownerCache = `sport-ground:owner:${storedUser.id}`
      void getOverview().then((overview) => writeDataCache(`${ownerCache}:overview`, overview)).catch(() => undefined)
      void getOwnerBookings({ status: 'PENDING', pageSize: 5 })
        .then((pending) => writeDataCache(`${ownerCache}:pending`, pending))
        .catch(() => undefined)
    }
    const profileRequest = storedUser?.roles.includes('OWNER')
      ? getOwnerProfile()
      : getCurrentUser().then((user) => {
          if (!user.roles.includes('OWNER')) {
            window.location.replace(getRoleHome(user.roles))
            return null
          }
          return getOwnerProfile()
        })
    profileRequest
      .then((profile) => {
        if (profile) {
          writeDataCache(`sport-ground:owner:${storedUser?.id ?? 'owner'}:profile`, profile)
          setSession({ state: 'ready', profile })
        }
      })
      .catch((error: unknown) => {
        if (error instanceof ApiError && error.status === 401) logout()
        setSession({
          state: 'anonymous',
          message:
            error instanceof ApiError && error.status === 401
              ? 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.'
              : errorMessage(error),
        })
      })
  }, [session.state])

  const signOut = () => {
    logout()
    window.location.assign('/login')
  }

  if (session.state === 'checking') {
    return <div className="owner-center">Đang tải…</div>
  }
  if (session.state === 'locked') {
    return (
      <LockedOwnerPage
        lockedAt={session.lockedAt}
        reason={session.reason}
        onLogout={() => { logout(); window.location.assign('/login') }}
      />
    )
  }
  if (session.state === 'anonymous') {
    if (new URLSearchParams(window.location.search).get('register') !== '1') {
      return <RoleLoginPage message={session.message} />
    }
    return (
      <OwnerAuthPage
        message={session.message}
        onSignedIn={(profile) => {
          bootstrapStarted.current = true
          setSession({ state: 'ready', profile })
        }}
      />
    )
  }

  const { profile } = session
  const approved = profile.status === 'APPROVED'
  const onProfileChange = (next: OwnerProfile) => setSession({ state: 'ready', profile: next })

  let page
  if (!approved || path === '/profile') {
    page = <OwnerStatusPage profile={profile} onChange={onProfileChange} />
  } else {
    page = renderRoute(path)
  }

  const active = '/' + (path.split('/')[1] ?? '')
  return (
    <div className="owner-shell">
      <aside className="owner-sidebar">
        <a className="brand owner-brand" href="/" aria-label="Sport Ground trang chủ">
          <span>
            Sport<span className="brand-light">ground</span>
          </span>
        </a>
        <p className="owner-sidebar-caption">Kênh chủ sân</p>
        <nav className="owner-nav">
          {NAV.map((item) => {
            const disabled = !approved && item.path !== '/profile'
            const isActive =
              item.path === active ||
              (item.path === '/venues' && active === '/fields')
            return (
              <a
                key={item.path}
                href={`#${item.path}`}
                className={`owner-nav-link${isActive ? ' is-active' : ''}${disabled ? ' is-disabled' : ''}`}
                aria-disabled={disabled}
                onClick={(event) => disabled && event.preventDefault()}
              >
                <span aria-hidden="true">{item.icon}</span>
                {item.label}
              </a>
            )
          })}
        </nav>
        <div className="owner-sidebar-footer">
          <strong>{profile.businessName}</strong>
          <span className={`owner-badge owner-badge--${profile.status.toLowerCase()}`}>
            {profile.status === 'APPROVED' ? 'Đã duyệt' : profile.status === 'PENDING' ? 'Chờ duyệt' : 'Bị từ chối'}
          </span>
          <button className="owner-link-button" onClick={signOut}>
            Đăng xuất
          </button>
        </div>
      </aside>
      <main className="owner-main">
        <div className="owner-notification-entry"><NotificationBell role="OWNER" /></div>
        {page}
      </main>
    </div>
  )
}

function renderRoute(path: string) {
  const [, section, param] = path.split('/')
  switch (section) {
    case '':
    case undefined:
      return <DashboardPage />
    case 'venues':
      return param ? <VenueDetailPage key={param} venueId={param} /> : <VenuesPage />
    case 'fields':
      return param ? <FieldDetailPage key={param} fieldId={param} /> : <VenuesPage />
    case 'bookings':
      return <BookingsPage />
    case 'schedule':
      return <SchedulePage />
    case 'revenue':
      return <RevenuePage />
    case 'complaints':
      return <ComplaintCenter mode="owner" />
    default:
      return <DashboardPage />
  }

}

function initialSession(): Session {
  if (!sessionStorage.getItem('accessToken')) return { state: 'anonymous' }
  try {
    const raw = sessionStorage.getItem('authUser')
    const user = raw
      ? JSON.parse(raw) as {
          id?: string
          roles?: string[]
          status?: string
          lockedAt?: string | null
          lockedReason?: string | null
        }
      : null
    if (
      user?.roles?.includes('OWNER') &&
      (user.status === 'LOCKED' || user.status === 'BLOCKED')
    ) {
      return {
        state: 'locked',
        lockedAt: user.lockedAt ?? null,
        reason: user.lockedReason ?? null,
      }
    }
    if (user?.roles?.includes('OWNER')) {
      const profile = readDataCache<OwnerProfile>(`sport-ground:owner:${user.id ?? 'owner'}:profile`)
      if (profile) return { state: 'ready', profile }
    }
  } catch {
    return { state: 'checking' }
  }
  return { state: 'checking' }
}

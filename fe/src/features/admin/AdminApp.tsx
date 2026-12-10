import { useEffect, useState, type FormEvent } from 'react'
import { ApiError } from '../../lib/api'
import { getCurrentUser, getRoleHome, getStoredAuthUser, logout } from '../auth/auth.api'
import { readDataCache, writeDataCache } from '../../lib/data-cache'
import { RoleLoginPage } from '../auth/RoleLoginPage'
import {
  getAdminComplaints,
  getAdminAdministrators,
  getAdminComplaint,
  getAdminDashboard,
  getAdminOwners,
  getAdminUser,
  getAdminUsers,
  reviewOwnerApplication,
  setUserStatus,
  restoreOwnerFields,
  sendAdminComplaintMessage,
  updateAdminComplaint,
  type AdminAdministrator,
  type AdminComplaint,
  type AdminComplaintFilters,
  type AdminDashboard,
  type AdminOwner,
  type AdminUser,
  type AdminUserDetails,
} from './admin.api'
import { AnalyticsSection } from './AnalyticsSection'
import './admin.css'
import { NotificationBell } from '../notifications/NotificationBell'

type Tab = 'dashboard' | 'owners' | 'users' | 'complaints'
type DashboardData = {
  dashboard: AdminDashboard
  owners: AdminOwner[]
  users: AdminUser[]
  complaints: AdminComplaint[]
  administrators: AdminAdministrator[]
}
const STATUS_LABELS: Record<string, string> = {
  ACTIVE: 'Hoạt động',
  BLOCKED: 'Đã khóa',
  LOCKED: 'Đã khóa',
  PENDING: 'Chờ duyệt',
  APPROVED: 'Đã duyệt',
  REJECTED: 'Từ chối',
  OPEN: 'Mới tiếp nhận',
  IN_PROGRESS: 'Đang xử lý',
  WAITING_RESPONSE: 'Chờ phản hồi',
  RESOLVED: 'Đã giải quyết',
  CLOSED: 'Đã đóng',
  NO_APPLICATION: 'Chưa có hồ sơ',
  CONFIRMED: 'Đã xác nhận',
  COMPLETED: 'Hoàn thành',
  CANCELLED: 'Đã hủy',
}

const EMPTY_DASHBOARD: AdminDashboard = {
  totals: {
    totalUsers: 0,
    totalOwners: 0,
    totalComplexes: 0,
    totalFields: 0,
    totalBookings: 0,
    totalRevenue: 0,
    totalComplaints: 0,
    pendingOwnerApplications: 0,
  },
  recentUsers: [],
  recentComplaints: [],
}
const EMPTY_DATA: DashboardData = {
  dashboard: EMPTY_DASHBOARD,
  owners: [],
  users: [],
  complaints: [],
  administrators: [],
}

const NAV: { id: Tab; label: string; icon: string }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: '▦' },
  { id: 'owners', label: 'Quản lý chủ sân', icon: '⌂' },
  { id: 'users', label: 'Quản lý khách hàng', icon: '♙' },
  { id: 'complaints', label: 'Khiếu nại', icon: '⚑' },
]

export default function AdminApp() {
  const storedAuthUser = getStoredAuthUser()
  const adminCachePrefix = `sport-ground:admin:${storedAuthUser?.id ?? 'admin'}`
  const dashboardCacheKey = `${adminCachePrefix}:dashboard`
  const ownersCacheKey = `${adminCachePrefix}:owners`
  const usersCacheKey = `${adminCachePrefix}:users:`
  const complaintsCachePrefix = `${adminCachePrefix}:complaints:`
  const complaintsCacheKey = getComplaintCacheKey(complaintsCachePrefix, {})
  const administratorsCacheKey = `${adminCachePrefix}:administrators`
  const [data, setData] = useState<DashboardData>(() => ({
    ...EMPTY_DATA,
    dashboard: readDataCache<AdminDashboard>(dashboardCacheKey) ?? EMPTY_DASHBOARD,
    owners: readDataCache<AdminOwner[]>(ownersCacheKey) ?? [],
    users: readDataCache<AdminUser[]>(`${usersCacheKey}`) ?? [],
    complaints: readDataCache<AdminComplaint[]>(complaintsCacheKey) ?? [],
    administrators: readDataCache<AdminAdministrator[]>(administratorsCacheKey) ?? [],
  }))
  const [tab, setTab] = useState<Tab>('dashboard')
  useEffect(() => {
    const labels: Record<Tab, string> = { dashboard: 'Dashboard', owners: 'Quản lý chủ sân', users: 'Quản lý khách hàng', complaints: 'Khiếu nại' }
    document.title = `${labels[tab]} | Quản trị SportBooking.vn`
  }, [tab])
  const [loading, setLoading] = useState(
    () => Boolean(sessionStorage.getItem('accessToken')) && !storedAuthUser,
  )
  const [dashboardLoading, setDashboardLoading] = useState(
    () => Boolean(sessionStorage.getItem('accessToken')) && !readDataCache(dashboardCacheKey),
  )
  const [isAdmin, setIsAdmin] = useState(() => Boolean(storedAuthUser?.roles.includes('ADMIN')))
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [acting, setActing] = useState(false)
  const [selectedUser, setSelectedUser] = useState<AdminUserDetails | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [complaintFilters, setComplaintFilters] = useState<AdminComplaintFilters>({})
  const [selectedComplaint, setSelectedComplaint] = useState<AdminComplaint | null>(null)
  const [complaintDetailLoading, setComplaintDetailLoading] = useState(false)
  const [ownersReady, setOwnersReady] = useState(() => Boolean(readDataCache<AdminOwner[]>(ownersCacheKey)))
  const [usersReady, setUsersReady] = useState(() => Boolean(readDataCache<AdminUser[]>(usersCacheKey)))
  const [complaintsReady, setComplaintsReady] = useState(() => Boolean(readDataCache<AdminComplaint[]>(complaintsCacheKey)))
  const [administratorsReady, setAdministratorsReady] = useState(() => Boolean(readDataCache<AdminAdministrator[]>(administratorsCacheKey)))

  useEffect(() => {
    if (!sessionStorage.getItem('accessToken')) return
    let active = true
    const storedUser = getStoredAuthUser()
    const rolesPromise = storedUser ? Promise.resolve(storedUser.roles) : getCurrentUser().then((user) => user.roles)
    rolesPromise
      .then((roles) => {
        if (!roles.includes('ADMIN')) {
          window.location.replace(getRoleHome(roles))
          return null
        }
        return getAdminDashboard()
      })
      .then((dashboard) => {
        if (!active || !dashboard) return
        writeDataCache(dashboardCacheKey, dashboard)
        setData((current) => ({ ...current, dashboard }))
        setIsAdmin(true)
      })
      .catch((caught: unknown) => {
        if (!active) return
        if (caught instanceof ApiError && caught.status === 401) logout()
        if (caught instanceof ApiError && caught.status === 403) setIsAdmin(false)
        setError(
          caught instanceof ApiError && caught.status === 403
            ? 'Tài khoản hiện tại không có quyền Admin.'
            : caught instanceof Error
              ? caught.message
              : 'Không thể tải dữ liệu quản trị.',
        )
      })
      .finally(() => {
        if (active) {
          setLoading(false)
          setDashboardLoading(false)
        }
      })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    if (!isAdmin || !['owners', 'users'].includes(tab) || ownersReady) return
    let active = true
    getAdminOwners()
      .then((owners) => {
        if (active) {
          writeDataCache(ownersCacheKey, owners)
          setData((current) => ({ ...current, owners }))
          setOwnersReady(true)
        }
      })
      .catch((caught: unknown) => { if (active) setError(errorMessage(caught)) })
    return () => { active = false }
  }, [isAdmin, tab, ownersReady])

  useEffect(() => {
    if (!isAdmin || tab !== 'users') return
    let active = true
    const normalizedSearch = search.trim().toLocaleLowerCase()
    const queryCacheKey = `${usersCacheKey}${normalizedSearch}`
    const cachedUsers = readDataCache<AdminUser[]>(queryCacheKey)
    if (cachedUsers) {
      setData((current) => ({ ...current, users: cachedUsers }))
      setUsersReady(true)
    }
    const timer = window.setTimeout(() => {
      getAdminUsers(search)
        .then((users) => {
          if (active) {
            writeDataCache(queryCacheKey, users)
            setData((current) => ({ ...current, users }))
            setUsersReady(true)
          }
        })
        .catch((caught: unknown) => {
          if (active) setError(errorMessage(caught))
        })
    }, search ? 250 : 0)
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [isAdmin, tab, search])

  useEffect(() => {
    if (!isAdmin || tab !== 'complaints') return
    let active = true
    const queryCacheKey = getComplaintCacheKey(complaintsCachePrefix, complaintFilters)
    const cachedComplaints = readDataCache<AdminComplaint[]>(queryCacheKey)
    if (cachedComplaints) {
      setData((current) => ({ ...current, complaints: cachedComplaints }))
      setComplaintsReady(true)
    }
    const timer = window.setTimeout(() => {
      getAdminComplaints(complaintFilters)
        .then((complaints) => {
          if (active) {
            writeDataCache(queryCacheKey, complaints)
            setData((current) => ({ ...current, complaints }))
            setComplaintsReady(true)
          }
        })
        .catch((caught: unknown) => {
          if (active) setError(errorMessage(caught))
        })
    }, Object.keys(complaintFilters).length ? 200 : 0)
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [isAdmin, tab, complaintFilters])

  useEffect(() => {
    if (!isAdmin || tab !== 'complaints' || administratorsReady) return
    let active = true
    getAdminAdministrators()
      .then((administrators) => {
        if (!active) return
        writeDataCache(administratorsCacheKey, administrators)
        setData((current) => ({ ...current, administrators }))
        setAdministratorsReady(true)
      })
      .catch((caught: unknown) => { if (active) setError(errorMessage(caught)) })
    return () => { active = false }
  }, [isAdmin, tab, administratorsReady])

  const act = async (operation: () => Promise<unknown>, refresh: () => Promise<void>) => {
    setActing(true)
    setError('')
    try {
      await operation()
      await refresh()
    } catch (caught) {
      setError(errorMessage(caught))
      throw caught
    } finally {
      setActing(false)
    }
  }

  const showComplaint = async (complaintId: string) => {
    setComplaintDetailLoading(true)
    setSelectedComplaint(null)
    try {
      setSelectedComplaint(await getAdminComplaint(complaintId))
    } catch (caught) {
      setError(errorMessage(caught))
    } finally {
      setComplaintDetailLoading(false)
    }
  }

  const showUser = async (userId: string) => {
    setDetailLoading(true)
    setSelectedUser(readDataCache<AdminUserDetails>(userDetailCacheKey(adminCachePrefix, userId)) ?? null)
    try {
      const user = await getAdminUser(userId)
      writeDataCache(userDetailCacheKey(adminCachePrefix, userId), user)
      setSelectedUser(user)
    } catch (caught) {
      setError(errorMessage(caught))
    } finally {
      setDetailLoading(false)
    }
  }

  const changeAccountStatus = async (userId: string, status: 'ACTIVE' | 'LOCKED', reason?: string) => {
    setActing(true)
    setError('')
    try {
      const updated = await setUserStatus(userId, status, reason)
      try { sessionStorage.removeItem(userDetailCacheKey(adminCachePrefix, userId)) } catch { /* Ignore unavailable storage. */ }
      const updateUser = <T extends AdminUser>(user: T): T => user.id === userId
        ? { ...user, status: updated.status, lockedAt: updated.lockedAt, lockedReason: updated.lockedReason }
        : user
      setData((current) => {
        const next = {
          ...current,
          owners: current.owners.map(updateUser),
          users: current.users.map(updateUser),
          dashboard: {
            ...current.dashboard,
            recentUsers: current.dashboard.recentUsers.map((user) =>
              user.id === userId ? { ...user, status: updated.status } : user,
            ),
          },
        }
        writeDataCache(ownersCacheKey, next.owners)
        writeDataCache(`${usersCacheKey}${search.trim().toLocaleLowerCase()}`, next.users)
        writeDataCache(dashboardCacheKey, next.dashboard)
        return next
      })
      // Keep other cached searches consistent without waiting for extra API requests.
      try {
        for (let index = 0; index < sessionStorage.length; index += 1) {
          const key = sessionStorage.key(index)
          if (!key?.startsWith(usersCacheKey)) continue
          const cached = readDataCache<AdminUser[]>(key)
          if (cached) writeDataCache(key, cached.map(updateUser))
        }
      } catch { /* Storage may be unavailable; current view is already updated. */ }
    } catch (caught) {
      setError(errorMessage(caught))
    } finally {
      setActing(false)
    }
  }

  const reviewOwner = async (applicationId: string, status: 'APPROVED' | 'REJECTED', reason?: string) => {
    setActing(true)
    setError('')
    try {
      const result = await reviewOwnerApplication(applicationId, status, reason)
      const reviewedOwner = data.owners.find((owner) => owner.ownerApplications.some((application) => application.id === applicationId))
      if (reviewedOwner) {
        try { sessionStorage.removeItem(userDetailCacheKey(adminCachePrefix, reviewedOwner.id)) } catch { /* Ignore unavailable storage. */ }
      }
      setData((current) => {
        const wasPending = current.owners.some((owner) =>
          owner.ownerApplications.some((application) => application.id === applicationId && application.status === 'PENDING'),
        )
        const owners = current.owners.map((owner) => ({
          ...owner,
          ownerApplications: owner.ownerApplications.map((application) => application.id === applicationId
            ? { ...application, status: result.status, reviewReason: result.reviewReason }
            : application),
        }))
        const dashboard = {
          ...current.dashboard,
          totals: {
            ...current.dashboard.totals,
            pendingOwnerApplications: Math.max(
              0,
              current.dashboard.totals.pendingOwnerApplications - (wasPending ? 1 : 0),
            ),
          },
        }
        writeDataCache(ownersCacheKey, owners)
        writeDataCache(dashboardCacheKey, dashboard)
        return { ...current, owners, dashboard }
      })
    } catch (caught) {
      setError(errorMessage(caught))
    } finally {
      setActing(false)
    }
  }

  const refreshSelectedComplaint = async (complaintId: string, refreshDashboardData: boolean) => {
    const [complaints, details, dashboard] = await Promise.all([
      getAdminComplaints(complaintFilters),
      getAdminComplaint(complaintId),
      refreshDashboardData ? getAdminDashboard() : Promise.resolve(null),
    ])
    const queryCacheKey = getComplaintCacheKey(complaintsCachePrefix, complaintFilters)
    writeDataCache(queryCacheKey, complaints)
    setData((current) => ({ ...current, complaints, ...(dashboard ? { dashboard } : {}) }))
    setComplaintsReady(true)
    setSelectedComplaint(details)
    if (dashboard) writeDataCache(dashboardCacheKey, dashboard)
  }

  if (loading) return <div className="admin-loading">Đang tải trang quản trị…</div>
  if (!isAdmin) {
    return <RoleLoginPage message={error} />
  }

  const title = {
    dashboard: 'Dashboard tổng quan',
    owners: 'Quản lý chủ sân',
    users: 'Người dùng mới',
    complaints: 'Xử lý khiếu nại',
  }[tab]

  return (
    <div className="admin-shell">
      <aside className="admin-sidebar">
        <a className="admin-brand" href="/" aria-label="Sport Ground trang chủ">
          <span className="admin-brand-mark">S</span>
          <span><strong>SPORT</strong><small>GROUND ADMIN</small></span>
        </a>
        <div className="admin-nav-caption">MENU CHÍNH</div>
        <nav className="admin-nav" aria-label="Điều hướng quản trị">
          {NAV.map((item) => (
            <button
              type="button"
              key={item.id}
              className={tab === item.id ? 'is-active' : ''}
              onClick={() => setTab(item.id)}
            >
              <span className="admin-nav-icon" aria-hidden="true">{item.icon}</span>
              <span>{item.label}</span>
              {item.id === 'owners' && data.dashboard.totals.pendingOwnerApplications > 0 && (
                <b>{data.dashboard.totals.pendingOwnerApplications}</b>
              )}
            </button>
          ))}
        </nav>
        <div className="admin-sidebar-bottom">
          <span className="admin-avatar">AD</span>
          <span><strong>Quản trị viên</strong><small>Hệ thống Sport Ground</small></span>
          <button type="button" aria-label="Đăng xuất" onClick={() => { logout(); window.location.assign('/login') }}>
            ↪
          </button>
        </div>
      </aside>

      <main className="admin-main">
        <header className="admin-header">
          <div>
            <p className="admin-eyebrow">SPORT GROUND / QUẢN TRỊ</p>
            <h1>{title}</h1>
          </div>
          <div className="admin-header-right">
            <NotificationBell role="ADMIN" />
            {tab === 'users' && (
              <label className="admin-search">
                <span aria-hidden="true">⌕</span>
                <input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Tìm khách hàng hoặc chủ sân theo tên, email, số điện thoại"
                  aria-label="Tìm khách hàng hoặc chủ sân"
                />
              </label>
            )}
            <span className="admin-date">
              {new Intl.DateTimeFormat('vi-VN', { dateStyle: 'medium' }).format(new Date())}
            </span>
          </div>
        </header>

        {error && <p className="admin-error" role="alert">{error}</p>}
        {tab === 'dashboard' && (
          dashboardLoading && !readDataCache(dashboardCacheKey)
            ? <div className="admin-loading">Đang tải số liệu tổng quan…</div>
            : <DashboardPanel dashboard={data.dashboard} onNavigate={setTab} />
        )}
        {tab === 'owners' && (
          ownersReady ? <OwnersPanel
            items={data.owners}
            acting={acting}
            onView={showUser}
          onStatus={(id, status, reason) => { void changeAccountStatus(id, status, reason) }}
            onReview={(id, status, reason) => { void reviewOwner(id, status, reason) }}
          /> : <div className="admin-loading">Đang tải danh sách chủ sân…</div>
        )}
        {tab === 'users' && (
          ownersReady && usersReady ? <UsersPanel
            customers={data.users}
            owners={data.owners.filter((owner) => !search.trim() || [owner.name, owner.email, owner.phone ?? ''].some((value) => value.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase())))}
            acting={acting}
            onView={showUser}
            onStatus={(id, status, reason) => { void changeAccountStatus(id, status, reason) }}
          /> : <div className="admin-loading">Đang tải danh sách người dùng…</div>
        )}
        {tab === 'complaints' && (
          complaintsReady && administratorsReady ? <ComplaintsPanel
            items={data.complaints}
            administrators={data.administrators}
            filters={complaintFilters}
            onFiltersChange={setComplaintFilters}
            acting={acting}
            onOpen={showComplaint}
          /> : <div className="admin-loading">Đang tải khiếu nại…</div>
        )}
      </main>
      {(detailLoading || selectedUser) && (
        <UserDetailsDialog
          user={selectedUser}
          acting={acting}
          onClose={() => {
            setSelectedUser(null)
            setDetailLoading(false)
          }}
          onRestoreFields={(ownerId) => { void act(() => restoreOwnerFields(ownerId), async () => { setSelectedUser(await getAdminUser(ownerId)) }).catch(() => undefined) }}
        />
      )}
      {(complaintDetailLoading || selectedComplaint) && (
        <ComplaintDetailsDialog
          key={selectedComplaint
            ? `${selectedComplaint.id}:${selectedComplaint.status}:${selectedComplaint.assignedAdmin?.id ?? ''}:${selectedComplaint.resolution ?? ''}:${selectedComplaint.messages.length}`
            : 'loading'}
          item={selectedComplaint}
          administrators={data.administrators}
          loading={complaintDetailLoading}
          acting={acting}
          onClose={() => {
            setSelectedComplaint(null)
            setComplaintDetailLoading(false)
          }}
          onUpdate={(id, input) => act(() => updateAdminComplaint(id, input), () => refreshSelectedComplaint(id, true))}
          onMessage={(id, content, recipientLabel, attachmentUrl) =>
            act(() => sendAdminComplaintMessage(id, content, recipientLabel, attachmentUrl), () => refreshSelectedComplaint(id, false))
          }
        />
      )}
    </div>
  )
}

function getComplaintCacheKey(prefix: string, filters: AdminComplaintFilters) {
  const query = new URLSearchParams()
  for (const [key, value] of Object.entries(filters).sort(([left], [right]) => left.localeCompare(right))) {
    if (value) query.set(key, value)
  }
  return `${prefix}${query.toString() || 'default'}`
}

function userDetailCacheKey(prefix: string, userId: string) {
  return `${prefix}:user:${userId}`
}

function DashboardPanel({
  dashboard,
  onNavigate,
}: {
  dashboard: AdminDashboard
  onNavigate: (tab: Tab) => void
}) {
  const { totals } = dashboard
  const metrics = [
    { label: 'Tổng người dùng', value: totals.totalUsers, icon: '♙', tone: 'orange' },
    { label: 'Chủ sân', value: totals.totalOwners, icon: '⌂', tone: 'green' },
    { label: 'Cụm sân', value: totals.totalComplexes, icon: '▦', tone: 'blue' },
    { label: 'Sân con', value: totals.totalFields, icon: '▤', tone: 'purple' },
    { label: 'Đơn đặt sân', value: totals.totalBookings, icon: '✓', tone: 'gold' },
    { label: 'Doanh thu ghi nhận', value: formatCurrency(totals.totalRevenue), icon: '₫', tone: 'green' },
    { label: 'Khiếu nại', value: totals.totalComplaints, icon: '⚑', tone: 'red' },
    { label: 'Chờ duyệt chủ sân', value: totals.pendingOwnerApplications, icon: '◷', tone: 'orange' },
  ]

  return (
    <div className="admin-dashboard">
      <section className="admin-metrics" aria-label="Thông tin tổng quan">
        {metrics.map((metric) => (
          <article className="admin-metric-card" key={metric.label}>
            <div className={`admin-metric-icon tone-${metric.tone}`} aria-hidden="true">
              {metric.icon}
            </div>
            <p>{metric.label}</p>
            <strong>{metric.value}</strong>
          </article>
        ))}
      </section>

      <AnalyticsSection />

      <div className="admin-dashboard-columns">
        <section className="admin-panel">
          <div className="admin-panel-heading">
            <div><h2>Người dùng mới</h2><p>Tài khoản đăng ký gần đây</p></div>
            <button type="button" onClick={() => onNavigate('users')}>Xem danh sách</button>
          </div>
          <div className="admin-table-scroll">
            <table className="admin-table">
              <thead><tr><th>Tài khoản</th><th>Vai trò</th><th>Ngày đăng ký</th></tr></thead>
              <tbody>
                {dashboard.recentUsers.map((user) => (
                  <tr key={user.id}>
                    <td><strong>{user.name}</strong><small>{user.email}</small></td>
                    <td>{user.roles.map(({ role }) => role.name).join(', ') || '—'}</td>
                    <td>{formatDate(user.createdAt)}</td>
                  </tr>
                ))}
                {!dashboard.recentUsers.length && <EmptyRow colSpan={3} />}
              </tbody>
            </table>
          </div>
        </section>

        <section className="admin-panel">
          <div className="admin-panel-heading">
            <div><h2>Khiếu nại gần đây</h2><p>Theo dõi các yêu cầu hỗ trợ</p></div>
            <button type="button" onClick={() => onNavigate('complaints')}>Xử lý</button>
          </div>
          <div className="admin-recent-list">
            {dashboard.recentComplaints.map((complaint) => (
              <div className="admin-recent-item" key={complaint.id}>
                <span className="admin-recent-icon">⚑</span>
                <span><strong>{complaint.title}</strong><small>{complaint.user.name} · {complaint.booking?.bookingCode ?? 'Kháng nghị tài khoản'}</small></span>
                <StatusBadge status={complaint.status} />
              </div>
            ))}
            {!dashboard.recentComplaints.length && (
              <p className="admin-empty">Chưa có khiếu nại.</p>
            )}
          </div>
          {totals.pendingOwnerApplications > 0 && (
            <button className="admin-pending-callout" type="button" onClick={() => onNavigate('owners')}>
              {totals.pendingOwnerApplications} hồ sơ chủ sân đang chờ duyệt <span>→</span>
            </button>
          )}
        </section>
      </div>
    </div>
  )
}

function OwnersPanel({
  items,
  acting,
  onView,
  onStatus,
  onReview,
}: {
  items: AdminOwner[]
  acting: boolean
  onView: (id: string) => void
  onStatus: (id: string, status: 'ACTIVE' | 'LOCKED', reason?: string) => void
  onReview: (id: string, status: 'APPROVED' | 'REJECTED', reason?: string) => void
}) {
  return (
    <section className="admin-panel">
      <div className="admin-panel-heading">
        <div><h2>Danh sách chủ sân</h2><p>{items.length} tài khoản chủ sân gần đây</p></div>
      </div>
      <div className="admin-table-scroll">
        <table className="admin-table">
          <thead>
            <tr><th>Chủ sân</th><th>Ngày đăng ký</th><th>Cụm sân</th><th>Hồ sơ</th><th>Tài khoản</th><th>Thao tác</th></tr>
          </thead>
          <tbody>
            {items.map((owner) => {
              const application = owner.ownerApplications[0]
              return (
                <tr key={owner.id}>
                  <td>
                    <strong>{owner.name}</strong>
                    <small>{owner.email}</small>
                    <small>{owner.phone ?? 'Chưa có số điện thoại'}</small>
                    {application && <small>{application.businessName}</small>}
                  </td>
                  <td>{formatDate(application?.submittedAt ?? owner.createdAt)}</td>
                  <td>{owner._count.courtComplexes}</td>
                  <td><StatusBadge status={application?.status ?? 'NO_APPLICATION'} /></td>
                  <td><StatusBadge status={accountStatus(owner.status)} /></td>
                  <td>
                    <div className="admin-row-actions">
                      <button type="button" className="admin-action-secondary" onClick={() => onView(owner.id)}>Chi tiết</button>
                      {application?.status === 'PENDING' && (
                        <>
                          <button
                            type="button"
                            className="admin-action-approve"
                            disabled={acting}
                            onClick={() => onReview(application.id, 'APPROVED')}
                          >
                            Duyệt
                          </button>
                          <button
                            type="button"
                            className="admin-action-danger"
                            disabled={acting}
                            onClick={() => {
                              const reason = window.prompt('Nhập lý do từ chối hồ sơ:')
                              if (reason?.trim()) onReview(application.id, 'REJECTED', reason.trim())
                            }}
                          >
                            Từ chối
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        className={owner.status === 'ACTIVE' ? 'admin-action-danger' : 'admin-action-approve'}
                        disabled={acting}
                        onClick={() => {
                          const nextStatus = owner.status === 'ACTIVE' ? 'LOCKED' : 'ACTIVE'
                          const reason = nextStatus === 'LOCKED' ? lockReasonPrompt() : undefined
                          if (nextStatus === 'LOCKED' && !reason) return
                          onStatus(owner.id, nextStatus, reason)
                        }}
                      >
                        {owner.status === 'ACTIVE' ? 'Khóa' : 'Mở khóa'}
                      </button>
                    </div>
                    {application?.reviewReason && (
                      <small className="admin-review-reason">Lý do: {application.reviewReason}</small>
                    )}
                  </td>
                </tr>
              )
            })}
            {!items.length && <EmptyRow colSpan={6} />}
          </tbody>
        </table>
      </div>
    </section>
  )
}

function UsersPanel({
  customers,
  owners,
  acting,
  onView,
  onStatus,
}: {
  customers: AdminUser[]
  owners: AdminOwner[]
  acting: boolean
  onView: (id: string) => void
  onStatus: (id: string, status: 'ACTIVE' | 'LOCKED', reason?: string) => void
}) {
  const renderTable = (items: (AdminUser | AdminOwner)[], isOwner: boolean) => (
    <section className="admin-panel">
      <div className="admin-panel-heading">
        <div><h2>{isOwner ? 'Danh sách chủ sân' : 'Danh sách khách hàng'}</h2><p>{items.length} tài khoản phù hợp</p></div>
      </div>
      <div className="admin-table-scroll">
        <table className="admin-table">
          <thead><tr><th>Tài khoản</th>{isOwner && <th>Cụm sân</th>}<th>Ngày đăng ký</th><th>Trạng thái</th><th>Thao tác</th></tr></thead>
          <tbody>
            {items.map((user) => (
              <tr key={user.id}>
                <td><strong>{user.name}</strong><small>{user.email}</small><small>{user.phone ?? 'Chưa có số điện thoại'}</small></td>
                {isOwner && <td>{(user as AdminOwner)._count.courtComplexes}</td>}
                <td>{formatDate(user.createdAt)}</td>
                <td><StatusBadge status={accountStatus(user.status)} /></td>
                <td>
                  <div className="admin-row-actions">
                    <button type="button" className="admin-action-secondary" onClick={() => onView(user.id)}>Chi tiết</button>
                    <button
                      type="button"
                      className={user.status === 'ACTIVE' ? 'admin-action-danger' : 'admin-action-approve'}
                      disabled={acting}
                      onClick={() => {
                        const nextStatus = user.status === 'ACTIVE' ? 'LOCKED' : 'ACTIVE'
                        const reason = nextStatus === 'LOCKED' ? lockReasonPrompt() : undefined
                        if (nextStatus === 'LOCKED' && !reason) return
                        onStatus(user.id, nextStatus, reason)
                      }}
                    >
                      {user.status === 'ACTIVE' ? 'Khóa' : 'Mở khóa'}
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {!items.length && <EmptyRow colSpan={isOwner ? 5 : 4} />}
          </tbody>
        </table>
      </div>
    </section>
  )

  return (
    <div className="admin-user-lists">
      {renderTable(customers, false)}
      {renderTable(owners, true)}
    </div>
  )
}

function ComplaintsPanel({
  items,
  administrators,
  filters,
  onFiltersChange,
  acting,
  onOpen,
}: {
  items: AdminComplaint[]
  administrators: AdminAdministrator[]
  filters: AdminComplaintFilters
  onFiltersChange: (filters: AdminComplaintFilters) => void
  acting: boolean
  onOpen: (id: string) => void
}) {
  return (
    <>
      <section className="admin-panel admin-complaint-filters">
        <label>
          Tìm mã khiếu nại / mã đơn / tiêu đề
          <input
            value={filters.search ?? ''}
            onChange={(event) => onFiltersChange({ ...filters, search: event.target.value })}
          />
        </label>
        <label>
          Trạng thái
          <select
            value={filters.status ?? ''}
            onChange={(event) => onFiltersChange({ ...filters, status: event.target.value || undefined })}
          >
            <option value="">Tất cả trạng thái</option>
            <option value="OPEN">Mới tiếp nhận</option>
            <option value="IN_PROGRESS">Đang xử lý</option>
            <option value="WAITING_RESPONSE">Chờ phản hồi</option>
            <option value="RESOLVED">Đã giải quyết</option>
            <option value="CLOSED">Đã đóng</option>
            <option value="REJECTED">Từ chối</option>
          </select>
        </label>
        <label>
          Loại khiếu nại
          <select
            value={filters.category ?? ''}
            onChange={(event) => onFiltersChange({ ...filters, category: event.target.value || undefined })}
          >
            <option value="">Tất cả loại</option>
            <option value="SERVICE_NOT_PROVIDED">Không cung cấp sân</option>
            <option value="UNFAIR_BOOKING_REJECTION">Từ chối đặt sân</option>
            <option value="MISLEADING_LISTING">Thông tin sân sai lệch</option>
            <option value="SCHEDULE_DISPUTE">Tranh chấp thời gian</option>
            <option value="MISCONDUCT">Hành vi vi phạm</option>
            <option value="ACCOUNT_APPEAL">Kháng nghị tài khoản</option>
            <option value="OTHER">Khác</option>
          </select>
        </label>
        <label>
          Admin phụ trách
          <select
            value={filters.assignedAdminId ?? ''}
            onChange={(event) => onFiltersChange({ ...filters, assignedAdminId: event.target.value || undefined })}
          >
            <option value="">Tất cả Admin</option>
            <option value="unassigned">Chưa phân công</option>
            {administrators.map((admin) => (
              <option value={admin.id} key={admin.id}>{admin.name}</option>
            ))}
          </select>
        </label>
        <label>
          Từ ngày
          <input
            type="date"
            value={filters.from ?? ''}
            onChange={(event) => onFiltersChange({ ...filters, from: event.target.value || undefined })}
          />
        </label>
        <label>
          Đến ngày
          <input
            type="date"
            value={filters.to ?? ''}
            onChange={(event) => onFiltersChange({ ...filters, to: event.target.value || undefined })}
          />
        </label>
        <button type="button" className="admin-action-secondary" onClick={() => onFiltersChange({})}>
          Xóa bộ lọc
        </button>
      </section>
      <section className="admin-list">
        {items.map((item) => (
          <ComplaintCard key={item.id} item={item} acting={acting} onOpen={onOpen} />
        ))}
        {!items.length && <p className="admin-empty">Không có khiếu nại phù hợp bộ lọc.</p>}
      </section>
    </>
  )
}

function ComplaintCard({
  item,
  acting,
  onOpen,
}: {
  item: AdminComplaint
  acting: boolean
  onOpen: (id: string) => void
}) {
  return (
    <article className="admin-complaint-card">
      <div className="admin-complaint-top">
        <div>
          <span className="admin-complaint-id">#{item.id.slice(0, 8)}</span>
          <StatusBadge status={item.status} />
        </div>
        <time>{formatDate(item.createdAt)}</time>
      </div>
      <h2>{item.title}</h2>
      <p className="admin-complaint-description">{item.description}</p>
      <div className="admin-complaint-meta">
        <span>Người gửi: <strong>{item.user.name}</strong> · {item.user.email}</span>
        <span>Đơn đặt: <strong>{item.booking?.bookingCode ?? 'Không gắn đơn đặt'}</strong></span>
        <span>Chủ sân: <strong>{item.booking?.field.complex.owner.name ?? (item.category === 'ACCOUNT_APPEAL' ? item.user.name : '—')}</strong></span>
        <span>Phụ trách: <strong>{item.assignedAdmin?.name ?? 'Chưa phân công'}</strong></span>
        <span>Loại: <strong>{formatComplaintCategory(item.category)}</strong></span>
        {item.evidenceUrl && (
          <a href={item.evidenceUrl} target="_blank" rel="noreferrer">Xem ảnh minh chứng ↗</a>
        )}
      </div>
      <div className="admin-complaint-card-actions">
        <span>{item.messageCount ?? item.messages.length} tin nhắn · {item.historyCount ?? item.history.length} mốc lịch sử</span>
        <button type="button" className="admin-action-secondary" disabled={acting} onClick={() => onOpen(item.id)}>
          Mở hồ sơ xử lý
        </button>
      </div>
    </article>
  )
}

function ComplaintDetailsDialog({
  item,
  administrators,
  loading,
  acting,
  onClose,
  onUpdate,
  onMessage,
}: {
  item: AdminComplaint | null
  administrators: AdminAdministrator[]
  loading: boolean
  acting: boolean
  onClose: () => void
  onUpdate: (
    id: string,
    input: {
      status?: 'OPEN' | 'IN_PROGRESS' | 'WAITING_RESPONSE' | 'RESOLVED' | 'CLOSED' | 'REJECTED'
      resolution?: string
      assignedAdminId?: string | null
      note?: string
    },
  ) => Promise<void>
  onMessage: (
    id: string,
    content: string,
    recipientLabel?: 'CUSTOMER' | 'OWNER',
    attachmentUrl?: string,
  ) => Promise<void>
}) {
  const [status, setStatus] = useState(item?.status ?? '')
  const [resolution, setResolution] = useState(item?.resolution ?? '')
  const [assignedAdminId, setAssignedAdminId] = useState(item?.assignedAdmin?.id ?? '')
  const [note, setNote] = useState('')
  const [message, setMessage] = useState('')
  const [attachmentUrl, setAttachmentUrl] = useState('')
  const [recipientLabel, setRecipientLabel] = useState<'CUSTOMER' | 'OWNER' | ''>('')
  const [actionError, setActionError] = useState('')

  const submitMessage = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!item || !message.trim()) return
    setActionError('')
    try {
      await onMessage(
        item.id,
        message.trim(),
        recipientLabel || undefined,
        attachmentUrl.trim() || undefined,
      )
      setMessage('')
      setAttachmentUrl('')
      setRecipientLabel('')
    } catch (caught) {
      setActionError(errorMessage(caught))
    }
  }

  const saveUpdate = async () => {
    if (!item) return
    setActionError('')
    try {
      await onUpdate(item.id, {
        ...(status !== item.status ? { status: status as 'OPEN' | 'IN_PROGRESS' | 'WAITING_RESPONSE' | 'RESOLVED' | 'CLOSED' | 'REJECTED' } : {}),
        ...(resolution !== (item.resolution ?? '') ? { resolution: resolution.trim() } : {}),
        ...(assignedChanged ? { assignedAdminId: assignedAdminId || null } : {}),
        ...(note.trim() ? { note: note.trim() } : {}),
      })
    } catch (caught) {
      setActionError(errorMessage(caught))
    }
  }

  const statusOptions = item ? complaintStatusOptions(item.status) : []
  const needsResolution = status === 'RESOLVED'
  const assignedChanged = (item?.assignedAdmin?.id ?? '') !== assignedAdminId

  return (
    <div className="admin-modal-backdrop" onMouseDown={onClose}>
      <section
        className="admin-user-dialog admin-complaint-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="admin-complaint-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <button type="button" className="admin-dialog-close" onClick={onClose} aria-label="Đóng">×</button>
        {loading || !item ? (
          <p className="admin-dialog-loading">Đang tải hồ sơ khiếu nại…</p>
        ) : (
          <>
            <p className="admin-eyebrow">CHI TIẾT KHIẾU NẠI · {formatComplaintCategory(item.category)}</p>
            <div className="admin-complaint-detail-heading">
              <div>
                <h2 id="admin-complaint-title">{item.title}</h2>
                <small>#{item.id} · Gửi {formatDate(item.createdAt)}</small>
              </div>
              <StatusBadge status={item.status} />
            </div>
            <p className="admin-complaint-description">{item.description}</p>
            {item.evidenceUrl && (
              <a href={item.evidenceUrl} target="_blank" rel="noreferrer">Xem bằng chứng ban đầu ↗</a>
            )}

            <div className="admin-complaint-parties">
              <article>
                <h3>Người gửi</h3>
                <strong>{item.user.name}</strong>
                <span>{item.user.email} · {item.user.phone ?? 'Chưa có số điện thoại'}</span>
              </article>
              {item.booking ? (
                <>
                  <article>
                    <h3>Đơn đặt sân</h3>
                    <strong>{item.booking.bookingCode} · {formatStatus(item.booking.status)}</strong>
                    <span>{formatDate(item.booking.startAt)} – {formatDate(item.booking.endAt)}</span>
                    <span>{item.booking.field.complex.name} · {item.booking.field.name}</span>
                    <span>Tổng tiền: {formatCurrency(item.booking.totalPrice)}</span>
                  </article>
                  <article>
                    <h3>Khách hàng và chủ sân</h3>
                    <strong>Khách: {item.booking.user.name}</strong>
                    <span>{item.booking.user.email} · {item.booking.user.phone ?? 'Chưa có số điện thoại'}</span>
                    <strong>Chủ sân: {item.booking.field.complex.owner.name}</strong>
                    <span>{item.booking.field.complex.owner.email} · {item.booking.field.complex.owner.phone ?? 'Chưa có số điện thoại'}</span>
                  </article>
                  <article>
                    <h3>Khung giờ đặt</h3>
                    {item.booking.slots.map((slot) => (
                      <span key={slot.id}>
                        {formatDate(slot.startAt)} – {formatDate(slot.endAt)} · {formatCurrency(Number(slot.subtotal))}
                      </span>
                    ))}
                    {!item.booking.slots.length && <span>Không có chi tiết khung giờ.</span>}
                  </article>
                </>
              ) : (
                <article>
                  <h3>Liên quan</h3>
                  <strong>Kháng nghị khóa tài khoản chủ sân</strong>
                  <span>Không gắn với đơn đặt sân.</span>
                </article>
              )}
            </div>

            <section className="admin-complaint-manage">
              <h3>Phân công và trạng thái</h3>
              <label>
                Admin phụ trách
                <select value={assignedAdminId} onChange={(event) => setAssignedAdminId(event.target.value)}>
                  <option value="">Chưa phân công</option>
                  {administrators.map((admin) => (
                    <option value={admin.id} key={admin.id}>{admin.name} · {admin.email}</option>
                  ))}
                </select>
              </label>
              <label>
                Trạng thái
                <select value={status} onChange={(event) => setStatus(event.target.value)}>
                  {statusOptions.map((option) => (
                    <option value={option.value} key={option.value}>{option.label}</option>
                  ))}
                </select>
              </label>
              <label>
                Kết luận
                <textarea
                  value={resolution}
                  onChange={(event) => setResolution(event.target.value)}
                  rows={3}
                  maxLength={3000}
                  placeholder={needsResolution ? 'Bắt buộc trước khi giải quyết' : 'Ghi nhận kết luận khi đã xác minh'}
                />
              </label>
              <label>
                Ghi chú xử lý
                <input value={note} onChange={(event) => setNote(event.target.value)} maxLength={1000} />
              </label>
              <button
                type="button"
                className="admin-action-approve"
                disabled={
                  acting ||
                  (needsResolution && resolution.trim().length < 3) ||
                  (status === item.status && !assignedChanged && !note.trim() && resolution === (item.resolution ?? ''))
                }
                onClick={() => { void saveUpdate() }}
              >
                Lưu xử lý
              </button>
            </section>

            <section className="admin-complaint-thread">
              <h3>Trao đổi và bằng chứng</h3>
              {item.messages.map((entry) => (
                <article key={entry.id}>
                  <header><strong>{entry.sender.name}</strong><time>{formatDate(entry.createdAt)}</time></header>
                  <p>{entry.content}</p>
                  {entry.attachmentUrl && <a href={entry.attachmentUrl} target="_blank" rel="noreferrer">Mở bằng chứng ↗</a>}
                </article>
              ))}
              {!item.messages.length && <p className="admin-muted">Chưa có tin nhắn trao đổi.</p>}
              {!['RESOLVED', 'CLOSED', 'REJECTED'].includes(item.status) && (
                <form onSubmit={submitMessage}>
                  <label>
                    Tin nhắn / yêu cầu bổ sung
                    <textarea
                      value={message}
                      onChange={(event) => setMessage(event.target.value)}
                      rows={3}
                      minLength={1}
                      maxLength={4000}
                      required
                    />
                  </label>
                  <label>
                    Yêu cầu phản hồi từ
                    <select
                      value={recipientLabel}
                      disabled={item.status !== 'IN_PROGRESS'}
                      onChange={(event) => setRecipientLabel(event.target.value as 'CUSTOMER' | 'OWNER' | '')}
                    >
                      <option value="">Không yêu cầu phản hồi cụ thể</option>
                      {item.booking && <option value="CUSTOMER">Khách hàng</option>}
                      <option value="OWNER">Chủ sân</option>
                    </select>
                  </label>
                  <label>
                    Link bằng chứng (nếu có)
                    <input
                      type="url"
                      value={attachmentUrl}
                      onChange={(event) => setAttachmentUrl(event.target.value)}
                      placeholder="https://..."
                    />
                  </label>
                  <button type="submit" className="admin-action-secondary" disabled={acting || !message.trim()}>
                    {recipientLabel ? 'Gửi yêu cầu và chuyển sang chờ phản hồi' : 'Gửi tin nhắn'}
                  </button>
                  {item.status !== 'IN_PROGRESS' && (
                    <small>Đưa trạng thái sang “Đang xử lý” trước khi yêu cầu phản hồi.</small>
                  )}
                </form>
              )}
            </section>
            {actionError && <p className="admin-error" role="alert">{actionError}</p>}

            <section className="admin-complaint-history">
              <h3>Lịch sử xử lý</h3>
              {item.history.map((entry) => (
                <p key={entry.id}>
                  <time>{formatDate(entry.changedAt)}</time>
                  {' · '}{entry.changedByUser?.name ?? 'Hệ thống'} · {entry.oldStatus ?? '—'} → {entry.newStatus}
                  {entry.note ? ` · ${entry.note}` : ''}
                </p>
              ))}
            </section>
          </>
        )}
      </section>
    </div>
  )
}

function UserDetailsDialog({
  user,
  acting,
  onClose,
  onRestoreFields,
}: {
  user: AdminUserDetails | null
  acting: boolean
  onClose: () => void
  onRestoreFields: (ownerId: string) => void
}) {
  return (
    <div className="admin-modal-backdrop" onMouseDown={onClose}>
      <section
        className="admin-user-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="admin-user-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <button type="button" className="admin-dialog-close" onClick={onClose} aria-label="Đóng">×</button>
        {!user ? (
          <p className="admin-dialog-loading">Đang tải thông tin tài khoản…</p>
        ) : (
          <>
            <p className="admin-eyebrow">CHI TIẾT TÀI KHOẢN</p>
            <h2 id="admin-user-title">{user.name}</h2>
            <p className="admin-user-contact">{user.email} · {user.phone ?? 'Chưa có số điện thoại'}</p>
            <div className="admin-user-summary">
              <span><strong>{user.activityCounts.bookings}</strong> đơn đặt</span>
              <span><strong>{user.activityCounts.reviews}</strong> đánh giá</span>
              <span><strong>{user.activityCounts.complaints}</strong> khiếu nại</span>
            </div>
            <p className="admin-user-created">
              Vai trò: {user.roles.map(({ role }) => role.name).join(', ')} · Đăng ký {formatDate(user.createdAt)}
            </p>
            {!!user.statusHistory.length && (
              <section className="admin-lock-details">
                <strong>{user.status === 'ACTIVE' ? 'Lịch sử trạng thái tài khoản' : 'Tài khoản đang bị khóa'}</strong>
                {user.statusHistory.map((change) => (
                  <span key={change.id}>
                    {formatDate(change.changedAt)} · {change.changedByUser.name} · {formatStatus(change.oldStatus)} → {formatStatus(change.newStatus)}
                    {change.reason ? ` · ${change.reason}` : ''}
                  </span>
                ))}
              </section>
            )}
            {user.ownerImpact && (
              <section className="admin-owner-impact">
                <div>
                  <h3>Lịch đặt bị ảnh hưởng</h3>
                  <p>
                    {user.ownerImpact.upcomingConfirmedCount} lịch đã xác nhận sắp tới được giữ nguyên.
                    {' '}{user.ownerImpact.suspendedFields} sân đang tạm ngừng nhận đặt mới.
                  </p>
                </div>
                {user.status === 'ACTIVE' && user.ownerImpact.suspendedFields > 0 && (
                  <button
                    type="button"
                    className="admin-action-approve"
                    disabled={acting}
                    onClick={() => onRestoreFields(user.id)}
                  >
                    Khôi phục {user.ownerImpact.suspendedFields} sân
                  </button>
                )}
                {!!user.ownerImpact.upcomingConfirmedBookings.length && (
                  <div className="admin-owner-bookings">
                    {user.ownerImpact.upcomingConfirmedBookings.map((booking) => (
                      <div key={booking.id}>
                        <span>
                          <strong>{booking.bookingCode}</strong>
                          <small>{booking.customer.name} · {booking.field.complex.name} · {booking.field.name}</small>
                        </span>
                        <span>{formatDate(booking.startAt)} · {formatCurrency(booking.totalPrice)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}
            {user.ownerApplications[0] && (
              <section className="admin-owner-profile">
                <h3>Hồ sơ chủ sân</h3>
                <p>
                  <strong>{user.ownerApplications[0].businessName}</strong> · {user.ownerApplications[0].businessPhone}{' '}
                  <StatusBadge status={user.ownerApplications[0].status} />
                </p>
                <p>{user.ownerApplications[0].businessAddress}</p>
                {user.ownerApplications[0].description && <p>{user.ownerApplications[0].description}</p>}
                {user.ownerApplications[0].documentUrl && (
                  <a href={user.ownerApplications[0].documentUrl} target="_blank" rel="noreferrer">
                    Xem tài liệu hồ sơ ↗
                  </a>
                )}
                {user.ownerApplications[0].reviewReason && (
                  <p className="admin-owner-review-reason">Lý do xét duyệt: {user.ownerApplications[0].reviewReason}</p>
                )}
              </section>
            )}
            <h3>Hoạt động gần đây</h3>
            <div className="admin-activity-list">
              {user.bookings.map((booking) => (
                <div key={booking.id}>
                  <span><strong>{booking.bookingCode}</strong><small>{booking.field.complex.name} · {booking.field.name}</small></span>
                  <span>{formatStatus(booking.status)} · {formatCurrency(booking.totalPrice)}</span>
                </div>
              ))}
              {user.complaints.map((complaint) => (
                <div key={complaint.id}>
                  <span><strong>{complaint.title}</strong><small>Khiếu nại · {formatDate(complaint.createdAt)}</small></span>
                  <StatusBadge status={complaint.status} />
                </div>
              ))}
              {user.reviews.map((review) => (
                <div key={review.id}>
                  <span><strong>Đánh giá {review.complex.name}</strong><small>{review.comment ?? 'Không có nhận xét'} · {formatDate(review.createdAt)}</small></span>
                  <span>{review.rating}/5 ★</span>
                </div>
              ))}
              {!user.bookings.length && !user.complaints.length && !user.reviews.length && (
                <p className="admin-empty">Chưa có hoạt động nào.</p>
              )}
            </div>
          </>
        )}
      </section>
    </div>
  )
}

function StatusBadge({ status }: { status: string }) {
  return (
    <span className={`admin-status status-${status.toLowerCase()}`}>
      {formatStatus(status)}
    </span>
  )
}

function EmptyRow({ colSpan }: { colSpan: number }) {
  return <tr><td className="admin-table-empty" colSpan={colSpan}>Chưa có dữ liệu.</td></tr>
}

function accountStatus(status: string) {
  return status === 'ACTIVE' ? 'ACTIVE' : 'LOCKED'
}

function formatStatus(status: string) {
  return STATUS_LABELS[status] ?? status
}

function complaintStatusOptions(current: string) {
  const allowed: Record<string, string[]> = {
    OPEN: ['OPEN', 'IN_PROGRESS'],
    IN_PROGRESS: ['IN_PROGRESS', 'RESOLVED'],
    WAITING_RESPONSE: ['WAITING_RESPONSE', 'IN_PROGRESS', 'RESOLVED'],
    RESOLVED: ['RESOLVED', 'CLOSED'],
    CLOSED: ['CLOSED'],
    REJECTED: ['REJECTED', 'CLOSED'],
  }
  const labels: Record<string, string> = {
    OPEN: 'Mới tiếp nhận',
    IN_PROGRESS: 'Đang xử lý',
    WAITING_RESPONSE: 'Chờ phản hồi (chỉ qua yêu cầu tin nhắn)',
    RESOLVED: 'Đã giải quyết',
    CLOSED: 'Đã đóng',
    REJECTED: 'Từ chối (trạng thái cũ)',
  }
  return (allowed[current] ?? [current]).map((value) => ({ value, label: labels[value] ?? value }))
}

function formatComplaintCategory(category: string) {
  const labels: Record<string, string> = {
    SERVICE_NOT_PROVIDED: 'Không cung cấp sân',
    UNFAIR_BOOKING_REJECTION: 'Từ chối đơn không hợp lý',
    MISLEADING_LISTING: 'Thông tin sân không chính xác',
    SCHEDULE_DISPUTE: 'Tranh chấp thời gian',
    MISCONDUCT: 'Hành vi vi phạm',
    ACCOUNT_APPEAL: 'Kháng nghị tài khoản',
    OTHER: 'Khác',
  }
  return labels[category] ?? category
}

function lockReasonPrompt() {
  const reason = window.prompt('Nhập lý do khóa tài khoản (tối thiểu 3 ký tự):')
  if (!reason?.trim()) return undefined
  if (reason.trim().length < 3) {
    window.alert('Lý do khóa cần có ít nhất 3 ký tự.')
    return undefined
  }
  return reason.trim()
}

function formatCurrency(value: number) {
  return new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  }).format(value)
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat('vi-VN', { dateStyle: 'medium' }).format(new Date(value))
}

function errorMessage(error: unknown) {
  return error instanceof ApiError
    ? error.message
    : error instanceof Error
      ? error.message
      : 'Thao tác thất bại.'
}

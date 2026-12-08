import { useEffect, useState } from 'react'
import { ApiError } from '../../lib/api'
import { getCurrentUser, getRoleHome, logout } from '../auth/auth.api'
import { RoleLoginPage } from '../auth/RoleLoginPage'
import {
  getAdminComplaints,
  getAdminDashboard,
  getAdminOwners,
  getAdminUser,
  getAdminUsers,
  reviewOwnerApplication,
  setUserStatus,
  updateAdminComplaint,
  type AdminComplaint,
  type AdminDashboard,
  type AdminOwner,
  type AdminUser,
  type AdminUserDetails,
} from './admin.api'
import './admin.css'

type Tab = 'dashboard' | 'owners' | 'users' | 'complaints'
type DashboardData = {
  dashboard: AdminDashboard
  owners: AdminOwner[]
  users: AdminUser[]
  complaints: AdminComplaint[]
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
  RESOLVED: 'Đã giải quyết',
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
}

const NAV: { id: Tab; label: string; icon: string }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: '▦' },
  { id: 'owners', label: 'Quản lý chủ sân', icon: '⌂' },
  { id: 'users', label: 'Quản lý khách hàng', icon: '♙' },
  { id: 'complaints', label: 'Khiếu nại', icon: '⚑' },
]

export default function AdminApp() {
  const [data, setData] = useState<DashboardData>(EMPTY_DATA)
  const [tab, setTab] = useState<Tab>('dashboard')
  const [loading, setLoading] = useState(
    () => Boolean(sessionStorage.getItem('accessToken')),
  )
  const [isAdmin, setIsAdmin] = useState(false)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [acting, setActing] = useState(false)
  const [selectedUser, setSelectedUser] = useState<AdminUserDetails | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)

  useEffect(() => {
    if (!sessionStorage.getItem('accessToken')) return
    let active = true
    getCurrentUser()
      .then((user) => {
        if (!user.roles.includes('ADMIN')) {
          window.location.replace(getRoleHome(user.roles))
          return null
        }
        return loadAdminData()
      })
      .then((nextData) => {
        if (!active || !nextData) return
        setData(nextData)
        setIsAdmin(true)
      })
      .catch((caught: unknown) => {
        if (!active) return
        if (caught instanceof ApiError && caught.status === 401) logout()
        setError(
          caught instanceof ApiError && caught.status === 403
            ? 'Tài khoản hiện tại không có quyền Admin.'
            : caught instanceof Error
              ? caught.message
              : 'Không thể tải dữ liệu quản trị.',
        )
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    if (!isAdmin) return
    let active = true
    const timer = window.setTimeout(() => {
      getAdminUsers(search)
        .then((users) => {
          if (active) setData((current) => ({ ...current, users }))
        })
        .catch((caught: unknown) => {
          if (active) setError(errorMessage(caught))
        })
    }, 250)
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [isAdmin, search])

  const act = async (operation: () => Promise<unknown>) => {
    setActing(true)
    setError('')
    try {
      await operation()
      setData(await loadAdminData(search))
    } catch (caught) {
      setError(errorMessage(caught))
    } finally {
      setActing(false)
    }
  }

  const showUser = async (userId: string) => {
    setDetailLoading(true)
    setSelectedUser(null)
    try {
      setSelectedUser(await getAdminUser(userId))
    } catch (caught) {
      setError(errorMessage(caught))
    } finally {
      setDetailLoading(false)
    }
  }

  if (loading) return <div className="admin-loading">Đang tải trang quản trị…</div>
  if (!isAdmin) {
    return <RoleLoginPage message={error} />
  }

  const title = {
    dashboard: 'Dashboard tổng quan',
    owners: 'Quản lý chủ sân',
    users: 'Quản lý khách hàng',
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
            {tab === 'users' && (
              <label className="admin-search">
                <span aria-hidden="true">⌕</span>
                <input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Tìm tên, email, số điện thoại"
                  aria-label="Tìm khách hàng"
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
          <DashboardPanel
            dashboard={data.dashboard}
            onNavigate={setTab}
          />
        )}
        {tab === 'owners' && (
          <OwnersPanel
            items={data.owners}
            acting={acting}
            onView={showUser}
            onStatus={(id, status) => act(() => setUserStatus(id, status))}
            onReview={(id, status, reason) =>
              act(() => reviewOwnerApplication(id, status, reason))
            }
          />
        )}
        {tab === 'users' && (
          <UsersPanel
            items={data.users}
            acting={acting}
            onView={showUser}
            onStatus={(id, status) => act(() => setUserStatus(id, status))}
          />
        )}
        {tab === 'complaints' && (
          <ComplaintsPanel
            items={data.complaints}
            acting={acting}
            onUpdate={(id, status, resolution) =>
              act(() => updateAdminComplaint(id, status, resolution))
            }
          />
        )}
      </main>
      {(detailLoading || selectedUser) && (
        <UserDetailsDialog
          user={selectedUser}
          loading={detailLoading}
          onClose={() => {
            setSelectedUser(null)
            setDetailLoading(false)
          }}
        />
      )}
    </div>
  )
}

async function loadAdminData(search = ''): Promise<DashboardData> {
  const [dashboard, owners, users, complaints] = await Promise.all([
    getAdminDashboard(),
    getAdminOwners(),
    getAdminUsers(search),
    getAdminComplaints(),
  ])
  return { dashboard, owners, users, complaints }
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
                <span><strong>{complaint.title}</strong><small>{complaint.user.name} · {complaint.booking.bookingCode}</small></span>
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
  onStatus: (id: string, status: 'ACTIVE' | 'LOCKED') => void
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
                        onClick={() => onStatus(owner.id, owner.status === 'ACTIVE' ? 'LOCKED' : 'ACTIVE')}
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
  items,
  acting,
  onView,
  onStatus,
}: {
  items: AdminUser[]
  acting: boolean
  onView: (id: string) => void
  onStatus: (id: string, status: 'ACTIVE' | 'LOCKED') => void
}) {
  return (
    <section className="admin-panel">
      <div className="admin-panel-heading">
        <div><h2>Khách hàng</h2><p>{items.length} tài khoản phù hợp</p></div>
      </div>
      <div className="admin-table-scroll">
        <table className="admin-table">
          <thead><tr><th>Tài khoản</th><th>Ngày đăng ký</th><th>Trạng thái</th><th>Thao tác</th></tr></thead>
          <tbody>
            {items.map((user) => (
              <tr key={user.id}>
                <td><strong>{user.name}</strong><small>{user.email}</small><small>{user.phone ?? 'Chưa có số điện thoại'}</small></td>
                <td>{formatDate(user.createdAt)}</td>
                <td><StatusBadge status={accountStatus(user.status)} /></td>
                <td>
                  <div className="admin-row-actions">
                    <button type="button" className="admin-action-secondary" onClick={() => onView(user.id)}>Chi tiết</button>
                    <button
                      type="button"
                      className={user.status === 'ACTIVE' ? 'admin-action-danger' : 'admin-action-approve'}
                      disabled={acting}
                      onClick={() => onStatus(user.id, user.status === 'ACTIVE' ? 'LOCKED' : 'ACTIVE')}
                    >
                      {user.status === 'ACTIVE' ? 'Khóa' : 'Mở khóa'}
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {!items.length && <EmptyRow colSpan={4} />}
          </tbody>
        </table>
      </div>
    </section>
  )
}

function ComplaintsPanel({
  items,
  acting,
  onUpdate,
}: {
  items: AdminComplaint[]
  acting: boolean
  onUpdate: (id: string, status: ComplaintStatus, resolution: string) => void
}) {
  return (
    <section className="admin-list">
      {items.map((item) => (
        <ComplaintCard key={item.id} item={item} acting={acting} onUpdate={onUpdate} />
      ))}
      {!items.length && <p className="admin-empty">Chưa có khiếu nại.</p>}
    </section>
  )
}

type ComplaintStatus = 'OPEN' | 'IN_PROGRESS' | 'RESOLVED' | 'REJECTED'

function ComplaintCard({
  item,
  acting,
  onUpdate,
}: {
  item: AdminComplaint
  acting: boolean
  onUpdate: (id: string, status: ComplaintStatus, resolution: string) => void
}) {
  const [status, setStatus] = useState<ComplaintStatus>(
    isComplaintStatus(item.status) ? item.status : 'OPEN',
  )
  const [resolution, setResolution] = useState(item.resolution ?? '')
  const needsResolution = status === 'RESOLVED' || status === 'REJECTED'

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
        <span>Đơn đặt: <strong>{item.booking.bookingCode}</strong></span>
        <span>Phụ trách: <strong>{item.assignedAdmin?.name ?? 'Chưa phân công'}</strong></span>
        {item.evidenceUrl && (
          <a href={item.evidenceUrl} target="_blank" rel="noreferrer">Xem ảnh minh chứng ↗</a>
        )}
      </div>
      <div className="admin-complaint-controls">
        <label>
          Trạng thái
          <select
            value={status}
            onChange={(event) => {
              if (isComplaintStatus(event.target.value)) setStatus(event.target.value)
            }}
          >
            <option value="OPEN">Mới tiếp nhận</option>
            <option value="IN_PROGRESS">Đang xác minh</option>
            <option value="RESOLVED">Đã giải quyết</option>
            <option value="REJECTED">Từ chối</option>
          </select>
        </label>
        <label className="admin-resolution-field">
          Kết quả / ghi chú xử lý
          <input
            value={resolution}
            onChange={(event) => setResolution(event.target.value)}
            placeholder={needsResolution ? 'Bắt buộc khi đóng khiếu nại' : 'Ghi chú nội bộ'}
          />
        </label>
        <button
          type="button"
          className="admin-action-approve"
          disabled={acting || (needsResolution && resolution.trim().length < 3)}
          onClick={() => onUpdate(item.id, status, resolution)}
        >
          Lưu cập nhật
        </button>
      </div>
    </article>
  )
}

function UserDetailsDialog({
  user,
  loading,
  onClose,
}: {
  user: AdminUserDetails | null
  loading: boolean
  onClose: () => void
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
        {loading || !user ? (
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

function isComplaintStatus(value: string): value is ComplaintStatus {
  return value === 'OPEN' || value === 'IN_PROGRESS' || value === 'RESOLVED' || value === 'REJECTED'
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

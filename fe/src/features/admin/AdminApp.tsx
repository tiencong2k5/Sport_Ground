import { useEffect, useState } from 'react'
import { ApiError } from '../../lib/api'
import { logout } from '../auth/auth.api'
import { RoleLoginPage } from '../auth/RoleLoginPage'
import {
  getAdminComplaints,
  getAdminUsers,
  getOwnerApplications,
  reviewOwnerApplication,
  setUserStatus,
  updateAdminComplaint,
  type AdminComplaint,
  type AdminUser,
  type OwnerApplication,
} from './admin.api'
import './admin.css'

type Tab = 'applications' | 'users' | 'complaints'
type DashboardData = {
  users: AdminUser[]
  applications: OwnerApplication[]
  complaints: AdminComplaint[]
}

const EMPTY_DATA: DashboardData = { users: [], applications: [], complaints: [] }

export default function AdminApp() {
  const [data, setData] = useState<DashboardData>(EMPTY_DATA)
  const [tab, setTab] = useState<Tab>('applications')
  const [loading, setLoading] = useState(
    () => Boolean(sessionStorage.getItem('accessToken')),
  )
  const [isAdmin, setIsAdmin] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!sessionStorage.getItem('accessToken')) {
      return
    }
    loadAdminData()
      .then((nextData) => {
        setData(nextData)
        setIsAdmin(true)
      })
      .catch((caught: unknown) => {
        logout()
        setError(
          caught instanceof ApiError && caught.status === 403
            ? 'Tài khoản hiện tại không có quyền Admin.'
            : caught instanceof Error
              ? caught.message
              : 'Không thể tải dữ liệu quản trị.',
        )
      })
      .finally(() => setLoading(false))
  }, [])

  const act = async (operation: () => Promise<unknown>) => {
    setError('')
    try {
      await operation()
      setData(await loadAdminData())
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Thao tác thất bại.')
    }
  }

  if (loading) return <div className="admin-loading">Đang tải trang quản trị…</div>
  if (!isAdmin) {
    return (
      <>
        {error && <p className="admin-login-error" role="alert">{error}</p>}
        <RoleLoginPage initialRole="ADMIN" message={error} />
      </>
    )
  }

  return (
    <div className="admin-shell">
      <aside className="admin-sidebar">
        <a className="brand admin-brand" href="/">
          <span className="brand-mark">S</span>
          <span>sport<span className="brand-light">ground</span></span>
        </a>
        <p className="admin-caption">Quản trị hệ thống</p>
        <nav className="admin-nav" aria-label="Điều hướng quản trị">
          <button className={tab === 'applications' ? 'is-active' : ''} onClick={() => setTab('applications')}>
            Duyệt chủ sân <span>{data.applications.filter((item) => item.status === 'PENDING').length}</span>
          </button>
          <button className={tab === 'users' ? 'is-active' : ''} onClick={() => setTab('users')}>
            Người dùng <span>{data.users.length}</span>
          </button>
          <button className={tab === 'complaints' ? 'is-active' : ''} onClick={() => setTab('complaints')}>
            Khiếu nại <span>{data.complaints.filter((item) => item.status === 'OPEN').length}</span>
          </button>
        </nav>
        <button className="admin-signout" onClick={() => { logout(); setIsAdmin(false) }}>
          Đăng xuất
        </button>
      </aside>

      <main className="admin-main">
        <header className="admin-header">
          <div>
            <p className="admin-eyebrow">SPORT GROUND / ADMIN</p>
            <h1>{tabTitle(tab)}</h1>
          </div>
          <a href="/">Về trang chủ</a>
        </header>
        {error && <p className="admin-error" role="alert">{error}</p>}
        {tab === 'applications' && (
          <ApplicationsPanel
            items={data.applications}
            onReview={(id, status) =>
              act(() => reviewOwnerApplication(id, status, status === 'REJECTED' ? 'Hồ sơ chưa đáp ứng yêu cầu.' : undefined))
            }
          />
        )}
        {tab === 'users' && (
          <UsersPanel
            items={data.users}
            onStatus={(id, status) => act(() => setUserStatus(id, status))}
          />
        )}
        {tab === 'complaints' && (
          <ComplaintsPanel
            items={data.complaints}
            onUpdate={(id, status, resolution) => act(() => updateAdminComplaint(id, status, resolution))}
          />
        )}
      </main>
    </div>
  )
}

async function loadAdminData(): Promise<DashboardData> {
  const [users, applications, complaints] = await Promise.all([
    getAdminUsers(),
    getOwnerApplications(),
    getAdminComplaints(),
  ])
  return { users, applications, complaints }
}

function tabTitle(tab: Tab) {
  if (tab === 'applications') return 'Hồ sơ chủ sân'
  if (tab === 'users') return 'Quản lý người dùng'
  return 'Xử lý khiếu nại'
}

function ApplicationsPanel({
  items,
  onReview,
}: {
  items: OwnerApplication[]
  onReview: (id: string, status: 'APPROVED' | 'REJECTED') => void
}) {
  return (
    <section className="admin-list">
      {items.length === 0 && <p className="admin-empty">Chưa có hồ sơ chủ sân.</p>}
      {items.map((item) => (
        <article className="admin-card" key={item.id}>
          <div className="admin-card-heading">
            <div><h2>{item.businessName}</h2><span className={`admin-status status-${item.status.toLowerCase()}`}>{item.status}</span></div>
            <time>{new Date(item.submittedAt).toLocaleDateString('vi-VN')}</time>
          </div>
          <p><strong>{item.representativeName}</strong> · {item.user.email} · {item.businessPhone}</p>
          <p>{item.businessAddress}</p>
          {item.reviewReason && <p className="admin-muted">Ghi chú: {item.reviewReason}</p>}
          {item.status === 'PENDING' && (
            <div className="admin-actions">
              <button className="button-approve" onClick={() => onReview(item.id, 'APPROVED')}>Duyệt hồ sơ</button>
              <button className="button-reject" onClick={() => onReview(item.id, 'REJECTED')}>Từ chối</button>
            </div>
          )}
        </article>
      ))}
    </section>
  )
}

function UsersPanel({
  items,
  onStatus,
}: {
  items: AdminUser[]
  onStatus: (id: string, status: 'ACTIVE' | 'BLOCKED') => void
}) {
  return (
    <div className="admin-table-wrap">
      <table className="admin-table">
        <thead><tr><th>Tài khoản</th><th>Vai trò</th><th>Trạng thái</th><th>Thao tác</th></tr></thead>
        <tbody>
          {items.map((user) => (
            <tr key={user.id}>
              <td><strong>{user.name}</strong><small>{user.email}</small><small>{user.phone ?? 'Chưa có số điện thoại'}</small></td>
              <td>{user.roles.map(({ role }) => role.name).join(', ')}</td>
              <td><span className={`admin-status status-${user.status.toLowerCase()}`}>{user.status}</span></td>
              <td>
                <button
                  className={user.status === 'ACTIVE' ? 'button-reject' : 'button-approve'}
                  onClick={() => onStatus(user.id, user.status === 'ACTIVE' ? 'BLOCKED' : 'ACTIVE')}
                >
                  {user.status === 'ACTIVE' ? 'Khóa' : 'Mở khóa'}
                </button>
              </td>
            </tr>
          ))}
          {items.length === 0 && <tr><td colSpan={4}>Chưa có tài khoản.</td></tr>}
        </tbody>
      </table>
    </div>
  )
}

function ComplaintsPanel({
  items,
  onUpdate,
}: {
  items: AdminComplaint[]
  onUpdate: (id: string, status: 'OPEN' | 'IN_PROGRESS' | 'RESOLVED' | 'REJECTED', resolution: string) => void
}) {
  return (
    <section className="admin-list">
      {items.length === 0 && <p className="admin-empty">Chưa có khiếu nại.</p>}
      {items.map((item) => (
        <ComplaintCard key={item.id} item={item} onUpdate={onUpdate} />
      ))}
    </section>
  )
}

function ComplaintCard({
  item,
  onUpdate,
}: {
  item: AdminComplaint
  onUpdate: (id: string, status: 'OPEN' | 'IN_PROGRESS' | 'RESOLVED' | 'REJECTED', resolution: string) => void
}) {
  type ComplaintStatus = 'OPEN' | 'IN_PROGRESS' | 'RESOLVED' | 'REJECTED'
  const isComplaintStatus = (value: string): value is ComplaintStatus =>
    value === 'OPEN' ||
    value === 'IN_PROGRESS' ||
    value === 'RESOLVED' ||
    value === 'REJECTED'
  const [status, setStatus] = useState<ComplaintStatus>(
    isComplaintStatus(item.status) ? item.status : 'OPEN',
  )
  const [resolution, setResolution] = useState(item.resolution ?? '')
  return (
    <article className="admin-card">
      <div className="admin-card-heading">
        <div><h2>{item.title}</h2><span className={`admin-status status-${item.status.toLowerCase()}`}>{item.status}</span></div>
        <time>{new Date(item.createdAt).toLocaleDateString('vi-VN')}</time>
      </div>
      <p>{item.description}</p>
      <p className="admin-muted">Người gửi: {item.user.name} · Đơn: {item.booking.bookingCode}</p>
      {item.evidenceUrl && <a href={item.evidenceUrl} target="_blank" rel="noreferrer">Xem minh chứng</a>}
      <div className="admin-complaint-controls">
        <select
          value={status}
          onChange={(event) => {
            if (isComplaintStatus(event.target.value)) setStatus(event.target.value)
          }}
        >
          <option value="OPEN">Mới tiếp nhận</option>
          <option value="IN_PROGRESS">Đang xử lý</option>
          <option value="RESOLVED">Đã giải quyết</option>
          <option value="REJECTED">Từ chối</option>
        </select>
        <input value={resolution} onChange={(event) => setResolution(event.target.value)} placeholder="Ghi chú xử lý" />
        <button className="button-approve" onClick={() => onUpdate(item.id, status, resolution)}>
          Lưu cập nhật
        </button>
      </div>
    </article>
  )
}

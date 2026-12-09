import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { ApiError, apiRequest } from '../../lib/api'
import { readDataCache, writeDataCache } from '../../lib/data-cache'
import { getMyBookings, type BookingHistoryItem } from '../bookings/bookings.api'
import { getStoredAuthUser } from '../auth/auth.api'
import './complaints.css'

export interface ComplaintRecord {
  id: string
  bookingId: string | null
  category: string
  title: string
  description: string
  evidenceUrl: string | null
  status: string
  resolution: string | null
  createdAt: string
  user: { id: string; name: string; email: string; phone: string | null }
  assignedAdmin: { id: string; name: string; email: string } | null
  booking: {
    id: string
    bookingCode: string
    status: string
    startAt: string
    endAt: string
    totalPrice: number
    user: { id: string; name: string; email: string; phone: string | null }
    field: {
      id: string
      name: string
      complex: {
        id: string
        name: string
        address: string
        ownerId: string
        owner: { id: string; name: string; email: string; phone: string | null }
      }
    }
    slots: { id: string; startAt: string; endAt: string; subtotal: number }[]
  } | null
  history: {
    id: string
    oldStatus: string | null
    newStatus: string
    note: string | null
    changedAt: string
    changedByUser: { id: string; name: string; email: string } | null
  }[]
  messages: {
    id: string
    content: string
    attachmentUrl: string | null
    createdAt: string
    sender: { id: string; name: string; email: string }
  }[]
  messageCount?: number
  historyCount?: number
}

type Props = { mode: 'customer' | 'owner' }

const CATEGORY_LABELS: Record<string, string> = {
  SERVICE_NOT_PROVIDED: 'Không cung cấp sân',
  UNFAIR_BOOKING_REJECTION: 'Từ chối đơn không hợp lý',
  MISLEADING_LISTING: 'Thông tin sân không chính xác',
  SCHEDULE_DISPUTE: 'Tranh chấp thời gian',
  MISCONDUCT: 'Hành vi vi phạm',
  ACCOUNT_APPEAL: 'Kháng nghị tài khoản',
  OTHER: 'Khác',
}

const STATUS_LABELS: Record<string, string> = {
  OPEN: 'Mới tiếp nhận',
  IN_PROGRESS: 'Đang xác minh',
  WAITING_RESPONSE: 'Chờ phản hồi',
  RESOLVED: 'Đã giải quyết',
  CLOSED: 'Đã đóng',
  REJECTED: 'Từ chối',
}

export function ComplaintCenter({ mode }: Props) {
  const userId = getStoredAuthUser()?.id ?? 'unknown'
  const complaintsCacheKey = `sport-ground:complaints:${mode}:${userId}`
  const bookingsCacheKey = `sport-ground:complaint-bookings:${userId}`
  const [complaints, setComplaints] = useState<ComplaintRecord[]>(() => readDataCache<ComplaintRecord[]>(complaintsCacheKey) ?? [])
  const [bookings, setBookings] = useState<BookingHistoryItem[]>(() => readDataCache<BookingHistoryItem[]>(bookingsCacheKey) ?? [])
  const [loading, setLoading] = useState(() => !readDataCache<ComplaintRecord[]>(complaintsCacheKey))
  const [bookingsLoading, setBookingsLoading] = useState(() => mode === 'customer' && !readDataCache<BookingHistoryItem[]>(bookingsCacheKey))
  const [acting, setActing] = useState(false)
  const [error, setError] = useState('')

  const reloadComplaints = useCallback(async () => {
    const nextComplaints = await apiRequest<ComplaintRecord[]>('/complaints', { authenticated: true })
    setComplaints(nextComplaints)
    writeDataCache(complaintsCacheKey, nextComplaints)
    setLoading(false)
  }, [complaintsCacheKey])

  const reloadBookings = useCallback(async () => {
    if (mode !== 'customer') return
    const { items } = await getMyBookings({ scope: 'all', limit: 50 })
    setBookings(items)
    writeDataCache(bookingsCacheKey, items)
    setBookingsLoading(false)
  }, [mode, bookingsCacheKey])

  const reload = useCallback(async () => {
    await Promise.all([reloadComplaints(), reloadBookings()])
  }, [reloadComplaints, reloadBookings])

  useEffect(() => {
    let active = true
    Promise.resolve()
      .then(reload)
      .catch((caught: unknown) => {
        if (active) setError(errorMessage(caught))
      })
      .finally(() => {
        if (active) {
          setLoading(false)
          setBookingsLoading(false)
        }
      })
    return () => { active = false }
  }, [reload])

  const act = async (operation: () => Promise<unknown>) => {
    setActing(true)
    setError('')
    try {
      await operation()
      await reloadComplaints()
    } catch (caught) {
      setError(errorMessage(caught))
      throw caught
    } finally {
      setActing(false)
    }
  }

  const createComplaint = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const formElement = event.currentTarget
    const form = new FormData(formElement)
    void act(() =>
      apiRequest('/complaints', {
        method: 'POST',
        authenticated: true,
        body: JSON.stringify({
          bookingId: String(form.get('bookingId') ?? ''),
          category: String(form.get('category') ?? 'OTHER'),
          title: String(form.get('title') ?? '').trim(),
          description: String(form.get('description') ?? '').trim(),
          evidenceUrl: String(form.get('evidenceUrl') ?? '').trim() || undefined,
        }),
      }),
    ).then(() => formElement.reset()).catch(() => undefined)
  }

  return (
    <section className="complaint-center">
      <header className="complaint-center-heading">
        <p className="complaint-eyebrow">SPORT GROUND / HỖ TRỢ</p>
        <h1>{mode === 'customer' ? 'Khiếu nại và hỗ trợ' : 'Trao đổi khiếu nại'}</h1>
        <p>
          {mode === 'customer'
            ? 'Gửi vấn đề liên quan đến đơn đặt và theo dõi quá trình xác minh.'
            : 'Xem nội dung, bằng chứng và phản hồi các khiếu nại liên quan đến sân của bạn.'}
        </p>
      </header>
      {error && <p className="complaint-error" role="alert">{error}</p>}

      {mode === 'customer' && (
        <form className="complaint-create-form" onSubmit={createComplaint}>
          <h2>Gửi khiếu nại mới</h2>
          <label>
            Đơn đặt sân
            <select name="bookingId" required defaultValue="">
              {bookingsLoading && <option value="" disabled>Đang tải đơn đặt sân…</option>}
              <option value="" disabled>Chọn đơn đặt liên quan</option>
              {bookings.map((booking) => (
                <option key={booking.id} value={booking.id}>
                  {booking.bookingCode ?? booking.id.slice(0, 8).toUpperCase()} · {booking.field.name} · {formatDate(booking.startAt)}
                </option>
              ))}
            </select>
          </label>
          <label>
            Loại khiếu nại
            <select name="category" defaultValue="OTHER">
              {Object.entries(CATEGORY_LABELS)
                .filter(([value]) => value !== 'ACCOUNT_APPEAL')
                .map(([value, label]) => <option value={value} key={value}>{label}</option>)}
            </select>
          </label>
          <label>
            Tiêu đề
            <input name="title" minLength={3} maxLength={200} required />
          </label>
          <label>
            Mô tả chi tiết
            <textarea name="description" rows={4} minLength={10} maxLength={5000} required />
          </label>
          <label>
            Link ảnh/bằng chứng (nếu có)
            <input name="evidenceUrl" type="url" placeholder="https://..." />
          </label>
          <button type="submit" disabled={acting || bookings.length === 0}>
            {acting ? 'Đang gửi…' : 'Gửi khiếu nại'}
          </button>
          {!bookings.length && <small>Cần có đơn đặt sân để gửi khiếu nại.</small>}
        </form>
      )}

      <div className="complaint-center-list">
        <h2>{mode === 'customer' ? 'Khiếu nại của bạn' : 'Khiếu nại liên quan đến sân'}</h2>
        {loading && !complaints.length && <p className="complaint-muted">Đang tải khiếu nại…</p>}
        {complaints.map((complaint) => (
          <ComplaintThread
            key={complaint.id}
            item={complaint}
            acting={acting}
            onSend={(content, attachmentUrl) =>
              act(() =>
                apiRequest(`/complaints/${complaint.id}/messages`, {
                  method: 'POST',
                  authenticated: true,
                  body: JSON.stringify({ content, attachmentUrl: attachmentUrl || undefined }),
                }),
              )
            }
          />
        ))}
        {!loading && !complaints.length && <p className="complaint-empty">Chưa có khiếu nại nào.</p>}
      </div>
    </section>
  )
}

export function ComplaintThread({
  item,
  acting,
  onSend,
}: {
  item: ComplaintRecord
  acting: boolean
  onSend: (content: string, attachmentUrl: string) => Promise<void>
}) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const canReply = !['RESOLVED', 'CLOSED', 'REJECTED'].includes(item.status)

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const formElement = event.currentTarget
    const content = String(form.get('content') ?? '').trim()
    const attachmentUrl = String(form.get('attachmentUrl') ?? '').trim()
    setBusy(true)
    setError('')
    try {
      await onSend(content, attachmentUrl)
      formElement.reset()
    } catch (caught) {
      setError(errorMessage(caught))
    } finally {
      setBusy(false)
    }
  }

  return (
    <article className="complaint-thread">
      <header>
        <div>
          <span className="complaint-id">#{item.id.slice(0, 8)}</span>
          <span className={`complaint-status complaint-status--${item.status.toLowerCase()}`}>
            {STATUS_LABELS[item.status] ?? item.status}
          </span>
        </div>
        <time>{formatDate(item.createdAt)}</time>
      </header>
      <h3>{item.title}</h3>
      <p className="complaint-category">{CATEGORY_LABELS[item.category] ?? item.category}</p>
      <p className="complaint-description">{item.description}</p>
      {item.evidenceUrl && (
        <a href={item.evidenceUrl} target="_blank" rel="noreferrer">Xem bằng chứng ban đầu ↗</a>
      )}
      <div className="complaint-context">
        <span>Người gửi: {item.user.name}</span>
        {item.booking ? (
          <>
            <span>Đơn: {item.booking.bookingCode} · {formatDate(item.booking.startAt)}</span>
            <span>Sân: {item.booking.field.complex.name} · {item.booking.field.name}</span>
            <span>Chủ sân: {item.booking.field.complex.owner.name}</span>
          </>
        ) : <span>Không gắn với đơn đặt sân</span>}
        <span>Admin phụ trách: {item.assignedAdmin?.name ?? 'Chưa phân công'}</span>
      </div>
      {item.resolution && (
        <p className="complaint-resolution"><strong>Kết luận:</strong> {item.resolution}</p>
      )}

      <section className="complaint-thread-content">
        <h4>Trao đổi</h4>
        {item.messages.map((message) => (
          <div className="complaint-message" key={message.id}>
            <div><strong>{message.sender.name}</strong><time>{formatDate(message.createdAt)}</time></div>
            <p>{message.content}</p>
            {message.attachmentUrl && (
              <a href={message.attachmentUrl} target="_blank" rel="noreferrer">Mở tệp đính kèm ↗</a>
            )}
          </div>
        ))}
        {!item.messages.length && <p className="complaint-muted">Chưa có tin nhắn trao đổi.</p>}
      </section>

      <details className="complaint-history">
        <summary>Lịch sử xử lý ({item.history.length})</summary>
        {item.history.map((entry) => (
          <p key={entry.id}>
            <time>{formatDate(entry.changedAt)}</time>
            {' · '}{entry.changedByUser?.name ?? 'Hệ thống'}: {entry.note ?? entry.newStatus}
          </p>
        ))}
      </details>

      {canReply && (
        <form className="complaint-reply-form" onSubmit={submit}>
          <label>
            Phản hồi
            <textarea name="content" rows={3} maxLength={4000} required />
          </label>
          <label>
            Link bằng chứng (nếu có)
            <input name="attachmentUrl" type="url" placeholder="https://..." />
          </label>
          {error && <p className="complaint-error" role="alert">{error}</p>}
          <button type="submit" disabled={acting || busy}>{busy ? 'Đang gửi…' : 'Gửi phản hồi'}</button>
        </form>
      )}
    </article>
  )
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat('vi-VN', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
}

function errorMessage(error: unknown) {
  return error instanceof ApiError
    ? error.message
    : error instanceof Error
      ? error.message
      : 'Không thể thực hiện thao tác.'
}

import { useCallback, useEffect, useState } from 'react'
import { formatDate, formatPrice, formatTime } from '../../lib/format'
import { AuthPanel } from '../auth/AuthPanel'
import { useCurrentUser } from '../auth/auth.api'
import { ReviewForm } from '../reviews/ReviewForm'
import {
  cancelBooking,
  getCachedMyBookings,
  getMyBookings,
  type BookingHistory,
  type BookingHistoryItem,
  type BookingHistoryQuery,
} from './bookings.api'
import './BookingHistoryPage.css'

const SCOPES: { value: NonNullable<BookingHistoryQuery['scope']>; label: string }[] = [
  { value: 'upcoming', label: 'Sắp tới' },
  { value: 'past', label: 'Đã qua' },
  { value: 'all', label: 'Tất cả' },
]

const STATUS_LABEL: Record<BookingHistoryItem['status'], string> = {
  HOLD: 'Đang giữ chỗ',
  PENDING: 'Chờ xác nhận',
  CONFIRMED: 'Đã xác nhận',
  COMPLETED: 'Hoàn thành',
  CANCELLED: 'Đã hủy',
  REJECTED: 'Bị từ chối',
}

const PAGE_SIZE = 10

export function BookingHistoryPage() {
  const user = useCurrentUser()
  const [scope, setScope] = useState<NonNullable<BookingHistoryQuery['scope']>>('upcoming')
  const [status, setStatus] = useState<BookingHistoryQuery['status'] | ''>('')
  const [page, setPage] = useState(1)
  const [data, setData] = useState<BookingHistory | null>(() => getCachedMyBookings({ scope: 'upcoming', page: 1, limit: PAGE_SIZE }) ?? null)
  const [error, setError] = useState<string | null>(null)
  const [cancellingId, setCancellingId] = useState<string | null>(null)
  const [cancelReason, setCancelReason] = useState('')
  const [reviewingId, setReviewingId] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)

  const reload = useCallback(() => setReloadKey((key) => key + 1), [])

  useEffect(() => {
    if (!user) return
    let active = true
    const query = { scope, status: status || undefined, page, limit: PAGE_SIZE }
    const cached = getCachedMyBookings(query)
    if (cached) setData(cached)
    getMyBookings(query)
      .then((result) => {
        if (!active) return
        setData(result)
        setError(null)
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : 'Không tải được lịch sử.')
      })
    return () => {
      active = false
    }
  }, [user, scope, status, page, reloadKey])

  async function handleCancel(booking: BookingHistoryItem) {
    try {
      await cancelBooking(booking.id, cancelReason.trim())
      setCancellingId(null)
      setCancelReason('')
      reload()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không hủy được đơn.')
    }
  }

  if (!user) {
    return (
      <section className="booking-history">
        <h1 className="history-title">Lịch sử đặt sân</h1>
        <div className="history-auth">
          <AuthPanel title="Đăng nhập để xem lịch sử đặt sân" />
        </div>
      </section>
    )
  }

  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.limit)) : 1

  return (
    <section className="booking-history">
      <h1 className="history-title">Lịch sử đặt sân</h1>
      <p className="history-meta">Bạn có thể đánh giá sau khi lượt chơi hoàn thành. <button type="button" className="history-inline-link" onClick={() => { setScope('past'); setStatus('COMPLETED'); setPage(1) }}>Xem lịch đã hoàn thành</button></p>

      <div className="history-filters">
        <div className="auth-tabs" role="tablist">
          {SCOPES.map((item) => (
            <button
              type="button"
              role="tab"
              key={item.value}
              aria-selected={scope === item.value}
              onClick={() => {
                setScope(item.value)
                setPage(1)
              }}
            >
              {item.label}
            </button>
          ))}
        </div>
        <label className="search-field">
          <span>Trạng thái</span>
          <select
            value={status}
            onChange={(event) => {
              setStatus(event.target.value as BookingHistoryQuery['status'] | '')
              setPage(1)
            }}
          >
            <option value="">Tất cả</option>
            <option value="PENDING">Chờ xác nhận</option>
            <option value="CONFIRMED">Đã xác nhận</option>
            <option value="COMPLETED">Hoàn thành</option>
            <option value="CANCELLED">Đã hủy</option>
            <option value="REJECTED">Bị từ chối</option>
          </select>
        </label>
      </div>

      {error && <p className="search-error" role="alert">{error}</p>}

      {data && data.items.length === 0 && (
        <p className="search-empty">
          Chưa có đơn đặt sân nào. <a href="#/">Tìm sân ngay</a>
        </p>
      )}

      <div className="history-list">
        {data?.items.map((booking) => (
          <article className="history-card" key={booking.id}>
            <div className="history-main">
              <span className={`status-badge status-badge--${booking.status.toLowerCase()}`}>
                {STATUS_LABEL[booking.status]}
              </span>
              <h3>
                <a href={`#/fields/${booking.field.id}`}>{booking.field.name}</a>
              </h3>
              <p>
                {formatDate(booking.startAt)} · {formatTime(booking.startAt)}–{formatTime(booking.endAt)}
              </p>
              <p className="history-meta">{booking.field.location}</p>
              {booking.cancelReason && (
                <p className="history-meta">Lý do hủy: {booking.cancelReason}</p>
              )}
            </div>
            <div className="history-side">
              <strong>{formatPrice(booking.totalPrice)}</strong>
              {booking.canCancel && cancellingId !== booking.id && (
                <button
                  type="button"
                  className="reset-button"
                  onClick={() => {
                    setCancellingId(booking.id)
                    setCancelReason('')
                  }}
                >
                  Hủy đặt
                </button>
              )}
              {booking.review && (
                <span
                  className="review-stars"
                  aria-label={`Đã đánh giá ${booking.review.rating} sao`}
                >
                  {'★'.repeat(booking.review.rating)}
                </span>
              )}
              {booking.canReview && reviewingId !== booking.id && (
                <button
                  type="button"
                  className="reset-button"
                  onClick={() => setReviewingId(booking.id)}
                >
                  Đánh giá sân
                </button>
              )}
              {!booking.canCancel &&
                booking.cancelBlockedReason &&
                (booking.status === 'PENDING' || booking.status === 'CONFIRMED') && (
                  <small className="history-meta">Đã quá hạn hủy</small>
                )}
            </div>

            {reviewingId === booking.id && (
              <ReviewForm
                bookingId={booking.id}
                onCancel={() => setReviewingId(null)}
                onSubmitted={() => {
                  setReviewingId(null)
                  reload()
                }}
              />
            )}

            {cancellingId === booking.id && (
              <div className="cancel-box">
                <label className="search-field">
                  <span>Lý do hủy (không bắt buộc)</span>
                  <input
                    value={cancelReason}
                    maxLength={300}
                    onChange={(event) => setCancelReason(event.target.value)}
                  />
                </label>
                <p className="history-meta">
                  Đơn đã xác nhận chỉ hủy được trước giờ chơi ít nhất 2 giờ.
                </p>
                <div className="search-actions">
                  <button
                    type="button"
                    className="search-button danger"
                    onClick={() => handleCancel(booking)}
                  >
                    Xác nhận hủy
                  </button>
                  <button
                    type="button"
                    className="reset-button"
                    onClick={() => setCancellingId(null)}
                  >
                    Không hủy
                  </button>
                </div>
              </div>
            )}
          </article>
        ))}
      </div>

      {data && totalPages > 1 && (
        <div className="history-pagination">
          <button
            type="button"
            className="reset-button"
            disabled={page <= 1}
            onClick={() => setPage(page - 1)}
          >
            ← Trước
          </button>
          <span>
            Trang {page}/{totalPages}
          </span>
          <button
            type="button"
            className="reset-button"
            disabled={page >= totalPages}
            onClick={() => setPage(page + 1)}
          >
            Sau →
          </button>
        </div>
      )}
    </section>
  )
}

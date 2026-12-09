import { useEffect, useRef, useState } from 'react'
import { formatDate } from '../../lib/format'
import { useCurrentUser } from '../auth/auth.api'
import { getMyBookings, type BookingHistoryItem } from '../bookings/bookings.api'
import { ReviewForm } from './ReviewForm'
import { getFieldReviews, type ReviewList } from './reviews.api'
import './Reviews.css'

const PAGE_SIZE = 5

export function FieldReviews({ fieldId }: { fieldId: string }) {
  const sectionRef = useRef<HTMLDivElement>(null)
  const user = useCurrentUser()
  const [nearViewport, setNearViewport] = useState(false)
  const [page, setPage] = useState(1)
  const [data, setData] = useState<ReviewList | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [reviewableBookings, setReviewableBookings] = useState<BookingHistoryItem[]>([])
  const [reviewBookingId, setReviewBookingId] = useState('')
  const [reviewOpen, setReviewOpen] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    const section = sectionRef.current
    if (!section || !('IntersectionObserver' in window)) {
      setNearViewport(true)
      return
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return
      setNearViewport(true)
      observer.disconnect()
    }, { rootMargin: '320px' })
    observer.observe(section)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (!nearViewport) return
    let active = true
    getFieldReviews(fieldId, page, PAGE_SIZE)
      .then((result) => {
        if (active) setData(result)
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : 'Không tải được đánh giá.')
      })
    return () => {
      active = false
    }
  }, [fieldId, page, reloadKey, nearViewport])

  useEffect(() => {
    if (!nearViewport) return
    if (!user?.roles.includes('CUSTOMER')) {
      setReviewableBookings([])
      return
    }
    let active = true
    getMyBookings({ scope: 'past', limit: 50 })
      .then((result) => {
        if (!active) return
        const eligible = result.items.filter((booking) => booking.field.id === fieldId && booking.canReview)
        setReviewableBookings(eligible)
        setReviewBookingId((current) => eligible.some((booking) => booking.id === current) ? current : eligible[0]?.id ?? '')
      })
      .catch(() => { if (active) setReviewableBookings([]) })
    return () => { active = false }
  }, [fieldId, user, reloadKey, nearViewport])

  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.limit)) : 1

  return (
    <div ref={sectionRef} className="field-reviews" id={`field-reviews-${fieldId}`}>
      <div className="section-heading">
        <div>
          <p className="eyebrow">ĐÁNH GIÁ</p>
          <h2>Khách hàng nói gì</h2>
        </div>
        <span className="module-count">{data?.total ?? 0} ĐÁNH GIÁ</span>
      </div>

      {user?.roles.includes('CUSTOMER') && <div className="field-review-entry">
        {reviewableBookings.length > 0 ? <>
          <div>
            <strong>Bạn đã chơi tại sân này?</strong>
            <p>Chọn lượt đã kết thúc để gửi đánh giá.</p>
          </div>
          {reviewableBookings.length > 1 && <label className="search-field">
            <span>Lượt đặt sân</span>
            <select value={reviewBookingId} onChange={(event) => setReviewBookingId(event.target.value)}>
              {reviewableBookings.map((booking) => <option key={booking.id} value={booking.id}>{formatDate(booking.startAt)} · {booking.bookingCode ?? booking.id.slice(0, 8)}</option>)}
            </select>
          </label>}
          {!reviewOpen ? <button type="button" className="search-button" onClick={() => setReviewOpen(true)}>Đánh giá sân</button> : <ReviewForm
            bookingId={reviewBookingId}
            onCancel={() => setReviewOpen(false)}
            onSubmitted={() => { setReviewOpen(false); setReloadKey((value) => value + 1) }}
          />}
        </> : <p className="field-review-hint">Đánh giá được mở sau khi giờ chơi của một lượt đặt đã kết thúc.</p>}
      </div>}

      {error && <p className="search-error">{error}</p>}
      {data && data.items.length === 0 && (
        <p className="search-empty">Chưa có đánh giá. Hãy là người đầu tiên sau khi chơi!</p>
      )}

      <ul className="review-list">
        {data?.items.map((review) => (
          <li key={review.id}>
            <div className="review-head">
              <strong>{review.user.name}</strong>
              <span className="review-stars" aria-label={`${review.rating} sao`}>
                {'★'.repeat(review.rating)}
                <span className="review-stars-off">{'★'.repeat(5 - review.rating)}</span>
              </span>
              <span className="history-meta">{formatDate(review.createdAt)}</span>
            </div>
            {review.comment && <p>{review.comment}</p>}
          </li>
        ))}
      </ul>

      {totalPages > 1 && (
        <div className="history-pagination">
          <button type="button" className="reset-button" disabled={page <= 1} onClick={() => setPage(page - 1)}>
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
    </div>
  )
}

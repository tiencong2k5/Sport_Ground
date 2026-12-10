import { useEffect, useState } from 'react'
import { completeBooking, confirmBooking, rejectBooking, type OwnerBooking } from '../owner.api'
import { errorMessage } from '../owner.format'

/** Xử lý đơn chờ duyệt hoặc hoàn thành lượt chơi đã kết thúc. */
export function BookingActions({
  booking,
  onDone,
}: {
  booking: Pick<OwnerBooking, 'id' | 'status' | 'endAt'>
  onDone: (message: string) => void
}) {
  const [rejecting, setRejecting] = useState(false)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000)
    return () => window.clearInterval(timer)
  }, [])

  const run = async (action: () => Promise<unknown>, message: string) => {
    setBusy(true)
    setError('')
    try {
      await action()
      onDone(message)
    } catch (caught) {
      setError(errorMessage(caught))
    } finally {
      setBusy(false)
    }
  }

  if (booking.status === 'CONFIRMED') {
    const ended = new Date(booking.endAt).getTime() <= now
    if (!ended) return null
    return (
      <div className="owner-row-actions">
        <button
          className="owner-button owner-button--small owner-button--primary"
          disabled={busy}
          onClick={() => run(() => completeBooking(booking.id), 'Đã đánh dấu hoàn thành.')}
        >
          Hoàn thành
        </button>
        {error && <span className="owner-inline-error">{error}</span>}
      </div>
    )
  }
  if (booking.status !== 'PENDING') return null
  // Đơn đã qua giờ chơi thì không xác nhận được nữa, chỉ còn từ chối để dọn danh sách.
  const expired = new Date(booking.endAt).getTime() <= now

  if (rejecting) {
    return (
      <div className="owner-reject">
        <input
          autoFocus
          value={reason}
          maxLength={255}
          placeholder="Lý do từ chối"
          aria-label="Lý do từ chối"
          onChange={(event) => setReason(event.target.value)}
        />
        <button
          className="owner-button owner-button--small owner-button--danger"
          disabled={busy || reason.trim().length < 3}
          onClick={() => run(() => rejectBooking(booking.id, reason.trim()), 'Đã từ chối đơn.')}
        >
          Từ chối
        </button>
        <button className="owner-button owner-button--small" onClick={() => setRejecting(false)}>
          Hủy
        </button>
        {error && <span className="owner-inline-error">{error}</span>}
      </div>
    )
  }

  return (
    <div className="owner-row-actions">
      {expired ? (
        <span className="owner-muted">Đã quá giờ chơi</span>
      ) : (
        <button
          className="owner-button owner-button--small owner-button--primary"
          disabled={busy}
          onClick={() => run(() => confirmBooking(booking.id), 'Đã xác nhận đơn.')}
        >
          Xác nhận
        </button>
      )}
      <button className="owner-button owner-button--small" disabled={busy} onClick={() => setRejecting(true)}>
        Từ chối
      </button>
      {error && <span className="owner-inline-error">{error}</span>}
    </div>
  )
}

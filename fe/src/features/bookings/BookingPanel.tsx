import { useEffect, useRef, useState, type FormEvent } from 'react'
import { formatPrice } from '../../lib/format'
import { AuthPanel } from '../auth/AuthPanel'
import { useCurrentUser } from '../auth/auth.api'
import type { FieldDetail } from '../fields/fields.api'
import { selectionRange, type SlotSelection } from '../fields/slot-selection'
import {
  confirmHold,
  holdBooking,
  releaseHold,
  type Booking,
} from './bookings.api'
import './BookingPanel.css'

interface BookingPanelProps {
  field: FieldDetail
  selection: SlotSelection
  /** Gọi khi giữ chỗ thay đổi trạng thái khung giờ (để tải lại lưới) */
  onScheduleChanged: () => void
  onBooked: (booking: Booking) => void
}

interface BookingForm {
  note: string
}

function validateBooking(form: BookingForm) {
  const errors: Partial<Record<keyof BookingForm, string>> = {}
  if (form.note.length > 500) errors.note = 'Ghi chú tối đa 500 ký tự.'
  return errors
}

function formatCountdown(ms: number) {
  const total = Math.max(0, Math.ceil(ms / 1000))
  const minutes = Math.floor(total / 60)
  const seconds = String(total % 60).padStart(2, '0')
  return `${minutes}:${seconds}`
}

/**
 * Luồng đặt sân: chọn khung -> giữ chỗ 5 phút -> xác nhận ghi chú (chờ chủ sân xác nhận).
 * Component được mount lại khi vùng chọn thay đổi; chỗ đang giữ được trả lại khi unmount.
 */
export function BookingPanel({ field, selection, onScheduleChanged, onBooked }: BookingPanelProps) {
  const user = useCurrentUser()
  const range = selectionRange(selection)
  const [hold, setHold] = useState<Booking | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const [form, setForm] = useState<BookingForm>({ note: '' })
  const [errors, setErrors] = useState<Partial<Record<keyof BookingForm, string>>>({})
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const holdRef = useRef<Booking | null>(null)

  // Trả lại chỗ giữ khi rời trang hoặc đổi vùng chọn
  useEffect(() => {
    return () => {
      if (holdRef.current) {
        void releaseHold(holdRef.current.id).catch((error: unknown) => {
          console.error('Unable to release the booking hold', error)
        })
      }
    }
  }, [])

  useEffect(() => {
    if (!hold) return
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [hold])

  const remainingMs = hold?.holdExpiresAt
    ? new Date(hold.holdExpiresAt).getTime() - now
    : 0
  const expired = Boolean(hold) && remainingMs <= 0

  function updateForm<K extends keyof BookingForm>(key: K, value: BookingForm[K]) {
    setForm((current) => ({ ...current, [key]: value }))
  }

  async function handleHold() {
    setSubmitting(true)
    setError(null)
    try {
      const result = await holdBooking({
        fieldId: field.id,
        startAt: range.startAt,
        endAt: range.endAt,
      })
      holdRef.current = result
      setHold(result)
      // Cập nhật mốc thời gian để đồng hồ bắt đầu đúng từ 5:00
      setNow(() => Date.now())
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không giữ được chỗ.')
    } finally {
      setSubmitting(false)
      onScheduleChanged()
    }
  }

  async function handleRelease() {
    if (!hold) return
    setSubmitting(true)
    setError(null)
    try {
      await releaseHold(hold.id)
      holdRef.current = null
      setHold(null)
      onScheduleChanged()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể bỏ giữ chỗ.')
    } finally {
      setSubmitting(false)
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!hold) return
    const nextErrors = validateBooking(form)
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) return

    setSubmitting(true)
    setError(null)
    try {
      const booking = await confirmHold(hold.id, {
        note: form.note.trim() || undefined,
      })
      holdRef.current = null
      onBooked(booking)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không gửi được đơn đặt sân.')
      setSubmitting(false)
    }
  }

  const summary = (
    <div className="booking-summary">
      <div>
        <span>Khung giờ</span>
        <strong>
          {selection.date} · {range.startTime}–{range.endTime}
        </strong>
      </div>
      <div>
        <span>Số khung</span>
        <strong>{selection.slots.length}</strong>
      </div>
      <div>
        <span>Tạm tính</span>
        <strong className="booking-total">{formatPrice(range.price)}</strong>
      </div>
    </div>
  )

  if (!user) {
    return (
      <div className="booking-panel">
        {summary}
        <AuthPanel />
      </div>
    )
  }

  if (!hold) {
    return (
      <div className="booking-panel">
        {summary}
        {error && <p className="form-error" role="alert">{error}</p>}
        <button type="button" className="search-button" onClick={handleHold} disabled={submitting}>
          {submitting ? 'Đang giữ chỗ...' : 'Giữ chỗ & đặt sân'}
        </button>
        <p className="booking-note">Khung giờ được giữ cho bạn trong 5 phút để hoàn tất thông tin.</p>
      </div>
    )
  }

  if (expired) {
    return (
      <div className="booking-panel">
        {summary}
        <p className="form-error" role="alert">
          Hết thời gian giữ chỗ. Vui lòng giữ chỗ lại nếu khung giờ vẫn còn trống.
        </p>
        <button
          type="button"
          className="search-button"
          onClick={() => {
            holdRef.current = null
            setHold(null)
            onScheduleChanged()
          }}
        >
          Chọn lại
        </button>
      </div>
    )
  }

  return (
    <form className="booking-panel" onSubmit={handleSubmit} noValidate>
      {summary}
      <p className={`hold-timer${remainingMs < 60_000 ? ' is-urgent' : ''}`}>
        Đang giữ chỗ · còn <strong>{formatCountdown(remainingMs)}</strong>
      </p>

      <div className="booking-contact">
        <strong>Thông tin người đặt</strong>
        <span>{user.name}</span>
        <span>{user.phone || 'Chưa khai báo số điện thoại'}</span>
      </div>
      <label className="search-field">
        <span>Ghi chú (không bắt buộc)</span>
        <textarea
          rows={3}
          maxLength={500}
          value={form.note}
          onChange={(event) => updateForm('note', event.target.value)}
        />
        {errors.note && <small className="form-error">{errors.note}</small>}
      </label>

      {error && <p className="form-error" role="alert">{error}</p>}

      <div className="search-actions">
        <button type="submit" className="search-button" disabled={submitting}>
          {submitting ? 'Đang gửi...' : 'Xác nhận đặt sân'}
        </button>
        <button type="button" className="reset-button" onClick={handleRelease} disabled={submitting}>
          Bỏ giữ chỗ
        </button>
      </div>
    </form>
  )
}

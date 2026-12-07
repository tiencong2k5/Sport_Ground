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

const PHONE_PATTERN = /^(0|\+84)(3|5|7|8|9)\d{8}$/

interface BookingPanelProps {
  field: FieldDetail
  selection: SlotSelection
  /** Gọi khi giữ chỗ thay đổi trạng thái khung giờ (để tải lại lưới) */
  onScheduleChanged: () => void
  onBooked: (booking: Booking) => void
}

interface ContactForm {
  contactName: string
  contactPhone: string
  note: string
}

function validateContact(form: ContactForm) {
  const errors: Partial<Record<keyof ContactForm, string>> = {}
  if (form.contactName.trim().length < 2) errors.contactName = 'Họ tên tối thiểu 2 ký tự.'
  if (!PHONE_PATTERN.test(form.contactPhone.replace(/[\s.-]/g, ''))) {
    errors.contactPhone = 'Số điện thoại Việt Nam không hợp lệ (VD: 0912345678).'
  }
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
 * Luồng đặt sân: chọn khung -> giữ chỗ 5 phút -> điền form liên hệ -> gửi (chờ chủ sân xác nhận).
 * Component được mount lại khi vùng chọn thay đổi; chỗ đang giữ được trả lại khi unmount.
 */
export function BookingPanel({ field, selection, onScheduleChanged, onBooked }: BookingPanelProps) {
  const user = useCurrentUser()
  const range = selectionRange(selection)
  const [hold, setHold] = useState<Booking | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const [form, setForm] = useState<ContactForm>({
    contactName: user?.name ?? '',
    contactPhone: '',
    note: '',
  })
  const [errors, setErrors] = useState<Partial<Record<keyof ContactForm, string>>>({})
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const holdRef = useRef<Booking | null>(null)

  // Trả lại chỗ giữ khi rời trang hoặc đổi vùng chọn
  useEffect(() => {
    return () => {
      if (holdRef.current) void releaseHold(holdRef.current.id).catch(() => undefined)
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

  function updateForm<K extends keyof ContactForm>(key: K, value: ContactForm[K]) {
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
      if (!form.contactName && user) updateForm('contactName', user.name)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không giữ được chỗ.')
    } finally {
      setSubmitting(false)
      onScheduleChanged()
    }
  }

  async function handleRelease() {
    if (!hold) return
    await releaseHold(hold.id).catch(() => undefined)
    holdRef.current = null
    setHold(null)
    onScheduleChanged()
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!hold) return
    const nextErrors = validateContact(form)
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) return

    setSubmitting(true)
    setError(null)
    try {
      const booking = await confirmHold(hold.id, {
        contactName: form.contactName.trim(),
        contactPhone: form.contactPhone.replace(/[\s.-]/g, ''),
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

      <label className="search-field">
        <span>Họ tên người đặt</span>
        <input
          value={form.contactName}
          maxLength={100}
          onChange={(event) => updateForm('contactName', event.target.value)}
          aria-invalid={Boolean(errors.contactName)}
        />
        {errors.contactName && <small className="form-error">{errors.contactName}</small>}
      </label>
      <label className="search-field">
        <span>Số điện thoại</span>
        <input
          type="tel"
          inputMode="tel"
          placeholder="0912 345 678"
          value={form.contactPhone}
          onChange={(event) => updateForm('contactPhone', event.target.value)}
          aria-invalid={Boolean(errors.contactPhone)}
        />
        {errors.contactPhone && <small className="form-error">{errors.contactPhone}</small>}
      </label>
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

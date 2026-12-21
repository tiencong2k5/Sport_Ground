import { useEffect, useRef, useState, type FormEvent } from 'react'
import { formatDate, formatPrice } from '../../lib/format'
import { AuthPanel } from '../auth/AuthPanel'
import { useCurrentUser } from '../auth/auth.api'
import type { FieldDetail } from '../fields/fields.api'
import { selectionRange, type SlotSelection } from '../fields/slot-selection'
import { confirmHold, holdBooking, releaseHold, type Booking } from './bookings.api'
import './BookingPanel.css'

interface BookingPanelProps {
  field: FieldDetail
  selection: SlotSelection
  onScheduleChanged: () => void
  onBooked: (booking: Booking) => void
}

interface BookingForm { name: string; phone: string; email: string; note: string }
type BookingFormErrors = Partial<Record<keyof BookingForm, string>>

function validateBooking(form: BookingForm): BookingFormErrors {
  const errors: BookingFormErrors = {}
  if (form.name.trim().length < 2 || form.name.length > 120) errors.name = 'Nhập họ tên từ 2 đến 120 ký tự.'
  if (!/^(0|\+84)\d{9,10}$/.test(form.phone.trim())) errors.phone = 'Số điện thoại chưa đúng định dạng Việt Nam.'
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim()) || form.email.length > 254) errors.email = 'Email chưa hợp lệ.'
  if (form.note.length > 500) errors.note = 'Ghi chú tối đa 500 ký tự.'
  return errors
}

function formatCountdown(ms: number) {
  const total = Math.max(0, Math.ceil(ms / 1000))
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
}

/** Hold 5 phút, sau đó xác nhận thông tin liên hệ và gửi booking cho chủ sân. */
export function BookingPanel({ field, selection, onScheduleChanged, onBooked }: BookingPanelProps) {
  const user = useCurrentUser()
  const range = selectionRange(selection)
  const [hold, setHold] = useState<Booking | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const [form, setForm] = useState<BookingForm>({ name: '', phone: '', email: '', note: '' })
  const [errors, setErrors] = useState<BookingFormErrors>({})
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const holdRef = useRef<Booking | null>(null)

  useEffect(() => {
    if (user) setForm((current) => ({
      ...current,
      name: current.name || user.name,
      phone: current.phone || user.phone || '',
      email: current.email || user.email,
    }))
  }, [user])

  useEffect(() => () => {
    if (holdRef.current) void releaseHold(holdRef.current.id).catch((caught: unknown) => {
      console.error('Unable to release the booking hold', caught)
    })
  }, [])

  useEffect(() => {
    if (!hold) return
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [hold])

  const remainingMs = hold?.holdExpiresAt ? new Date(hold.holdExpiresAt).getTime() - now : 0
  const expired = Boolean(hold) && remainingMs <= 0
  const durationMinutes = Math.round((new Date(range.endAt).getTime() - new Date(range.startAt).getTime()) / 60_000)
  const venue = field.venue

  function updateForm<K extends keyof BookingForm>(key: K, value: BookingForm[K]) {
    setForm((current) => ({ ...current, [key]: value }))
    setErrors((current) => ({ ...current, [key]: undefined }))
  }

  async function handleHold() {
    setSubmitting(true)
    setError(null)
    try {
      const result = await holdBooking({ fieldId: field.id, startAt: range.startAt, endAt: range.endAt })
      holdRef.current = result
      setHold(result)
      setNow(Date.now())
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Không giữ được chỗ.')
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
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Không thể bỏ giữ chỗ.')
    } finally {
      setSubmitting(false)
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!hold) return
    const nextErrors = validateBooking(form)
    setErrors(nextErrors)
    if (Object.values(nextErrors).some(Boolean)) return

    setSubmitting(true)
    setError(null)
    try {
      const booking = await confirmHold(hold.id, {
        customerName: form.name.trim(),
        customerPhone: form.phone.trim(),
        customerEmail: form.email.trim(),
        note: form.note.trim() || undefined,
      })
      holdRef.current = null
      onBooked(booking)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Không gửi được đơn đặt sân.')
      setSubmitting(false)
    }
  }

  if (!user) return <div className="booking-panel"><BookingSummary selection={selection} range={range} /><AuthPanel /></div>

  if (!hold) return <div className="booking-panel">
    <BookingSummary selection={selection} range={range} />
    {error && <p className="form-error" role="alert">{error}</p>}
    <button type="button" className="search-button" onClick={handleHold} disabled={submitting}>
      {submitting ? 'Đang giữ chỗ…' : 'Giữ chỗ & đặt sân'}
    </button>
    <p className="booking-note">Khung giờ được giữ trong 5 phút để bạn kiểm tra thông tin và xác nhận.</p>
  </div>

  if (expired) return <div className="booking-panel">
    <BookingSummary selection={selection} range={range} />
    <p className="form-error" role="alert">Đã hết thời gian giữ chỗ. Hãy chọn lại nếu khung giờ còn trống.</p>
    <button type="button" className="search-button" onClick={() => { holdRef.current = null; setHold(null); onScheduleChanged() }}>Chọn lại</button>
  </div>

  return <form className="booking-panel" onSubmit={handleSubmit} noValidate>
    <p className={`hold-timer${remainingMs < 60_000 ? ' is-urgent' : ''}`}>
      Đang giữ chỗ · còn <strong>{formatCountdown(remainingMs)}</strong>
    </p>

    <section className="booking-info-section">
      <h3>1. Thông tin sân</h3>
      <dl><dt>Cụm sân</dt><dd>{venue?.name ?? 'Chưa có thông tin'}</dd>
        <dt>Môn thể thao</dt><dd>{field.sportType}</dd>
        <dt>Sân con</dt><dd>{field.name}</dd>
        <dt>Địa chỉ</dt><dd>{venue ? [venue.address, venue.district, venue.city].filter(Boolean).join(', ') : field.location}</dd>
      </dl>
    </section>

    <section className="booking-info-section">
      <h3>2. Thông tin thời gian</h3>
      <dl><dt>Ngày chơi</dt><dd>{formatDate(`${selection.date}T12:00:00+07:00`)}</dd>
        <dt>Giờ bắt đầu</dt><dd>{range.startTime}</dd>
        <dt>Giờ kết thúc</dt><dd>{range.endTime}</dd>
        <dt>Tổng thời lượng</dt><dd>{durationMinutes >= 60 ? `${durationMinutes / 60} giờ` : `${durationMinutes} phút`}</dd>
      </dl>
      <div className="booking-slot-list"><strong>Các khung giờ</strong>
        {selection.slots.map((slot) => <span key={slot.startAt}>{slot.startTime}–{slot.endTime}</span>)}
      </div>
    </section>

    <section className="booking-info-section">
      <h3>3. Thông tin khách hàng</h3>
      <div className="booking-contact-fields">
        <label className="search-field"><span>Họ tên người đặt *</span><input autoComplete="name" maxLength={120} value={form.name} aria-invalid={Boolean(errors.name)} onChange={(event) => updateForm('name', event.target.value)} />{errors.name && <small className="form-error">{errors.name}</small>}</label>
        <label className="search-field"><span>Số điện thoại *</span><input type="tel" autoComplete="tel" maxLength={20} value={form.phone} aria-invalid={Boolean(errors.phone)} onChange={(event) => updateForm('phone', event.target.value)} />{errors.phone && <small className="form-error">{errors.phone}</small>}</label>
        <label className="search-field"><span>Email *</span><input type="email" autoComplete="email" maxLength={254} value={form.email} aria-invalid={Boolean(errors.email)} onChange={(event) => updateForm('email', event.target.value)} />{errors.email && <small className="form-error">{errors.email}</small>}</label>
        <label className="search-field"><span>Ghi chú cho chủ sân</span><textarea rows={3} maxLength={500} value={form.note} onChange={(event) => updateForm('note', event.target.value)} />{errors.note && <small className="form-error">{errors.note}</small>}</label>
      </div>
    </section>

    <section className="booking-info-section">
      <h3>4. Chi phí</h3>
      <div className="booking-price-lines">
        {selection.slots.map((slot) => <div key={slot.startAt}><span>{slot.startTime}–{slot.endTime} · {slot.price == null ? 'Chưa có giá' : formatPrice(slot.price)}</span><strong>{formatPrice(slot.price)}</strong></div>)}
      </div>
      <dl><dt>Tổng thời lượng</dt><dd>{durationMinutes / 60} giờ</dd><dt>Phương thức</dt><dd>Thanh toán trực tiếp tại sân</dd></dl>
      <div className="booking-total-row"><span>Tổng tiền</span><strong>{formatPrice(hold.totalPrice)}</strong></div>
      <p className="booking-note">Chưa hỗ trợ thanh toán trực tuyến. Bạn thanh toán với chủ sân theo chính sách tại sân.</p>
    </section>

    {error && <p className="form-error" role="alert">{error}</p>}
    <div className="search-actions booking-confirm-actions">
      <button type="submit" className="search-button" disabled={submitting}>{submitting ? 'Đang gửi…' : 'Xác nhận đặt sân'}</button>
      <button type="button" className="reset-button" onClick={handleRelease} disabled={submitting}>Bỏ giữ chỗ</button>
    </div>
  </form>
}

function BookingSummary({ selection, range }: { selection: SlotSelection; range: ReturnType<typeof selectionRange> }) {
  return <div className="booking-summary">
    <div><span>Khung giờ</span><strong>{formatDate(`${selection.date}T12:00:00+07:00`)} · {range.startTime}–{range.endTime}</strong></div>
    <div><span>Số khung</span><strong>{selection.slots.length}</strong></div>
    <div><span>Tạm tính</span><strong className="booking-total">{formatPrice(range.price)}</strong></div>
  </div>
}

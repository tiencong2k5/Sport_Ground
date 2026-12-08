import type { OwnerBookingStatus, SlotStatus } from './owner.api'

const money = new Intl.NumberFormat('vi-VN')
const VN = 'Asia/Ho_Chi_Minh'

export const formatMoney = (value: number | null | undefined) =>
  value === null || value === undefined ? '—' : `${money.format(value)} đ`

export const formatMoneyShort = (value: number) => {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(value % 1_000_000 ? 1 : 0)}tr`
  if (value >= 1_000) return `${Math.round(value / 1_000)}k`
  return String(value)
}

export const minuteToTime = (minute: number) =>
  `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`

export const timeToMinute = (time: string) => {
  const [hours, minutes] = time.split(':').map(Number)
  return hours * 60 + minutes
}

/** Ngày hôm nay theo giờ VN, dạng YYYY-MM-DD. */
export const todayVn = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: VN, year: 'numeric', month: '2-digit', day: '2-digit' }).format(
    new Date(),
  )

export const addDays = (date: string, days: number) => {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10)
}

/** "YYYY-MM-DDTHH:mm" (giờ VN, từ input datetime-local) → ISO có múi giờ +07:00. */
export const vnLocalToIso = (value: string) => `${value}:00+07:00`

export const formatDateTime = (iso: string) =>
  new Intl.DateTimeFormat('vi-VN', {
    timeZone: VN,
    weekday: 'short',
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(iso))

export const formatTime = (iso: string) =>
  new Intl.DateTimeFormat('vi-VN', { timeZone: VN, hour: '2-digit', minute: '2-digit' }).format(new Date(iso))

export const formatDate = (date: string) => {
  const [y, m, d] = date.split('-')
  return `${d}/${m}/${y}`
}

export const formatRange = (startIso: string, endIso: string) =>
  `${formatDateTime(startIso)} – ${formatTime(endIso)}`

export const DAY_NAMES = ['Chủ nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7']
export const DAY_SHORT = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7']

export const BOOKING_STATUS_LABEL: Record<OwnerBookingStatus, string> = {
  PENDING: 'Chờ duyệt',
  CONFIRMED: 'Đã xác nhận',
  REJECTED: 'Đã từ chối',
  CANCELLED: 'Khách hủy',
  COMPLETED: 'Hoàn tất',
}

export const SLOT_STATUS_LABEL: Record<SlotStatus, string> = {
  available: 'Trống',
  held: 'Đang giữ chỗ',
  pending: 'Chờ duyệt',
  booked: 'Đã đặt',
  blocked: 'Bảo trì',
  past: 'Đã qua',
}

export const errorMessage = (error: unknown) =>
  error instanceof Error ? error.message : 'Đã có lỗi xảy ra'

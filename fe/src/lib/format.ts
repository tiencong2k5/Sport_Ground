const currency = new Intl.NumberFormat('vi-VN', {
  style: 'currency',
  currency: 'VND',
  maximumFractionDigits: 0,
})

export function formatPrice(value: number | null | undefined) {
  return value == null ? 'Liên hệ' : currency.format(value)
}

const VN_TZ = 'Asia/Ho_Chi_Minh'

export function formatDate(value: string | Date) {
  return new Intl.DateTimeFormat('vi-VN', {
    timeZone: VN_TZ,
    weekday: 'short',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(new Date(value))
}

export function formatTime(value: string | Date) {
  return new Intl.DateTimeFormat('vi-VN', {
    timeZone: VN_TZ,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(value))
}

export function formatDateTime(value: string | Date) {
  return new Intl.DateTimeFormat('vi-VN', {
    timeZone: VN_TZ,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(value))
}

/** Ngày hôm nay theo giờ Việt Nam, định dạng YYYY-MM-DD */
export function todayInVietnam() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: VN_TZ }).format(new Date())
}

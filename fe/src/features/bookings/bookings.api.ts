import { apiRequest } from '../../lib/api'
import type { SportField } from '../fields/fields.api'

export type BookingStatus = 'HOLD' | 'PENDING' | 'CONFIRMED' | 'COMPLETED' | 'REJECTED' | 'CANCELLED'

export interface Booking {
  id: string
  startAt: string
  endAt: string
  status: BookingStatus
  contactName: string | null
  contactPhone: string | null
  note: string | null
  holdExpiresAt: string | null
  cancelReason: string | null
  cancelledAt: string | null
  createdAt: string
  field: SportField
}

export interface BookingHistoryItem extends Booking {
  totalPrice: number
  canCancel: boolean
  cancelBlockedReason: string | null
  canReview: boolean
  review: { rating: number } | null
}

export interface BookingHistory {
  items: BookingHistoryItem[]
  total: number
  page: number
  limit: number
}

export interface BookingHistoryQuery {
  scope?: 'all' | 'upcoming' | 'past'
  status?: Exclude<BookingStatus, 'HOLD'>
  page?: number
  limit?: number
}

export interface BookingRange {
  fieldId: string
  startAt: string
  endAt: string
}

export interface BookingContact {
  contactName: string
  contactPhone: string
  note?: string
}

export function getMyBookings(query: BookingHistoryQuery = {}) {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== '') params.set(key, String(value))
  }
  const suffix = params.size > 0 ? `?${params.toString()}` : ''
  return apiRequest<BookingHistory>(`/bookings${suffix}`, { authenticated: true })
}

export function createBooking(input: BookingRange & BookingContact) {
  return apiRequest<Booking>('/bookings', {
    method: 'POST',
    authenticated: true,
    body: JSON.stringify(input),
  })
}

/** Giữ chỗ tạm 5 phút cho các khung giờ đã chọn */
export function holdBooking(input: BookingRange) {
  return apiRequest<Booking>('/bookings/holds', {
    method: 'POST',
    authenticated: true,
    body: JSON.stringify(input),
  })
}

export function confirmHold(holdId: string, input: BookingContact) {
  return apiRequest<Booking>(`/bookings/holds/${encodeURIComponent(holdId)}/confirm`, {
    method: 'POST',
    authenticated: true,
    body: JSON.stringify(input),
  })
}

export function releaseHold(holdId: string) {
  return apiRequest<void>(`/bookings/holds/${encodeURIComponent(holdId)}`, {
    method: 'DELETE',
    authenticated: true,
  })
}

export function cancelBooking(id: string, reason?: string) {
  return apiRequest<Booking>(`/bookings/${encodeURIComponent(id)}/cancel`, {
    method: 'PATCH',
    authenticated: true,
    body: JSON.stringify({ reason: reason || undefined }),
  })
}

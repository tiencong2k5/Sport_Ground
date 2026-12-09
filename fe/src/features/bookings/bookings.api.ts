import { apiRequest } from '../../lib/api'
import { readDataCache, writeDataCache } from '../../lib/data-cache'
import type { SportField } from '../fields/fields.api'

export type BookingStatus =
  | 'HOLD'
  | 'PENDING'
  | 'CONFIRMED'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'REJECTED'

export interface Booking {
  id: string
  bookingCode?: string
  startAt: string
  endAt: string
  status: BookingStatus
  totalPrice: number
  note?: string | null
  customerName?: string | null
  customerPhone?: string | null
  customerEmail?: string | null
  holdExpiresAt: string | null
  cancelReason?: string | null
  cancelledAt?: string | null
  createdAt: string
  field: SportField
}

export interface BookingHistoryItem extends Booking {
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

export interface CreateBookingInput {
  fieldId: string
  startAt: string
  endAt: string
  note?: string
}

function toQuery(query: object) {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== '') params.set(key, String(value))
  }
  return params.size > 0 ? `?${params.toString()}` : ''
}

export function getMyBookings(query: BookingHistoryQuery = {}) {
  const cacheKey = getBookingsCacheKey(query)
  return apiRequest<BookingHistory>(`/bookings${toQuery(query)}`, { authenticated: true })
    .then((result) => {
      writeDataCache(cacheKey, result)
      return result
    })
}

export function getCachedMyBookings(query: BookingHistoryQuery = {}) {
  return readDataCache<BookingHistory>(getBookingsCacheKey(query))
}

function getBookingsCacheKey(query: BookingHistoryQuery) {
  return `sport-ground:customer:bookings:${JSON.stringify(Object.fromEntries(new URLSearchParams(toQuery(query)).entries()))}`
}

export function createBooking(input: CreateBookingInput) {
  return apiRequest<Booking>('/bookings', {
    method: 'POST',
    authenticated: true,
    body: JSON.stringify(input),
  })
}

export function holdBooking(input: Omit<CreateBookingInput, 'note'>) {
  return apiRequest<Booking>('/bookings/holds', {
    method: 'POST',
    authenticated: true,
    body: JSON.stringify(input),
  })
}

export function confirmHold(holdId: string, input: { note?: string; customerName: string; customerPhone: string; customerEmail: string }) {
  return apiRequest<Booking>(
    `/bookings/holds/${encodeURIComponent(holdId)}/confirm`,
    {
      method: 'POST',
      authenticated: true,
      body: JSON.stringify(input),
    },
  )
}

export function releaseHold(holdId: string) {
  return apiRequest<void>(`/bookings/holds/${encodeURIComponent(holdId)}`, {
    method: 'DELETE',
    authenticated: true,
  })
}

export function cancelBooking(id: string, reason?: string) {
  return apiRequest<Booking>(
    `/bookings/${encodeURIComponent(id)}/cancel`,
    {
      method: 'PATCH',
      authenticated: true,
      body: JSON.stringify({ reason: reason || undefined }),
    },
  )
}

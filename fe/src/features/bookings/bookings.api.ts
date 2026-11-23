import { apiRequest } from '../../lib/api'
import type { SportField } from '../fields/fields.api'

export type BookingStatus = 'PENDING' | 'CONFIRMED' | 'CANCELLED'

export interface Booking {
  id: string
  startAt: string
  endAt: string
  status: BookingStatus
  field: SportField
}

export interface CreateBookingInput {
  fieldId: string
  startAt: string
  endAt: string
}

export function getMyBookings() {
  return apiRequest<Booking[]>('/bookings', { authenticated: true })
}

export function createBooking(input: CreateBookingInput) {
  return apiRequest<Booking>('/bookings', {
    method: 'POST',
    authenticated: true,
    body: JSON.stringify(input),
  })
}

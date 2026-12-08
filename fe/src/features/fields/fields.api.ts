import { apiRequest } from '../../lib/api'

export interface SportField {
  id: string
  name: string
  sportType: string
  location: string
  description: string | null
  pricePerHour: number | null
  imageUrls?: string[]
  isActive: boolean
}

export interface FieldDetail extends SportField {
  rating: { average: number | null; count: number }
}

export type SlotStatus = 'available' | 'held' | 'booked' | 'past'

export interface AvailabilitySlot {
  startTime: string
  endTime: string
  startAt: string
  endAt: string
  status: SlotStatus
  price: number | null
}

export interface Availability {
  fieldId: string
  from: string
  days: number
  openTime: string | null
  closeTime: string | null
  slotMinutes: number | null
  grid: { date: string; slots: AvailabilitySlot[] }[]
}

export interface FieldSearchParams {
  sportType?: string
  area?: string
  /** YYYY-MM-DD theo giờ Việt Nam */
  date?: string
  /** HH:mm */
  startTime?: string
  /** HH:mm */
  endTime?: string
  quantity?: number
}

export interface FieldFilterOptions {
  sportTypes: string[]
  areas: string[]
}

export function getFields() {
  return apiRequest<SportField[]>('/fields')
}

export function searchFields(params: FieldSearchParams) {
  const query = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') query.set(key, String(value))
  }
  const suffix = query.size > 0 ? `?${query.toString()}` : ''
  return apiRequest<SportField[]>(`/fields/search${suffix}`)
}

export function getFieldFilterOptions() {
  return apiRequest<FieldFilterOptions>('/fields/filters')
}

export function getField(id: string) {
  return apiRequest<FieldDetail>(`/fields/${encodeURIComponent(id)}`)
}

export function getAvailability(id: string, from?: string, days = 7) {
  const query = new URLSearchParams({ days: String(days) })
  if (from) query.set('from', from)
  return apiRequest<Availability>(
    `/fields/${encodeURIComponent(id)}/availability?${query.toString()}`,
  )
}

import { apiRequest } from '../../lib/api'

export interface SportField {
  id: string
  name: string
  sportType: string
  location: string
  description: string | null
  pricePerHour: number
  imageUrls: string[]
  isActive: boolean
}

export interface FieldDetail extends SportField {
  rating: { average: number | null; count: number }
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

export type SlotStatus = 'available' | 'held' | 'booked' | 'past'

export interface AvailabilitySlot {
  startTime: string
  endTime: string
  startAt: string
  endAt: string
  status: SlotStatus
  price: number
}

export interface Availability {
  fieldId: string
  from: string
  days: number
  openTime: string
  closeTime: string
  slotMinutes: number
  grid: { date: string; slots: AvailabilitySlot[] }[]
}

function toQuery(params: object) {
  const query = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') query.set(key, String(value))
  }
  return query.size > 0 ? `?${query.toString()}` : ''
}

export function getFields() {
  return apiRequest<SportField[]>('/fields')
}

export function searchFields(params: FieldSearchParams) {
  return apiRequest<SportField[]>(`/fields/search${toQuery(params)}`)
}

export function getFieldFilterOptions() {
  return apiRequest<FieldFilterOptions>('/fields/filters')
}

export function getField(id: string) {
  return apiRequest<FieldDetail>(`/fields/${encodeURIComponent(id)}`)
}

export function getAvailability(id: string, from?: string, days = 7) {
  return apiRequest<Availability>(
    `/fields/${encodeURIComponent(id)}/availability${toQuery({ from, days })}`,
  )
}

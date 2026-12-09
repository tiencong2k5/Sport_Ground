import { apiRequest } from '../../lib/api'
import { readDataCache, writeDataCache } from '../../lib/data-cache'

export interface SportField {
  id: string
  name: string
  sportType: string
  location: string
  description: string | null
  pricePerHour: number | null
  imageUrls: string[]
  isActive: boolean
  venue?: {
    id: string
    name: string
    address: string
    district: string | null
    city: string | null
    latitude: number | null
    longitude: number | null
  }
}

export interface FieldDetail extends SportField {
  rating: { average: number | null; count: number }
}

export type SlotStatus = 'available' | 'held' | 'booked' | 'past' | 'maintenance'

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
  return cachedPublicRequest<SportField[]>('fields:all', '/fields')
}

export function searchFields(params: FieldSearchParams) {
  const query = toFieldSearchQuery(params)
  const suffix = query.size > 0 ? `?${query.toString()}` : ''
  const cacheKey = `fields:search:${JSON.stringify(Object.fromEntries(query.entries()))}`
  return cachedPublicRequest<SportField[]>(cacheKey, `/fields/search${suffix}`)
}

export function getCachedFieldSearch(params: FieldSearchParams) {
  const query = toFieldSearchQuery(params)
  const cacheKey = `fields:search:${JSON.stringify(Object.fromEntries(query.entries()))}`
  return readDataCache<SportField[]>(`sport-ground:${cacheKey}`, 'local')
}

function toFieldSearchQuery(params: FieldSearchParams) {
  const query = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') query.set(key, String(value))
  }
  return query
}

export function getFieldFilterOptions() {
  return cachedPublicRequest<FieldFilterOptions>('fields:filters', '/fields/filters')
}

export function getField(id: string) {
  return cachedPublicRequest<FieldDetail>(`fields:detail:${id}`, `/fields/${encodeURIComponent(id)}`)
}

export function getCachedDefaultFields() {
  return readDataCache<SportField[]>('sport-ground:fields:search:{}', 'local')
}

export function getCachedFieldFilters() {
  return readDataCache<FieldFilterOptions>('sport-ground:fields:filters', 'local')
}

export function getCachedField(id: string) {
  return readDataCache<FieldDetail>(`sport-ground:fields:detail:${id}`, 'local')
}

function cachedPublicRequest<T>(key: string, url: string): Promise<T> {
  return apiRequest<T>(url).then((data) => {
    writeDataCache(`sport-ground:${key}`, data, 'local')
    return data
  })
}

export function getAvailability(id: string, from?: string, days = 7) {
  const query = new URLSearchParams({ days: String(days) })
  if (from) query.set('from', from)
  return apiRequest<Availability>(
    `/fields/${encodeURIComponent(id)}/availability?${query.toString()}`,
  )
}

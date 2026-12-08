import { apiRequest } from '../../lib/api'

export interface SportField {
  id: string
  name: string
  sportType: string
  location: string
  description: string | null
  pricePerHour: number | null
  isActive: boolean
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
  return apiRequest<SportField>(`/fields/${encodeURIComponent(id)}`)
}

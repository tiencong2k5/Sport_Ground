import { apiRequest } from '../../lib/api'

export interface SportField {
  id: string
  name: string
  sportType: string
  location: string
  description: string | null
  pricePerHour: number
  isActive: boolean
}

export function getFields() {
  return apiRequest<SportField[]>('/fields')
}

export function getField(id: string) {
  return apiRequest<SportField>(`/fields/${encodeURIComponent(id)}`)
}

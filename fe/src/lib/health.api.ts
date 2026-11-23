import { apiRequest } from './api'

export interface HealthResponse {
  status: string
}

export function getHealth() {
  return apiRequest<HealthResponse>('/health')
}

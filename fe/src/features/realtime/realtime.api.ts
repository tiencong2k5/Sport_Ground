import { apiRequest } from '../../lib/api'
import type { SealedLiveQuery } from '@neon/realtime/client'

export interface RealtimeDemoRow {
  id: string
  message: string
  created_at: Date
}

export function fetchRealtimeDemoQuery() {
  return apiRequest<SealedLiveQuery<RealtimeDemoRow>>('/realtime-demo/live', {
    method: 'POST',
    authenticated: true,
  })
}

export function addRealtimeDemoMessage(message: string) {
  return apiRequest<{ row: RealtimeDemoRow; kind: 'committed'; txid: string }>('/realtime-demo', {
    method: 'POST',
    authenticated: true,
    body: JSON.stringify({ message }),
  })
}

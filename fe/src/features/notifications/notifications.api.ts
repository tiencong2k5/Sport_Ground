import { apiRequest } from '../../lib/api'

export interface UserNotification {
  id: string
  title: string
  content: string
  type: string
  referenceId: string | null
  referenceType: string | null
  isRead: boolean
  createdAt: string
}

export interface NotificationList {
  items: UserNotification[]
  unreadCount: number
}

export const getNotifications = () => apiRequest<NotificationList>('/notifications', { authenticated: true })
export const markNotificationRead = (id: string) => apiRequest<{ id: string; isRead: boolean }>(
  `/notifications/${encodeURIComponent(id)}/read`, { method: 'PATCH', authenticated: true },
)
export const markAllNotificationsRead = () => apiRequest<{ updated: number }>(
  '/notifications/read-all', { method: 'PATCH', authenticated: true },
)

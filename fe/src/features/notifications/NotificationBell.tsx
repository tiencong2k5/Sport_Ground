import { useEffect, useRef, useState } from 'react'
import { formatDateTime } from '../../lib/format'
import { readDataCache, writeDataCache } from '../../lib/data-cache'
import { getStoredAuthUser } from '../auth/auth.api'
import { getNotifications, markAllNotificationsRead, markNotificationRead, type NotificationList, type UserNotification } from './notifications.api'
import './notifications.css'

interface NotificationBellProps {
  role: 'CUSTOMER' | 'OWNER' | 'ADMIN'
}

export function NotificationBell({ role }: NotificationBellProps) {
  const userId = getStoredAuthUser()?.id ?? 'unknown'
  const cacheKey = `sport-ground:notifications:${role}:${userId}`
  const containerRef = useRef<HTMLDivElement>(null)
  const [data, setData] = useState<NotificationList>(() => readDataCache<NotificationList>(cacheKey) ?? { items: [], unreadCount: 0 })
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    getNotifications().then((result) => {
      if (active) {
        setData(result)
        writeDataCache(cacheKey, result)
      }
    }).catch(() => undefined)
    return () => { active = false }
  }, [cacheKey])

  useEffect(() => {
    if (!open) return
    function closeOnOutside(event: PointerEvent) {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false)
    }
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', closeOnOutside)
    document.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('pointerdown', closeOnOutside)
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [open])

  async function toggle() {
    const next = !open
    setOpen(next)
    if (!next) return
    setLoading(!readDataCache<NotificationList>(cacheKey))
    setError('')
    try {
      const result = await getNotifications()
      setData(result)
      writeDataCache(cacheKey, result)
    }
    catch { setError('Chưa tải được thông báo. Hãy thử lại.') }
    finally { setLoading(false) }
  }

  async function markOne(item: UserNotification) {
    if (!item.isRead) {
      try {
        await markNotificationRead(item.id)
        setData((current) => {
          const next = ({
          ...current,
          unreadCount: Math.max(0, current.unreadCount - 1),
          items: current.items.map((notification) => notification.id === item.id ? { ...notification, isRead: true } : notification),
          })
          writeDataCache(cacheKey, next)
          return next
        })
      } catch { setError('Không thể cập nhật trạng thái thông báo.') }
    }
    const route = notificationRoute(item, role)
    if (route) window.location.assign(route)
  }

  async function markAll() {
    try {
      await markAllNotificationsRead()
      setData((current) => {
        const next = { ...current, unreadCount: 0, items: current.items.map((item) => ({ ...item, isRead: true })) }
        writeDataCache(cacheKey, next)
        return next
      })
    } catch { setError('Không thể đánh dấu đã đọc.') }
  }

  return <div ref={containerRef} className={`notification-bell-wrap${role === 'OWNER' ? ' notification-bell-wrap--owner' : ''}`}>
    <button type="button" className="notification-bell" aria-label={`Thông báo${data.unreadCount ? `, ${data.unreadCount} chưa đọc` : ''}`} aria-expanded={open} aria-controls="notification-popover" onClick={() => void toggle()}>
      <span aria-hidden="true">♧</span><span>Thông báo</span>{data.unreadCount > 0 && <b>{data.unreadCount > 99 ? '99+' : data.unreadCount}</b>}
    </button>
    {open && <section id="notification-popover" className="notification-popover" aria-label="Danh sách thông báo">
      <header><strong>Thông báo</strong><button type="button" onClick={() => void markAll()} disabled={!data.unreadCount}>Đánh dấu đã đọc</button></header>
      {error && <p className="notification-error" role="alert">{error}</p>}
      {loading ? <p className="notification-empty">Đang tải…</p> : data.items.length ? <ul>
        {data.items.map((item) => <li key={item.id} className={item.isRead ? '' : 'is-unread'}>
          <button type="button" onClick={() => void markOne(item)}>
            <span className="notification-item-title">{item.title}</span><span>{item.content}</span><time>{formatDateTime(item.createdAt)}</time>
          </button>
        </li>)}
      </ul> : <p className="notification-empty">Bạn chưa có thông báo nào.</p>}
    </section>}
  </div>
}

function notificationRoute(item: UserNotification, role: NotificationBellProps['role']) {
  if (item.referenceType === 'BOOKING') return role === 'OWNER' ? '/owner/#/bookings' : '/customer#/bookings'
  if (item.referenceType === 'COMPLAINT') return role === 'ADMIN' ? '/admin/#complaints' : role === 'OWNER' ? '/owner/#/complaints' : '/customer#/complaints'
  if (item.referenceType === 'OWNER_APPLICATION' || item.referenceType === 'USER') return role === 'OWNER' ? '/owner/#/profile' : undefined
  return undefined
}

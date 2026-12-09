import type { ReactNode } from 'react'
import type { OwnerBookingStatus } from '../owner.api'
import { BOOKING_STATUS_LABEL } from '../owner.format'

export function PageHeader({
  eyebrow,
  title,
  actions,
  children,
}: {
  eyebrow?: string
  title: string
  actions?: ReactNode
  children?: ReactNode
}) {
  return (
    <header className="owner-page-header">
      <div>
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        <h1>{title}</h1>
        {children && <p className="owner-page-subtitle">{children}</p>}
      </div>
      {actions && <div className="owner-page-actions">{actions}</div>}
    </header>
  )
}

export function Notice({ tone = 'error', children }: { tone?: 'error' | 'success' | 'info'; children: ReactNode }) {
  if (!children) return null
  return (
    <div className={`owner-notice owner-notice--${tone}`} role={tone === 'error' ? 'alert' : 'status'}>
      {children}
    </div>
  )
}

export function FormField({
  label,
  hint,
  children,
  wide,
}: {
  label: string
  hint?: string
  children: ReactNode
  wide?: boolean
}) {
  return (
    <label className={`owner-field${wide ? ' owner-field--wide' : ''}`}>
      <span className="owner-field-label">{label}</span>
      {children}
      {hint && <span className="owner-field-hint">{hint}</span>}
    </label>
  )
}

export function Card({ title, actions, children, className = '' }: { title?: string; actions?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`owner-card ${className}`.trim()}>
      {(title || actions) && (
        <div className="owner-card-header">
          {title && <h2>{title}</h2>}
          {actions}
        </div>
      )}
      {children}
    </section>
  )
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="owner-empty">{children}</div>
}

export function Loading() {
  return <div className="owner-empty">Đang tải…</div>
}

export function BookingStatusBadge({ status }: { status: OwnerBookingStatus }) {
  return <span className={`owner-badge owner-badge--${status.toLowerCase()}`}>{BOOKING_STATUS_LABEL[status]}</span>
}

export function StatTile({ label, value, hint }: { label: string; value: ReactNode; hint?: ReactNode }) {
  return (
    <div className="owner-stat">
      <span className="owner-stat-label">{label}</span>
      <strong className="owner-stat-value">{value}</strong>
      {hint && <span className="owner-stat-hint">{hint}</span>}
    </div>
  )
}

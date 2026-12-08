import { useEffect, useState } from 'react'
import { formatPrice, todayInVietnam } from '../../lib/format'
import { ScheduleGrid } from '../schedule/ScheduleGrid'
import { getAvailability, type Availability } from './fields.api'
import { toggleSlot, type SlotSelection } from './slot-selection'
import './AvailabilityGrid.css'

const DAYS = 7

interface AvailabilityGridProps {
  fieldId: string
  initialDate?: string
  selection: SlotSelection | null
  onSelectionChange: (selection: SlotSelection | null) => void
  /** Tăng giá trị này để tải lại lưới (sau khi giữ chỗ / đặt sân) */
  refreshKey?: number
}

function shiftDate(date: string, days: number) {
  const [year, month, day] = date.split('-').map(Number)
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10)
}

function dayLabel(date: string) {
  const [year, month, day] = date.split('-').map(Number)
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay()
  const names = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7']
  return { weekday: names[weekday], day: `${day}/${month}` }
}

const STATUS_LABEL = {
  available: 'Trống',
  held: 'Đang giữ',
  booked: 'Đã đặt',
  past: 'Đã qua',
  maintenance: 'Bảo trì',
} as const

export function AvailabilityGrid({
  fieldId,
  initialDate,
  selection,
  onSelectionChange,
  refreshKey = 0,
}: AvailabilityGridProps) {
  const today = todayInVietnam()
  const [from, setFrom] = useState(() =>
    initialDate && initialDate >= today ? initialDate : today,
  )
  const [data, setData] = useState<Availability | null>(null)
  const requestKey = `${fieldId}|${from}|${refreshKey}`
  const [loadedKey, setLoadedKey] = useState<string | null>(null)
  const loading = loadedKey !== requestKey
  const [error, setError] = useState<string | null>(null)
  const [hint, setHint] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    getAvailability(fieldId, from, DAYS)
      .then((result) => {
        if (!active) return
        setData(result)
        setError(null)
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : 'Không tải được lịch trống.')
      })
      .finally(() => {
        if (active) setLoadedKey(requestKey)
      })
    return () => {
      active = false
    }
  }, [fieldId, from, requestKey])

  function handleSelect(dayIndex: number, slotIndex: number) {
    if (!data) return
    const day = data.grid[dayIndex]
    const result = toggleSlot(selection, day.date, day.slots, slotIndex)
    setHint(result.message ?? null)
    onSelectionChange(result.selection)
  }

  function moveWeek(offset: number) {
    onSelectionChange(null)
    setFrom(shiftDate(from, offset * DAYS))
  }

  const selectedStarts = new Set(selection?.slots.map((slot) => slot.startAt))
  const rows = data
    ? [...new Set(data.grid.flatMap((day) => day.slots.map((slot) => slot.startTime)))]
        .sort()
        .map((startTime) => ({ startTime }))
    : []

  return (
    <div className="availability">
      <div className="availability-toolbar">
        <button
          type="button"
          onClick={() => moveWeek(-1)}
          disabled={from <= today || loading}
        >
          ← Tuần trước
        </button>
        <span>
          {data ? `${dayLabel(data.grid[0].date).day} – ${dayLabel(data.grid[data.grid.length - 1].date).day}` : '...'}
        </span>
        <button
          type="button"
          onClick={() => moveWeek(1)}
          disabled={loading}
        >
          Tuần sau →
        </button>
      </div>

      <div className="availability-legend">
        <span><i className="slot--available" /> Trống</span>
        <span><i className="slot--selected" /> Đang chọn</span>
        <span><i className="slot--held" /> Đang được giữ</span>
        <span><i className="slot--booked" /> Đã đặt</span>
        <span><i className="slot--maintenance" /> Bảo trì</span>
      </div>

      {error && <p className="search-error" role="alert">{error}</p>}
      {hint && <p className="availability-hint">{hint}</p>}

      {data && (
        rows.length === 0 ? (
          <p className="search-empty">Không có khung giờ mở cửa trong tuần này.</p>
        ) : (
          <div className={`availability-scroll${loading ? ' is-loading' : ''}`}>
            <ScheduleGrid
              className="availability-table"
              rows={rows}
              columns={data.grid}
              renderCornerHeader="Giờ"
              getRowKey={(row) => row.startTime}
              getColumnKey={(day) => day.date}
              renderRowHeader={(row) => row.startTime}
              renderColumnHeader={(day) => {
                const label = dayLabel(day.date)
                return (
                  <span className={day.date === today ? 'is-today' : undefined}>
                    <span>{label.weekday}</span>
                    <strong>{label.day}</strong>
                  </span>
                )
              }}
              getCell={(row, day) =>
                day.slots.find((slot) => slot.startTime === row.startTime)
              }
              renderCell={(slot, _row, day, _rowIndex, dayIndex) => {
                const slotIndex = day.slots.indexOf(slot)
                const selected = selectedStarts.has(slot.startAt)
                const status = selected ? 'selected' : slot.status
                return (
                  <button
                    type="button"
                    className={`slot slot--${status}`}
                    disabled={slot.status !== 'available'}
                    aria-pressed={selected}
                    title={`${day.date} ${slot.startTime}–${slot.endTime}: ${STATUS_LABEL[slot.status]} · ${formatPrice(slot.price)}`}
                    onClick={() => handleSelect(dayIndex, slotIndex)}
                  >
                    {selected ? '✓' : slot.status === 'available' ? '' : STATUS_LABEL[slot.status]}
                  </button>
                )
              }}
              renderEmptyCell={() => <span aria-label="Không mở cửa vào khung giờ này">—</span>}
            />
          </div>
        )
      )}
    </div>
  )
}

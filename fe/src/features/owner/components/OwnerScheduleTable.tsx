import { ScheduleGrid } from '../../schedule/ScheduleGrid'
import type { DaySchedule, Slot } from '../owner.api'
import { formatMoney, minuteToTime } from '../owner.format'

export interface OwnerCalendarLane {
  key: string
  title: string
  subtitle: string
  day: DaySchedule
}

interface OwnerScheduleTableProps {
  lanes: OwnerCalendarLane[]
  filter: 'all' | 'booked' | 'pending' | 'blocked'
  onSelect: (lane: OwnerCalendarLane, slot: Slot) => void
}

/** Render-prop grid shared with customer availability; owner supplies its own cells/actions. */
export function OwnerScheduleTable({ lanes, filter, onSelect }: OwnerScheduleTableProps) {
  const rows = [...new Set(lanes.flatMap(({ day }) => day.slots.map(({ startMinute }) => startMinute)))]
    .sort((a, b) => a - b)
    .map((minute) => ({ minute }))

  return <div className="owner-calendar-table-scroll">
    <ScheduleGrid
      className="owner-calendar-table"
      caption="Lịch các sân theo ngày và khung giờ"
      rows={rows}
      columns={lanes}
      renderCornerHeader="Giờ"
      getRowKey={(row) => String(row.minute)}
      getColumnKey={(lane) => lane.key}
      renderRowHeader={(row) => minuteToTime(row.minute)}
      renderColumnHeader={(lane) => <><strong>{lane.title}</strong><small>{lane.subtitle}</small></>}
      getCell={(row, lane) => lane.day.slots.find((slot) => slot.startMinute === row.minute) ?? null}
      renderCell={(slot, _row, lane) => {
        const visible = filter === 'all' ||
          (filter === 'booked' && slot.status === 'booked') ||
          (filter === 'pending' && (slot.status === 'pending' || slot.status === 'held')) ||
          (filter === 'blocked' && slot.status === 'blocked')
        return <button
          type="button"
          className={`owner-calendar-table-slot owner-calendar-event--${slot.status}`}
          disabled={!visible || slot.status === 'past'}
          onClick={() => onSelect(lane, slot)}
          title={`${slot.label} · ${formatMoney(slot.price)}`}
        >{visible ? slot.status === 'available' ? 'Trống · khóa' : slot.status === 'blocked' ? 'Bảo trì' : slot.status === 'pending' || slot.status === 'held' ? 'Đang chờ' : slot.status === 'booked' ? 'Đã xác nhận' : 'Đã qua' : '—'}</button>
      }}
      renderEmptyCell={() => <span aria-label="Không có khung giờ">—</span>}
    />
  </div>
}

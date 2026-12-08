import { useState } from 'react'
import { BookingActions } from '../components/BookingActions'
import { BookingStatusBadge, Card, Empty, FormField, Loading, Notice, PageHeader } from '../components/ui'
import {
  getFieldSchedule,
  getOwnerBookings,
  getVenue,
  getVenueSchedule,
  getVenues,
  type DaySchedule,
  type Slot,
} from '../owner.api'
import {
  DAY_NAMES,
  DAY_SHORT,
  SLOT_STATUS_LABEL,
  addDays,
  formatDate,
  formatMoney,
  formatMoneyShort,
  formatRange,
  minuteToTime,
  todayVn,
} from '../owner.format'
import { useAsync } from '../useAsync'

const readQuery = () => new URLSearchParams(window.location.hash.split('?')[1] ?? '')

/** Thứ 2 của tuần chứa `date`. */
const mondayOf = (date: string) => {
  const [y, m, d] = date.split('-').map(Number)
  const day = new Date(Date.UTC(y, m - 1, d)).getUTCDay()
  return addDays(date, day === 0 ? -6 : 1 - day)
}

export function SchedulePage() {
  const initial = readQuery()
  const venues = useAsync('venues', getVenues)
  const [venueChoice, setVenueChoice] = useState(initial.get('venue') ?? '')
  const [mode, setMode] = useState<'day' | 'week'>(initial.get('field') ? 'week' : 'day')
  const [fieldChoice, setFieldChoice] = useState(initial.get('field') ?? '')
  const [date, setDate] = useState(todayVn())
  const [selected, setSelected] = useState<{ slot: Slot; fieldName: string } | null>(null)
  const [message, setMessage] = useState('')

  const venueId = venueChoice || venues.data?.[0]?.id || ''
  const venue = useAsync(venueId ? `venue:${venueId}` : null, () => getVenue(venueId))
  const fieldId = fieldChoice || venue.data?.fields[0]?.id || ''
  const weekStart = mondayOf(date)

  const dayKey = mode === 'day' && venueId ? `vs:${venueId}:${date}` : null
  const daySchedule = useAsync(dayKey, () => getVenueSchedule(venueId, date))
  const dayBookings = useAsync(dayKey, () => getOwnerBookings({ venueId, from: date, to: date, pageSize: 100 }))

  const weekKey = mode === 'week' && fieldId ? `fs:${fieldId}:${weekStart}` : null
  const weekSchedule = useAsync(weekKey, () => getFieldSchedule(fieldId, weekStart, addDays(weekStart, 6)))

  const reloadAll = (text: string) => {
    setMessage(text)
    setSelected(null)
    daySchedule.reload()
    dayBookings.reload()
    weekSchedule.reload()
  }

  // Tìm chi tiết đơn của ô đang chọn.
  const selectedBooking = selected?.slot.bookingId
    ? (dayBookings.data?.items.find((booking) => booking.id === selected.slot.bookingId) ??
      weekSchedule.data?.bookings.find((booking) => booking.id === selected.slot.bookingId))
    : undefined

  const step = mode === 'day' ? 1 : 7

  return (
    <>
      <PageHeader eyebrow="LỊCH SÂN" title="Theo dõi lịch đặt">
        Lưới ngày × khung giờ của từng sân. Bấm vào ô đã đặt để xem chi tiết và xử lý đơn.
      </PageHeader>

      {venues.data && venues.data.length === 0 ? (
        <Empty>
          Chưa có cụm sân. <a href="#/venues">Tạo cụm sân</a> trước.
        </Empty>
      ) : (
        <>
          <div className="owner-inline-form owner-filters">
            <FormField label="Cụm sân">
              <select
                value={venueId}
                onChange={(event) => {
                  setVenueChoice(event.target.value)
                  setFieldChoice('')
                  setSelected(null)
                }}
              >
                {venues.data?.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </FormField>
            <FormField label="Chế độ xem">
              <select value={mode} onChange={(event) => setMode(event.target.value as 'day' | 'week')}>
                <option value="day">Theo ngày – tất cả sân</option>
                <option value="week">Theo tuần – một sân</option>
              </select>
            </FormField>
            {mode === 'week' && (
              <FormField label="Sân">
                <select value={fieldId} onChange={(event) => setFieldChoice(event.target.value)}>
                  {venue.data?.fields.map((field) => (
                    <option key={field.id} value={field.id}>
                      {field.name} · {field.sportType}
                    </option>
                  ))}
                </select>
              </FormField>
            )}
            <FormField label={mode === 'day' ? 'Ngày' : 'Tuần có ngày'}>
              <div className="owner-date-stepper">
                <button className="owner-button owner-button--small" onClick={() => setDate(addDays(date, -step))} aria-label="Lùi">
                  ←
                </button>
                <input type="date" value={date} onChange={(event) => event.target.value && setDate(event.target.value)} />
                <button className="owner-button owner-button--small" onClick={() => setDate(addDays(date, step))} aria-label="Tiến">
                  →
                </button>
                <button className="owner-button owner-button--small" onClick={() => setDate(todayVn())}>
                  Hôm nay
                </button>
              </div>
            </FormField>
          </div>

          <Legend />
          <Notice tone="success">{message}</Notice>

          <Card>
            {mode === 'day' ? (
              <>
                <Notice>{daySchedule.error}</Notice>
                {!daySchedule.data ? (
                  !daySchedule.error && <Loading />
                ) : daySchedule.data.fields.length === 0 ? (
                  <Empty>Cụm sân chưa có sân con.</Empty>
                ) : (
                  <ScheduleGrid
                    caption={`${DAY_NAMES[daySchedule.data.fields[0].day.dayOfWeek]}, ${formatDate(date)}`}
                    rows={daySchedule.data.fields.map(({ field, day }) => ({
                      key: field.id,
                      label: field.name,
                      sublabel: field.sportType,
                      day,
                    }))}
                    onSelect={(slot, fieldName) => setSelected({ slot, fieldName })}
                  />
                )}
              </>
            ) : (
              <>
                <Notice>{weekSchedule.error}</Notice>
                {!fieldId ? (
                  <Empty>Cụm sân chưa có sân con.</Empty>
                ) : !weekSchedule.data ? (
                  !weekSchedule.error && <Loading />
                ) : (
                  <ScheduleGrid
                    caption={`${weekSchedule.data.field.name} · tuần ${formatDate(weekStart)} – ${formatDate(addDays(weekStart, 6))}`}
                    rows={weekSchedule.data.days.map((day) => ({
                      key: day.date,
                      label: DAY_SHORT[day.dayOfWeek],
                      sublabel: formatDate(day.date).slice(0, 5),
                      day,
                    }))}
                    onSelect={(slot) => setSelected({ slot, fieldName: weekSchedule.data?.field.name ?? '' })}
                  />
                )}
              </>
            )}
          </Card>

          {selected && (
            <Card
              title={`${selected.fieldName} · ${formatRange(selected.slot.startAt, selected.slot.endAt)}`}
              actions={
                <button className="owner-link-button" onClick={() => setSelected(null)}>
                  Đóng
                </button>
              }
            >
              <p>
                Trạng thái: <strong>{SLOT_STATUS_LABEL[selected.slot.status]}</strong> · Giá khung:{' '}
                {formatMoney(selected.slot.price)}
              </p>
              {selected.slot.blockId && <p>Lý do bảo trì: {selected.slot.blockReason ?? 'Không ghi'}</p>}
              {selectedBooking && (
                <div className="owner-booking-detail">
                  <p>
                    Khách: <strong>{selectedBooking.user.name}</strong> ({selectedBooking.user.email})
                  </p>
                  <p>
                    Đơn: {formatRange(selectedBooking.startAt, selectedBooking.endAt)} ·{' '}
                    {formatMoney(selectedBooking.totalPrice)} · <BookingStatusBadge status={selectedBooking.status} />
                  </p>
                  <BookingActions booking={selectedBooking} onDone={reloadAll} />
                </div>
              )}
            </Card>
          )}
        </>
      )}
    </>
  )
}

function Legend() {
  return (
    <div className="owner-legend">
      {(['available', 'pending', 'booked', 'held', 'blocked', 'past'] as const).map((status) => (
        <span key={status}>
          <i className={`owner-slot owner-slot--${status}`} /> {SLOT_STATUS_LABEL[status]}
        </span>
      ))}
    </div>
  )
}

function ScheduleGrid({
  caption,
  rows,
  onSelect,
}: {
  caption: string
  rows: { key: string; label: string; sublabel: string; day: DaySchedule }[]
  onSelect: (slot: Slot, rowLabel: string) => void
}) {
  // Các cột là hợp của mọi giờ bắt đầu khung (các ngày có thể có giờ mở cửa khác nhau).
  const columns = [...new Set(rows.flatMap((row) => row.day.slots.map((slot) => slot.startMinute)))].sort((a, b) => a - b)
  if (columns.length === 0) return <Empty>Sân nghỉ trong khoảng thời gian này.</Empty>

  return (
    <div className="owner-table-wrap">
      <table className="owner-grid">
        <caption>{caption}</caption>
        <thead>
          <tr>
            <th scope="col" />
            {columns.map((minute) => (
              <th key={minute} scope="col">
                {minuteToTime(minute)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.key}>
              <th scope="row">
                {row.label}
                <span>{row.sublabel}</span>
              </th>
              {row.day.isClosed ? (
                <td colSpan={columns.length} className="owner-grid-closed">
                  Nghỉ
                </td>
              ) : (
                columns.map((minute) => {
                  const slot = row.day.slots.find((item) => item.startMinute === minute)
                  if (!slot) return <td key={minute} className="owner-grid-empty" />
                  return (
                    <td key={minute}>
                      <button
                        className={`owner-slot owner-slot--${slot.status}`}
                        title={`${slot.label} · ${SLOT_STATUS_LABEL[slot.status]} · ${formatMoney(slot.price)}`}
                        onClick={() => onSelect(slot, row.label)}
                      >
                        {slot.status === 'available' || slot.status === 'past'
                          ? slot.price === null ? '—' : formatMoneyShort(slot.price)
                          : SLOT_STATUS_LABEL[slot.status]}
                      </button>
                    </td>
                  )
                })
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

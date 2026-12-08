import { useState } from 'react'
import { BookingActions } from '../components/BookingActions'
import { BookingStatusBadge, Card, Empty, FormField, Loading, Notice, PageHeader } from '../components/ui'
import { ScheduleGrid } from '../../schedule/ScheduleGrid'
import {
  getFieldSchedule,
  getOwnerBookings,
  getVenue,
  getVenueSchedule,
  getVenues,
  createBlock,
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
  const [selected, setSelected] = useState<{ slot: Slot; fieldName: string; fieldId: string } | null>(null)
  const [blockReason, setBlockReason] = useState('Bảo trì')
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

  const dayRows = daySchedule.data?.fields.map(({ field, day }) => ({
    key: field.id,
    label: field.name,
    sublabel: field.sportType,
    day,
  })) ?? []
  const dayColumns = [...new Set(dayRows.flatMap((row) => row.day.slots.map((slot) => slot.startMinute)))]
    .sort((a, b) => a - b)
  const weekFieldName = weekSchedule.data?.field.name ?? ''
  const weekRows = weekSchedule.data?.days.map((day) => ({
    key: day.date,
    label: DAY_SHORT[day.dayOfWeek],
    sublabel: formatDate(day.date).slice(0, 5),
    fieldName: weekFieldName,
    day,
  })) ?? []
  const weekColumns = [...new Set(weekRows.flatMap((row) => row.day.slots.map((slot) => slot.startMinute)))]
    .sort((a, b) => a - b)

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
                ) : dayColumns.length === 0 ? (
                  <Empty>Sân nghỉ trong ngày này.</Empty>
                ) : (
                  <div className="owner-table-wrap">
                    <ScheduleGrid
                      className="owner-grid"
                      caption={`${DAY_NAMES[daySchedule.data.fields[0].day.dayOfWeek]}, ${formatDate(date)}`}
                      rows={dayRows}
                      columns={dayColumns}
                      getRowKey={(row) => row.key}
                      getColumnKey={(minute) => String(minute)}
                      renderRowHeader={(row) => <>{row.label}<span>{row.sublabel}</span></>}
                      renderColumnHeader={(minute) => minuteToTime(minute)}
                      getCell={(row, minute) =>
                        row.day.slots.find((slot) => slot.startMinute === minute)
                      }
                      renderCell={(slot, row) => (
                        <button
                          className={`owner-slot owner-slot--${slot.status}`}
                          title={`${slot.label} · ${SLOT_STATUS_LABEL[slot.status]} · ${formatMoney(slot.price)}`}
                          onClick={() => setSelected({ slot, fieldName: row.label, fieldId: row.key })}
                        >
                          {slot.status === 'available' || slot.status === 'past'
                            ? slot.price === null ? '—' : formatMoneyShort(slot.price)
                            : SLOT_STATUS_LABEL[slot.status]}
                        </button>
                      )}
                      renderEmptyCell={(row) => row.day.isClosed ? 'Nghỉ' : null}
                    />
                  </div>
                )}
              </>
            ) : (
              <>
                <Notice>{weekSchedule.error}</Notice>
                {!fieldId ? (
                  <Empty>Cụm sân chưa có sân con.</Empty>
                ) : !weekSchedule.data ? (
                  !weekSchedule.error && <Loading />
                ) : weekColumns.length === 0 ? (
                  <Empty>Sân nghỉ trong tuần này.</Empty>
                ) : (
                  <div className="owner-table-wrap">
                    <ScheduleGrid
                      className="owner-grid"
                      caption={`${weekSchedule.data.field.name} · tuần ${formatDate(weekStart)} – ${formatDate(addDays(weekStart, 6))}`}
                      rows={weekRows}
                      columns={weekColumns}
                      getRowKey={(row) => row.key}
                      getColumnKey={(minute) => String(minute)}
                      renderRowHeader={(row) => <>{row.label}<span>{row.sublabel}</span></>}
                      renderColumnHeader={(minute) => minuteToTime(minute)}
                      getCell={(row, minute) =>
                        row.day.slots.find((slot) => slot.startMinute === minute)
                      }
                      renderCell={(slot, row) => (
                        <button
                          className={`owner-slot owner-slot--${slot.status}`}
                          title={`${slot.label} · ${SLOT_STATUS_LABEL[slot.status]} · ${formatMoney(slot.price)}`}
                          onClick={() => setSelected({ slot, fieldName: row.fieldName, fieldId })}
                        >
                          {slot.status === 'available' || slot.status === 'past'
                            ? slot.price === null ? '—' : formatMoneyShort(slot.price)
                            : SLOT_STATUS_LABEL[slot.status]}
                        </button>
                      )}
                      renderEmptyCell={(row) => row.day.isClosed ? 'Nghỉ' : null}
                    />
                  </div>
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
              {selected.slot.status === 'available' && (
                <div className="owner-inline-form">
                  <FormField label="Lý do khóa sân"><input value={blockReason} onChange={(event) => setBlockReason(event.target.value)} /></FormField>
                  <button className="owner-button" onClick={async () => {
                    try {
                      const result = await createBlock(selected.fieldId, { startAt: selected.slot.startAt, endAt: selected.slot.endAt, reason: blockReason || 'Bảo trì' })
                      if (result.rejectedBookingIds.length) reloadAll(`Đã khóa sân và hủy ${result.rejectedBookingIds.length} đơn bị ảnh hưởng.`)
                      else reloadAll('Đã tạo lịch bảo trì cho khung giờ này.')
                    } catch (error) { setMessage(error instanceof Error ? error.message : 'Không thể tạo lịch khóa sân.') }
                  }}>Khóa sân bảo trì</button>
                </div>
              )}
              {selectedBooking && (
                <div className="owner-booking-detail">
                  <p>
                    Khách: <strong>{selectedBooking.user.name}</strong> ({selectedBooking.user.email})
                  </p>
                  {selectedBooking.user.phone && <p>Điện thoại: {selectedBooking.user.phone}</p>}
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

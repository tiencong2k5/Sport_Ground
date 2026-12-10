import { useMemo, useState, type FormEvent } from 'react'
import { BookingActions } from '../components/BookingActions'
import { OwnerScheduleTable, type OwnerCalendarLane } from '../components/OwnerScheduleTable'
import { BookingStatusBadge, Card, Empty, FormField, Loading, Notice, PageHeader } from '../components/ui'
import {
  createBlock,
  getFieldSchedule,
  getOwnerBookings,
  getVenue,
  getVenueSchedule,
  getVenues,
  type OwnerField,
  type Slot,
} from '../owner.api'
import { DAY_SHORT, SLOT_STATUS_LABEL, addDays, formatDate, formatMoney, formatRange, minuteToTime, todayVn, vnLocalToIso } from '../owner.format'
import { useAsync } from '../useAsync'

const HOUR_HEIGHT = 72
const readQuery = () => new URLSearchParams(window.location.hash.split('?')[1] ?? '')
const mondayOf = (date: string) => {
  const [y, m, d] = date.split('-').map(Number)
  const day = new Date(Date.UTC(y, m - 1, d)).getUTCDay()
  return addDays(date, day === 0 ? -6 : 1 - day)
}

type CalendarLane = OwnerCalendarLane
type CalendarEvent = { key: string; slot: Slot; startMinute: number; endMinute: number }
type StatusFilter = 'all' | 'booked' | 'pending' | 'blocked'

export function SchedulePage() {
  const initial = readQuery()
  const venues = useAsync('venues', getVenues)
  const [venueChoice, setVenueChoice] = useState(initial.get('venue') ?? '')
  const [mode, setMode] = useState<'day' | 'week'>(initial.get('field') ? 'week' : 'day')
  const [fieldChoice, setFieldChoice] = useState(initial.get('field') ?? '')
  const [date, setDate] = useState(todayVn())
  const [filter, setFilter] = useState<StatusFilter>('all')
  const [calendarView, setCalendarView] = useState<'timeline' | 'grid'>('timeline')
  const [selected, setSelected] = useState<{ slot: Slot; fieldName: string; fieldId: string } | null>(null)
  const [message, setMessage] = useState('')
  const [blockOpen, setBlockOpen] = useState(false)
  const [blockFieldId, setBlockFieldId] = useState('')
  const [blockDate, setBlockDate] = useState(todayVn())
  const [blockStart, setBlockStart] = useState('14:00')
  const [blockEnd, setBlockEnd] = useState('15:00')
  const [blockReason, setBlockReason] = useState('Bảo trì')
  const [blockError, setBlockError] = useState('')
  const [blockSaving, setBlockSaving] = useState(false)

  const venueId = venueChoice || venues.data?.[0]?.id || ''
  const venue = useAsync(venueId ? `venue:${venueId}` : null, () => getVenue(venueId))
  const fieldId = fieldChoice || venue.data?.fields[0]?.id || ''
  const weekStart = mondayOf(date)
  const dayKey = mode === 'day' && venueId ? `schedule-venue:${venueId}:${date}` : null
  const daySchedule = useAsync(dayKey, () => getVenueSchedule(venueId, date))
  const bookingKey = mode === 'day' && venueId ? `schedule-bookings:${venueId}:${date}` : null
  const dayBookings = useAsync(bookingKey, () => getOwnerBookings({ venueId, from: date, to: date, pageSize: 100 }))
  const weekKey = mode === 'week' && fieldId ? `schedule-field:${fieldId}:${weekStart}` : null
  const weekSchedule = useAsync(weekKey, () => getFieldSchedule(fieldId, weekStart, addDays(weekStart, 6)))

  const reloadAll = (text: string) => {
    setMessage(text)
    setSelected(null)
    daySchedule.reload()
    dayBookings.reload()
    weekSchedule.reload()
  }
  const selectedBooking = selected?.slot.bookingId
    ? dayBookings.data?.items.find((booking) => booking.id === selected.slot.bookingId) ??
      weekSchedule.data?.bookings.find((booking) => booking.id === selected.slot.bookingId)
    : undefined

  const lanes: CalendarLane[] = useMemo(() => {
    if (mode === 'day') {
      return (daySchedule.data?.fields ?? [])
        .filter(({ field }) => !fieldChoice || field.id === fieldChoice)
        .map(({ field, day }) => ({ key: field.id, title: field.name, subtitle: field.sportType, day }))
    }
    if (!weekSchedule.data) return []
    return [...weekSchedule.data.days]
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((day) => ({ key: day.date, title: DAY_SHORT[day.dayOfWeek], subtitle: formatDate(day.date).slice(0, 5), day }))
  }, [mode, daySchedule.data, fieldChoice, weekSchedule.data])

  const timelineStart = Math.floor(Math.min(...lanes.map(({ day }) => day.openMinute ?? 6 * 60), 6 * 60) / 60) * 60
  const timelineEnd = Math.ceil(Math.max(...lanes.map(({ day }) => day.closeMinute ?? 22 * 60), 22 * 60) / 60) * 60
  const hours = Array.from({ length: Math.max(1, (timelineEnd - timelineStart) / 60) + 1 }, (_, index) => timelineStart + index * 60)
  const timelineHeight = Math.max(HOUR_HEIGHT, ((timelineEnd - timelineStart) / 60) * HOUR_HEIGHT)
  const eventsByLane = lanes.map((lane) => ({ lane, events: groupEvents(lane.day.slots) }))
  const allEvents = eventsByLane.flatMap(({ lane, events }) => events.map((event) => ({ lane, event })))
  const counts = {
    all: allEvents.length,
    booked: allEvents.filter(({ event }) => event.slot.status === 'booked').length,
    pending: allEvents.filter(({ event }) => event.slot.status === 'pending' || event.slot.status === 'held').length,
    blocked: allEvents.filter(({ event }) => event.slot.status === 'blocked').length,
  }

  const showBlockModal = () => {
    setBlockFieldId(fieldChoice || venue.data?.fields[0]?.id || '')
    setBlockDate(date)
    setBlockStart('14:00')
    setBlockEnd('15:00')
    setBlockReason('Bảo trì')
    setBlockError('')
    setMessage('')
    setBlockOpen(true)
  }

  const submitBlock = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!blockFieldId || blockEnd <= blockStart) {
      setBlockError(!blockFieldId ? 'Vui lòng chọn sân con.' : 'Giờ kết thúc phải sau giờ bắt đầu.')
      return
    }
    setBlockSaving(true)
    try {
      const result = await createBlock(blockFieldId, {
        startAt: vnLocalToIso(`${blockDate}T${blockStart}`),
        endAt: vnLocalToIso(`${blockDate}T${blockEnd}`),
        reason: blockReason.trim() || 'Bảo trì',
      })
      setBlockOpen(false)
      reloadAll(result.rejectedBookingIds.length
        ? `Đã khóa sân và hủy ${result.rejectedBookingIds.length} đơn bị ảnh hưởng.`
        : 'Đã tạo lịch khóa sân.')
    } catch (error) {
      setBlockError(error instanceof Error ? error.message : 'Không thể tạo lịch khóa sân.')
    } finally {
      setBlockSaving(false)
    }
  }

  const step = mode === 'day' ? 1 : 7
  const bookingList = mode === 'day' ? dayBookings.data?.items : weekSchedule.data?.bookings
  const bookingLookup = new Map((bookingList ?? []).map((booking) => [booking.id, booking]))

  return <>
    <PageHeader eyebrow="OWNER PORTAL" title="Quản lý lịch sân" actions={
      <button className="owner-calendar-lock-primary" onClick={showBlockModal}><span aria-hidden="true">♙</span> + Khóa sân</button>
    }>
      Theo dõi đặt sân, duyệt lịch và khóa sân bảo trì trực quan
    </PageHeader>

    {venues.data && venues.data.length === 0 ? <Empty>Chưa có cụm sân. <a href="#/venues">Tạo cụm sân</a> trước.</Empty> : <>
      <section className="owner-calendar-toolbar" aria-label="Bộ lọc lịch">
        <div className="owner-calendar-toolbar-main">
          <div className="owner-calendar-filters">
            <FormField label="Cụm sân">
              <select value={venueId} onChange={(event) => { setVenueChoice(event.target.value); setFieldChoice(''); setSelected(null) }}>
                {venues.data?.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </FormField>
            <FormField label="Sân con">
              <select value={fieldChoice || (mode === 'week' ? fieldId : '')} onChange={(event) => { setFieldChoice(event.target.value); setSelected(null) }}>
                {mode === 'day' && <option value="">Tất cả sân ({venue.data?.fields.length ?? 0})</option>}
                {venue.data?.fields.map((field) => <option key={field.id} value={field.id}>{field.name}</option>)}
              </select>
            </FormField>
          </div>
          <div className="owner-calendar-controls">
            <div className="owner-calendar-date-stepper">
              <button onClick={() => { setDate(addDays(date, -step)); setSelected(null) }} aria-label="Ngày trước">‹</button>
              <button onClick={() => { setDate(todayVn()); setSelected(null) }}>Hôm nay</button>
              <button onClick={() => { setDate(addDays(date, step)); setSelected(null) }} aria-label="Ngày sau">›</button>
            </div>
            <strong className="owner-calendar-current-date">{mode === 'day' ? `${DAY_SHORT[new Date(`${date}T12:00:00+07:00`).getDay()]}, ${formatDate(date)}` : `${formatDate(weekStart)} — ${formatDate(addDays(weekStart, 6))}`}</strong>
            <div className="owner-calendar-mode" role="group" aria-label="Chế độ lịch">
              <button className={mode === 'day' ? 'is-active' : ''} onClick={() => setMode('day')}>Theo ngày</button>
              <button className={mode === 'week' ? 'is-active' : ''} onClick={() => { setFieldChoice(fieldChoice || venue.data?.fields[0]?.id || ''); setMode('week') }}>Theo tuần</button>
            </div>
            <div className="owner-calendar-mode" role="group" aria-label="Kiểu hiển thị">
              <button className={calendarView === 'timeline' ? 'is-active' : ''} onClick={() => setCalendarView('timeline')}>Dòng thời gian</button>
              <button className={calendarView === 'grid' ? 'is-active' : ''} onClick={() => setCalendarView('grid')}>Dạng lưới</button>
            </div>
          </div>
        </div>
        <div className="owner-calendar-statusbar">
          <div className="owner-calendar-status-filters">
            <span>Lọc trạng thái:</span>
            <StatusPill active={filter === 'all'} label="Tất cả" count={counts.all} onClick={() => setFilter('all')} />
            <StatusPill active={filter === 'booked'} tone="confirmed" label="Đã xác nhận" count={counts.booked} onClick={() => setFilter('booked')} />
            <StatusPill active={filter === 'pending'} tone="pending" label="Đang chờ" count={counts.pending} onClick={() => setFilter('pending')} />
            <StatusPill active={filter === 'blocked'} tone="blocked" label="Bảo trì / Khóa sân" count={counts.blocked} onClick={() => setFilter('blocked')} />
          </div>
          <span className="owner-calendar-hint">✧ Bấm ô trống để khóa nhanh · Bấm lịch để xem chi tiết</span>
        </div>
      </section>

      <Notice tone="success">{message}</Notice>
      <Card className="owner-calendar-card owner-calendar-timeline-card">
        {mode === 'day' ? <Notice>{daySchedule.error}</Notice> : <Notice>{weekSchedule.error}</Notice>}
        {(mode === 'day' && !daySchedule.data && !daySchedule.error) || (mode === 'week' && !weekSchedule.data && !weekSchedule.error) ? <Loading /> :
          !lanes.length ? <Empty>{mode === 'day' ? 'Cụm sân chưa có sân con.' : 'Không có lịch cho sân con đã chọn.'}</Empty> :
            calendarView === 'grid' ? <OwnerScheduleTable lanes={lanes} filter={filter} onSelect={(lane, slot) => setSelected({ slot, fieldName: mode === 'day' ? lane.title : `${weekSchedule.data?.field.name ?? 'Sân'} · ${lane.title} ${lane.subtitle}`, fieldId: mode === 'day' ? lane.key : fieldId })} /> :
            <div className="owner-calendar-timeline-scroll">
              <div className="owner-calendar-lane-grid" style={{ gridTemplateColumns: `76px repeat(${lanes.length}, minmax(${mode === 'day' ? 220 : 140}px, 1fr))` }}>
                <div className="owner-calendar-timeline-corner">GIỜ</div>
                {lanes.map((lane) => <div className="owner-calendar-lane-head" key={lane.key}>
                  <strong>{lane.title}</strong><span>{lane.subtitle}</span>
                </div>)}
                <div className="owner-calendar-time-axis" style={{ height: timelineHeight }}>
                  {hours.map((minute) => <span key={minute} style={{ top: (minute - timelineStart) / 60 * HOUR_HEIGHT }}>{minuteToTime(minute)}</span>)}
                </div>
                {eventsByLane.map(({ lane, events }) => <div className={`owner-calendar-lane ${lane.day.isClosed ? 'is-closed' : ''}`} key={lane.key} style={{ height: timelineHeight }}>
                  {hours.map((minute) => <i key={minute} className="owner-calendar-hour-line" style={{ top: (minute - timelineStart) / 60 * HOUR_HEIGHT }} />)}
                  {!lane.day.isClosed && lane.day.slots.filter((slot) => slot.status === 'available' && matchesFilter(slot.status, filter)).map((slot) => (
                    <button key={`free-${slot.startAt}`} className="owner-calendar-free-slot" style={eventStyle(slot.startMinute, slot.endMinute, timelineStart)} title={`Khóa sân ${formatRange(slot.startAt, slot.endAt)}`} aria-label={`Khóa sân ${lane.title} lúc ${slot.label}`} onClick={() => setSelected({ slot, fieldName: lane.title, fieldId: mode === 'day' ? lane.key : fieldId })} />
                  ))}
                  {events.filter(({ slot }) => matchesFilter(slot.status, filter)).map((item) => {
                    const booking = item.slot.bookingId ? bookingLookup.get(item.slot.bookingId) : undefined
                    return <button key={item.key} className={`owner-calendar-event owner-calendar-event--${item.slot.status}`} style={eventStyle(item.startMinute, item.endMinute, timelineStart)} onClick={() => setSelected({ slot: item.slot, fieldName: mode === 'day' ? lane.title : `${weekSchedule.data?.field.name ?? 'Sân'} · ${lane.title} ${lane.subtitle}`, fieldId: mode === 'day' ? lane.key : fieldId })}>
                      <span className="owner-calendar-event-time">{minuteToTime(item.startMinute)} – {minuteToTime(item.endMinute)}</span>
                      {item.slot.status === 'blocked' ? <><strong>⌑ Khóa sân</strong><b>{item.slot.blockReason || 'Bảo trì'}</b></> : <><strong>{booking?.user.name ?? (item.slot.status === 'pending' ? 'Đơn chờ xác nhận' : SLOT_STATUS_LABEL[item.slot.status])}</strong>{booking?.user.phone && <span>{booking.user.phone}</span>}</>}
                    </button>
                  })}
                </div>)}
              </div>
            </div>}
      </Card>

      {selected && <>
        <button className="owner-calendar-drawer-backdrop" aria-label="Đóng chi tiết lịch" onClick={() => setSelected(null)} />
        <Card className="owner-calendar-detail" title={`${selected.fieldName} · ${formatRange(selected.slot.startAt, selected.slot.endAt)}`} actions={<button className="owner-link-button" onClick={() => setSelected(null)}>Đóng</button>}>
          <div className="owner-calendar-detail-grid">
            <p>Trạng thái <strong>{SLOT_STATUS_LABEL[selected.slot.status]}</strong></p>
            <p>Giá khung <strong>{formatMoney(selected.slot.price)}</strong></p>
            {selected.slot.blockId && <p>Lý do bảo trì <strong>{selected.slot.blockReason ?? 'Không ghi'}</strong></p>}
          </div>
          {selected.slot.status === 'available' && <div className="owner-calendar-block">
            <p>Khóa nhanh khung giờ đang chọn</p>
            <Notice>{blockError}</Notice>
            <FormField label="Lý do khóa sân"><input value={blockReason} onChange={(event) => setBlockReason(event.target.value)} /></FormField>
            <button className="owner-button owner-button--primary" onClick={async () => {
              try {
                const result = await createBlock(selected.fieldId, { startAt: selected.slot.startAt, endAt: selected.slot.endAt, reason: blockReason || 'Bảo trì' })
                reloadAll(result.rejectedBookingIds.length ? `Đã khóa sân và hủy ${result.rejectedBookingIds.length} đơn bị ảnh hưởng.` : 'Đã tạo lịch khóa sân cho khung giờ này.')
              } catch (error) { setBlockError(error instanceof Error ? error.message : 'Không thể tạo lịch khóa sân.') }
            }}>Khóa khung giờ này</button>
          </div>}
          {selectedBooking && <div className="owner-booking-detail owner-calendar-customer">
            <h3>Thông tin khách đặt</h3>
            <p>Khách: <strong>{selectedBooking.user.name}</strong> ({selectedBooking.user.email})</p>
            {selectedBooking.user.phone && <p>Điện thoại: {selectedBooking.user.phone}</p>}
            <p>Đơn: {formatRange(selectedBooking.startAt, selectedBooking.endAt)} · {formatMoney(selectedBooking.totalPrice)} · <BookingStatusBadge status={selectedBooking.status} /></p>
            <BookingActions booking={selectedBooking} onDone={reloadAll} />
          </div>}
        </Card>
      </>}
    </>}

    {blockOpen && <BlockModal fields={venue.data?.fields ?? []} fieldId={blockFieldId} onFieldChange={setBlockFieldId} date={blockDate} onDateChange={setBlockDate} start={blockStart} onStartChange={setBlockStart} end={blockEnd} onEndChange={setBlockEnd} reason={blockReason} onReasonChange={setBlockReason} error={blockError} saving={blockSaving} onClose={() => setBlockOpen(false)} onSubmit={submitBlock} />}
  </>
}

function groupEvents(slots: Slot[]): CalendarEvent[] {
  const groups = new Map<string, Slot[]>()
  for (const slot of slots) {
    if (slot.status === 'available' || slot.status === 'past') continue
    const id = slot.bookingId ? `booking:${slot.bookingId}` : slot.blockId ? `block:${slot.blockId}` : `${slot.status}:${slot.startAt}`
    groups.set(id, [...(groups.get(id) ?? []), slot])
  }
  return [...groups].map(([key, group]) => {
    const ordered = [...group].sort((a, b) => a.startMinute - b.startMinute)
    const first = ordered[0]
    const last = ordered[ordered.length - 1]
    return { key, slot: { ...first, endAt: last.endAt, endMinute: last.endMinute, label: `${minuteToTime(first.startMinute)} – ${minuteToTime(last.endMinute)}` }, startMinute: first.startMinute, endMinute: last.endMinute }
  }).sort((a, b) => a.startMinute - b.startMinute)
}

function matchesFilter(status: Slot['status'], filter: StatusFilter) {
  if (filter === 'all') return true
  if (filter === 'booked') return status === 'booked'
  if (filter === 'pending') return status === 'pending' || status === 'held'
  return status === 'blocked'
}

function eventStyle(start: number, end: number, dayStart: number) {
  return { top: ((start - dayStart) / 60) * HOUR_HEIGHT, height: Math.max(24, ((end - start) / 60) * HOUR_HEIGHT - 4) }
}

function StatusPill({ active, tone = 'all', label, count, onClick }: { active: boolean; tone?: StatusFilter | 'confirmed'; label: string; count: number; onClick: () => void }) {
  return <button className={`owner-calendar-status-pill ${active ? 'is-active' : ''} owner-calendar-status-pill--${tone}`} onClick={onClick}>
    {tone !== 'all' && <i />}{label}<b>{count}</b>
  </button>
}

function BlockModal({ fields, fieldId, onFieldChange, date, onDateChange, start, onStartChange, end, onEndChange, reason, onReasonChange, error, saving, onClose, onSubmit }: {
  fields: OwnerField[]; fieldId: string; onFieldChange: (value: string) => void; date: string; onDateChange: (value: string) => void;
  start: string; onStartChange: (value: string) => void; end: string; onEndChange: (value: string) => void; reason: string;
  onReasonChange: (value: string) => void; error: string; saving: boolean; onClose: () => void; onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}) {
  return <div className="owner-calendar-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
    <form className="owner-calendar-lock-modal" onSubmit={onSubmit}>
      <header><div><span>KHÓA LỊCH</span><h2>Tạo lịch khóa sân</h2></div><button type="button" onClick={onClose} aria-label="Đóng">×</button></header>
      <FormField label="Sân con"><select value={fieldId} onChange={(event) => onFieldChange(event.target.value)} required>{fields.map((field) => <option key={field.id} value={field.id}>{field.name} · {field.sportType}</option>)}</select></FormField>
      <FormField label="Ngày"><input type="date" value={date} onChange={(event) => onDateChange(event.target.value)} required /></FormField>
      <div className="owner-calendar-lock-times"><FormField label="Bắt đầu"><input type="time" value={start} onChange={(event) => onStartChange(event.target.value)} required /></FormField><FormField label="Kết thúc"><input type="time" value={end} onChange={(event) => onEndChange(event.target.value)} required /></FormField></div>
      <FormField label="Lý do khóa"><input value={reason} onChange={(event) => onReasonChange(event.target.value)} placeholder="Bảo trì mặt sân" /></FormField>
      <Notice>{error}</Notice>
      <p className="owner-calendar-lock-note">Lịch đặt bị trùng sẽ được giữ nguyên và hệ thống từ chối tạo khóa để bạn xử lý trước.</p>
      <footer><button type="button" className="owner-button" onClick={onClose}>Hủy</button><button className="owner-calendar-lock-primary" disabled={saving}>{saving ? 'Đang lưu…' : 'Tạo lịch khóa'}</button></footer>
    </form>
  </div>
}

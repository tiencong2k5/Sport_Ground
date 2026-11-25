import { useState } from 'react'
import { setVenueHours, type OperatingHour } from '../owner.api'
import { DAY_NAMES, errorMessage, minuteToTime, timeToMinute } from '../owner.format'
import { Notice } from './ui'

// Hiển thị Thứ 2 → Chủ nhật
const ORDER = [1, 2, 3, 4, 5, 6, 0]

/** Cấu hình giờ mở cửa / đóng cửa cho 7 ngày trong tuần. */
export function HoursEditor({
  venueId,
  hours,
  slotMinutes,
  onSaved,
}: {
  venueId: string
  hours: OperatingHour[]
  slotMinutes: number
  onSaved: () => void
}) {
  const [days, setDays] = useState<OperatingHour[]>(() =>
    ORDER.map(
      (dayOfWeek) =>
        hours.find((day) => day.dayOfWeek === dayOfWeek) ?? {
          dayOfWeek,
          openMinute: 360,
          closeMinute: 1320,
          isClosed: false,
        },
    ),
  )
  const [error, setError] = useState('')
  const [saved, setSaved] = useState('')
  const [saving, setSaving] = useState(false)

  const update = (dayOfWeek: number, patch: Partial<OperatingHour>) => {
    setSaved('')
    setDays((current) => current.map((day) => (day.dayOfWeek === dayOfWeek ? { ...day, ...patch } : day)))
  }

  const copyMondayToAll = () => {
    const monday = days[0]
    setSaved('')
    setDays((current) =>
      current.map((day) => ({ ...day, openMinute: monday.openMinute, closeMinute: monday.closeMinute, isClosed: monday.isClosed })),
    )
  }

  const save = async () => {
    for (const day of days) {
      if (day.isClosed) continue
      const name = DAY_NAMES[day.dayOfWeek]
      if (day.openMinute % 30 || day.closeMinute % 30) {
        setError(`${name}: giờ phải tròn 30 phút (vd 06:00, 06:30).`)
        return
      }
      if (day.closeMinute <= day.openMinute) {
        setError(`${name}: giờ đóng cửa phải sau giờ mở cửa.`)
        return
      }
      if (day.closeMinute - day.openMinute < slotMinutes) {
        setError(`${name}: thời gian mở cửa ngắn hơn một khung ${slotMinutes} phút.`)
        return
      }
    }
    setSaving(true)
    setError('')
    try {
      await setVenueHours(venueId, days)
      setSaved('Đã lưu giờ hoạt động.')
      onSaved()
    } catch (caught) {
      setError(errorMessage(caught))
    } finally {
      setSaving(false)
    }
  }

  const slotCount = (day: OperatingHour) =>
    day.isClosed ? 0 : Math.max(0, Math.floor((day.closeMinute - day.openMinute) / slotMinutes))

  return (
    <div>
      <Notice>{error}</Notice>
      <Notice tone="success">{saved}</Notice>
      <table className="owner-table owner-hours">
        <thead>
          <tr>
            <th>Ngày</th>
            <th>Nghỉ</th>
            <th>Mở cửa</th>
            <th>Đóng cửa</th>
            <th>Số khung {slotMinutes}′</th>
          </tr>
        </thead>
        <tbody>
          {days.map((day) => (
            <tr key={day.dayOfWeek} className={day.isClosed ? 'is-muted' : ''}>
              <td>{DAY_NAMES[day.dayOfWeek]}</td>
              <td>
                <input
                  type="checkbox"
                  aria-label={`${DAY_NAMES[day.dayOfWeek]} nghỉ`}
                  checked={day.isClosed}
                  onChange={(event) => update(day.dayOfWeek, { isClosed: event.target.checked })}
                />
              </td>
              <td>
                <input
                  type="time"
                  step={1800}
                  disabled={day.isClosed}
                  value={minuteToTime(day.openMinute)}
                  onChange={(event) => event.target.value && update(day.dayOfWeek, { openMinute: timeToMinute(event.target.value) })}
                />
              </td>
              <td>
                <input
                  type="time"
                  step={1800}
                  disabled={day.isClosed}
                  value={day.closeMinute === 1440 ? '23:59' : minuteToTime(day.closeMinute)}
                  onChange={(event) => {
                    const value = event.target.value
                    if (!value) return
                    // 23:59 được hiểu là đóng cửa lúc 24:00
                    update(day.dayOfWeek, { closeMinute: value === '23:59' ? 1440 : timeToMinute(value) })
                  }}
                />
              </td>
              <td>{slotCount(day)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="owner-form-actions">
        <button type="button" className="owner-button" onClick={copyMondayToAll}>
          Áp dụng giờ Thứ 2 cho cả tuần
        </button>
        <button type="button" className="owner-button owner-button--primary" onClick={save} disabled={saving}>
          {saving ? 'Đang lưu…' : 'Lưu giờ hoạt động'}
        </button>
      </div>
    </div>
  )
}

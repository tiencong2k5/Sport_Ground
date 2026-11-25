import { useState } from 'react'
import { getPriceQuote, setPriceRules, type DayType, type PriceQuote, type PriceRule } from '../owner.api'
import {
  addDays,
  errorMessage,
  formatMoney,
  minuteToTime,
  timeToMinute,
  todayVn,
  vnLocalToIso,
} from '../owner.format'
import { FormField, Notice } from './ui'

const DAY_TYPES: { type: DayType; title: string; hint: string }[] = [
  { type: 'WEEKDAY', title: 'Ngày thường (Thứ 2 – Thứ 6)', hint: 'Ví dụ: giờ vàng 17:00–21:00' },
  { type: 'WEEKEND', title: 'Cuối tuần (Thứ 7, Chủ nhật)', hint: 'Ví dụ: cả ngày cuối tuần, giờ vàng cuối tuần' },
]

type Row = PriceRule & { key: number }
let nextKey = 1

/** Bảng giá theo giờ: giá mặc định + các khung giá riêng (giờ vàng, cuối tuần…). */
export function PriceRulesEditor({
  fieldId,
  defaultPrice,
  rules,
  onSaved,
}: {
  fieldId: string
  defaultPrice: number
  rules: PriceRule[]
  onSaved: () => void
}) {
  const [rows, setRows] = useState<Row[]>(() => rules.map((rule) => ({ ...rule, key: nextKey++ })))
  const [error, setError] = useState('')
  const [saved, setSaved] = useState('')
  const [saving, setSaving] = useState(false)

  const change = (key: number, patch: Partial<PriceRule>) => {
    setSaved('')
    setRows((current) => current.map((row) => (row.key === key ? { ...row, ...patch } : row)))
  }
  const add = (dayType: DayType, preset?: Partial<PriceRule>) => {
    setSaved('')
    setRows((current) => [
      ...current,
      {
        key: nextKey++,
        dayType,
        startMinute: 17 * 60,
        endMinute: 21 * 60,
        pricePerHour: Math.round((defaultPrice * 1.5) / 10_000) * 10_000,
        label: 'Giờ vàng',
        ...preset,
      },
    ])
  }
  const remove = (key: number) => {
    setSaved('')
    setRows((current) => current.filter((row) => row.key !== key))
  }

  const validate = (): string | null => {
    for (const row of rows) {
      if (row.startMinute % 30 || row.endMinute % 30) return 'Giờ của khung giá phải tròn 30 phút.'
      if (row.endMinute <= row.startMinute) return 'Giờ kết thúc khung giá phải sau giờ bắt đầu.'
      if (!Number.isInteger(row.pricePerHour) || row.pricePerHour < 0) return 'Giá phải là số nguyên ≥ 0.'
    }
    for (const { type, title } of DAY_TYPES) {
      const sorted = rows.filter((row) => row.dayType === type).sort((a, b) => a.startMinute - b.startMinute)
      for (let index = 1; index < sorted.length; index += 1) {
        if (sorted[index].startMinute < sorted[index - 1].endMinute) return `${title}: các khung giá bị chồng giờ.`
      }
    }
    return null
  }

  const save = async () => {
    const problem = validate()
    if (problem) return setError(problem)
    setSaving(true)
    setError('')
    try {
      await setPriceRules(
        fieldId,
        rows.map((row) => ({
          dayType: row.dayType,
          startMinute: row.startMinute,
          endMinute: row.endMinute,
          pricePerHour: row.pricePerHour,
          label: row.label?.trim() || undefined,
        })),
      )
      setSaved('Đã lưu bảng giá.')
      onSaved()
    } catch (caught) {
      setError(errorMessage(caught))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div>
      <Notice>{error}</Notice>
      <Notice tone="success">{saved}</Notice>
      <p className="owner-muted">
        Khung giờ không thuộc khung giá nào sẽ tính theo giá mặc định <strong>{formatMoney(defaultPrice)}/giờ</strong>.
        Đơn vắt qua nhiều khung được tính tách theo từng khung.
      </p>
      {DAY_TYPES.map(({ type, title, hint }) => {
        const typeRows = rows.filter((row) => row.dayType === type).sort((a, b) => a.startMinute - b.startMinute)
        return (
          <div key={type} className="owner-price-group">
            <div className="owner-price-group-header">
              <h3>{title}</h3>
              <span className="owner-muted">{hint}</span>
            </div>
            <PriceTimeline rows={typeRows} />
            {typeRows.length > 0 && (
              <table className="owner-table">
                <thead>
                  <tr>
                    <th>Tên khung</th>
                    <th>Từ</th>
                    <th>Đến</th>
                    <th>Giá (đ/giờ)</th>
                    <th aria-label="Xóa" />
                  </tr>
                </thead>
                <tbody>
                  {typeRows.map((row) => (
                    <tr key={row.key}>
                      <td>
                        <input
                          aria-label="Tên khung giá"
                          value={row.label ?? ''}
                          placeholder="Giờ vàng"
                          maxLength={40}
                          onChange={(event) => change(row.key, { label: event.target.value })}
                        />
                      </td>
                      <td>
                        <input
                          aria-label="Giờ bắt đầu"
                          type="time"
                          step={1800}
                          value={minuteToTime(row.startMinute)}
                          onChange={(event) => event.target.value && change(row.key, { startMinute: timeToMinute(event.target.value) })}
                        />
                      </td>
                      <td>
                        <input
                          aria-label="Giờ kết thúc"
                          type="time"
                          step={1800}
                          value={row.endMinute === 1440 ? '23:59' : minuteToTime(row.endMinute)}
                          onChange={(event) => {
                            const value = event.target.value
                            if (value) change(row.key, { endMinute: value === '23:59' ? 1440 : timeToMinute(value) })
                          }}
                        />
                      </td>
                      <td>
                        <input
                          aria-label="Giá mỗi giờ"
                          type="number"
                          min={0}
                          step={10000}
                          value={row.pricePerHour}
                          onChange={(event) => change(row.key, { pricePerHour: Number(event.target.value) })}
                        />
                      </td>
                      <td>
                        <button className="owner-button owner-button--small owner-button--danger" onClick={() => remove(row.key)}>
                          Xóa
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <div className="owner-form-actions owner-form-actions--start">
              <button className="owner-button owner-button--small" onClick={() => add(type)}>
                + Giờ vàng 17:00–21:00
              </button>
              <button
                className="owner-button owner-button--small"
                onClick={() =>
                  add(type, {
                    startMinute: 6 * 60,
                    endMinute: 17 * 60,
                    pricePerHour: defaultPrice,
                    label: type === 'WEEKEND' ? 'Cuối tuần' : '',
                  })
                }
              >
                + Khung giá khác
              </button>
            </div>
          </div>
        )
      })}
      <div className="owner-form-actions">
        <button className="owner-button owner-button--primary" onClick={save} disabled={saving}>
          {saving ? 'Đang lưu…' : 'Lưu bảng giá'}
        </button>
      </div>
      <PriceQuotePreview fieldId={fieldId} />
    </div>
  )
}

/** Thanh 0h–24h tô màu các khung giá để dễ thấy chỗ trống / chồng nhau. */
function PriceTimeline({ rows }: { rows: Row[] }) {
  const max = Math.max(1, ...rows.map((row) => row.pricePerHour))
  return (
    <div className="owner-timeline" aria-hidden="true">
      {rows.map((row) => (
        <span
          key={row.key}
          className="owner-timeline-bar"
          style={{
            left: `${(row.startMinute / 1440) * 100}%`,
            width: `${(Math.max(0, row.endMinute - row.startMinute) / 1440) * 100}%`,
            opacity: 0.45 + 0.55 * (row.pricePerHour / max),
          }}
          title={`${row.label || 'Khung giá'} ${minuteToTime(row.startMinute)}–${minuteToTime(row.endMinute)}`}
        />
      ))}
      {[0, 6, 12, 18, 24].map((hour) => (
        <span key={hour} className="owner-timeline-tick" style={{ left: `${(hour / 24) * 100}%` }}>
          {hour}h
        </span>
      ))}
    </div>
  )
}

/** Thử tính giá một khoảng thời gian bằng chính API mà mục 1 sẽ dùng. */
function PriceQuotePreview({ fieldId }: { fieldId: string }) {
  const [date, setDate] = useState(addDays(todayVn(), 1))
  const [start, setStart] = useState('16:00')
  const [end, setEnd] = useState('18:00')
  const [quote, setQuote] = useState<PriceQuote | null>(null)
  const [error, setError] = useState('')

  const run = async () => {
    setError('')
    try {
      setQuote(await getPriceQuote(fieldId, vnLocalToIso(`${date}T${start}`), vnLocalToIso(`${date}T${end}`)))
    } catch (caught) {
      setQuote(null)
      setError(errorMessage(caught))
    }
  }

  return (
    <div className="owner-quote">
      <h3>Thử tính giá</h3>
      <div className="owner-inline-form">
        <FormField label="Ngày">
          <input type="date" value={date} onChange={(event) => setDate(event.target.value)} />
        </FormField>
        <FormField label="Từ">
          <input type="time" step={1800} value={start} onChange={(event) => setStart(event.target.value)} />
        </FormField>
        <FormField label="Đến">
          <input type="time" step={1800} value={end} onChange={(event) => setEnd(event.target.value)} />
        </FormField>
        <button className="owner-button" onClick={run}>
          Tính giá
        </button>
      </div>
      <Notice>{error}</Notice>
      {quote && (
        <div className="owner-quote-result">
          <strong>{formatMoney(quote.totalPrice)}</strong>
          <ul>
            {quote.segments.map((segment) => (
              <li key={`${segment.date}-${segment.startMinute}`}>
                {minuteToTime(segment.startMinute)}–{minuteToTime(segment.endMinute)} ·{' '}
                {segment.label ?? 'Giá mặc định'} · {formatMoney(segment.pricePerHour)}/giờ → {formatMoney(Math.round(segment.amount))}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

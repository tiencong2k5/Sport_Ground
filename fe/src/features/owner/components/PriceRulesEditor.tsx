import { useState } from 'react'
import { getPriceQuote, setPriceRules, type PriceQuote, type PriceRule } from '../owner.api'
import {
  addDays,
  errorMessage,
  formatMoney,
  todayVn,
  vnLocalToIso,
} from '../owner.format'
import { FormField, Notice } from './ui'

const DAYS = ['Chủ nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7']

type Row = PriceRule & { key: number }
let nextKey = 1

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
  const add = () => {
    setSaved('')
    setRows((current) => [
      ...current,
      {
        key: nextKey++,
        name: 'Giờ vàng',
        dayOfWeek: null,
        startTime: '17:00',
        endTime: '21:00',
        pricePerHour: Math.round((defaultPrice * 1.5) / 10_000) * 10_000,
        priority: 10,
        status: 'ACTIVE',
      },
    ])
  }
  const remove = (key: number) => {
    setSaved('')
    setRows((current) => current.filter((row) => row.key !== key))
  }

  const validate = (): string | null => {
    for (const row of rows) {
      if (!row.name.trim()) return 'Nhập tên quy tắc giá.'
      const start = toMinute(row.startTime)
      const end = row.endTime === '00:00' ? 1440 : toMinute(row.endTime)
      if (start % 30 || end % 30) return 'Giờ của khung giá phải tròn 30 phút.'
      if (end <= start) return 'Giờ kết thúc khung giá phải sau giờ bắt đầu.'
      if (!Number.isInteger(row.pricePerHour) || row.pricePerHour < 0) return 'Giá phải là số nguyên ≥ 0.'
    }
    for (let index = 0; index < rows.length; index += 1) {
      for (let nextIndex = index + 1; nextIndex < rows.length; nextIndex += 1) {
        const current = rows[index]
        const next = rows[nextIndex]
        if (
          current.dayOfWeek !== next.dayOfWeek ||
          (current.priority ?? 0) !== (next.priority ?? 0) ||
          !dateRangesOverlap(current, next)
        ) continue
        const currentStart = toMinute(current.startTime)
        const currentEnd = current.endTime === '00:00' ? 1440 : toMinute(current.endTime)
        const nextStart = toMinute(next.startTime)
        const nextEnd = next.endTime === '00:00' ? 1440 : toMinute(next.endTime)
        if (currentStart < nextEnd && nextStart < currentEnd) {
          return 'Các khung cùng thứ và độ ưu tiên bị chồng giờ.'
        }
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
        rows.map((rule) => ({
          name: rule.name,
          dayOfWeek: rule.dayOfWeek,
          startTime: rule.startTime,
          endTime: rule.endTime,
          pricePerHour: rule.pricePerHour,
          priority: rule.priority,
          effectiveFrom: rule.effectiveFrom || undefined,
          effectiveTo: rule.effectiveTo || undefined,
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
        Quy tắc có độ ưu tiên cao hơn sẽ được dùng khi trùng thời gian. Chọn “Mọi ngày” để áp dụng mặc định; kết thúc
        lúc 00:00 nghĩa là hết ngày.
      </p>
      <div className="owner-table-wrap">
        <table className="owner-table">
          <thead>
            <tr>
              <th>Tên quy tắc</th>
              <th>Thứ</th>
              <th>Từ</th>
              <th>Đến</th>
              <th>Giá (đ/giờ)</th>
              <th>Ưu tiên</th>
              <th aria-label="Xóa" />
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.key}>
                <td>
                  <input
                    aria-label="Tên quy tắc giá"
                    value={row.name}
                    maxLength={150}
                    onChange={(event) => change(row.key, { name: event.target.value })}
                  />
                </td>
                <td>
                  <select
                    aria-label="Thứ áp dụng"
                    value={row.dayOfWeek ?? 'all'}
                    onChange={(event) =>
                      change(row.key, {
                        dayOfWeek: event.target.value === 'all' ? null : Number(event.target.value),
                      })
                    }
                  >
                    <option value="all">Mọi ngày</option>
                    {DAYS.map((day, index) => (
                      <option key={day} value={index}>{day}</option>
                    ))}
                  </select>
                </td>
                <td>
                  <input
                    aria-label="Giờ bắt đầu"
                    type="time"
                    step={1800}
                    value={row.startTime}
                    onChange={(event) => change(row.key, { startTime: event.target.value })}
                  />
                </td>
                <td>
                  <input
                    aria-label="Giờ kết thúc"
                    type="time"
                    step={1800}
                    value={row.endTime}
                    onChange={(event) => change(row.key, { endTime: event.target.value })}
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
                  <input
                    aria-label="Độ ưu tiên"
                    type="number"
                    min={0}
                    value={row.priority ?? 0}
                    onChange={(event) => change(row.key, { priority: Number(event.target.value) })}
                  />
                </td>
                <td>
                  <button
                    className="owner-button owner-button--small owner-button--danger"
                    onClick={() => remove(row.key)}
                  >
                    Xóa
                  </button>
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr><td colSpan={7}>Chưa có quy tắc giá. Thêm một quy tắc để khách có thể đặt sân.</td></tr>
            )}
          </tbody>
        </table>
      </div>
      <div className="owner-form-actions">
        <button className="owner-button" onClick={add}>+ Thêm quy tắc giá</button>
        <button className="owner-button owner-button--primary" onClick={save} disabled={saving}>
          {saving ? 'Đang lưu…' : 'Lưu bảng giá'}
        </button>
      </div>
      <PriceQuotePreview fieldId={fieldId} />
    </div>
  )
}

function toMinute(time: string) {
  const [hours, minutes] = time.split(':').map(Number)
  return hours * 60 + minutes
}

function dateRangesOverlap(first: PriceRule, second: PriceRule) {
  return (
    (!first.effectiveTo || !second.effectiveFrom || first.effectiveTo >= second.effectiveFrom) &&
    (!second.effectiveTo || !first.effectiveFrom || second.effectiveTo >= first.effectiveFrom)
  )
}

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
        <button className="owner-button" onClick={run}>Tính giá</button>
      </div>
      <Notice>{error}</Notice>
      {quote && (
        <div className="owner-quote-result">
          <strong>{formatMoney(quote.totalPrice)}</strong>
          <ul>
            {quote.segments.map((segment) => (
              <li key={`${segment.date}-${segment.startMinute}`}>
                {segment.startMinute === 1440 ? '24:00' : `${String(Math.floor(segment.startMinute / 60)).padStart(2, '0')}:${String(segment.startMinute % 60).padStart(2, '0')}`}
                –{segment.endMinute === 1440 ? '24:00' : `${String(Math.floor(segment.endMinute / 60)).padStart(2, '0')}:${String(segment.endMinute % 60).padStart(2, '0')}`} ·{' '}
                {segment.name} · {formatMoney(segment.pricePerHour)}/giờ → {formatMoney(Math.round(segment.amount))}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

import { useEffect, useMemo, useState, type FormEvent } from 'react'
import {
  getFieldFilterOptions,
  getCachedDefaultFields,
  getCachedFieldSearch,
  getCachedFieldFilters,
  searchFields,
  type FieldFilterOptions,
  type FieldSearchParams,
  type SportField,
} from './fields.api'
import { formatPrice, todayInVietnam } from '../../lib/format'
import './FieldSearch.css'

interface SearchForm {
  sportType: string
  area: string
  date: string
  startTime: string
  endTime: string
  quantity: number
}

const EMPTY_FORM: SearchForm = {
  sportType: '',
  area: '',
  date: '',
  startTime: '',
  endTime: '',
  quantity: 1,
}

function validate(form: SearchForm): string | null {
  const hasTimeFilter = Boolean(form.date || form.startTime || form.endTime)
  if (hasTimeFilter) {
    if (!form.date || !form.startTime || !form.endTime) {
      return 'Vui lòng chọn đủ ngày, giờ bắt đầu và giờ kết thúc.'
    }
    if (form.endTime <= form.startTime) {
      return 'Giờ kết thúc phải sau giờ bắt đầu.'
    }
    const endAt = new Date(`${form.date}T${form.endTime}:00+07:00`)
    if (endAt.getTime() <= Date.now()) {
      return 'Khung giờ đã chọn đã qua.'
    }
  }
  if (!Number.isInteger(form.quantity) || form.quantity < 1 || form.quantity > 10) {
    return 'Số lượng sân phải từ 1 đến 10.'
  }
  return null
}

function toParams(form: SearchForm): FieldSearchParams {
  return {
    sportType: form.sportType || undefined,
    area: form.area.trim() || undefined,
    date: form.date || undefined,
    startTime: form.startTime || undefined,
    endTime: form.endTime || undefined,
    quantity: form.quantity > 1 ? form.quantity : undefined,
  }
}

function groupByLocation(fields: SportField[]) {
  const groups = new Map<string, SportField[]>()
  for (const field of fields) {
    const list = groups.get(field.location) ?? []
    list.push(field)
    groups.set(field.location, list)
  }
  return [...groups.entries()]
}

export function FieldSearch({ variant = 'default' }: { variant?: 'default' | 'landing' }) {
  const [form, setForm] = useState<SearchForm>(EMPTY_FORM)
  const [options, setOptions] = useState<FieldFilterOptions>({
    sportTypes: [],
    areas: [],
    ...(getCachedFieldFilters() ?? {}),
  })
  const [fields, setFields] = useState<SportField[]>(() => getCachedDefaultFields() ?? [])
  const [appliedDate, setAppliedDate] = useState('')
  const appliedTimeFilter = Boolean(appliedDate)
  const [loading, setLoading] = useState(() => !getCachedDefaultFields())
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [filterError, setFilterError] = useState<string | null>(null)

  const groups = useMemo(() => groupByLocation(fields), [fields])
  const minDate = todayInVietnam()

  async function runSearch(next: SearchForm) {
    const params = toParams(next)
    // Availability changes frequently; always wait for a fresh server answer for time searches.
    const cached = next.date ? undefined : getCachedFieldSearch(params)
    if (cached) {
      setFields(cached)
      setAppliedDate(next.date)
    }
    setLoading(!cached)
    setRefreshing(true)
    setError(null)
    try {
      setFields(await searchFields(params))
      setAppliedDate(next.date)
    } catch (err) {
      if (!cached) setFields([])
      setError(err instanceof Error ? err.message : 'Không thể tải danh sách sân.')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }

  useEffect(() => {
    let active = true
    getFieldFilterOptions()
      .then((result) => {
        if (active) setOptions(result)
      })
      .catch((err: unknown) => {
        if (active) {
          setFilterError(
            err instanceof Error
              ? `Không tải được gợi ý bộ môn/khu vực: ${err.message}`
              : 'Không tải được gợi ý bộ môn/khu vực.',
          )
        }
      })
    searchFields({})
      .then((result) => {
        if (active) setFields(result)
      })
      .catch((err: unknown) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'Không thể tải danh sách sân.')
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  function update<K extends keyof SearchForm>(key: K, value: SearchForm[K]) {
    setForm((current) => ({ ...current, [key]: value }))
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const message = validate(form)
    if (message) {
      setError(message)
      return
    }
    void runSearch(form)
  }

  function handleReset() {
    setForm(EMPTY_FORM)
    void runSearch(EMPTY_FORM)
  }

  return (
    <section className={`field-search${variant === 'landing' ? ' field-search--landing' : ''}`} id="search">
      <div className="section-heading search-heading">
        <div>
          <p className="eyebrow">TÌM SÂN</p>
          <h2>Tìm sân phù hợp</h2>
        </div>
        <span className="module-count">{fields.length} SÂN</span>
      </div>

      <form className="search-form" onSubmit={handleSubmit} noValidate>
        <label className="search-field">
          <span>Môn thể thao</span>
          <select
            value={form.sportType}
            onChange={(event) => update('sportType', event.target.value)}
          >
            <option value="">Tất cả</option>
            {options.sportTypes.map((sport) => (
              <option key={sport} value={sport}>
                {sport}
              </option>
            ))}
          </select>
        </label>

        <label className="search-field search-field--wide">
          <span>Khu vực</span>
          <input
            type="text"
            list="field-areas"
            placeholder="Quận, thành phố..."
            maxLength={100}
            value={form.area}
            onChange={(event) => update('area', event.target.value)}
          />
          <datalist id="field-areas">
            {options.areas.map((area) => (
              <option key={area} value={area} />
            ))}
          </datalist>
        </label>

        <label className="search-field">
          <span>Ngày</span>
          <input
            type="date"
            min={minDate}
            value={form.date}
            onChange={(event) => update('date', event.target.value)}
          />
        </label>

        <label className="search-field">
          <span>Từ</span>
          <input
            type="time"
            value={form.startTime}
            onChange={(event) => update('startTime', event.target.value)}
          />
        </label>

        <label className="search-field">
          <span>Đến</span>
          <input
            type="time"
            value={form.endTime}
            onChange={(event) => update('endTime', event.target.value)}
          />
        </label>

        {variant !== 'landing' && <label className="search-field search-field--narrow">
          <span>Số sân</span>
          <input
            type="number"
            min={1}
            max={10}
            value={form.quantity}
            onChange={(event) => update('quantity', Number(event.target.value))}
          />
        </label>}

        <div className="search-actions">
          <button type="submit" className="search-button" disabled={loading || refreshing}>
            {loading ? 'Đang tìm...' : refreshing ? 'Đang cập nhật...' : 'Tìm sân'}
          </button>
          {variant !== 'landing' && <button type="button" className="reset-button" onClick={handleReset}>
            Xóa lọc
          </button>}
        </div>
      </form>

      {error && (
        <p className="search-error" role="alert">
          {error}
        </p>
      )}
      {!error && filterError && (
        <p className="search-error" role="status">
          {filterError} Bạn vẫn có thể nhập khu vực và tìm sân thủ công.
        </p>
      )}

      {!loading && !error && fields.length === 0 && (
        <p className="search-empty">
          Không tìm thấy sân phù hợp. Thử đổi khu vực, khung giờ hoặc giảm số
          lượng sân.
        </p>
      )}

      <div className="search-results">
        {groups.map(([location, items]) => (
          <div className="result-group" key={location}>
            <div className="result-group-header">
              <h3>{location}</h3>
              <span>
                {items.length} sân{appliedTimeFilter ? ' còn trống' : ''}
              </span>
            </div>
            <div className="result-grid">
              {items.map((field) => (
                <a
                  className="result-card"
                  key={field.id}
                  href={`#/fields/${field.id}${appliedDate ? `?date=${appliedDate}` : ''}`}
                >
                  {field.imageUrls?.[0] && <img className="result-image" src={field.imageUrls[0]} alt={`Ảnh ${field.name}`} loading="lazy" />}
                  <span className="result-sport">{field.sportType}</span>
                  <h4>{field.name}</h4>
                  {field.description && <p>{field.description}</p>}
                  <div className="result-footer">
                    <strong>{formatPrice(field.pricePerHour)}</strong>
                    <span>/ giờ</span>
                    {appliedTimeFilter && (
                      <span className="result-badge">Còn trống</span>
                    )}
                  </div>
                </a>
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}

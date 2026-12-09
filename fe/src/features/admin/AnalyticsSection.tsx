import { useEffect, useState } from 'react'
import { getAdminAnalytics, type AdminAnalytics } from './admin.api'

const RANGES = [7, 30, 90]
const COLORS = ['#e8752d', '#2f9e6b', '#3b82c4', '#8b5cf6', '#d4a017', '#d9534f']
const STATUS_COLORS: Record<string, string> = {
  COMPLETED: '#2f9e6b', CONFIRMED: '#3b82c4', PENDING: '#d4a017', CANCELLED: '#9aa39b', REJECTED: '#d9534f',
  OPEN: '#d9534f', IN_PROGRESS: '#d4a017', WAITING_RESPONSE: '#8b5cf6', RESOLVED: '#2f9e6b', CLOSED: '#9aa39b',
}
const LABELS: Record<string, string> = {
  COMPLETED: 'Hoàn thành', CONFIRMED: 'Đã xác nhận', PENDING: 'Chờ duyệt', CANCELLED: 'Đã hủy', REJECTED: 'Từ chối',
  OPEN: 'Mới', IN_PROGRESS: 'Đang xử lý', WAITING_RESPONSE: 'Chờ phản hồi', RESOLVED: 'Đã giải quyết', CLOSED: 'Đã đóng',
}
const vnd = (n: number) => new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 }).format(n)
const short = (n: number) => (n >= 1e6 ? `${+(n / 1e6).toFixed(1)}tr` : n >= 1e3 ? `${Math.round(n / 1e3)}k` : String(n))

export function AnalyticsSection() {
  const [days, setDays] = useState(30)
  const [data, setData] = useState<AdminAnalytics | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    getAdminAnalytics(days)
      .then((result) => { if (active) { setError(''); setData(result) } })
      .catch((caught: unknown) => { if (active) setError(caught instanceof Error ? caught.message : 'Không tải được biểu đồ.') })
    return () => { active = false }
  }, [days])

  if (error) return <p className="admin-error" role="alert">{error}</p>
  if (!data) return <div className="admin-loading">Đang tải biểu đồ…</div>

  return (
    <div className="admin-analytics">
      <div className="admin-analytics-bar">
        <h2>Phân tích số liệu</h2>
        <div role="group" aria-label="Khoảng thời gian">
          {RANGES.map((range) => (
            <button key={range} type="button" className={range === days ? 'is-active' : ''} onClick={() => setDays(range)}>{range} ngày</button>
          ))}
        </div>
      </div>
      <div className="admin-chart-grid">
        <section className="admin-panel admin-chart-wide">
          <div className="admin-panel-heading"><div><h2>Doanh thu theo ngày</h2><p>Đơn đã xác nhận và hoàn thành</p></div></div>
          <BarChart items={data.daily.map((d) => ({ label: d.day.slice(5), value: d.revenue }))} format={vnd} />
        </section>
        <section className="admin-panel">
          <div className="admin-panel-heading"><div><h2>Đơn theo trạng thái</h2><p>{data.days} ngày qua</p></div></div>
          <Donut items={data.byStatus.map((s) => ({ label: LABELS[s.status] ?? s.status, value: s.count, color: STATUS_COLORS[s.status] }))} />
        </section>
        <section className="admin-panel admin-chart-wide">
          <div className="admin-panel-heading"><div><h2>Lượt đặt sân theo ngày</h2></div></div>
          <LineChart items={data.daily.map((d) => ({ label: d.day.slice(5), value: d.bookings }))} />
        </section>
        <section className="admin-panel">
          <div className="admin-panel-heading"><div><h2>Khiếu nại</h2><p>Theo trạng thái</p></div></div>
          <Donut items={data.complaintsByStatus.map((s) => ({ label: LABELS[s.status] ?? s.status, value: s.count, color: STATUS_COLORS[s.status] }))} />
        </section>
        <section className="admin-panel">
          <div className="admin-panel-heading"><div><h2>Theo môn thể thao</h2></div></div>
          <div className="admin-table-scroll">
            <table className="admin-table">
              <thead><tr><th>Môn</th><th>Đơn</th><th>Doanh thu</th></tr></thead>
              <tbody>
                {data.bySport.map((s) => <tr key={s.sport}><td><strong>{s.sport}</strong></td><td>{s.bookings}</td><td>{vnd(s.revenue)}</td></tr>)}
                {!data.bySport.length && <tr><td colSpan={3} className="admin-empty">Chưa có dữ liệu.</td></tr>}
              </tbody>
            </table>
          </div>
        </section>
        <section className="admin-panel admin-chart-wide">
          <div className="admin-panel-heading"><div><h2>Cụm sân doanh thu cao nhất</h2></div></div>
          <HBars items={data.topVenues.map((v) => ({ label: v.venue, value: v.revenue, note: `${v.bookings} đơn` }))} />
        </section>
      </div>
    </div>
  )
}

function Empty() { return <p className="admin-empty">Chưa có dữ liệu.</p> }

function BarChart({ items, format }: { items: { label: string; value: number }[]; format: (n: number) => string }) {
  if (!items.length) return <Empty />
  const W = 640, H = 220, P = { l: 44, r: 8, t: 10, b: 24 }
  const max = Math.max(...items.map((i) => i.value), 1)
  const bw = (W - P.l - P.r) / items.length
  const every = Math.ceil(items.length / 10)
  return (
    <svg className="admin-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Biểu đồ cột doanh thu">
      {[0, 0.5, 1].map((t) => {
        const y = P.t + (H - P.t - P.b) * (1 - t)
        return <g key={t}><line x1={P.l} x2={W - P.r} y1={y} y2={y} stroke="#e6ebe6" /><text x={P.l - 6} y={y + 4} textAnchor="end" fontSize="10" fill="#7e887f">{short(max * t)}</text></g>
      })}
      {items.map((item, i) => {
        const h = ((H - P.t - P.b) * item.value) / max
        const x = P.l + i * bw
        return (
          <g key={item.label}>
            <rect x={x + bw * 0.15} y={H - P.b - h} width={bw * 0.7} height={h} rx="2" fill="#e8752d"><title>{`${item.label}: ${format(item.value)}`}</title></rect>
            {i % every === 0 && <text x={x + bw / 2} y={H - 8} textAnchor="middle" fontSize="10" fill="#7e887f">{item.label}</text>}
          </g>
        )
      })}
    </svg>
  )
}

function LineChart({ items }: { items: { label: string; value: number }[] }) {
  if (!items.length) return <Empty />
  const W = 640, H = 200, P = { l: 30, r: 8, t: 10, b: 24 }
  const max = Math.max(...items.map((i) => i.value), 1)
  const step = items.length > 1 ? (W - P.l - P.r) / (items.length - 1) : 0
  const pts = items.map((item, i) => [P.l + i * step, H - P.b - ((H - P.t - P.b) * item.value) / max] as const)
  const path = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ')
  const every = Math.ceil(items.length / 10)
  return (
    <svg className="admin-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Biểu đồ đường lượt đặt">
      {[0, 0.5, 1].map((t) => {
        const y = P.t + (H - P.t - P.b) * (1 - t)
        return <g key={t}><line x1={P.l} x2={W - P.r} y1={y} y2={y} stroke="#e6ebe6" /><text x={P.l - 6} y={y + 4} textAnchor="end" fontSize="10" fill="#7e887f">{Math.round(max * t)}</text></g>
      })}
      <path d={`${path} L${pts[pts.length - 1][0]},${H - P.b} L${pts[0][0]},${H - P.b} Z`} fill="#3b82c4" opacity="0.12" />
      <path d={path} fill="none" stroke="#3b82c4" strokeWidth="2" />
      {pts.map(([x, y], i) => (
        <g key={items[i].label}>
          <circle cx={x} cy={y} r="3" fill="#3b82c4"><title>{`${items[i].label}: ${items[i].value}`}</title></circle>
          {i % every === 0 && <text x={x} y={H - 8} textAnchor="middle" fontSize="10" fill="#7e887f">{items[i].label}</text>}
        </g>
      ))}
    </svg>
  )
}

function Donut({ items }: { items: { label: string; value: number; color?: string }[] }) {
  const total = items.reduce((sum, i) => sum + i.value, 0)
  if (!total) return <Empty />
  const R = 52, C = 2 * Math.PI * R
  const offsets = items.map((_, i) => items.slice(0, i).reduce((sum, x) => sum + (x.value / total) * C, 0))
  return (
    <div className="admin-donut">
      <svg viewBox="0 0 140 140" role="img" aria-label="Biểu đồ tròn">
        <g transform="rotate(-90 70 70)">
          {items.map((item, i) => {
            const len = (item.value / total) * C
            return <circle key={item.label} cx="70" cy="70" r={R} fill="none" stroke={item.color ?? COLORS[i % COLORS.length]} strokeWidth="22" strokeDasharray={`${len} ${C - len}`} strokeDashoffset={-offsets[i]}><title>{`${item.label}: ${item.value}`}</title></circle>
          })}
        </g>
        <text x="70" y="68" textAnchor="middle" fontSize="20" fontWeight="700" fill="#202820">{total}</text>
        <text x="70" y="84" textAnchor="middle" fontSize="10" fill="#7e887f">tổng</text>
      </svg>
      <ul>
        {items.map((item, i) => (
          <li key={item.label}><i style={{ background: item.color ?? COLORS[i % COLORS.length] }} />{item.label}<b>{item.value}</b></li>
        ))}
      </ul>
    </div>
  )
}

function HBars({ items }: { items: { label: string; value: number; note: string }[] }) {
  if (!items.length) return <Empty />
  const max = Math.max(...items.map((i) => i.value), 1)
  return (
    <div className="admin-hbars">
      {items.map((item) => (
        <div key={item.label}>
          <span>{item.label}<small>{item.note}</small></span>
          <div><i style={{ width: `${(item.value / max) * 100}%` }} /></div>
          <b>{vnd(item.value)}</b>
        </div>
      ))}
    </div>
  )
}

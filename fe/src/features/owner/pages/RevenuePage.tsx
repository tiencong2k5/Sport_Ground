import { useState } from 'react'
import { Card, Empty, FormField, Loading, Notice, PageHeader, StatTile } from '../components/ui'
import { getRevenue, getVenues, type RevenueReport } from '../owner.api'
import { formatDate, formatMoney, formatMoneyShort, todayVn } from '../owner.format'
import { useAsync } from '../useAsync'

export function RevenuePage() {
  const today = todayVn()
  const [groupBy, setGroupBy] = useState<'day' | 'month'>('day')
  const [month, setMonth] = useState(today.slice(0, 7))
  const [year, setYear] = useState(today.slice(0, 4))
  const [venueId, setVenueId] = useState('')
  const venues = useAsync('venues', getVenues)

  const range =
    groupBy === 'day'
      ? { from: `${month}-01`, to: lastDayOfMonth(month) }
      : { from: `${year}-01-01`, to: `${year}-12-31` }
  const query = { groupBy, ...range, venueId: venueId || undefined }
  const report = useAsync(JSON.stringify(query), () => getRevenue(query))
  const data = report.data

  return (
    <>
      <PageHeader eyebrow="THỐNG KÊ" title="Doanh thu">
        Tính trên các đơn đã xác nhận, theo ngày chơi (giờ Việt Nam).
      </PageHeader>

      <div className="owner-inline-form owner-filters">
        <FormField label="Thống kê theo">
          <select value={groupBy} onChange={(event) => setGroupBy(event.target.value as 'day' | 'month')}>
            <option value="day">Ngày (trong một tháng)</option>
            <option value="month">Tháng (trong một năm)</option>
          </select>
        </FormField>
        {groupBy === 'day' ? (
          <FormField label="Tháng">
            <input type="month" value={month} onChange={(event) => event.target.value && setMonth(event.target.value)} />
          </FormField>
        ) : (
          <FormField label="Năm">
            <input
              type="number"
              min={2000}
              max={2100}
              value={year}
              onChange={(event) => /^\d{4}$/.test(event.target.value) && setYear(event.target.value)}
            />
          </FormField>
        )}
        <FormField label="Cụm sân">
          <select value={venueId} onChange={(event) => setVenueId(event.target.value)}>
            <option value="">Tất cả cụm sân</option>
            {venues.data?.map((venue) => (
              <option key={venue.id} value={venue.id}>
                {venue.name}
              </option>
            ))}
          </select>
        </FormField>
      </div>

      <Notice>{report.error}</Notice>
      {!data ? (
        !report.error && <Loading />
      ) : (
        <>
          <div className="owner-stats">
            <StatTile label="Tổng doanh thu" value={formatMoney(data.totalRevenue)} hint={`${formatDate(data.from)} – ${formatDate(data.to)}`} />
            <StatTile label="Số đơn đã xác nhận" value={data.totalBookings} />
            <StatTile
              label="Trung bình mỗi đơn"
              value={formatMoney(data.totalBookings ? Math.round(data.totalRevenue / data.totalBookings) : 0)}
            />
            <StatTile label={groupBy === 'day' ? 'Ngày cao nhất' : 'Tháng cao nhất'} value={bestPeriod(data)} />
          </div>

          <Card title={groupBy === 'day' ? 'Doanh thu theo ngày' : 'Doanh thu theo tháng'}>
            {data.totalRevenue === 0 ? <Empty>Chưa có doanh thu trong khoảng này.</Empty> : <RevenueChart report={data} />}
          </Card>

          <Card title="Theo sân">
            {data.byField.length === 0 ? (
              <Empty>Không có dữ liệu.</Empty>
            ) : (
              <table className="owner-table">
                <thead>
                  <tr>
                    <th>Sân</th>
                    <th>Cụm sân</th>
                    <th>Số đơn</th>
                    <th>Doanh thu</th>
                    <th>Tỷ trọng</th>
                  </tr>
                </thead>
                <tbody>
                  {data.byField.map((row) => (
                    <tr key={row.fieldId}>
                      <td>{row.fieldName}</td>
                      <td>{row.venueName}</td>
                      <td>{row.bookings}</td>
                      <td>{formatMoney(row.revenue)}</td>
                      <td>
                        <span className="owner-share">
                          <span style={{ width: `${(row.revenue / data.totalRevenue) * 100}%` }} />
                        </span>
                        {Math.round((row.revenue / data.totalRevenue) * 100)}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>
        </>
      )}
    </>
  )
}

function RevenueChart({ report }: { report: RevenueReport }) {
  const max = Math.max(...report.series.map((row) => row.revenue))
  const label = (period: string) =>
    report.groupBy === 'day' ? period.slice(8) : `T${Number(period.slice(5))}`
  return (
    <>
      <div className="owner-chart" role="img" aria-label="Biểu đồ cột doanh thu">
        <span className="owner-chart-max">{formatMoneyShort(max)}</span>
        {report.series.map((row) => (
          <div key={row.period} className="owner-chart-col" title={`${row.period}: ${formatMoney(row.revenue)} · ${row.bookings} đơn`}>
            <span className="owner-chart-bar" style={{ height: `${max ? (row.revenue / max) * 100 : 0}%` }} />
            <span className="owner-chart-label">{label(row.period)}</span>
          </div>
        ))}
      </div>
      <details className="owner-chart-table">
        <summary>Xem bảng số liệu</summary>
        <table className="owner-table">
          <thead>
            <tr>
              <th>{report.groupBy === 'day' ? 'Ngày' : 'Tháng'}</th>
              <th>Số đơn</th>
              <th>Doanh thu</th>
            </tr>
          </thead>
          <tbody>
            {report.series
              .filter((row) => row.bookings > 0)
              .map((row) => (
                <tr key={row.period}>
                  <td>{report.groupBy === 'day' ? formatDate(row.period) : row.period}</td>
                  <td>{row.bookings}</td>
                  <td>{formatMoney(row.revenue)}</td>
                </tr>
              ))}
          </tbody>
        </table>
      </details>
    </>
  )
}

function bestPeriod(report: RevenueReport) {
  const best = report.series.reduce((top, row) => (row.revenue > top.revenue ? row : top), report.series[0])
  if (!best || best.revenue === 0) return '—'
  return report.groupBy === 'day' ? formatDate(best.period).slice(0, 5) : `Tháng ${Number(best.period.slice(5))}`
}

function lastDayOfMonth(month: string) {
  const [y, m] = month.split('-').map(Number)
  return `${month}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, '0')}`
}

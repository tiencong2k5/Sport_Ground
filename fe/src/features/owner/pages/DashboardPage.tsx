import { BookingStatusBadge, Card, Empty, Loading, Notice, PageHeader, StatTile } from '../components/ui'
import { getOverview, getOwnerBookings } from '../owner.api'
import { formatMoney, formatRange } from '../owner.format'
import { useAsync } from '../useAsync'

export function DashboardPage() {
  const overview = useAsync('overview', getOverview)
  const pending = useAsync('pending', () => getOwnerBookings({ status: 'PENDING', pageSize: 5 }))

  return (
    <>
      <PageHeader eyebrow="TỔNG QUAN" title="Hôm nay ở sân của bạn" />
      <Notice>{overview.error}</Notice>
      {overview.data ? (
        <div className="owner-stats">
          <StatTile
            label="Doanh thu hôm nay"
            value={formatMoney(overview.data.today.revenue)}
            hint={`${overview.data.today.bookings} đơn đã xác nhận`}
          />
          <StatTile
            label="Doanh thu tháng này"
            value={formatMoney(overview.data.month.revenue)}
            hint={`${overview.data.month.bookings} đơn đã xác nhận`}
          />
          <StatTile
            label="Đơn chờ duyệt"
            value={overview.data.pendingBookings}
            hint={<a href="#/bookings">Xử lý ngay →</a>}
          />
          <StatTile
            label="Cụm sân / sân con"
            value={`${overview.data.activeVenues} / ${overview.data.activeFields}`}
            hint={<a href="#/venues">Quản lý →</a>}
          />
          <StatTile label="Sân đang bảo trì" value={overview.data.maintenanceFields} hint={<a href="#/schedule">Xem lịch sân →</a>} />
        </div>
      ) : (
        !overview.error && <Loading />
      )}

      <Card title="Đơn chờ duyệt gần nhất" actions={<a href="#/bookings">Xem tất cả</a>}>
        <Notice>{pending.error}</Notice>
        {!pending.data ? (
          !pending.error && <Loading />
        ) : pending.data.items.length === 0 ? (
          <Empty>Không có đơn nào đang chờ duyệt.</Empty>
        ) : (
          <ul className="owner-list">
            {pending.data.items.map((booking) => (
              <li key={booking.id} className="owner-list-row">
                <div>
                  <strong>
                    {booking.field.venue?.name} · {booking.field.name}
                  </strong>
                  <span>{formatRange(booking.startAt, booking.endAt)}</span>
                </div>
                <span>{booking.user.name}</span>
                <span>{formatMoney(booking.totalPrice)}</span>
                <BookingStatusBadge status={booking.status} />
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  )
}

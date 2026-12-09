import { useState } from 'react'
import { BookingActions } from '../components/BookingActions'
import { BookingStatusBadge, Card, Empty, FormField, Loading, Notice, PageHeader } from '../components/ui'
import { getOwnerBookings, getVenue, getVenues, type OwnerBookingStatus } from '../owner.api'
import { BOOKING_STATUS_LABEL, formatDateTime, formatMoney, formatRange } from '../owner.format'
import { useAsync } from '../useAsync'

const TABS: (OwnerBookingStatus | 'ALL')[] = [
  'PENDING',
  'CONFIRMED',
  'COMPLETED',
  'REJECTED',
  'CANCELLED',
  'ALL',
]
const PAGE_SIZE = 20

export function BookingsPage() {
  const [status, setStatus] = useState<OwnerBookingStatus | 'ALL'>('PENDING')
  const [venueId, setVenueId] = useState('')
  const [fieldId, setFieldId] = useState('')
  const [detailId, setDetailId] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [page, setPage] = useState(1)
  const [message, setMessage] = useState('')

  const venues = useAsync('venues', getVenues)
  const venue = useAsync(venueId ? `venue:${venueId}` : null, () => getVenue(venueId))
  const query = { status: status === 'ALL' ? undefined : status, venueId: venueId || undefined, fieldId: fieldId || undefined, from: from || undefined, to: to || undefined, page, pageSize: PAGE_SIZE }
  const bookings = useAsync(JSON.stringify(query), () => getOwnerBookings(query))
  const detailBooking = bookings.data?.items.find((booking) => booking.id === detailId)
  const totalPages = bookings.data ? Math.max(1, Math.ceil(bookings.data.total / PAGE_SIZE)) : 1

  const resetPage = <T,>(setter: (value: T) => void) => (value: T) => {
    setter(value)
    setPage(1)
  }

  return (
    <>
      <PageHeader eyebrow="ĐƠN ĐẶT SÂN" title="Xác nhận / từ chối đơn">
        Đơn chờ duyệt sắp diễn ra được xếp lên đầu. Đơn bị từ chối sẽ trả lại khung giờ cho khách khác.
      </PageHeader>

      <div className="owner-tabs owner-tabs--pills" role="tablist">
        {TABS.map((tab) => (
          <button
            key={tab}
            role="tab"
            aria-selected={status === tab}
            className={status === tab ? 'is-active' : ''}
            onClick={() => resetPage(setStatus)(tab)}
          >
            {tab === 'ALL' ? 'Tất cả' : BOOKING_STATUS_LABEL[tab]}
          </button>
        ))}
      </div>

      <div className="owner-inline-form owner-filters">
        <FormField label="Cụm sân">
          <select value={venueId} onChange={(event) => { resetPage(setVenueId)(event.target.value); setFieldId('') }}>
            <option value="">Tất cả cụm sân</option>
            {venues.data?.map((venue) => (
              <option key={venue.id} value={venue.id}>
                {venue.name}
              </option>
            ))}
          </select>
        </FormField>
        <FormField label="Sân con">
          <select value={fieldId} onChange={(event) => resetPage(setFieldId)(event.target.value)} disabled={!venueId}>
            <option value="">Tất cả sân con</option>
            {venue.data?.fields.map((field) => <option key={field.id} value={field.id}>{field.name}</option>)}
          </select>
        </FormField>
        <FormField label="Từ ngày">
          <input type="date" value={from} onChange={(event) => resetPage(setFrom)(event.target.value)} />
        </FormField>
        <FormField label="Đến ngày">
          <input type="date" value={to} onChange={(event) => resetPage(setTo)(event.target.value)} />
        </FormField>
      </div>

      <Notice tone="success">{message}</Notice>
      <Card>
        <Notice>{bookings.error}</Notice>
        {!bookings.data ? (
          !bookings.error && <Loading />
        ) : bookings.data.items.length === 0 ? (
          <Empty>Không có đơn nào.</Empty>
        ) : (
          <div className="owner-table-wrap">
            <table className="owner-table">
              <thead>
                <tr>
                  <th>Thời gian chơi</th>
                  <th>Sân</th>
                  <th>Khách</th>
                  <th>Tiền</th>
                  <th>Trạng thái</th>
                  <th aria-label="Thao tác" />
                </tr>
              </thead>
              <tbody className={bookings.loading ? 'is-loading' : ''}>
                {bookings.data.items.map((booking) => (
                  <tr key={booking.id}>
                    <td>
                      <strong>{formatRange(booking.startAt, booking.endAt)}</strong>
                      <span className="owner-muted owner-block">Đặt lúc {formatDateTime(booking.createdAt)}</span>
                    </td>
                    <td>
                      {booking.field.name}
                      <span className="owner-muted owner-block">{booking.field.venue?.name}</span>
                    </td>
                    <td>
                      {booking.user.name}
                      <span className="owner-muted owner-block">{booking.user.email}</span>
                      {booking.user.phone && (
                        <span className="owner-muted owner-block">{booking.user.phone}</span>
                      )}
                    </td>
                    <td>{formatMoney(booking.totalPrice)}</td>
                    <td>
                      <BookingStatusBadge status={booking.status} />
                      {booking.rejectReason && <span className="owner-muted owner-block">{booking.rejectReason}</span>}
                    </td>
                    <td>
                      <button className="owner-link-button" onClick={() => setDetailId(detailId === booking.id ? '' : booking.id)}>{detailId === booking.id ? 'Ẩn chi tiết' : 'Chi tiết'}</button>
                      <BookingActions
                        booking={booking}
                        onDone={(text) => {
                          setMessage(text)
                          bookings.reload()
                        }}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {detailBooking && <section className="owner-booking-detail"><h3>Chi tiết đơn đặt</h3><p>Mã đơn: {detailBooking.id}</p><p>Khách: {detailBooking.user.name} · {detailBooking.user.email}{detailBooking.user.phone ? ` · ${detailBooking.user.phone}` : ''}</p><p>Cụm sân: {detailBooking.field.venue?.name} · Sân: {detailBooking.field.name} ({detailBooking.field.sportType})</p><p>Thời gian: {formatRange(detailBooking.startAt, detailBooking.endAt)}</p><p>Giá: {formatMoney(detailBooking.totalPrice)} · <BookingStatusBadge status={detailBooking.status} /></p><p>Ghi chú từ chối/hủy: {detailBooking.rejectReason ?? detailBooking.cancellationReason ?? 'Không có'}</p></section>}
        {bookings.data && bookings.data.total > PAGE_SIZE && (
          <div className="owner-pagination">
            <button className="owner-button owner-button--small" disabled={page <= 1} onClick={() => setPage(page - 1)}>
              ← Trước
            </button>
            <span>
              Trang {page}/{totalPages} · {bookings.data.total} đơn
            </span>
            <button
              className="owner-button owner-button--small"
              disabled={page >= totalPages}
              onClick={() => setPage(page + 1)}
            >
              Sau →
            </button>
          </div>
        )}
      </Card>
    </>
  )
}

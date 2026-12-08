import { useState } from 'react'
import { Card, Empty, Loading, Notice, PageHeader } from '../components/ui'
import { VenueForm } from '../components/VenueForm'
import { navigate } from '../navigation'
import { createVenue, getVenues } from '../owner.api'
import { DAY_SHORT, minuteToTime } from '../owner.format'
import { useAsync } from '../useAsync'

export function VenuesPage() {
  const venues = useAsync('venues', getVenues)
  const [creating, setCreating] = useState(false)

  return (
    <>
      <PageHeader
        eyebrow="CỤM SÂN"
        title="Cụm sân của bạn"
        actions={
          !creating && (
            <button className="owner-button owner-button--primary" onClick={() => setCreating(true)}>
              + Thêm cụm sân
            </button>
          )
        }
      >
        Mỗi cụm sân có địa chỉ, giờ mở cửa riêng và gồm nhiều sân con.
      </PageHeader>

      {creating && (
        <Card title="Thêm cụm sân mới">
          <VenueForm
            submitLabel="Tạo cụm sân"
            onCancel={() => setCreating(false)}
            onSubmit={async (input, image) => {
              if (!image) throw new Error('Cần tải ảnh cơ sở lên')
              const venue = await createVenue(input, image)
              navigate(`/venues/${venue.id}`)
            }}
          />
        </Card>
      )}

      <Notice>{venues.error}</Notice>
      {!venues.data ? (
        !venues.error && <Loading />
      ) : venues.data.length === 0 ? (
        <Empty>Bạn chưa có cụm sân nào. Bấm “Thêm cụm sân” để bắt đầu.</Empty>
      ) : (
        <div className="owner-venue-grid">
          {venues.data.map((venue) => {
            const openDays = venue.hours.filter((day) => !day.isClosed)
            const first = openDays[0]
            return (
              <a key={venue.id} className="owner-venue-card" href={`#/venues/${venue.id}`}>
                {venue.imageUrls[0] ? (
                  <img src={venue.imageUrls[0]} alt="" loading="lazy" />
                ) : (
                  <div className="owner-venue-placeholder" aria-hidden="true">
                    ◫
                  </div>
                )}
                <div className="owner-venue-body">
                  <div className="owner-venue-title">
                    <strong>{venue.name}</strong>
                    {!venue.isActive && <span className="owner-badge owner-badge--cancelled">Ngừng hoạt động</span>}
                  </div>
                  <span>
                    {venue.address}, {venue.district}, {venue.city}
                  </span>
                  <span className="owner-muted">
                    {venue._count?.fields ?? 0} sân con · khung {venue.slotMinutes} phút
                    {first && ` · ${minuteToTime(first.openMinute)}–${minuteToTime(first.closeMinute)}`}
                  </span>
                  <span className="owner-days">
                    {DAY_SHORT.map((label, dayOfWeek) => (
                      <span
                        key={label}
                        className={venue.hours.find((day) => day.dayOfWeek === dayOfWeek && !day.isClosed) ? 'is-open' : ''}
                      >
                        {label}
                      </span>
                    ))}
                  </span>
                </div>
              </a>
            )
          })}
        </div>
      )}
    </>
  )
}

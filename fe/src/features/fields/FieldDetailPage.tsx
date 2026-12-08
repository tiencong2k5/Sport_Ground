import { useEffect, useState } from 'react'
import { formatDate, formatPrice, formatTime } from '../../lib/format'
import { BookingPanel } from '../bookings/BookingPanel'
import type { Booking } from '../bookings/bookings.api'
import { FieldReviews } from '../reviews/FieldReviews'
import { AvailabilityGrid } from './AvailabilityGrid'
import { getCachedField, getField, type FieldDetail } from './fields.api'
import type { SlotSelection } from './slot-selection'
import './FieldDetailPage.css'

interface FieldDetailPageProps {
  fieldId: string
  initialDate?: string
}

export function FieldDetailPage({ fieldId, initialDate }: FieldDetailPageProps) {
  const [selection, setSelection] = useState<SlotSelection | null>(null)
  const [refreshKey, setRefreshKey] = useState(0)
  const [lastBooking, setLastBooking] = useState<Booking | null>(null)
  const [field, setField] = useState<FieldDetail | null>(() => getCachedField(fieldId) ?? null)
  const [error, setError] = useState<string | null>(null)
  const [activeImage, setActiveImage] = useState(0)

  useEffect(() => {
    let active = true
    getField(fieldId)
      .then((result) => {
        if (!active) return
        setField(result)
        setActiveImage(0)
      })
      .catch((err: unknown) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'Không tải được thông tin sân.')
        }
      })
    return () => {
      active = false
    }
  }, [fieldId])

  if (error) {
    return (
      <section className="field-detail">
        <a className="back-link" href="#/">← Quay lại tìm sân</a>
        <p className="search-error" role="alert">{error}</p>
      </section>
    )
  }

  if (!field || field.id !== fieldId) {
    return (
      <section className="field-detail">
        <p className="detail-loading">Đang tải thông tin sân...</p>
      </section>
    )
  }

  const images = field.imageUrls ?? []
  const mainImage = images[activeImage]

  return (
    <section className="field-detail">
      <a className="back-link" href="#/">← Quay lại tìm sân</a>

      <div className="detail-layout">
        <div className="detail-gallery">
          {mainImage ? (
            <img
              className="detail-main-image"
              src={mainImage}
              alt={`${field.name} - ảnh ${activeImage + 1}`}
            />
          ) : (
            <div className="detail-main-image detail-no-image">Chưa có hình ảnh</div>
          )}
          {images.length > 1 && (
            <div className="detail-thumbs">
              {images.map((url, index) => (
                <button
                  type="button"
                  key={url}
                  className={index === activeImage ? 'is-active' : ''}
                  onClick={() => setActiveImage(index)}
                  aria-label={`Xem ảnh ${index + 1}`}
                >
                  <img src={url} alt="" />
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="detail-info">
          <span className="result-sport">{field.sportType}</span>
          <h1 className="detail-title">{field.name}</h1>
          <p className="detail-location">📍 {field.location}</p>
          <p className="detail-rating">
            {field.rating.count > 0 ? (
              <>
                <strong>★ {field.rating.average?.toFixed(1)}</strong>
                <span> · {field.rating.count} đánh giá</span>
              </>
            ) : (
              <span>Chưa có đánh giá</span>
            )}
          </p>

          <div className="detail-price">
            <span>Giá thuê</span>
            <strong>{formatPrice(field.pricePerHour)}</strong>
            <span>/ giờ</span>
          </div>

          {field.description && <p className="detail-description">{field.description}</p>}
        </div>
      </div>

      <div className="detail-schedule">
        <div className="section-heading">
          <div>
            <p className="eyebrow">LỊCH TRỐNG</p>
            <h2>Chọn khung giờ</h2>
          </div>
          <span className="module-count">CHỌN 1–4 KHUNG LIÊN TIẾP</span>
        </div>
        <AvailabilityGrid
          fieldId={field.id}
          initialDate={initialDate}
          selection={selection}
          onSelectionChange={(next) => {
            setSelection(next)
            if (next) setLastBooking(null)
          }}
          refreshKey={refreshKey}
        />
        {selection && (
          <BookingPanel
            key={selection.slots.map((slot) => slot.startAt).join('|')}
            field={field}
            selection={selection}
            onScheduleChanged={() => setRefreshKey((key) => key + 1)}
            onBooked={(booking) => {
              setLastBooking(booking)
              setSelection(null)
              setRefreshKey((key) => key + 1)
            }}
          />
        )}
        {!selection && lastBooking && (
          <p className="booking-success" role="status">
            Đã gửi đơn đặt sân {formatTime(lastBooking.startAt)}–{formatTime(lastBooking.endAt)}{' '}
            {formatDate(lastBooking.startAt)}. Đơn đang chờ chủ sân xác nhận.
          </p>
        )}
      </div>

      <FieldReviews fieldId={field.id} />
    </section>
  )
}

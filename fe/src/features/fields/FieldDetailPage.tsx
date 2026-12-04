import { useEffect, useState } from 'react'
import { formatPrice } from '../../lib/format'
import { AvailabilityGrid } from './AvailabilityGrid'
import { getField, type FieldDetail } from './fields.api'
import { selectionRange, type SlotSelection } from './slot-selection'
import './FieldDetailPage.css'

interface FieldDetailPageProps {
  fieldId: string
  initialDate?: string
}

export function FieldDetailPage({ fieldId, initialDate }: FieldDetailPageProps) {
  const [selection, setSelection] = useState<SlotSelection | null>(null)
  const [field, setField] = useState<FieldDetail | null>(null)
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

  if (!field) {
    return (
      <section className="field-detail">
        <p className="detail-loading">Đang tải thông tin sân...</p>
      </section>
    )
  }

  const images = field.imageUrls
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
          onSelectionChange={setSelection}
        />
        {selection && (
          <div className="selection-summary">
            <span>
              {selection.date} · {selectionRange(selection).startTime}–{selectionRange(selection).endTime}
            </span>
            <strong>{formatPrice(selectionRange(selection).price)}</strong>
          </div>
        )}
      </div>
    </section>
  )
}

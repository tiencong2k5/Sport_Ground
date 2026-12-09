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
  const [mapOpen, setMapOpen] = useState(false)
  const [userLocation, setUserLocation] = useState<{ latitude: number; longitude: number } | null>(null)
  const [locationError, setLocationError] = useState('')
  const [locating, setLocating] = useState(false)
  const [resolvingVenue, setResolvingVenue] = useState(false)
  const [resolvedVenueLocation, setResolvedVenueLocation] = useState<{ latitude: number; longitude: number } | null>(null)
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
  const venue = field.venue
  const storedVenueLocation = venue?.latitude != null && venue.longitude != null
    ? { latitude: Number(venue.latitude), longitude: Number(venue.longitude) }
    : null
  const venueLocation = resolvedVenueLocation ?? storedVenueLocation
  const hasCoordinates = Boolean(venueLocation && Number.isFinite(venueLocation.latitude) && Number.isFinite(venueLocation.longitude) && Math.abs(venueLocation.latitude) <= 90 && Math.abs(venueLocation.longitude) <= 180)
  const addressDestination = venue ? [venue.address, venue.district, venue.city, 'Việt Nam'].filter(Boolean).join(', ') : ''
  const destination = addressDestination || (hasCoordinates ? `${venueLocation!.latitude},${venueLocation!.longitude}` : field.location)
  const directionsParams = new URLSearchParams({ api: '1', destination, travelmode: 'driving' })
  if (userLocation) directionsParams.set('origin', `${userLocation.latitude},${userLocation.longitude}`)
  const directionsUrl = `https://www.google.com/maps/dir/?${directionsParams.toString()}`
  const directDistance = userLocation && hasCoordinates
    ? distanceKm(userLocation.latitude, userLocation.longitude, venueLocation!.latitude, venueLocation!.longitude)
    : null

  function locateForDirections() {
    if (!navigator.geolocation) {
      setLocationError('Trình duyệt không hỗ trợ định vị. Bạn vẫn có thể xem đường đi bằng Google Maps.')
      return
    }
    setLocating(true)
    setLocationError('')
    navigator.geolocation.getCurrentPosition((position) => {
      setUserLocation({ latitude: position.coords.latitude, longitude: position.coords.longitude })
      setLocating(false)
    }, () => {
      setLocationError('Không lấy được vị trí. Hãy cho phép định vị hoặc mở Google Maps để chọn điểm xuất phát.')
      setLocating(false)
    }, { enableHighAccuracy: false, maximumAge: 120_000, timeout: 10_000 })
  }

  async function resolveVenueFromAddress() {
    if (!venue || !addressDestination) return
    setResolvingVenue(true)
    try {
      const params = new URLSearchParams({ q: addressDestination, lang: 'vi', limit: '5' })
      const response = await fetch(`https://photon.komoot.io/api/?${params.toString()}`, {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(10000),
      })
      if (!response.ok) return
      const payload = await response.json() as { features?: { geometry?: { coordinates?: [number, number] }; properties?: { country?: string } }[] }
      const candidates = payload.features ?? []
      const feature = candidates.find((item) => item.properties?.country?.toLowerCase().includes('viet')) ?? candidates[0]
      const point = feature?.geometry?.coordinates
      if (point && Number.isFinite(point[0]) && Number.isFinite(point[1])) {
        setResolvedVenueLocation({ latitude: point[1], longitude: point[0] })
      }
    } catch {
      // Fall back to the saved venue pin if address lookup is unavailable.
    } finally {
      setResolvingVenue(false)
    }
  }

  function toggleMap() {
    const shouldOpen = !mapOpen
    setMapOpen(shouldOpen)
    if (shouldOpen) {
      locateForDirections()
      void resolveVenueFromAddress()
    }
  }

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
          <button type="button" className="detail-location detail-address-button" aria-expanded={mapOpen} onClick={toggleMap}>
            <span aria-hidden="true">📍</span> {field.location} <span className="detail-map-toggle">{mapOpen ? 'Ẩn bản đồ' : 'Bản đồ & chỉ đường'}</span>
          </button>
          {mapOpen && <div className="detail-map-panel">
            {hasCoordinates ? <iframe
              title={`Bản đồ ${field.name}`}
              loading="lazy"
              src={`https://www.openstreetmap.org/export/embed.html?bbox=${venueLocation!.longitude - 0.012}%2C${venueLocation!.latitude - 0.012}%2C${venueLocation!.longitude + 0.012}%2C${venueLocation!.latitude + 0.012}&layer=mapnik&marker=${venueLocation!.latitude}%2C${venueLocation!.longitude}`}
            /> : <div className="detail-map-unavailable">Sân chưa có tọa độ bản đồ. Google Maps sẽ tìm theo địa chỉ.</div>}
            <div className="detail-map-actions">
              {locating && <span role="status">Đang lấy vị trí của bạn để tính khoảng cách…</span>}
              {resolvingVenue && <span role="status">Đang xác định vị trí sân theo địa chỉ…</span>}
              <button type="button" className="detail-origin-button" onClick={locateForDirections} disabled={locating}>
                {locating ? 'Đang lấy vị trí…' : 'Tính khoảng cách từ vị trí của tôi'}
              </button>
              {directDistance != null && <span>Khoảng cách ước tính: <strong>{formatDistance(directDistance)}</strong></span>}
              {locationError && <p className="search-error" role="alert">{locationError}</p>}
              <a href={directionsUrl} target="_blank" rel="noreferrer">Mở chỉ đường trên Google Maps ↗</a>
              {directDistance != null && <small>Khoảng cách là ước tính đường thẳng từ vị trí thiết bị đến ghim sân; Google Maps sẽ mở tuyến đường đến địa chỉ sân.</small>}
            </div>
          </div>}
          <button type="button" className="detail-rating detail-rating-link" onClick={() => document.getElementById(`field-reviews-${field.id}`)?.scrollIntoView({ behavior: 'smooth' })}>
            {field.rating.count > 0 ? (
              <>
                <strong>★ {field.rating.average?.toFixed(1)}</strong>
                <span> · {field.rating.count} đánh giá</span>
              </>
            ) : (
              <span>Chưa có đánh giá</span>
            )}
          </button>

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

function distanceKm(fromLat: number, fromLon: number, toLat: number, toLon: number) {
  const radians = (degrees: number) => degrees * Math.PI / 180
  const dLat = radians(toLat - fromLat)
  const dLon = radians(toLon - fromLon)
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(radians(fromLat)) * Math.cos(radians(toLat)) * Math.sin(dLon / 2) ** 2
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

function formatDistance(kilometers: number) {
  const meters = Math.round(kilometers * 1000)
  if (meters < 10) return 'dưới 10 m (vị trí gần trùng ghim sân)'
  if (meters < 1000) return `${meters} m`
  return `${(kilometers).toFixed(2)} km`
}

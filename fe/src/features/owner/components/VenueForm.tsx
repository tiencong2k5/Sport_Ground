import { useState, type FormEvent } from 'react'
import type { Venue, VenueInput } from '../owner.api'
import { errorMessage } from '../owner.format'
import { MapPicker } from './MapPicker'
import { FormField, Notice } from './ui'

let lastGeocodeRequestAt = 0

type GeocodeResult = {
  lat: string
  lon: string
  display_name?: string
  place_rank?: number
  category?: string
  type?: string
  addresstype?: string
}
type PhotonResult = {
  geometry?: { coordinates?: [number, number] }
  properties?: { name?: string; city?: string; street?: string; housenumber?: string; country?: string; countrycode?: string; osm_key?: string; type?: string }
}
type Coordinates = { latitude: number; longitude: number }
/** Mức chính xác của kết quả tra địa chỉ, dùng để báo cho chủ sân có cần chỉnh ghim không. */
type Precision = 'exact' | 'street' | 'area'
type Located = { point: Coordinates; label?: string; precision: Precision }

// Khung bao lãnh thổ Việt Nam: chặn kết quả tra cứu rơi sang nước khác.
const VIETNAM_BBOX = { minLon: 102.1, minLat: 8.1, maxLon: 109.5, maxLat: 23.4 }
const insideVietnam = (latitude: number, longitude: number) =>
  latitude >= VIETNAM_BBOX.minLat && latitude <= VIETNAM_BBOX.maxLat &&
  longitude >= VIETNAM_BBOX.minLon && longitude <= VIETNAM_BBOX.maxLon
// Nhà ga, trạm xe buýt… thường trùng tên phố nhưng không phải vị trí sân.
const TRANSIT_CATEGORIES = new Set(['railway', 'public_transport', 'highway'])

/** Bỏ số nhà, ngõ/ngách/hẻm để tìm theo tên đường khi dữ liệu bản đồ không có số nhà. */
function streetOnly(address: string) {
  return address
    .split(',')
    .map((part) => part
      .replace(/\b(ngõ|ngách|hẻm|kiệt|hxh|số)\s*[\w/.-]*\d[\w/.-]*/giu, '')
      .replace(/^\s*[\d][\w/.-]*\s*/u, '')
      .trim())
    .filter(Boolean)
    .join(', ')
}

function precisionOf(result: GeocodeResult): Precision | null {
  const rank = result.place_rank ?? 0
  if (rank >= 28 && TRANSIT_CATEGORIES.has(result.category ?? '')) return null
  if (rank >= 28) return 'exact'
  if (rank >= 26) return 'street'
  return 'area'
}

const PRECISION_ORDER: Record<Precision, number> = { exact: 0, street: 1, area: 2 }

function validCoordinates(latitude: number, longitude: number): Coordinates | null {
  return Number.isFinite(latitude) && Number.isFinite(longitude) &&
    Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180
    ? { latitude: Number(latitude.toFixed(7)), longitude: Number(longitude.toFixed(7)) }
    : null
}

/** Reads coordinates from a regular Google Maps URL or a pasted lat,lng pair. */
function readGoogleMapsCoordinates(value: string): Coordinates | null {
  const text = value.trim()
  if (!text) return null

  const directPair = text.match(/^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/)
  if (directPair) return validCoordinates(Number(directPair[1]), Number(directPair[2]))

  let decoded = text
  try { decoded = decodeURIComponent(text) } catch { /* Keep the original URL text. */ }
  const atPin = decoded.match(/@(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/)
  const placePin = decoded.match(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/)
  // Prefer the explicit place pin over the map viewport center when both exist.
  const match = placePin ?? atPin
  if (match) return validCoordinates(Number(match[1]), Number(match[2]))

  try {
    const url = new URL(text)
    for (const key of ['query', 'destination', 'q', 'center']) {
      const pair = url.searchParams.get(key)?.match(/^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/)
      if (pair) return validCoordinates(Number(pair[1]), Number(pair[2]))
    }
  } catch { /* Short links and malformed text need to be opened and copied as a full map URL. */ }
  return null
}

function googleMapsSearchUrl(query: string) {
  const params = new URLSearchParams({ api: '1', query })
  return `https://www.google.com/maps/search/?${params.toString()}`
}

function googleMapsDirectionsUrl(destination: string) {
  const params = new URLSearchParams({ api: '1', destination })
  return `https://www.google.com/maps/dir/?${params.toString()}`
}

async function searchAddress(query: string): Promise<GeocodeResult[]> {
  const waitMs = Math.max(0, 1100 - (Date.now() - lastGeocodeRequestAt))
  if (waitMs) await new Promise((resolve) => window.setTimeout(resolve, waitMs))
  lastGeocodeRequestAt = Date.now()
  const params = new URLSearchParams({
    format: 'jsonv2', limit: '5', countrycodes: 'vn', q: query,
    'accept-language': 'vi', addressdetails: '1',
  })
  const response = await fetch(`https://nominatim.openstreetmap.org/search?${params}`, {
    headers: { Accept: 'application/json' },
    referrerPolicy: 'origin',
    signal: AbortSignal.timeout(10000),
  })
  if (!response.ok) {
    throw new Error(response.status === 429
      ? 'Dịch vụ tìm địa chỉ đang bận. Vui lòng đợi một chút rồi thử lại.'
      : 'Không thể tra cứu địa chỉ lúc này.')
  }
  return await response.json() as GeocodeResult[]
}

/** Form tạo / sửa thông tin cụm sân. Tọa độ được lấy từ GPS hoặc tra địa chỉ. */
export function VenueForm({
  venue,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  venue?: Venue
  submitLabel: string
  onSubmit: (input: VenueInput, image?: File) => Promise<void>
  onCancel?: () => void
}) {
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [coordinates, setCoordinates] = useState({ latitude: venue?.latitude ?? undefined, longitude: venue?.longitude ?? undefined })
  const [locationError, setLocationError] = useState('')
  const [locationMessage, setLocationMessage] = useState('')
  const [locationBusy, setLocationBusy] = useState(false)
  const [address, setAddress] = useState(venue?.address ?? '')
  const [district, setDistrict] = useState(venue?.district ?? '')
  const [city, setCity] = useState(venue?.city ?? 'Hà Nội')
  const [googleMapsUrl, setGoogleMapsUrl] = useState('')

  const addressQuery = [address, district, city, 'Việt Nam'].filter(Boolean).join(', ')
  const selectedLocation = coordinates.latitude != null && coordinates.longitude != null
    ? `${coordinates.latitude},${coordinates.longitude}`
    : addressQuery
  const googleMapsSearch = selectedLocation ? googleMapsSearchUrl(selectedLocation) : ''
  const googleMapsDirections = selectedLocation ? googleMapsDirectionsUrl(selectedLocation) : ''

  const clearCoordinates = () => {
    setCoordinates({ latitude: undefined, longitude: undefined })
    setLocationError('')
    setLocationMessage('')
  }

  const showLocated = ({ point, label, precision }: Located, source: string) => {
    setCoordinates(point)
    setLocationError('')
    const where = label ? `: ${label}` : ''
    if (precision === 'exact') {
      setLocationMessage(`${source}${where}. Hãy kiểm tra ghim trên bản đồ, bấm vào bản đồ để chỉnh nếu lệch.`)
    } else {
      setLocationMessage('')
      setLocationError(`${source}${where}, nhưng ${precision === 'street' ? 'chỉ đúng tới tuyến đường' : 'chỉ đúng tới khu vực phường/quận'}. Bản đồ không có số nhà này: hãy bấm vào đúng vị trí sân trên bản đồ bên dưới hoặc dán liên kết Google Maps.`)
    }
  }

  const locateFromAddress = async () => {
    if (address.trim().length < 5) {
      setLocationError('Hãy nhập địa chỉ đầy đủ trước khi tìm vị trí.')
      return
    }
    const street = streetOnly(address)
    const queries = [
      [address, district, city, 'Việt Nam'],
      [address, city, 'Việt Nam'],
      ...(street && street !== address.trim() ? [[street, district, city, 'Việt Nam'], [street, city, 'Việt Nam']] : []),
      ...(district.trim() ? [[district, city, 'Việt Nam']] : []),
    ].map((parts) => parts.filter(Boolean).join(', '))
    const uniqueQueries = [...new Set(queries)]
    setLocationBusy(true)
    setLocationError('')
    setLocationMessage('')
    try {
      let best: Located | undefined
      let lastProviderError: unknown
      let providerResponded = false
      for (const query of uniqueQueries) {
        try {
          const results = await searchAddress(query)
          providerResponded = true
          const candidates = results
            .map((item) => ({ item, precision: precisionOf(item), lat: Number(item.lat), lon: Number(item.lon) }))
            .filter((candidate): candidate is typeof candidate & { precision: Precision } =>
              candidate.precision !== null && insideVietnam(candidate.lat, candidate.lon))
            .sort((a, b) => PRECISION_ORDER[a.precision] - PRECISION_ORDER[b.precision])
          const found = candidates[0]
          if (found && (!best || PRECISION_ORDER[found.precision] < PRECISION_ORDER[best.precision])) {
            best = {
              point: { latitude: Number(found.lat.toFixed(7)), longitude: Number(found.lon.toFixed(7)) },
              label: found.item.display_name,
              precision: found.precision,
            }
          }
          // Kết quả theo số nhà hoặc tuyến đường là đủ; dừng để không gọi dịch vụ quá nhiều.
          if (best && best.precision !== 'area') break
        } catch (caught) {
          lastProviderError = caught
        }
      }
      if (!best) {
        for (const query of uniqueQueries) {
          try {
            const params = new URLSearchParams({
              q: query, lang: 'default', limit: '5',
              bbox: `${VIETNAM_BBOX.minLon},${VIETNAM_BBOX.minLat},${VIETNAM_BBOX.maxLon},${VIETNAM_BBOX.maxLat}`,
            })
            const response = await fetch(`https://photon.komoot.io/api/?${params}`, {
              headers: { Accept: 'application/json' },
              signal: AbortSignal.timeout(10000),
            })
            if (!response.ok) continue
            providerResponded = true
            const payload = await response.json() as { features?: PhotonResult[] }
            // Chỉ nhận kết quả nằm trong Việt Nam; không lấy kết quả đầu tiên ở nước khác.
            const feature = (payload.features ?? []).find((item) => {
              const point = item.geometry?.coordinates
              return point && insideVietnam(point[1], point[0]) &&
                (item.properties?.countrycode ?? 'VN').toUpperCase() === 'VN'
            })
            const point = feature?.geometry?.coordinates
            if (point && feature) {
              const props = feature.properties ?? {}
              best = {
                point: { latitude: Number(point[1].toFixed(7)), longitude: Number(point[0].toFixed(7)) },
                label: [props.housenumber, props.name, props.street, props.city].filter(Boolean).join(', '),
                precision: props.housenumber || props.type === 'house' ? 'exact' : props.type === 'street' ? 'street' : 'area',
              }
              break
            }
          } catch (caught) {
            lastProviderError = caught
          }
        }
      }
      if (!best) {
        if (!providerResponded && lastProviderError) throw new Error('Không kết nối được dịch vụ bản đồ. Hãy kiểm tra mạng, thử lại hoặc bấm chọn vị trí trên bản đồ.')
        throw new Error('Chưa tìm thấy địa chỉ này trên bản đồ. Hãy bấm chọn vị trí sân trên bản đồ bên dưới hoặc dán liên kết Google Maps.')
      }
      showLocated(best, 'Đã tìm thấy')
    } catch (caught) {
      setLocationError(caught instanceof Error ? caught.message : 'Không thể tra cứu địa chỉ.')
    } finally {
      setLocationBusy(false)
    }
  }

  const locateCurrentPosition = () => {
    if (!navigator.geolocation) {
      setLocationError('Trình duyệt không hỗ trợ định vị. Hãy tìm vị trí theo địa chỉ.')
      return
    }
    setLocationBusy(true)
    setLocationError('')
    setLocationMessage('')
    navigator.geolocation.getCurrentPosition((position) => {
      const accuracy = Math.round(position.coords.accuracy)
      setCoordinates({
        latitude: Number(position.coords.latitude.toFixed(7)),
        longitude: Number(position.coords.longitude.toFixed(7)),
      })
      // Máy tính không có GPS thường định vị theo Wi-Fi/IP, có thể lệch hàng km.
      if (accuracy > 50) {
        setLocationError(`Vị trí hiện tại chỉ chính xác khoảng ±${accuracy.toLocaleString('vi-VN')} m (thiết bị không có GPS hoặc đang định vị theo mạng). Hãy bấm vào đúng vị trí sân trên bản đồ, hoặc lấy vị trí bằng điện thoại khi đứng tại sân.`)
      } else {
        setLocationMessage(`Đã lấy vị trí hiện tại (sai số khoảng ±${accuracy} m). Hãy kiểm tra ghim trên bản đồ.`)
      }
      setLocationBusy(false)
    }, (failure) => {
      setLocationError(failure.code === failure.PERMISSION_DENIED
        ? 'Trình duyệt chưa được phép truy cập vị trí. Hãy cho phép quyền vị trí, tìm theo địa chỉ hoặc bấm chọn trên bản đồ.'
        : 'Không lấy được vị trí. Hãy tìm theo địa chỉ hoặc bấm chọn trên bản đồ.')
      setLocationBusy(false)
    }, { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 })
  }

  const importGoogleMapsLocation = () => {
    const point = readGoogleMapsCoordinates(googleMapsUrl)
    if (!point) {
      setLocationMessage('')
      setLocationError('Không đọc được tọa độ. Hãy dán liên kết Google Maps đầy đủ có ghim vị trí (không dùng liên kết rút gọn), hoặc nhập dạng vĩ độ, kinh độ.')
      return
    }
    setCoordinates(point)
    setLocationError('')
    setLocationMessage('Đã lấy tọa độ ghim từ Google Maps. Hãy kiểm tra bản đồ bên dưới trước khi lưu.')
  }

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const value = (key: string) => String(form.get(key) ?? '').trim()
    const input: VenueInput = {
      name: value('name'),
      address: value('address'),
      district: value('district'),
      city: value('city'),
      phone: value('phone') || undefined,
      description: value('description') || undefined,
      latitude: coordinates.latitude,
      longitude: coordinates.longitude,
    }
    const image = form.get('image') as File | null

    const problems: string[] = []
    if (input.name.length < 2) problems.push('Tên cụm sân tối thiểu 2 ký tự')
    if (input.address.length < 5) problems.push('Địa chỉ tối thiểu 5 ký tự')
    if (input.district.length < 2) problems.push('Nhập quận/huyện')
    if (input.city.length < 2) problems.push('Nhập tỉnh/thành phố')
    const locationChanged = !venue || input.address !== venue.address || input.district !== venue.district || input.city !== venue.city
    if (locationChanged && (input.latitude === undefined || input.longitude === undefined)) {
      problems.push('Hãy xác định vị trí sân: tìm theo địa chỉ, lấy vị trí hiện tại hoặc bấm chọn trên bản đồ')
    }
    if (!venue && (!image || image.size === 0)) problems.push('Hãy tải ảnh cơ sở lên')
    if (image?.size && image.size > 10 * 1024 * 1024) problems.push('Ảnh tối đa 10 MB')
    if (image?.size && !['image/jpeg', 'image/png', 'image/webp'].includes(image.type)) problems.push('Ảnh cần có định dạng JPG, PNG hoặc WebP')
    if (input.phone && !/^(0|\+84)\d{9,10}$/.test(input.phone)) problems.push('Số điện thoại không hợp lệ')
    if (problems.length) {
      setError(problems.join('. ') + '.')
      return
    }

    setSaving(true)
    setError('')
    try {
      await onSubmit(input, image && image.size ? image : undefined)
    } catch (caught) {
      setError(errorMessage(caught))
    } finally {
      setSaving(false)
    }
  }

  return (
    <form className="owner-form" onSubmit={submit} noValidate>
      <Notice>{error}</Notice>
      <FormField label="Tên cụm sân" wide>
        <input name="name" defaultValue={venue?.name} placeholder="Sân bóng Hoàng Mai" />
      </FormField>
      <FormField label="Địa chỉ" wide>
        <input name="address" value={address} disabled={locationBusy} onChange={(event) => { setAddress(event.target.value); clearCoordinates() }} placeholder="Số nhà, đường" />
      </FormField>
      <FormField label="Quận / huyện">
        <input name="district" value={district} disabled={locationBusy} onChange={(event) => { setDistrict(event.target.value); clearCoordinates() }} />
      </FormField>
      <FormField label="Tỉnh / thành phố">
        <input name="city" value={city} disabled={locationBusy} onChange={(event) => { setCity(event.target.value); clearCoordinates() }} />
      </FormField>
      <FormField label="Số điện thoại liên hệ">
        <input name="phone" type="tel" defaultValue={venue?.phone ?? ''} />
      </FormField>
      <FormField label="Mô tả" wide>
        <textarea name="description" rows={3} defaultValue={venue?.description ?? ''} />
      </FormField>
      <div className="owner-field--wide">
        <div className="owner-form-actions">
          <button type="button" className="owner-button owner-button--small" disabled={locationBusy} onClick={locateCurrentPosition}>
            Lấy vị trí hiện tại
          </button>
          <button type="button" className="owner-button owner-button--small" disabled={locationBusy} onClick={() => void locateFromAddress()}>
            {locationBusy ? 'Đang tìm vị trí…' : 'Tìm vị trí theo địa chỉ'}
          </button>
        </div>
        <div className="owner-google-maps-tools">
          <div className="owner-form-actions owner-form-actions--start">
            {googleMapsSearch && <a className="owner-button owner-button--small" href={googleMapsSearch} target="_blank" rel="noreferrer">Mở địa chỉ trên Google Maps ↗</a>}
            {coordinates.latitude != null && coordinates.longitude != null && <a className="owner-button owner-button--small owner-button--primary" href={googleMapsDirections} target="_blank" rel="noreferrer">Chỉ đường đến cụm sân ↗</a>}
          </div>
          <label className="owner-google-maps-label" htmlFor="venue-google-maps-url">Hoặc dán liên kết ghim Google Maps để lấy tọa độ chính xác</label>
          <div className="owner-google-maps-import">
            <input
              id="venue-google-maps-url"
              type="url"
              value={googleMapsUrl}
              disabled={locationBusy}
              onChange={(event) => setGoogleMapsUrl(event.target.value)}
              placeholder="https://www.google.com/maps/place/.../@21.0,105.8,..."
            />
            <button type="button" className="owner-button owner-button--small" disabled={locationBusy || !googleMapsUrl.trim()} onClick={importGoogleMapsLocation}>Lấy tọa độ từ liên kết</button>
          </div>
          <small className="owner-muted">Nếu Google Maps tạo liên kết rút gọn, hãy mở liên kết đó rồi sao chép URL đầy đủ từ thanh địa chỉ. Bạn cũng có thể nhập trực tiếp vĩ độ, kinh độ.</small>
        </div>
        <small className="owner-muted">
          Tọa độ được xác định tự động. Tra cứu địa chỉ dùng dữ liệu{' '}
          <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap contributors</a>.
        </small>
        <Notice>{locationError}</Notice>
        <Notice tone="success">{locationMessage}</Notice>
        {coordinates.latitude != null && coordinates.longitude != null && (
          <p className="owner-muted">Đã xác định vị trí: {coordinates.latitude}, {coordinates.longitude}</p>
        )}
        <MapPicker
          value={coordinates.latitude != null && coordinates.longitude != null
            ? { latitude: coordinates.latitude, longitude: coordinates.longitude }
            : undefined}
          disabled={locationBusy}
          onChange={(point) => {
            setCoordinates(point)
            setLocationError('')
            setLocationMessage('Đã đặt ghim theo vị trí bạn chọn trên bản đồ.')
          }}
        />
        {coordinates.latitude != null && coordinates.longitude != null && googleMapsSearch && (
          <p className="owner-google-maps-confirm">Ghim đã lưu cho chỉ đường: <a href={googleMapsSearch} target="_blank" rel="noreferrer">Mở vị trí này trong Google Maps ↗</a></p>
        )}
      </div>
      {!venue && <FormField label="Ảnh cơ sở" wide><input name="image" type="file" accept="image/jpeg,image/png,image/webp" /></FormField>}
      <div className="owner-form-actions owner-field--wide">
        {onCancel && (
          <button type="button" className="owner-button" onClick={onCancel}>
            Hủy
          </button>
        )}
        <button className="owner-button owner-button--primary" disabled={saving || locationBusy}>
          {saving ? 'Đang lưu…' : submitLabel}
        </button>
      </div>
    </form>
  )
}

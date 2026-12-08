import { useState, type FormEvent } from 'react'
import type { Venue, VenueInput } from '../owner.api'
import { errorMessage } from '../owner.format'
import { FormField, Notice } from './ui'

let lastGeocodeRequestAt = 0

type GeocodeResult = { lat: string; lon: string; display_name?: string }
type PhotonResult = { geometry?: { coordinates?: [number, number] }; properties?: { name?: string; city?: string; street?: string; country?: string } }

async function searchAddress(query: string): Promise<GeocodeResult[]> {
  const waitMs = Math.max(0, 1100 - (Date.now() - lastGeocodeRequestAt))
  if (waitMs) await new Promise((resolve) => window.setTimeout(resolve, waitMs))
  lastGeocodeRequestAt = Date.now()
  const params = new URLSearchParams({
    format: 'jsonv2', limit: '1', countrycodes: 'vn', q: query,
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

  const clearCoordinates = () => {
    setCoordinates({ latitude: undefined, longitude: undefined })
    setLocationError('')
    setLocationMessage('')
  }

  const locateFromAddress = async () => {
    if (address.trim().length < 5) {
      setLocationError('Hãy nhập địa chỉ đầy đủ trước khi tìm vị trí.')
      return
    }
    const queries = [
      [address, district, city, 'Việt Nam'],
      [address, city, 'Việt Nam'],
      ...(district.trim() ? [[district, city, 'Việt Nam']] : []),
    ].map((parts) => parts.filter(Boolean).join(', '))
    setLocationBusy(true)
    setLocationError('')
    setLocationMessage('')
    try {
      let result: GeocodeResult | undefined
      let matchedQuery = -1
      let lastProviderError: unknown
      let providerResponded = false
      for (const [index, query] of queries.entries()) {
        try {
          const results = await searchAddress(query)
          providerResponded = true
          if (results[0]) { result = results[0]; matchedQuery = index; break }
        } catch (caught) {
          lastProviderError = caught
        }
      }
      if (!result) {
        for (const [index, query] of queries.entries()) {
          try {
            const params = new URLSearchParams({ q: query, lang: 'vi', limit: '5' })
            const response = await fetch(`https://photon.komoot.io/api/?${params}`, {
              headers: { Accept: 'application/json' },
              signal: AbortSignal.timeout(10000),
            })
            if (!response.ok) continue
            providerResponded = true
            const payload = await response.json() as { features?: PhotonResult[] }
            const features = payload.features ?? []
            const feature = features.find((item) => item.properties?.country?.toLowerCase().includes('viet')) ?? features[0]
            const point = feature?.geometry?.coordinates
            if (point) {
              result = { lon: String(point[0]), lat: String(point[1]), display_name: [feature?.properties?.name, feature?.properties?.street, feature?.properties?.city, feature?.properties?.country].filter(Boolean).join(', ') }
              matchedQuery = index
              break
            }
          } catch (caught) {
            lastProviderError = caught
          }
        }
      }
      if (!result) {
        if (!providerResponded && lastProviderError) throw new Error('Không kết nối được dịch vụ bản đồ. Hãy kiểm tra mạng, thử lại hoặc dùng GPS hiện tại.')
        throw new Error('Chưa tìm thấy địa chỉ này trên bản đồ. Hãy nhập số nhà/tên đường cùng quận, hoặc dùng GPS hiện tại.')
      }
      setCoordinates({
        latitude: Number(Number(result.lat).toFixed(7)),
        longitude: Number(Number(result.lon).toFixed(7)),
      })
      const approximate = matchedQuery === 2
      setLocationMessage(`${approximate ? 'Chỉ xác định được vị trí khu vực' : 'Đã tìm thấy'}${result.display_name ? `: ${result.display_name}` : ''}. Vui lòng kiểm tra ghim trên bản đồ.`)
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
      setCoordinates({
        latitude: Number(position.coords.latitude.toFixed(7)),
        longitude: Number(position.coords.longitude.toFixed(7)),
      })
      setLocationBusy(false)
    }, () => {
      setLocationError('Không lấy được vị trí. Hãy cho phép truy cập vị trí hoặc tìm theo địa chỉ.')
      setLocationBusy(false)
    }, { timeout: 10000 })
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
      problems.push('Hãy lấy vị trí hiện tại hoặc tìm vị trí theo địa chỉ')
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
        <small className="owner-muted">
          Tọa độ được xác định tự động. Tra cứu địa chỉ dùng dữ liệu{' '}
          <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap contributors</a>.
        </small>
        <Notice>{locationError}</Notice>
        <Notice tone="success">{locationMessage}</Notice>
        {coordinates.latitude != null && coordinates.longitude != null && (
          <>
            <p className="owner-muted">Đã xác định vị trí: {coordinates.latitude}, {coordinates.longitude}</p>
            <div className="owner-map-preview">
              <iframe
                title="Vị trí cụm sân"
                loading="lazy"
                src={`https://www.openstreetmap.org/export/embed.html?bbox=${coordinates.longitude - 0.01}%2C${coordinates.latitude - 0.01}%2C${coordinates.longitude + 0.01}%2C${coordinates.latitude + 0.01}&layer=mapnik&marker=${coordinates.latitude}%2C${coordinates.longitude}`}
              />
            </div>
          </>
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

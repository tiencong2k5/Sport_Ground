import { useState, type FormEvent } from 'react'
import type { Venue, VenueInput } from '../owner.api'
import { errorMessage } from '../owner.format'
import { FormField, Notice } from './ui'

/** Form tạo / sửa thông tin cụm sân, kiểm tra dữ liệu trước khi gửi. */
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
    const image = (form.get('image') as File | null)

    const problems: string[] = []
    if (input.name.length < 2) problems.push('Tên cụm sân tối thiểu 2 ký tự')
    if (input.address.length < 5) problems.push('Địa chỉ tối thiểu 5 ký tự')
    if (input.district.length < 2) problems.push('Nhập quận/huyện')
    if (input.city.length < 2) problems.push('Nhập tỉnh/thành phố')
    if (!venue && (input.latitude === undefined || input.longitude === undefined)) problems.push('Hãy chọn vị trí GPS trên bản đồ')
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
        <input name="address" defaultValue={venue?.address} placeholder="Số nhà, đường" />
      </FormField>
      <FormField label="Quận / huyện">
        <input name="district" defaultValue={venue?.district} />
      </FormField>
      <FormField label="Tỉnh / thành phố">
        <input name="city" defaultValue={venue?.city ?? 'Hà Nội'} />
      </FormField>
      <FormField label="Số điện thoại liên hệ">
        <input name="phone" type="tel" defaultValue={venue?.phone ?? ''} />
      </FormField>
      <FormField label="Mô tả" wide>
        <textarea name="description" rows={3} defaultValue={venue?.description ?? ''} />
      </FormField>
      <FormField label="Vĩ độ GPS" >
        <input name="latitude" type="number" step="0.0000001" min="-90" max="90" value={coordinates.latitude ?? ''} onChange={(event) => setCoordinates((current) => ({ ...current, latitude: event.target.value === '' ? undefined : Number(event.target.value) }))} />
      </FormField>
      <FormField label="Kinh độ GPS">
        <input name="longitude" type="number" step="0.0000001" min="-180" max="180" value={coordinates.longitude ?? ''} onChange={(event) => setCoordinates((current) => ({ ...current, longitude: event.target.value === '' ? undefined : Number(event.target.value) }))} />
      </FormField>
      <div className="owner-field--wide">
        <button type="button" className="owner-button owner-button--small" onClick={() => {
          if (!navigator.geolocation) { setLocationError('Trình duyệt không hỗ trợ định vị.'); return }
          navigator.geolocation.getCurrentPosition((position) => {
            setCoordinates({ latitude: Number(position.coords.latitude.toFixed(7)), longitude: Number(position.coords.longitude.toFixed(7)) })
            setLocationError('')
          }, () => setLocationError('Không lấy được vị trí. Hãy cho phép truy cập vị trí hoặc nhập tọa độ thủ công.'))
        }}>Lấy vị trí hiện tại</button>
        {locationError && <span className="owner-muted"> {locationError}</span>}
        {coordinates.latitude != null && coordinates.longitude != null && <div className="owner-map-preview"><iframe title="Vị trí cụm sân" loading="lazy" src={`https://www.openstreetmap.org/export/embed.html?bbox=${coordinates.longitude - 0.01}%2C${coordinates.latitude - 0.01}%2C${coordinates.longitude + 0.01}%2C${coordinates.latitude + 0.01}&layer=mapnik&marker=${coordinates.latitude}%2C${coordinates.longitude}`} /></div>}
      </div>
      {!venue && <FormField label="Ảnh cơ sở" wide><input name="image" type="file" accept="image/jpeg,image/png,image/webp" /></FormField>}
      <div className="owner-form-actions owner-field--wide">
        {onCancel && (
          <button type="button" className="owner-button" onClick={onCancel}>
            Hủy
          </button>
        )}
        <button className="owner-button owner-button--primary" disabled={saving}>
          {saving ? 'Đang lưu…' : submitLabel}
        </button>
      </div>
    </form>
  )
}

import { useState, type FormEvent } from 'react'
import type { Venue, VenueInput } from '../owner.api'
import { errorMessage } from '../owner.format'
import { FormField, Notice } from './ui'

const SLOT_OPTIONS = [30, 60, 90, 120]

/** Form tạo / sửa thông tin cụm sân, kiểm tra dữ liệu trước khi gửi. */
export function VenueForm({
  venue,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  venue?: Venue
  submitLabel: string
  onSubmit: (input: VenueInput) => Promise<void>
  onCancel?: () => void
}) {
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const value = (key: string) => String(form.get(key) ?? '').trim()
    const imageUrls = value('imageUrls')
      .split(/\s+/)
      .filter(Boolean)
    const input: VenueInput = {
      name: value('name'),
      address: value('address'),
      district: value('district'),
      city: value('city'),
      phone: value('phone') || undefined,
      description: value('description') || undefined,
      imageUrls,
      slotMinutes: Number(form.get('slotMinutes')),
    }

    const problems: string[] = []
    if (input.name.length < 2) problems.push('Tên cụm sân tối thiểu 2 ký tự')
    if (input.address.length < 5) problems.push('Địa chỉ tối thiểu 5 ký tự')
    if (input.district.length < 2) problems.push('Nhập quận/huyện')
    if (input.city.length < 2) problems.push('Nhập tỉnh/thành phố')
    if (input.phone && !/^(0|\+84)\d{9,10}$/.test(input.phone)) problems.push('Số điện thoại không hợp lệ')
    if (imageUrls.some((url) => !/^https?:\/\/\S+$/.test(url))) problems.push('Link ảnh phải bắt đầu bằng http(s)://')
    if (imageUrls.length > 10) problems.push('Tối đa 10 ảnh')
    if (problems.length) {
      setError(problems.join('. ') + '.')
      return
    }

    setSaving(true)
    setError('')
    try {
      await onSubmit(input)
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
      <FormField label="Độ dài một khung giờ" hint="Khách đặt theo bội số của khung này">
        <select name="slotMinutes" defaultValue={venue?.slotMinutes ?? 60}>
          {SLOT_OPTIONS.map((minutes) => (
            <option key={minutes} value={minutes}>
              {minutes} phút
            </option>
          ))}
        </select>
      </FormField>
      <FormField label="Mô tả" wide>
        <textarea name="description" rows={3} defaultValue={venue?.description ?? ''} />
      </FormField>
      <FormField label="Link ảnh" hint="Mỗi dòng một link http(s)://, tối đa 10 ảnh" wide>
        <textarea name="imageUrls" rows={2} defaultValue={venue?.imageUrls.join('\n')} />
      </FormField>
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

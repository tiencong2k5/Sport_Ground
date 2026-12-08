import { useState, type FormEvent } from 'react'
import { createField, deleteField, updateField, type FieldInput, type OwnerField } from '../owner.api'
import { errorMessage, formatMoney } from '../owner.format'
import { Empty, FormField, Notice } from './ui'

const SPORT_TYPES = ['Bóng đá 5', 'Bóng đá 7', 'Bóng đá 11', 'Cầu lông', 'Tennis', 'Pickleball', 'Bóng rổ', 'Bóng chuyền']

/** Quản lý sân con (Sân 1, Sân 2…) của một cụm sân. */
export function FieldsManager({
  venueId,
  fields,
  onChanged,
}: {
  venueId: string
  fields: OwnerField[]
  onChanged: () => void
}) {
  const [editing, setEditing] = useState<OwnerField | 'new' | null>(null)
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')

  const remove = async (field: OwnerField) => {
    if (!window.confirm(`Xóa ${field.name}?`)) return
    setError('')
    try {
      const result = await deleteField(field.id)
      setInfo(result.deactivated ? `${field.name} đã có lịch sử đặt nên được chuyển sang ngừng hoạt động.` : `Đã xóa ${field.name}.`)
      onChanged()
    } catch (caught) {
      setError(errorMessage(caught))
    }
  }

  const toggleActive = async (field: OwnerField) => {
    setError('')
    try {
      await updateField(field.id, { isActive: !field.isActive })
      onChanged()
    } catch (caught) {
      setError(errorMessage(caught))
    }
  }

  return (
    <div>
      <Notice>{error}</Notice>
      <Notice tone="success">{info}</Notice>
      {fields.length === 0 && editing !== 'new' ? (
        <Empty>Chưa có sân con. Thêm “Sân 1” để khách có thể đặt.</Empty>
      ) : (
        <table className="owner-table">
          <thead>
            <tr>
              <th>Tên sân</th>
              <th>Môn</th>
              <th>Giá mặc định</th>
              <th>Trạng thái</th>
              <th aria-label="Thao tác" />
            </tr>
          </thead>
          <tbody>
            {fields.map((field) => (
              <tr key={field.id} className={field.isActive ? '' : 'is-muted'}>
                <td>
                  <a href={`#/fields/${field.id}`}>
                    <strong>{field.name}</strong>
                  </a>
                </td>
                <td>{field.sportType}</td>
                <td>{formatMoney(field.pricePerHour)}/giờ</td>
                <td>
                  <button className="owner-link-button" onClick={() => toggleActive(field)}>
                    {field.isActive ? 'Đang hoạt động' : 'Tạm ngừng'}
                  </button>
                </td>
                <td className="owner-row-actions">
                  <a className="owner-button owner-button--small" href={`#/fields/${field.id}`}>
                    Bảng giá & bảo trì
                  </a>
                  <button className="owner-button owner-button--small" onClick={() => setEditing(field)}>
                    Sửa
                  </button>
                  <button className="owner-button owner-button--small owner-button--danger" onClick={() => remove(field)}>
                    Xóa
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {editing ? (
        <FieldForm
          key={editing === 'new' ? 'new' : editing.id}
          field={editing === 'new' ? undefined : editing}
          onCancel={() => setEditing(null)}
          onSubmit={async (input) => {
            if (editing === 'new') await createField(venueId, input)
            else await updateField(editing.id, input)
            setInfo(editing === 'new' ? `Đã thêm ${input.name}.` : `Đã cập nhật ${input.name}.`)
            setEditing(null)
            onChanged()
          }}
        />
      ) : (
        <div className="owner-form-actions">
          <button className="owner-button owner-button--primary" onClick={() => setEditing('new')}>
            + Thêm sân con
          </button>
        </div>
      )}
    </div>
  )
}

function FieldForm({
  field,
  onSubmit,
  onCancel,
}: {
  field?: OwnerField
  onSubmit: (input: FieldInput) => Promise<void>
  onCancel: () => void
}) {
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const input: FieldInput = {
      name: String(form.get('name')).trim(),
      sportType: String(form.get('sportType')).trim(),
      description: String(form.get('description')).trim() || undefined,
      pricePerHour: Number(form.get('pricePerHour')),
      slotDuration: Number(form.get('slotDuration')),
    }
    if (!input.name) return setError('Nhập tên sân.')
    if (input.sportType.length < 2) return setError('Chọn hoặc nhập môn thể thao.')
    if (!Number.isInteger(input.pricePerHour) || input.pricePerHour < 0) return setError('Giá phải là số nguyên ≥ 0.')
    setSaving(true)
    setError('')
    try {
      await onSubmit(input)
    } catch (caught) {
      setError(errorMessage(caught))
      setSaving(false)
    }
  }

  return (
    <form className="owner-form owner-subform" onSubmit={submit} noValidate>
      <p className="owner-form-section owner-field--wide">{field ? `Sửa ${field.name}` : 'Thêm sân con'}</p>
      <Notice>{error}</Notice>
      <FormField label="Tên sân">
        <input name="name" defaultValue={field?.name} placeholder="Sân 1" />
      </FormField>
      <FormField label="Môn thể thao">
        <input name="sportType" list="owner-sport-types" defaultValue={field?.sportType ?? 'Bóng đá 5'} />
        <datalist id="owner-sport-types">
          {SPORT_TYPES.map((type) => (
            <option key={type} value={type} />
          ))}
        </datalist>
      </FormField>
      <FormField label="Giá mặc định (đ/giờ)" hint="Dùng khi khung giờ không thuộc bảng giá nào">
        <input name="pricePerHour" type="number" min={0} step={10000} defaultValue={field?.pricePerHour ?? 300000} />
      </FormField>
      <FormField label="Độ dài khung giờ">
        <select name="slotDuration" defaultValue={field?.slotDuration ?? 60}>
          {[30, 60, 90, 120].map((minutes) => (
            <option key={minutes} value={minutes}>{minutes} phút</option>
          ))}
        </select>
      </FormField>
      <FormField label="Mô tả">
        <input name="description" defaultValue={field?.description ?? ''} placeholder="Cỏ nhân tạo, có mái che…" />
      </FormField>
      <div className="owner-form-actions owner-field--wide">
        <button type="button" className="owner-button" onClick={onCancel}>
          Hủy
        </button>
        <button className="owner-button owner-button--primary" disabled={saving}>
          {saving ? 'Đang lưu…' : field ? 'Lưu thay đổi' : 'Thêm sân'}
        </button>
      </div>
    </form>
  )
}

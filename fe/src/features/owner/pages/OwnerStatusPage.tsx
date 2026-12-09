import { useState, type FormEvent } from 'react'
import { Card, FormField, Notice, PageHeader } from '../components/ui'
import { updateOwnerProfile, type OwnerProfile } from '../owner.api'
import { errorMessage, formatDateTime } from '../owner.format'

const STATUS_TEXT = {
  PENDING: {
    tone: 'info' as const,
    text: 'Hồ sơ đang chờ quản trị viên duyệt. Bạn sẽ dùng được các chức năng quản lý sân sau khi được duyệt.',
  },
  APPROVED: { tone: 'success' as const, text: 'Hồ sơ đã được duyệt. Bạn có thể quản lý cụm sân của mình.' },
  REJECTED: {
    tone: 'error' as const,
    text: 'Hồ sơ bị từ chối. Cập nhật thông tin bên dưới và lưu để gửi duyệt lại.',
  },
}

export function OwnerStatusPage({
  profile,
  onChange,
}: {
  profile: OwnerProfile
  onChange: (profile: OwnerProfile) => void
}) {
  const [error, setError] = useState('')
  const [saved, setSaved] = useState('')
  const [saving, setSaving] = useState(false)
  const status = STATUS_TEXT[profile.status]

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const input = {
      businessName: String(form.get('businessName')).trim(),
      phone: String(form.get('phone')).trim(),
      address: String(form.get('address')).trim(),
    }
    if (input.businessName.length < 2 || !/^(0|\+84)\d{9,10}$/.test(input.phone) || input.address.length < 5) {
      setError('Kiểm tra lại tên cơ sở (≥ 2 ký tự), số điện thoại và địa chỉ (≥ 5 ký tự).')
      return
    }
    setSaving(true)
    setError('')
    setSaved('')
    try {
      const next = await updateOwnerProfile(input)
      onChange(next)
      setSaved(profile.status === 'REJECTED' ? 'Đã gửi duyệt lại.' : 'Đã lưu thông tin.')
    } catch (caught) {
      setError(errorMessage(caught))
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <PageHeader eyebrow="HỒ SƠ" title="Hồ sơ chủ sân">
        Gửi lúc {formatDateTime(profile.createdAt)}
        {profile.reviewedAt && ` · Xét duyệt lúc ${formatDateTime(profile.reviewedAt)}`}
      </PageHeader>
      <Notice tone={status.tone}>
        {status.text}
        {profile.rejectReason && (
          <>
            <br />
            <strong>Lý do:</strong> {profile.rejectReason}
          </>
        )}
      </Notice>
      <Card title="Thông tin kinh doanh">
        <Notice>{error}</Notice>
        <Notice tone="success">{saved}</Notice>
        <form className="owner-form" onSubmit={submit} noValidate>
          <FormField label="Tên cơ sở / doanh nghiệp" wide>
            <input name="businessName" defaultValue={profile.businessName} />
          </FormField>
          <FormField label="Số điện thoại">
            <input name="phone" type="tel" defaultValue={profile.phone} />
          </FormField>
          <FormField label="Địa chỉ">
            <input name="address" defaultValue={profile.address} />
          </FormField>
          <div className="owner-form-actions owner-field--wide">
            <button className="owner-button owner-button--primary" disabled={saving}>
              {saving ? 'Đang lưu…' : profile.status === 'REJECTED' ? 'Lưu và gửi duyệt lại' : 'Lưu thông tin'}
            </button>
          </div>
        </form>
      </Card>
    </>
  )
}

import { useState, type FormEvent } from 'react'
import { FormField, Notice } from '../components/ui'
import { registerOwner, type OwnerProfile } from '../owner.api'
import { errorMessage } from '../owner.format'

const PHONE_PATTERN = /^(0|\+84)\d{9,10}$/
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function OwnerAuthPage({
  message,
  onSignedIn,
}: {
  message?: string
  onSignedIn: (profile: OwnerProfile) => void
}) {
  const [error, setError] = useState(message ?? '')
  const [submitting, setSubmitting] = useState(false)

  const submitRegister = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const value = (key: string) => String(form.get(key) ?? '').trim()
    const input = {
      name: value('name'),
      email: value('email'),
      password: String(form.get('password') ?? ''),
      businessName: value('businessName'),
      phone: value('phone'),
      address: value('address'),
    }
    const problems: string[] = []
    if (input.name.length < 2) problems.push('Họ tên tối thiểu 2 ký tự')
    if (!EMAIL_PATTERN.test(input.email)) problems.push('Email không hợp lệ')
    if (input.password.length < 8) problems.push('Mật khẩu tối thiểu 8 ký tự')
    if (input.password !== String(form.get('confirm'))) problems.push('Mật khẩu nhập lại không khớp')
    if (input.businessName.length < 2) problems.push('Tên cơ sở kinh doanh tối thiểu 2 ký tự')
    if (!PHONE_PATTERN.test(input.phone)) problems.push('Số điện thoại phải dạng 0xxxxxxxxx hoặc +84xxxxxxxxx')
    if (input.address.length < 5) problems.push('Địa chỉ tối thiểu 5 ký tự')
    if (problems.length) {
      setError(problems.join('. ') + '.')
      return
    }
    setSubmitting(true)
    setError('')
    try {
      const session = await registerOwner(input)
      onSignedIn(session.ownerProfile)
    } catch (caught) {
      setError(errorMessage(caught))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="owner-auth">
      <div className="owner-auth-intro">
        <a className="brand" href="/">
          <span className="brand-mark">S</span>
          <span>
            sport<span className="brand-light">ground</span>
          </span>
        </a>
        <p className="eyebrow">DÀNH CHO CHỦ SÂN</p>
        <h1>
          Quản lý cụm sân
          <br />
          <span>gọn trong một nơi.</span>
        </h1>
        <ul className="owner-auth-points">
          <li>Khai báo cụm sân, sân con, giờ mở cửa</li>
          <li>Bảng giá theo giờ, giờ vàng, cuối tuần</li>
          <li>Duyệt đơn, khóa lịch bảo trì, xem doanh thu</li>
        </ul>
      </div>

      <div className="owner-auth-card">
        <h2>Đăng ký chủ sân</h2>
        <p className="owner-field-hint">
          Đã có tài khoản? <a href="/login">Đăng nhập tại đây</a>
        </p>
        <Notice>{error}</Notice>

        <form className="owner-form" onSubmit={submitRegister} noValidate>
          <p className="owner-form-section owner-field--wide">Tài khoản</p>
          <FormField label="Họ tên">
            <input name="name" autoComplete="name" required />
          </FormField>
          <FormField label="Email">
            <input name="email" type="email" autoComplete="email" required />
          </FormField>
          <FormField label="Mật khẩu" hint="Tối thiểu 8 ký tự">
            <input name="password" type="password" autoComplete="new-password" required />
          </FormField>
          <FormField label="Nhập lại mật khẩu">
            <input name="confirm" type="password" autoComplete="new-password" required />
          </FormField>
          <p className="owner-form-section owner-field--wide">Thông tin kinh doanh</p>
          <FormField label="Tên cơ sở / doanh nghiệp" wide>
            <input name="businessName" required />
          </FormField>
          <FormField label="Số điện thoại">
            <input name="phone" type="tel" autoComplete="tel" placeholder="0912345678" required />
          </FormField>
          <FormField label="Địa chỉ">
            <input name="address" autoComplete="street-address" required />
          </FormField>
          <p className="owner-field-hint owner-field--wide">
            Sau khi đăng ký, quản trị viên sẽ duyệt hồ sơ trước khi bạn có thể đăng sân.
          </p>
          <button className="owner-button owner-button--primary owner-field--wide" disabled={submitting}>
            {submitting ? 'Đang gửi…' : 'Gửi đăng ký'}
          </button>
        </form>
      </div>
    </div>
  )
}

import { useState, type FormEvent } from 'react'
import { login, register } from './auth.api'
import './AuthPanel.css'

type Mode = 'login' | 'register'

interface AuthPanelProps {
  title?: string
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const PHONE_PATTERN = /^(0|\+84)(3|5|7|8|9)\d{8}$/
const PASSWORD_PATTERN = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/

/** Form đăng nhập / đăng ký nhanh dùng khi khách cần đăng nhập để đặt sân */
export function AuthPanel({ title = 'Đăng nhập để đặt sân' }: AuthPanelProps) {
  const [mode, setMode] = useState<Mode>('login')
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  function validate() {
    if (mode === 'register' && name.trim().length < 2) return 'Họ tên tối thiểu 2 ký tự.'
    if (!EMAIL_PATTERN.test(email.trim())) return 'Email không hợp lệ.'
    if (
      mode === 'register' &&
      !PHONE_PATTERN.test(phone.replace(/[\s.-]/g, ''))
    ) {
      return 'Số điện thoại Việt Nam không hợp lệ.'
    }
    if (
      password.length > 72 ||
      (mode === 'register' && !PASSWORD_PATTERN.test(password))
    ) {
      return 'Mật khẩu cần có ít nhất 8 ký tự, gồm chữ hoa, chữ thường và chữ số.'
    }
    if (password.length < 8) return 'Mật khẩu tối thiểu 8 ký tự.'
    return null
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const message = validate()
    if (message) {
      setError(message)
      return
    }
    setSubmitting(true)
    setError(null)
    try {
      if (mode === 'login') {
        await login({ email: email.trim(), password })
      } else {
        await register({
          email: email.trim(),
          name: name.trim(),
          phone: phone.replace(/[\s.-]/g, ''),
          password,
        })
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể đăng nhập.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form className="auth-panel" onSubmit={handleSubmit} noValidate>
      <h3>{title}</h3>
      <div className="auth-tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'login'}
          onClick={() => setMode('login')}
        >
          Đăng nhập
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'register'}
          onClick={() => setMode('register')}
        >
          Đăng ký
        </button>
      </div>

      {mode === 'register' && (
        <>
          <label className="search-field">
            <span>Họ tên</span>
            <input value={name} onChange={(event) => setName(event.target.value)} autoComplete="name" />
          </label>
          <label className="search-field">
            <span>Số điện thoại</span>
            <input
              type="tel"
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              autoComplete="tel"
              placeholder="0912345678"
            />
          </label>
        </>
      )}
      <label className="search-field">
        <span>Email</span>
        <input
          type="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          autoComplete="email"
        />
      </label>
      <label className="search-field">
        <span>Mật khẩu</span>
        <input
          type="password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
        />
      </label>

      {error && <p className="form-error" role="alert">{error}</p>}

      <button type="submit" className="search-button" disabled={submitting}>
        {submitting ? 'Đang xử lý...' : mode === 'login' ? 'Đăng nhập' : 'Tạo tài khoản'}
      </button>
    </form>
  )
}

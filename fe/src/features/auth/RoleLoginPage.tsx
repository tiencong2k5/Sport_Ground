import { useState, type FormEvent } from 'react'
import { ApiError } from '../../lib/api'
import { login, logout, register } from './auth.api'
import './portal.css'

type Role = 'CUSTOMER' | 'OWNER' | 'ADMIN'

const roleOptions: { value: Role; label: string }[] = [
  { value: 'CUSTOMER', label: 'Khách đặt sân' },
  { value: 'OWNER', label: 'Chủ sân' },
  { value: 'ADMIN', label: 'Quản trị viên' },
]

const roleHome: Record<Role, string> = {
  CUSTOMER: '/customer',
  OWNER: '/owner',
  ADMIN: '/admin',
}

function isRole(value: string | null): value is Role {
  return value === 'CUSTOMER' || value === 'OWNER' || value === 'ADMIN'
}

export function RoleLoginPage({
  initialRole,
  message,
}: {
  initialRole?: Role
  message?: string
} = {}) {
  const queryRole = new URLSearchParams(window.location.search).get('role')
  const [role, setRole] = useState<Role>(
    initialRole ?? (isRole(queryRole) ? queryRole : 'CUSTOMER'),
  )
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [error, setError] = useState(message ?? '')
  const [busy, setBusy] = useState(false)

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    setBusy(true)
    setError('')
    try {
      const session =
        mode === 'register'
          ? await register({
              name: String(form.get('name') ?? '').trim(),
              email: String(form.get('email') ?? '').trim(),
              phone: String(form.get('phone') ?? '').trim(),
              password: String(form.get('password') ?? ''),
            })
          : await login({
              email: String(form.get('email') ?? '').trim(),
              password: String(form.get('password') ?? ''),
            })

      if (!session.user.roles.includes(role)) {
        logout()
        setError(`Tài khoản này không có vai trò ${roleOptions.find((item) => item.value === role)?.label}.`)
        return
      }
      window.location.assign(roleHome[role])
    } catch (caught) {
      setError(
        caught instanceof ApiError
          ? caught.message
          : 'Không thể kết nối máy chủ. Vui lòng thử lại.',
      )
    } finally {
      setBusy(false)
    }
  }

  const changeRole = (nextRole: Role) => {
    setRole(nextRole)
    setMode('login')
    setError('')
    window.history.replaceState(null, '', `/login?role=${nextRole}`)
  }

  return (
    <main className="portal-page">
      <a className="brand portal-brand" href="/">
        <span className="brand-mark">S</span>
        <span>sport<span className="brand-light">ground</span></span>
      </a>
      <section className="portal-card">
        <p className="portal-eyebrow">SPORT GROUND</p>
        <h1>{mode === 'register' ? 'Tạo tài khoản khách' : 'Chào mừng trở lại'}</h1>
        <p className="portal-intro">Chọn đúng loại tài khoản để tiếp tục.</p>

        <div className="portal-role-list" role="group" aria-label="Vai trò đăng nhập">
          {roleOptions.map((option) => (
            <button
              type="button"
              key={option.value}
              className={role === option.value ? 'is-selected' : ''}
              aria-pressed={role === option.value}
              onClick={() => changeRole(option.value)}
            >
              {option.label}
            </button>
          ))}
        </div>

        {error && <p className="portal-error" role="alert">{error}</p>}

        <form className="portal-form" onSubmit={submit}>
          {mode === 'register' && (
            <>
              <label>
                Họ và tên
                <input name="name" autoComplete="name" minLength={2} maxLength={100} required />
              </label>
              <label>
                Số điện thoại
                <input name="phone" type="tel" autoComplete="tel" placeholder="0912345678" required />
              </label>
            </>
          )}
          <label>
            Email
            <input name="email" type="email" autoComplete="email" required />
          </label>
          <label>
            Mật khẩu
            <input
              name="password"
              type="password"
              autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
              minLength={8}
              maxLength={72}
              required
            />
          </label>
          {mode === 'register' && (
            <small>Mật khẩu cần có chữ hoa, chữ thường và chữ số.</small>
          )}
          <button className="portal-submit" disabled={busy}>
            {busy ? 'Đang xử lý…' : mode === 'register' ? 'Tạo tài khoản' : 'Đăng nhập'}
          </button>
        </form>

        {role === 'CUSTOMER' && (
          <button
            type="button"
            className="portal-switch"
            onClick={() => {
              setMode(mode === 'login' ? 'register' : 'login')
              setError('')
            }}
          >
            {mode === 'login' ? 'Chưa có tài khoản? Đăng ký khách' : 'Đã có tài khoản? Đăng nhập'}
          </button>
        )}
        {role === 'OWNER' && (
          <a className="portal-switch" href="/owner">Đăng ký tài khoản chủ sân</a>
        )}
        {role === 'ADMIN' && (
          <p className="portal-note">Tài khoản Admin do quản trị hệ thống cấp.</p>
        )}
      </section>
    </main>
  )
}

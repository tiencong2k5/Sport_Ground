import { useState, type FormEvent } from 'react'
import { ApiError } from '../../lib/api'
import { getRoleHome, login, logout, register } from './auth.api'
import './portal.css'

export function RoleLoginPage({ message }: { message?: string } = {}) {
  const [mode, setMode] = useState<'login' | 'register'>(() =>
    new URLSearchParams(window.location.search).get('register') === '1' ? 'register' : 'login',
  )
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
      const destination = getRoleHome(session.user.roles)
      if (destination === '/login') {
        logout()
        setError('Tài khoản chưa được gán vai trò. Vui lòng liên hệ quản trị viên.')
        return
      }
      window.location.assign(destination)
    } catch (caught) {
      setError(
        caught instanceof ApiError
          ? caught.message
          : caught instanceof Error
            ? `Không thể hoàn tất đăng nhập: ${caught.message}`
            : 'Không thể kết nối máy chủ. Vui lòng thử lại.',
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="portal-page">
      <a className="brand portal-brand" href="/">
        <span>Sport<span className="brand-light">ground</span></span>
      </a>
      <section className="portal-card">
        <p className="portal-eyebrow">SPORT GROUND</p>
        <h1>{mode === 'register' ? 'Tạo tài khoản khách' : 'Đăng nhập'}</h1>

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
                <input name="phone" type="tel" autoComplete="tel" placeholder="Nhập số điện thoại" required />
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

        <button
          type="button"
          className="portal-switch"
          onClick={() => {
            setMode(mode === 'login' ? 'register' : 'login')
            setError('')
          }}
        >
          {mode === 'login' ? 'Chưa có tài khoản khách? Đăng ký' : 'Đã có tài khoản? Đăng nhập'}
        </button>
        <a className="portal-switch" href="/owner?register=1">
          Đăng ký làm chủ sân
        </a>
      </section>
    </main>
  )
}

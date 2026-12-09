import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { ApiError, apiRequest } from '../../../lib/api'
import {
  ComplaintThread,
  type ComplaintRecord,
} from '../../complaints/ComplaintCenter'
import '../../complaints/complaints.css'
import './locked-owner.css'

export function LockedOwnerPage({
  lockedAt,
  reason,
  onLogout,
}: {
  lockedAt: string | null
  reason: string | null
  onLogout: () => void
}) {
  const [appeals, setAppeals] = useState<ComplaintRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [acting, setActing] = useState(false)
  const [error, setError] = useState('')

  const reload = useCallback(async () => {
    setAppeals(await apiRequest<ComplaintRecord[]>('/owner/account-appeals', { authenticated: true }))
  }, [])

  useEffect(() => {
    let active = true
    Promise.resolve()
      .then(reload)
      .catch((caught: unknown) => { if (active) setError(errorMessage(caught)) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [reload])

  const act = async (operation: () => Promise<unknown>) => {
    setActing(true)
    setError('')
    try {
      await operation()
      await reload()
    } catch (caught) {
      setError(errorMessage(caught))
      throw caught
    } finally {
      setActing(false)
    }
  }

  const createAppeal = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const formElement = event.currentTarget
    const form = new FormData(formElement)
    void act(() =>
      apiRequest('/owner/account-appeals', {
        method: 'POST',
        authenticated: true,
        body: JSON.stringify({
          description: String(form.get('description') ?? '').trim(),
          evidenceUrl: String(form.get('evidenceUrl') ?? '').trim() || undefined,
        }),
      }),
    ).then(() => formElement.reset()).catch(() => undefined)
  }

  return (
    <main className="owner-locked-page">
      <header className="owner-locked-header">
        <a className="brand" href="/">
          <span className="brand-mark">S</span>
          <span>sport<span className="brand-light">ground</span></span>
        </a>
        <button type="button" className="owner-link-button" onClick={onLogout}>Đăng xuất</button>
      </header>
      <section className="owner-locked-notice" role="status">
        <span className="owner-locked-icon" aria-hidden="true">!</span>
        <div>
          <p className="complaint-eyebrow">THÔNG BÁO TÀI KHOẢN</p>
          <h1>Tài khoản chủ sân đang bị khóa</h1>
          <p>
            Bạn đã đăng nhập thành công nhưng hiện không thể quản lý sân, giá, lịch hoặc đơn đặt.
            Các đơn đã xác nhận vẫn được giữ nguyên; sân tạm ngừng nhận đặt mới trong thời gian xử lý.
          </p>
          {reason && <p><strong>Lý do:</strong> {reason}</p>}
          {lockedAt && <p><strong>Thời điểm:</strong> {formatDate(lockedAt)}</p>}
        </div>
      </section>

      {error && <p className="complaint-error" role="alert">{error}</p>}
      <section className="owner-appeal-layout">
        <form className="complaint-create-form" onSubmit={createAppeal}>
          <h2>Gửi kháng nghị đến Admin</h2>
          <p className="owner-appeal-help">
            Trình bày sự việc và đính kèm đường dẫn bằng chứng nếu có. Admin sẽ phản hồi trong luồng trao đổi bên dưới.
          </p>
          <label>
            Nội dung kháng nghị
            <textarea name="description" rows={6} minLength={10} maxLength={5000} required />
          </label>
          <label>
            Link ảnh/bằng chứng (nếu có)
            <input name="evidenceUrl" type="url" placeholder="https://..." />
          </label>
          <button type="submit" disabled={acting}>
            {acting ? 'Đang gửi…' : 'Gửi kháng nghị'}
          </button>
        </form>

        <section className="owner-appeal-list">
          <h2>Trao đổi với Admin</h2>
          {loading ? (
            <p className="complaint-muted">Đang tải kháng nghị…</p>
          ) : appeals.map((appeal) => (
            <ComplaintThread
              key={appeal.id}
              item={appeal}
              acting={acting}
              onSend={(content, attachmentUrl) =>
                act(() =>
                  apiRequest(`/owner/account-appeals/${appeal.id}/messages`, {
                    method: 'POST',
                    authenticated: true,
                    body: JSON.stringify({ content, attachmentUrl: attachmentUrl || undefined }),
                  }),
                )
              }
            />
          ))}
          {!loading && !appeals.length && (
            <p className="complaint-empty">Chưa gửi kháng nghị. Hãy dùng biểu mẫu để liên hệ Admin.</p>
          )}
        </section>
      </section>
    </main>
  )
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat('vi-VN', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
}

function errorMessage(error: unknown) {
  return error instanceof ApiError
    ? error.message
    : error instanceof Error
      ? error.message
      : 'Không thể thực hiện thao tác.'
}

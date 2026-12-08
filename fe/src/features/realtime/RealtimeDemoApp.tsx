import { createRealtimeClient, type SealedLiveQuery } from '@neon/realtime/client'
import { RealtimeProvider, useLiveQuery } from '@neon/realtime-react'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { fetchRealtimeDemoQuery, addRealtimeDemoMessage, type RealtimeDemoRow } from './realtime.api'
import './realtime-demo.css'

const realtimeUrl = import.meta.env.VITE_NEON_REALTIME_URL
const realtimeClient = realtimeUrl ? createRealtimeClient({ url: realtimeUrl }) : null

export default function RealtimeDemoApp() {
  if (!realtimeClient) {
    return <main className="realtime-demo"><h1>Neon Realtime</h1><p>Thiếu VITE_NEON_REALTIME_URL trong cấu hình frontend.</p></main>
  }
  return <RealtimeProvider client={realtimeClient}><RealtimeDemoPage /></RealtimeProvider>
}

function RealtimeDemoPage() {
  const [sealed, setSealed] = useState<SealedLiveQuery<RealtimeDemoRow> | null>(null)
  const [loadError, setLoadError] = useState('')
  const [message, setMessage] = useState('')
  const [writeError, setWriteError] = useState('')
  const [sending, setSending] = useState(false)

  const loadQuery = useCallback(async () => {
    const query = await fetchRealtimeDemoQuery()
    setSealed(query)
    setLoadError('')
    return query
  }, [])

  useEffect(() => {
    let active = true
    fetchRealtimeDemoQuery().then(
      (query) => { if (active) setSealed(query) },
      (error: unknown) => { if (active) setLoadError(error instanceof Error ? error.message : 'Không thể mở truy vấn realtime.') },
    )
    return () => { active = false }
  }, [])

  if (loadError) return <main className="realtime-demo"><h1>Neon Realtime demo</h1><p role="alert">{loadError}</p><p>Hãy đăng nhập trong ứng dụng rồi mở lại trang này.</p></main>
  if (!sealed) return <main className="realtime-demo"><h1>Neon Realtime demo</h1><p>Đang mở truy vấn đã seal…</p></main>
  return <LiveMessages sealed={sealed} refreshQuery={loadQuery} message={message} onMessage={setMessage} writeError={writeError} onWriteError={setWriteError} sending={sending} onSending={setSending} />
}

function LiveMessages({
  sealed,
  refreshQuery,
  message,
  onMessage,
  writeError,
  onWriteError,
  sending,
  onSending,
}: {
  sealed: SealedLiveQuery<RealtimeDemoRow>
  refreshQuery: () => Promise<SealedLiveQuery<RealtimeDemoRow>>
  message: string
  onMessage: (value: string) => void
  writeError: string
  onWriteError: (value: string) => void
  sending: boolean
  onSending: (value: boolean) => void
}) {
  const { data, status, error, utils } = useLiveQuery(sealed, { refreshQuery })

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!message.trim()) return
    onSending(true)
    onWriteError('')
    try {
      const result = await addRealtimeDemoMessage(message.trim())
      if (result.kind === 'committed') await utils.awaitTxId(result.txid, 10_000)
      onMessage('')
    } catch (caught) {
      onWriteError(caught instanceof Error ? caught.message : 'Không thể ghi dòng demo.')
    } finally {
      onSending(false)
    }
  }

  return (
    <main className="realtime-demo">
      <header><span>NEON REALTIME · LIVE QUERY</span><h1>Luồng thay đổi trực tiếp</h1><p>Truy vấn đã được seal ở server. Thử thêm một dòng và subscriber sẽ nhận thay đổi sau khi commit.</p></header>
      <form onSubmit={submit}>
        <label htmlFor="realtime-message">Nội dung thử</label>
        <div><input id="realtime-message" value={message} maxLength={180} onChange={(event) => onMessage(event.target.value)} placeholder="Ví dụ: Sân 2 vừa được cập nhật" required /><button disabled={sending}>{sending ? 'Đang gửi…' : 'Ghi và chờ realtime'}</button></div>
      </form>
      {writeError && <p className="realtime-error" role="alert">{writeError}</p>}
      {status === 'error' && <p className="realtime-error" role="alert">Realtime đã dừng: {error.message}</p>}
      <div className="realtime-state">Trạng thái kết nối: <strong>{status}</strong></div>
      {data === undefined ? <p>Đang nhận dữ liệu ban đầu…</p> : <ol>{data.map((row) => <li key={row.id}><time>{new Date(row.created_at).toLocaleString('vi-VN')}</time><span>{row.message}</span><code>{row.id}</code></li>)}</ol>}
      <a href="/">Quay về trang chính</a>
    </main>
  )
}

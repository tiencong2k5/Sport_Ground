import { useState, type FormEvent } from 'react'
import { ApiError } from '../../../lib/api'
import { createBlock, deleteBlock, getBlocks, type BlockInput } from '../owner.api'
import { addDays, errorMessage, formatRange, todayVn, vnLocalToIso } from '../owner.format'
import { useAsync } from '../useAsync'
import { Empty, FormField, Loading, Notice } from './ui'

/** Khóa lịch bảo trì cho một sân con. */
export function BlocksManager({ fieldId }: { fieldId: string }) {
  const blocks = useAsync(`blocks:${fieldId}`, () => getBlocks(fieldId))
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  const [saving, setSaving] = useState(false)
  const tomorrow = addDays(todayVn(), 1)

  const send = async (input: BlockInput) => {
    try {
      const result = await createBlock(fieldId, input)
      setInfo(
        result.rejectedBookingIds.length
          ? `Đã khóa lịch và từ chối ${result.rejectedBookingIds.length} đơn trùng giờ.`
          : 'Đã khóa lịch bảo trì.',
      )
      blocks.reload()
      return true
    } catch (caught) {
      // 409: có đơn trùng giờ → hỏi chủ sân có muốn từ chối các đơn đó không.
      if (caught instanceof ApiError && caught.status === 409 && !input.rejectConflicting) {
        if (window.confirm(`${caught.message}. Từ chối các đơn này và khóa lịch?`)) {
          return send({ ...input, rejectConflicting: true })
        }
        setError('Chưa khóa lịch vì có đơn trùng giờ.')
        return false
      }
      setError(errorMessage(caught))
      return false
    }
  }

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const formElement = event.currentTarget
    const form = new FormData(formElement)
    const start = String(form.get('startAt'))
    const end = String(form.get('endAt'))
    if (!start || !end) return setError('Chọn thời gian bắt đầu và kết thúc.')
    if (end <= start) return setError('Thời gian kết thúc phải sau thời gian bắt đầu.')
    setSaving(true)
    setError('')
    setInfo('')
    const ok = await send({
      startAt: vnLocalToIso(start),
      endAt: vnLocalToIso(end),
      reason: String(form.get('reason')).trim() || undefined,
    })
    setSaving(false)
    if (ok) formElement.reset()
  }

  const remove = async (blockId: string) => {
    if (!window.confirm('Mở khóa lịch bảo trì này?')) return
    try {
      await deleteBlock(blockId)
      setInfo('Đã mở khóa lịch.')
      blocks.reload()
    } catch (caught) {
      setError(errorMessage(caught))
    }
  }

  return (
    <div>
      <Notice>{error}</Notice>
      <Notice tone="success">{info}</Notice>
      <form className="owner-inline-form" onSubmit={submit} noValidate>
        <FormField label="Bắt đầu">
          <input name="startAt" type="datetime-local" step={1800} defaultValue={`${tomorrow}T06:00`} />
        </FormField>
        <FormField label="Kết thúc">
          <input name="endAt" type="datetime-local" step={1800} defaultValue={`${tomorrow}T10:00`} />
        </FormField>
        <FormField label="Lý do">
          <input name="reason" placeholder="Thay cỏ, sửa đèn…" maxLength={255} />
        </FormField>
        <button className="owner-button owner-button--primary" disabled={saving}>
          {saving ? 'Đang khóa…' : 'Khóa lịch'}
        </button>
      </form>

      {!blocks.data ? (
        blocks.error ? <Notice>{blocks.error}</Notice> : <Loading />
      ) : blocks.data.length === 0 ? (
        <Empty>Không có lịch bảo trì sắp tới.</Empty>
      ) : (
        <ul className="owner-list">
          {blocks.data.map((block) => (
            <li key={block.id} className="owner-list-row">
              <div>
                <strong>{formatRange(block.startAt, block.endAt)}</strong>
                <span>{block.reason ?? 'Không ghi lý do'}</span>
              </div>
              <button className="owner-button owner-button--small" onClick={() => remove(block.id)}>
                Mở khóa
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

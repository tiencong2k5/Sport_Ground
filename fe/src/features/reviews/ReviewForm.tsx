import { useState, type FormEvent } from 'react'
import { createReview } from './reviews.api'
import './Reviews.css'

interface ReviewFormProps {
  bookingId: string
  onSubmitted: () => void
  onCancel: () => void
}

export function ReviewForm({ bookingId, onSubmitted, onCancel }: ReviewFormProps) {
  const [rating, setRating] = useState(0)
  const [hover, setHover] = useState(0)
  const [comment, setComment] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (rating < 1 || rating > 5) {
      setError('Vui lòng chọn số sao từ 1 đến 5.')
      return
    }
    if (comment.length > 1000) {
      setError('Nhận xét tối đa 1000 ký tự.')
      return
    }
    setSubmitting(true)
    setError(null)
    try {
      await createReview({ bookingId, rating, comment: comment.trim() || undefined })
      onSubmitted()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không gửi được đánh giá.')
      setSubmitting(false)
    }
  }

  return (
    <form className="review-form" onSubmit={handleSubmit} noValidate>
      <div className="star-input" role="radiogroup" aria-label="Số sao">
        {[1, 2, 3, 4, 5].map((value) => (
          <button
            type="button"
            key={value}
            role="radio"
            aria-checked={rating === value}
            aria-label={`${value} sao`}
            className={(hover || rating) >= value ? 'is-on' : ''}
            onMouseEnter={() => setHover(value)}
            onMouseLeave={() => setHover(0)}
            onClick={() => setRating(value)}
          >
            ★
          </button>
        ))}
      </div>
      <label className="search-field">
        <span>Nhận xét (không bắt buộc)</span>
        <textarea
          rows={3}
          maxLength={1000}
          value={comment}
          onChange={(event) => setComment(event.target.value)}
        />
      </label>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="search-actions">
        <button type="submit" className="search-button" disabled={submitting}>
          {submitting ? 'Đang gửi...' : 'Gửi đánh giá'}
        </button>
        <button type="button" className="reset-button" onClick={onCancel}>
          Để sau
        </button>
      </div>
    </form>
  )
}

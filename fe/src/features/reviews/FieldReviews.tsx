import { useEffect, useState } from 'react'
import { formatDate } from '../../lib/format'
import { getFieldReviews, type ReviewList } from './reviews.api'
import './Reviews.css'

const PAGE_SIZE = 5

export function FieldReviews({ fieldId }: { fieldId: string }) {
  const [page, setPage] = useState(1)
  const [data, setData] = useState<ReviewList | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    getFieldReviews(fieldId, page, PAGE_SIZE)
      .then((result) => {
        if (active) setData(result)
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : 'Không tải được đánh giá.')
      })
    return () => {
      active = false
    }
  }, [fieldId, page])

  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.limit)) : 1

  return (
    <div className="field-reviews">
      <div className="section-heading">
        <div>
          <p className="eyebrow">ĐÁNH GIÁ</p>
          <h2>Khách hàng nói gì</h2>
        </div>
        <span className="module-count">{data?.total ?? 0} ĐÁNH GIÁ</span>
      </div>

      {error && <p className="search-error">{error}</p>}
      {data && data.items.length === 0 && (
        <p className="search-empty">Chưa có đánh giá. Hãy là người đầu tiên sau khi chơi!</p>
      )}

      <ul className="review-list">
        {data?.items.map((review) => (
          <li key={review.id}>
            <div className="review-head">
              <strong>{review.user.name}</strong>
              <span className="review-stars" aria-label={`${review.rating} sao`}>
                {'★'.repeat(review.rating)}
                <span className="review-stars-off">{'★'.repeat(5 - review.rating)}</span>
              </span>
              <span className="history-meta">{formatDate(review.createdAt)}</span>
            </div>
            {review.comment && <p>{review.comment}</p>}
          </li>
        ))}
      </ul>

      {totalPages > 1 && (
        <div className="history-pagination">
          <button type="button" className="reset-button" disabled={page <= 1} onClick={() => setPage(page - 1)}>
            ← Trước
          </button>
          <span>
            Trang {page}/{totalPages}
          </span>
          <button
            type="button"
            className="reset-button"
            disabled={page >= totalPages}
            onClick={() => setPage(page + 1)}
          >
            Sau →
          </button>
        </div>
      )}
    </div>
  )
}

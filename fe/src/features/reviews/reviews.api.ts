import { apiRequest } from '../../lib/api'

export interface Review {
  id: string
  rating: number
  comment: string | null
  createdAt: string
  user: { name: string }
}

export interface ReviewList {
  items: Review[]
  total: number
  page: number
  limit: number
}

export interface CreateReviewInput {
  bookingId: string
  rating: number
  comment?: string
}

export function getFieldReviews(fieldId: string, page = 1, limit = 5) {
  return apiRequest<ReviewList>(
    `/fields/${encodeURIComponent(fieldId)}/reviews?page=${page}&limit=${limit}`,
  )
}

export function createReview(input: CreateReviewInput) {
  return apiRequest<Review>('/reviews', {
    method: 'POST',
    authenticated: true,
    body: JSON.stringify(input),
  })
}

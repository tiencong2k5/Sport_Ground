import { apiRequest } from '../../lib/api'
import type { PriceRuleForm } from '../../../../shared/price-rules'
import { saveSession, type AuthResponse } from '../auth/auth.api'

// ---------- Kiểu dữ liệu ----------

export type OwnerStatus = 'PENDING' | 'APPROVED' | 'REJECTED'
export type OwnerBookingStatus = 'PENDING' | 'CONFIRMED' | 'COMPLETED' | 'REJECTED' | 'CANCELLED'
export type SlotStatus = 'available' | 'pending' | 'booked' | 'blocked' | 'held' | 'past'

export interface OwnerProfile {
  businessName: string
  phone: string
  address: string
  status: OwnerStatus
  rejectReason: string | null
  reviewedAt: string | null
  createdAt: string
}

export interface OwnerSession extends AuthResponse {
  ownerProfile: OwnerProfile
}

export interface OperatingHour {
  dayOfWeek: number
  openMinute: number
  closeMinute: number
  isClosed: boolean
  slotDuration?: number
}

export interface Venue {
  id: string
  name: string
  address: string
  district: string
  city: string
  phone: string | null
  description: string | null
  latitude?: number | null
  longitude?: number | null
  imageUrls: string[]
  slotMinutes: number
  isActive: boolean
  hours: OperatingHour[]
  _count?: { fields: number }
}

export interface PriceRule {
  id?: string
  name: string
  dayOfWeek: number | null
  startTime: string
  endTime: string
  pricePerHour: number
  effectiveFrom?: string | null
  effectiveTo?: string | null
  priority?: number
  status?: string
}

export interface OwnerField {
  id: string
  name: string
  sportType: string
  description: string | null
  pricePerHour: number
  isActive: boolean
  venueId: string
  slotDuration: number
  imageUrls: string[]
  priceRules?: PriceRule[]
}

export interface VenueDetail extends Venue {
  fields: OwnerField[]
}

export interface FieldDetail extends OwnerField {
  venue: Venue
  priceRules: PriceRule[]
}

export interface FieldBlock {
  id: string
  fieldId: string
  startAt: string
  endAt: string
  reason: string | null
}

export interface OwnerBooking {
  id: string
  startAt: string
  endAt: string
  status: OwnerBookingStatus
  totalPrice: number
  rejectReason: string | null
  cancellationReason?: string | null
  createdAt: string
  user: { id: string; name: string; email: string; phone: string | null }
  field: {
    id: string
    name: string
    sportType: string
    venue: { id: string; name: string } | null
  }
}

export interface Paginated<T> {
  items: T[]
  total: number
  page: number
  pageSize: number
}

export interface Slot {
  startAt: string
  endAt: string
  startMinute: number
  endMinute: number
  label: string
  status: SlotStatus
  price: number | null
  bookingId?: string
  blockId?: string
  blockReason?: string | null
}

export interface DaySchedule {
  date: string
  dayOfWeek: number
  isClosed: boolean
  openMinute: number | null
  closeMinute: number | null
  slots: Slot[]
}

export interface VenueSchedule {
  venue: { id: string; name: string; slotMinutes: number }
  date: string
  fields: { field: { id: string; name: string; sportType: string; isActive: boolean }; day: DaySchedule }[]
}

export interface FieldSchedule {
  field: { id: string; name: string; sportType: string }
  venue: { id: string; name: string; slotMinutes: number }
  days: DaySchedule[]
  bookings: (Omit<OwnerBooking, 'field'> & { fieldId: string })[]
}

export interface RevenueReport {
  groupBy: 'day' | 'month'
  from: string
  to: string
  totalRevenue: number
  totalBookings: number
  series: { period: string; revenue: number; bookings: number }[]
  byField: {
    fieldId: string
    fieldName: string
    venueId: string
    venueName: string
    revenue: number
    bookings: number
  }[]
}

export interface OwnerOverview {
  today: { revenue: number; bookings: number }
  month: { revenue: number; bookings: number }
  pendingBookings: number
  activeVenues: number
  activeFields: number
  maintenanceFields: number
}

export interface PriceQuote {
  totalPrice: number
  segments: {
    date: string
    dayOfWeek: number
    startMinute: number
    endMinute: number
    pricePerHour: number
    name: string
    amount: number
  }[]
}

// ---------- Input ----------

export interface RegisterOwnerInput {
  email: string
  name: string
  password: string
  businessName: string
  phone: string
  address: string
}

export type OwnerBusinessInput = Pick<RegisterOwnerInput, 'businessName' | 'phone' | 'address'>

export interface VenueInput {
  name: string
  address: string
  district: string
  city: string
  phone?: string
  description?: string
  latitude?: number
  longitude?: number
  isActive?: boolean
}

export interface FieldInput {
  name: string
  sportType: string
  description?: string
  pricePerHour: number
  slotDuration?: number
  isActive?: boolean
}

export interface BlockInput {
  startAt: string
  endAt: string
  reason?: string
  rejectConflicting?: boolean
}

export interface BookingQuery {
  status?: OwnerBookingStatus
  venueId?: string
  fieldId?: string
  from?: string
  to?: string
  page?: number
  pageSize?: number
}

export interface RevenueQuery {
  groupBy?: 'day' | 'month'
  from?: string
  to?: string
  venueId?: string
  fieldId?: string
}

// ---------- Gọi API ----------

const auth = { authenticated: true } as const
const json = (method: string, body: unknown) => ({
  ...auth,
  method,
  body: JSON.stringify(body),
})

function toQuery(params: object) {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') search.set(key, String(value))
  }
  const text = search.toString()
  return text ? `?${text}` : ''
}

const id = encodeURIComponent

export async function registerOwner(input: RegisterOwnerInput) {
  const session = await apiRequest<OwnerSession>('/owner/register', {
    method: 'POST',
    body: JSON.stringify(input),
  })
  saveSession(session)
  return session
}

export const getOwnerProfile = () => apiRequest<OwnerProfile>('/owner/profile', auth)
export const updateOwnerProfile = (input: OwnerBusinessInput) =>
  apiRequest<OwnerProfile>('/owner/profile', json('PUT', input))

export const getOverview = () => apiRequest<OwnerOverview>('/owner/overview', auth)

export const getVenues = () => apiRequest<Venue[]>('/owner/venues', auth)
export const getVenue = (venueId: string) => apiRequest<VenueDetail>(`/owner/venues/${id(venueId)}`, auth)
export const createVenue = async (input: VenueInput, image: File): Promise<{ id: string }> => {
  const body = new FormData()
  for (const [key, value] of Object.entries(input)) {
    if (value !== undefined && value !== null) body.append(key, String(value))
  }
  body.append('image', await optimizeUploadImage(image))
  return apiRequest<{ id: string }>('/owner/venues', { ...auth, method: 'POST', body })
}
export const updateVenue = (venueId: string, input: Partial<VenueInput>) =>
  apiRequest<Venue>(`/owner/venues/${id(venueId)}`, json('PATCH', input))
export const deleteVenue = (venueId: string) =>
  apiRequest<{ deleted: boolean; deactivated: boolean }>(`/owner/venues/${id(venueId)}`, {
    ...auth,
    method: 'DELETE',
  })
export const setVenueHours = (
  venueId: string,
  days: Pick<OperatingHour, 'dayOfWeek' | 'openMinute' | 'closeMinute' | 'isClosed'>[],
) =>
  apiRequest<OperatingHour[]>(
    `/owner/venues/${id(venueId)}/hours`,
    json('PUT', {
      days: days.map(({ dayOfWeek, openMinute, closeMinute, isClosed }) => ({
        dayOfWeek,
        openMinute,
        closeMinute,
        isClosed,
      })),
    }),
  )

export const createField = async (venueId: string, input: FieldInput, image: File): Promise<{ id: string }> => {
  const body = new FormData()
  body.append('name', input.name)
  body.append('sportType', input.sportType)
  body.append('pricePerHour', String(input.pricePerHour))
  body.append('slotDuration', String(input.slotDuration ?? 60))
  if (input.description) body.append('description', input.description)
  body.append('image', await optimizeUploadImage(image))
  return apiRequest<{ id: string }>(`/owner/venues/${id(venueId)}/fields`, {
    ...auth,
    method: 'POST',
    body,
  })
}

/** Shrink large photos in the browser before sending them through the API to Cloudinary. */
async function optimizeUploadImage(image: File): Promise<File> {
  if (image.size < 1024 * 1024 || typeof createImageBitmap === 'undefined') return image
  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(image)
  } catch {
    return image
  }

  try {
    const maxDimension = 1920
    const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(bitmap.width * scale))
    canvas.height = Math.max(1, Math.round(bitmap.height * scale))
    const context = canvas.getContext('2d')
    if (!context) return image
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', 0.82))
    if (!blob || blob.size >= image.size || !['image/webp', 'image/jpeg', 'image/png'].includes(blob.type)) return image
    const extension = blob.type === 'image/webp' ? 'webp' : blob.type === 'image/png' ? 'png' : 'jpg'
    const baseName = image.name.replace(/\.[^.]+$/, '') || 'sports-facility'
    return new File([blob], `${baseName}.${extension}`, { type: blob.type, lastModified: image.lastModified })
  } finally {
    bitmap.close()
  }
}
export const getField = (fieldId: string) => apiRequest<FieldDetail>(`/owner/fields/${id(fieldId)}`, auth)
export const updateField = (fieldId: string, input: Partial<FieldInput>) =>
  apiRequest<OwnerField>(`/owner/fields/${id(fieldId)}`, json('PATCH', input))
export const deleteField = (fieldId: string) =>
  apiRequest<{ deleted: boolean; deactivated: boolean }>(`/owner/fields/${id(fieldId)}`, {
    ...auth,
    method: 'DELETE',
  })

export const setPriceRules = (fieldId: string, rules: PriceRuleForm[]) =>
  apiRequest<PriceRule[]>(`/owner/fields/${id(fieldId)}/price-rules`, json('PUT', { rules }))
export const getPriceQuote = (fieldId: string, startAt: string, endAt: string) =>
  apiRequest<PriceQuote>(`/owner/fields/${id(fieldId)}/price-quote${toQuery({ startAt, endAt })}`, auth)

export const getBlocks = (fieldId: string) => apiRequest<FieldBlock[]>(`/owner/fields/${id(fieldId)}/blocks`, auth)
export const createBlock = (fieldId: string, input: BlockInput) =>
  apiRequest<{ block: FieldBlock; rejectedBookingIds: string[] }>(
    `/owner/fields/${id(fieldId)}/blocks`,
    json('POST', input),
  )
export const deleteBlock = (blockId: string) =>
  apiRequest<{ deleted: boolean }>(`/owner/blocks/${id(blockId)}`, { ...auth, method: 'DELETE' })

export const getOwnerBookings = (query: BookingQuery) =>
  apiRequest<Paginated<OwnerBooking>>(`/owner/bookings${toQuery(query)}`, auth)
export const confirmBooking = (bookingId: string) =>
  apiRequest<OwnerBooking>(`/owner/bookings/${id(bookingId)}/confirm`, { ...auth, method: 'PATCH' })
export const rejectBooking = (bookingId: string, reason: string) =>
  apiRequest<OwnerBooking>(`/owner/bookings/${id(bookingId)}/reject`, json('PATCH', { reason }))
export const completeBooking = (bookingId: string) =>
  apiRequest<OwnerBooking>(`/owner/bookings/${id(bookingId)}/complete`, { ...auth, method: 'PATCH' })

export const getVenueSchedule = (venueId: string, date: string) =>
  apiRequest<VenueSchedule>(`/owner/venues/${id(venueId)}/schedule${toQuery({ date })}`, auth)
export const getFieldSchedule = (fieldId: string, from: string, to: string) =>
  apiRequest<FieldSchedule>(`/owner/fields/${id(fieldId)}/schedule${toQuery({ from, to })}`, auth)

export const getRevenue = (query: RevenueQuery) =>
  apiRequest<RevenueReport>(`/owner/revenue${toQuery(query)}`, auth)

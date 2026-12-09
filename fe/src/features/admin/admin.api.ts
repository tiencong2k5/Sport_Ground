import { apiRequest } from '../../lib/api'
import type { ComplaintRecord } from '../complaints/ComplaintCenter'

export type AdminComplaint = ComplaintRecord

export interface AdminComplaintFilters {
  status?: string
  category?: string
  assignedAdminId?: string
  search?: string
  from?: string
  to?: string
}

export interface AdminAdministrator {
  id: string
  name: string
  email: string
}

export interface AdminUser {
  id: string
  email: string
  name: string
  phone: string | null
  status: string
  lockedAt: string | null
  lockedReason: string | null
  createdAt: string
  roles: { role: { name: string } }[]
}

export interface AdminUserDetails extends AdminUser {
  lockedById: string | null
  statusHistory: {
    id: string
    oldStatus: string
    newStatus: string
    reason: string | null
    changedAt: string
    changedByUser: { id: string; name: string; email: string }
  }[]
  ownerImpact: {
    suspendedFields: number
    upcomingConfirmedCount: number
    upcomingConfirmedBookings: {
      id: string
      bookingCode: string
      startAt: string
      endAt: string
      totalPrice: number
      customer: { id: string; name: string; email: string; phone: string | null }
      field: { name: string; complex: { name: string } }
    }[]
  } | null
  ownerApplications: {
    id: string
    businessName: string
    representativeName: string
    businessAddress: string
    businessPhone: string
    description: string | null
    documentUrl: string | null
    status: string
    reviewReason: string | null
    submittedAt: string
    reviewedAt: string | null
  }[]
  bookings: {
    id: string
    bookingCode: string
    status: string
    startAt: string
    totalPrice: number
    field: { name: string; complex: { name: string } }
  }[]
  reviews: {
    id: string
    rating: number
    comment: string | null
    createdAt: string
    complex: { name: string }
  }[]
  complaints: {
    id: string
    title: string
    status: string
    createdAt: string
  }[]
  activityCounts: { bookings: number; reviews: number; complaints: number }
}

export interface AdminOwner extends AdminUser {
  ownerApplications: {
    id: string
    businessName: string
    status: string
    reviewReason: string | null
    submittedAt: string
  }[]
  _count: { courtComplexes: number }
}

export interface AdminDashboard {
  totals: {
    totalUsers: number
    totalOwners: number
    totalComplexes: number
    totalFields: number
    totalBookings: number
    totalRevenue: number
    totalComplaints: number
    pendingOwnerApplications: number
  }
  recentUsers: {
    id: string
    name: string
    email: string
    status: string
    createdAt: string
    roles: { role: { name: string } }[]
  }[]
  recentComplaints: {
    id: string
    title: string
    status: string
    createdAt: string
    user: { name: string }
    booking: { bookingCode: string } | null
  }[]
}

export interface OwnerApplication {
  id: string
  businessName: string
  representativeName: string
  businessAddress: string
  businessPhone: string
  description: string | null
  status: string
  reviewReason: string | null
  submittedAt: string
  reviewedAt: string | null
  user: { id: string; email: string; name: string; phone: string | null }
}

export const getAdminDashboard = () =>
  apiRequest<AdminDashboard>('/admin/dashboard', { authenticated: true })

export const getAdminOwners = () =>
  apiRequest<AdminOwner[]>('/admin/owners', { authenticated: true })

export const getAdminUsers = (search = '') => {
  const query = new URLSearchParams()
  if (search.trim()) query.set('search', search.trim())
  const queryString = query.toString()
  const suffix = queryString ? `?${queryString}` : ''
  return apiRequest<AdminUser[]>(`/admin/users${suffix}`, { authenticated: true })
}

export const getAdminUser = (userId: string) =>
  apiRequest<AdminUserDetails>(`/admin/users/${userId}`, { authenticated: true })

export const getOwnerApplications = () =>
  apiRequest<OwnerApplication[]>('/admin/owner-applications', {
    authenticated: true,
  })

export const getAdminComplaints = (filters: AdminComplaintFilters = {}) => {
  const query = new URLSearchParams()
  Object.entries(filters).forEach(([key, value]) => {
    if (value) query.set(key, value)
  })
  const suffix = query.size ? `?${query.toString()}` : ''
  return apiRequest<AdminComplaint[]>(`/admin/complaints${suffix}`, {
    authenticated: true,
  })
}

export const getAdminComplaint = (complaintId: string) =>
  apiRequest<AdminComplaint>(`/admin/complaints/${complaintId}`, {
    authenticated: true,
  })

export const getAdminAdministrators = () =>
  apiRequest<AdminAdministrator[]>('/admin/complaints/administrators', {
    authenticated: true,
  })

export const setUserStatus = (
  userId: string,
  status: 'ACTIVE' | 'LOCKED',
  reason?: string,
) =>
  apiRequest<Pick<AdminUser, 'id' | 'email' | 'name' | 'status' | 'lockedAt' | 'lockedReason'> & {
    suspendedFieldCount: number
    upcomingConfirmedCount: number
  }>(
    `/admin/users/${userId}/status`,
    {
      method: 'PATCH',
      authenticated: true,
      body: JSON.stringify({ status, reason }),
    },
  )

export const restoreOwnerFields = (ownerId: string) =>
  apiRequest<{ ownerId: string; restoredFieldCount: number }>(
    `/admin/owners/${ownerId}/fields/restore`,
    { method: 'PATCH', authenticated: true },
  )

export const reviewOwnerApplication = (
  applicationId: string,
  status: 'APPROVED' | 'REJECTED',
  reason?: string,
) =>
  apiRequest<{ id: string; status: string; reviewReason: string | null; reviewedAt: string | null }>(`/admin/owner-applications/${applicationId}`, {
    method: 'PATCH',
    authenticated: true,
    body: JSON.stringify({ status, reason }),
  })

export const updateAdminComplaint = (
  complaintId: string,
  input: {
    status?: 'OPEN' | 'IN_PROGRESS' | 'WAITING_RESPONSE' | 'RESOLVED' | 'CLOSED' | 'REJECTED'
    resolution?: string
    assignedAdminId?: string | null
    note?: string
  },
) =>
  apiRequest(`/admin/complaints/${complaintId}`, {
    method: 'PATCH',
    authenticated: true,
    body: JSON.stringify(input),
  })

export const sendAdminComplaintMessage = (
  complaintId: string,
  content: string,
  recipientLabel?: 'CUSTOMER' | 'OWNER',
  attachmentUrl?: string,
) =>
  apiRequest(`/admin/complaints/${complaintId}/messages`, {
    method: 'POST',
    authenticated: true,
    body: JSON.stringify({
      content,
      recipientLabel,
      attachmentUrl: attachmentUrl || undefined,
    }),
  })

export interface AdminAnalytics {
  days: number
  daily: { day: string; bookings: number; revenue: number }[]
  byStatus: { status: string; count: number }[]
  bySport: { sport: string; bookings: number; revenue: number }[]
  topVenues: { venue: string; bookings: number; revenue: number }[]
  complaintsByStatus: { status: string; count: number }[]
  signups: { day: string; count: number }[]
}

export const getAdminAnalytics = (days: number) =>
  apiRequest<AdminAnalytics>(`/admin/analytics?days=${days}`, { authenticated: true })

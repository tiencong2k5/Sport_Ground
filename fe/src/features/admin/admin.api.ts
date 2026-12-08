import { apiRequest } from '../../lib/api'

export interface AdminUser {
  id: string
  email: string
  name: string
  phone: string | null
  status: string
  createdAt: string
  roles: { role: { name: string } }[]
}

export interface AdminUserDetails extends AdminUser {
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
    booking: { bookingCode: string }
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

export interface AdminComplaint {
  id: string
  title: string
  description: string
  evidenceUrl: string | null
  status: string
  resolution: string | null
  createdAt: string
  user: { id: string; name: string; email: string }
  booking: { id: string; bookingCode: string }
  assignedAdmin: { id: string; name: string; email: string } | null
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

export const getAdminComplaints = () =>
  apiRequest<AdminComplaint[]>('/admin/complaints', { authenticated: true })

export const setUserStatus = (userId: string, status: 'ACTIVE' | 'LOCKED') =>
  apiRequest<Pick<AdminUser, 'id' | 'email' | 'name' | 'status'>>(
    `/admin/users/${userId}/status`,
    {
      method: 'PATCH',
      authenticated: true,
      body: JSON.stringify({ status }),
    },
  )

export const reviewOwnerApplication = (
  applicationId: string,
  status: 'APPROVED' | 'REJECTED',
  reason?: string,
) =>
  apiRequest(`/admin/owner-applications/${applicationId}`, {
    method: 'PATCH',
    authenticated: true,
    body: JSON.stringify({ status, reason }),
  })

export const updateAdminComplaint = (
  complaintId: string,
  status: 'OPEN' | 'IN_PROGRESS' | 'RESOLVED' | 'REJECTED',
  resolution?: string,
) =>
  apiRequest(`/admin/complaints/${complaintId}`, {
    method: 'PATCH',
    authenticated: true,
    body: JSON.stringify({ status, resolution }),
  })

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
}

export const getAdminUsers = () =>
  apiRequest<AdminUser[]>('/admin/users', { authenticated: true })

export const getOwnerApplications = () =>
  apiRequest<OwnerApplication[]>('/admin/owner-applications', {
    authenticated: true,
  })

export const getAdminComplaints = () =>
  apiRequest<AdminComplaint[]>('/admin/complaints', { authenticated: true })

export const setUserStatus = (userId: string, status: 'ACTIVE' | 'BLOCKED') =>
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

import { apiRequest } from '../../lib/api'

export interface AuthUser {
  id: string
  email: string
  name: string
  roles: string[]
}

export interface CurrentUser {
  userId: string
  email: string
  roles: string[]
}

export interface AuthResponse {
  accessToken: string
  refreshToken: string
  tokenType: 'Bearer'
  user: AuthUser
}

export interface RegisterInput {
  email: string
  name: string
  phone: string
  password: string
}

export interface LoginInput {
  email: string
  password: string
}

export async function register(input: RegisterInput) {
  const session = await apiRequest<AuthResponse>('/auth/register', {
    method: 'POST',
    body: JSON.stringify(input),
  })
  saveSession(session)
  return session
}

export async function login(input: LoginInput) {
  const session = await apiRequest<AuthResponse>('/auth/login', {
    method: 'POST',
    body: JSON.stringify(input),
  })
  saveSession(session)
  return session
}

export function getCurrentUser() {
  return apiRequest<CurrentUser>('/auth/me', {
    authenticated: true,
  })
}

export function saveSession(session: AuthResponse) {
  sessionStorage.setItem('accessToken', session.accessToken)
  sessionStorage.setItem('refreshToken', session.refreshToken)
}

export function logout() {
  sessionStorage.removeItem('accessToken')
  sessionStorage.removeItem('refreshToken')
}

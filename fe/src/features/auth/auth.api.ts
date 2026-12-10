import { useSyncExternalStore } from 'react'
import { apiRequest } from '../../lib/api'
import { useAppStore } from '../../lib/app-store'

export interface AuthUser {
  id: string
  email: string
  name: string
  phone: string | null
  roles: string[]
  status?: string
  lockedAt?: string | null
  lockedReason?: string | null
}

export interface CurrentUser {
  userId: string
  email: string
  name: string
  phone: string | null
  roles: string[]
  status: string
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

export function getRoleHome(roles: readonly string[]) {
  if (roles.includes('ADMIN')) return '/admin'
  if (roles.includes('OWNER')) return '/owner'
  if (roles.includes('CUSTOMER')) return '/customer'
  return '/login'
}

export function saveSession(session: AuthResponse) {
  sessionStorage.setItem('accessToken', session.accessToken)
  sessionStorage.setItem('refreshToken', session.refreshToken)
  sessionStorage.setItem('authUser', JSON.stringify(session.user))
  window.dispatchEvent(new Event('auth-session-change'))
  useAppStore.getState().sessionChanged()
}

export function logout() {
  sessionStorage.removeItem('accessToken')
  sessionStorage.removeItem('refreshToken')
  sessionStorage.removeItem('authUser')
  window.dispatchEvent(new Event('auth-session-change'))
  useAppStore.getState().sessionChanged()
}

let cachedUserJson: string | null = null
let cachedUser: AuthUser | null = null

function readCurrentUser() {
  if (typeof window === 'undefined') return null
  const raw = sessionStorage.getItem('accessToken')
    ? sessionStorage.getItem('authUser')
    : null
  if (raw !== cachedUserJson) {
    cachedUserJson = raw
    try {
      cachedUser = raw ? (JSON.parse(raw) as AuthUser) : null
    } catch {
      cachedUser = null
    }
  }
  return cachedUser
}

function subscribeToSession(onChange: () => void) {
  window.addEventListener('auth-session-change', onChange)
  return () => window.removeEventListener('auth-session-change', onChange)
}

export function useCurrentUser() {
  return useSyncExternalStore(subscribeToSession, readCurrentUser, () => null)
}

export function getStoredAuthUser() {
  return readCurrentUser()
}

export function useAppAuthVersion() {
  return useAppStore((state) => state.authVersion)
}

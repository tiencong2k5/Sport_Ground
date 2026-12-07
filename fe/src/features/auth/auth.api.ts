import { useSyncExternalStore } from 'react'
import { apiRequest } from '../../lib/api'

export interface AuthUser {
  id: string
  email: string
  name: string
  role: 'USER' | 'OWNER' | 'ADMIN'
}

export interface AuthResponse {
  accessToken: string
  tokenType: 'Bearer'
  user: AuthUser
}

export interface RegisterInput {
  email: string
  name: string
  password: string
}

export interface LoginInput {
  email: string
  password: string
}

const TOKEN_KEY = 'accessToken'
const USER_KEY = 'authUser'
const SESSION_EVENT = 'auth-session-change'

function saveSession(session: AuthResponse) {
  sessionStorage.setItem(TOKEN_KEY, session.accessToken)
  sessionStorage.setItem(USER_KEY, JSON.stringify(session.user))
  window.dispatchEvent(new Event(SESSION_EVENT))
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

export function logout() {
  sessionStorage.removeItem(TOKEN_KEY)
  sessionStorage.removeItem(USER_KEY)
  window.dispatchEvent(new Event(SESSION_EVENT))
}

// Cache theo chuỗi JSON để useSyncExternalStore nhận cùng một object giữa các lần render
let cachedRaw: string | null = null
let cachedUser: AuthUser | null = null

function readUser(): AuthUser | null {
  const raw = sessionStorage.getItem(TOKEN_KEY) ? sessionStorage.getItem(USER_KEY) : null
  if (raw !== cachedRaw) {
    cachedRaw = raw
    try {
      cachedUser = raw ? (JSON.parse(raw) as AuthUser) : null
    } catch {
      cachedUser = null
    }
  }
  return cachedUser
}

function subscribe(onChange: () => void) {
  window.addEventListener(SESSION_EVENT, onChange)
  return () => window.removeEventListener(SESSION_EVENT, onChange)
}

/** Người dùng đang đăng nhập (lưu trong sessionStorage) */
export function useCurrentUser() {
  return useSyncExternalStore(subscribe, readUser, () => null)
}

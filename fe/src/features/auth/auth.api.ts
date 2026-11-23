import { apiRequest } from '../../lib/api'

export interface AuthUser {
  id: string
  email: string
  name: string
  role: 'USER' | 'ADMIN'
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

export async function register(input: RegisterInput) {
  const session = await apiRequest<AuthResponse>('/auth/register', {
    method: 'POST',
    body: JSON.stringify(input),
  })
  sessionStorage.setItem('accessToken', session.accessToken)
  return session
}

export async function login(input: LoginInput) {
  const session = await apiRequest<AuthResponse>('/auth/login', {
    method: 'POST',
    body: JSON.stringify(input),
  })
  sessionStorage.setItem('accessToken', session.accessToken)
  return session
}

export function logout() {
  sessionStorage.removeItem('accessToken')
}

const API_BASE_URL = import.meta.env.VITE_API_URL ?? '/api/v1'
let refreshRequest: Promise<string | null> | null = null

export class ApiError extends Error {
  public readonly status: number

  constructor(
    message: string,
    status: number,
  ) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

type ApiOptions = Omit<RequestInit, 'headers'> & {
  headers?: HeadersInit
  authenticated?: boolean
}

export async function apiRequest<T>(
  path: string,
  { authenticated = false, headers, ...options }: ApiOptions = {},
): Promise<T> {
  const send = (token?: string) => {
    const requestHeaders = new Headers(headers)
    if (options.body && !requestHeaders.has('Content-Type')) {
      requestHeaders.set('Content-Type', 'application/json')
    }
    if (authenticated && token) {
      requestHeaders.set('Authorization', `Bearer ${token}`)
    }
    return fetch(`${API_BASE_URL}${path}`, { ...options, headers: requestHeaders })
  }

  let response = await send(
    authenticated ? sessionStorage.getItem('accessToken') ?? undefined : undefined,
  )
  if (
    response.status === 401 &&
    authenticated &&
    path !== '/auth/refresh' &&
    sessionStorage.getItem('refreshToken')
  ) {
    const token = await renewAccessToken()
    if (token) response = await send(token)
  }

  if (!response.ok) {
    const payload: unknown = await response.json().catch(() => null)
    const raw =
      typeof payload === 'object' && payload !== null && 'message' in payload
        ? payload.message
        : null
    // ValidationPipe của NestJS trả message dạng mảng
    const message =
      typeof raw === 'string'
        ? raw
        : Array.isArray(raw) && raw.length > 0
          ? raw.join('; ')
          : `API request failed (${response.status})`
    throw new ApiError(message, response.status)
  }

  if (response.status === 204) return undefined as T
  return response.json() as Promise<T>
}

async function renewAccessToken(): Promise<string | null> {
  if (!refreshRequest) {
    refreshRequest = (async () => {
      const refreshToken = sessionStorage.getItem('refreshToken')
      if (!refreshToken) return null

      const response = await fetch(`${API_BASE_URL}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      })
      if (!response.ok) {
        sessionStorage.removeItem('accessToken')
        sessionStorage.removeItem('refreshToken')
        return null
      }

      const session = (await response.json()) as {
        accessToken: string
        refreshToken: string
      }
      sessionStorage.setItem('accessToken', session.accessToken)
      sessionStorage.setItem('refreshToken', session.refreshToken)
      return session.accessToken
    })().finally(() => {
      refreshRequest = null
    })
  }
  return refreshRequest
}

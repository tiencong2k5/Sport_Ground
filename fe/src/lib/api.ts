// Production uses Vercel's same-origin proxy. This avoids browser CORS failures
// even if VITE_API_URL is still set to the Railway origin in Vercel settings.
const API_BASE_URL = import.meta.env.PROD
  ? '/api/v1'
  : import.meta.env.VITE_API_URL ?? '/api/v1'
let refreshRequest: Promise<string | null> | null = null
const inFlightGets = new Map<string, Promise<unknown>>()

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

function unwrapApiEnvelope(payload: unknown): unknown {
  if (
    typeof payload === 'object' && payload !== null &&
    'data' in payload && 'timestamp' in payload &&
    typeof payload.timestamp === 'string'
  ) {
    return payload.data
  }
  return payload
}

export function apiRequest<T>(
  path: string,
  requestOptions: ApiOptions = {},
): Promise<T> {
  const method = (requestOptions.method ?? 'GET').toUpperCase()
  if (method !== 'GET') return performApiRequest<T>(path, requestOptions)

  const token = requestOptions.authenticated
    ? sessionStorage.getItem('accessToken') ?? ''
    : ''
  const requestKey = `${token}:${path}`
  const pending = inFlightGets.get(requestKey)
  if (pending) return pending as Promise<T>

  const request = performApiRequest<T>(path, requestOptions)
  inFlightGets.set(requestKey, request)
  request.then(
    () => inFlightGets.delete(requestKey),
    () => inFlightGets.delete(requestKey),
  )
  return request
}

async function performApiRequest<T>(
  path: string,
  { authenticated = false, headers, ...options }: ApiOptions,
): Promise<T> {
  const send = (token?: string) => {
    const requestHeaders = new Headers(headers)
    if (options.body && !(options.body instanceof FormData) && !requestHeaders.has('Content-Type')) {
      requestHeaders.set('Content-Type', 'application/json')
    }
    if (authenticated && token) {
      requestHeaders.set('Authorization', `Bearer ${token}`)
    }
    return fetch(`${API_BASE_URL}${path}`, { ...options, headers: requestHeaders })
  }

  let response: Response
  try {
    response = await send(
      authenticated ? sessionStorage.getItem('accessToken') ?? undefined : undefined,
    )
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error
    throw new ApiError(
      `Không kết nối được API (${API_BASE_URL}). Kiểm tra Vercel rewrite và trạng thái Railway.`,
      0,
    )
  }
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
    const apiMessage =
      typeof payload === 'object' && payload !== null && 'message' in payload
        ? payload.message
        : undefined
    const message =
      typeof apiMessage === 'string'
        ? apiMessage
        : Array.isArray(apiMessage) && apiMessage.every((item) => typeof item === 'string')
          ? apiMessage.join('. ')
          : `API request failed (${response.status})`
    throw new ApiError(message, response.status)
  }

  if (response.status === 204) return undefined as T
  const payload: unknown = await response.json()
  return unwrapApiEnvelope(payload) as T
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

      const payload: unknown = await response.json()
      const session = unwrapApiEnvelope(payload) as {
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

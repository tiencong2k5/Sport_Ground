const API_BASE_URL = import.meta.env.VITE_API_URL ?? '/api/v1'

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
  const requestHeaders = new Headers(headers)
  if (options.body && !requestHeaders.has('Content-Type')) {
    requestHeaders.set('Content-Type', 'application/json')
  }

  if (authenticated) {
    const token = sessionStorage.getItem('accessToken')
    if (token) requestHeaders.set('Authorization', `Bearer ${token}`)
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers: requestHeaders,
  })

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

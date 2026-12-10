import { afterEach, describe, expect, it, vi } from 'vitest'
import { apiRequest } from './api'

const authSession = {
  accessToken: 'test-access-token',
  refreshToken: 'test-refresh-token',
  tokenType: 'Bearer' as const,
  user: { id: 'user-1', roles: ['CUSTOMER'] },
}

afterEach(() => vi.unstubAllGlobals())

describe('api response compatibility', () => {
  it('unwraps timestamped data envelope responses', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ data: authSession, timestamp: '2026-12-10T00:00:00.000Z' }),
    }))

    const result = await apiRequest<typeof authSession>('/auth/login', { method: 'POST' })
    expect(result.user.roles).toEqual(['CUSTOMER'])
    expect(result.accessToken).toBe('test-access-token')
  })

  it('keeps direct API responses unchanged', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => authSession,
    }))

    const result = await apiRequest<typeof authSession>('/auth/login', { method: 'POST' })
    expect(result).toEqual(authSession)
  })
})

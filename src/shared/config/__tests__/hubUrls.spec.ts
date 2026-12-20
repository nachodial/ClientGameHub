import { afterEach, describe, expect, it, vi } from 'vitest'

describe('URLs de SignalR', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.resetModules()
  })

  it.each([undefined, '', '   '])('usa las rutas de la API con valor %j', async (value) => {
    vi.stubEnv('VITE_API_BASE_URL', 'http://localhost:5045/api')
    vi.stubEnv('VITE_MATCH_HUB_URL', value)
    vi.stubEnv('VITE_REALTIME_HUB_URL', value)

    const { appConfig } = await import('../index')
    expect(appConfig.realtime).toEqual({
      matchHubUrl: 'http://localhost:5045/hubs/game',
      realtimeHubUrl: 'http://localhost:5045/hubs/realtime',
    })
  })

  it('respeta rutas personalizadas y URLs absolutas', async () => {
    vi.stubEnv('VITE_API_BASE_URL', 'https://api.example.org/api')
    vi.stubEnv('VITE_MATCH_HUB_URL', '/partida')
    vi.stubEnv('VITE_REALTIME_HUB_URL', 'https://rt.example.org/presencia')

    const { appConfig } = await import('../index')
    expect(appConfig.realtime).toEqual({
      matchHubUrl: 'https://api.example.org/partida',
      realtimeHubUrl: 'https://rt.example.org/presencia',
    })
  })
})

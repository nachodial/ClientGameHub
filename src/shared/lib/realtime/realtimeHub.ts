import { appConfig } from '@/shared/config'
import { hubAccessToken } from './accessToken'
import { RealtimeHubClient } from './realtimeHubClient'

export function createRealtimeHubClient() {
  return new RealtimeHubClient({
    hubUrl: appConfig.realtime.realtimeHubUrl,
    // Se lee el token actual en cada conexión o reconexión.
    accessTokenFactory: hubAccessToken,
  })
}

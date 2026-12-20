import { appConfig } from '@/shared/config'
import { hubAccessToken } from './accessToken'
import { MatchHubClient } from './matchHubClient'
import type { JsonValue } from './signalRConnection'

/** Crea una conexión de partida autenticada con el token vigente de la sesión. */
export function createMatchHubClient<TState extends JsonValue = JsonValue>(matchId: number) {
  return new MatchHubClient<TState>({
    hubUrl: appConfig.realtime.matchHubUrl,
    matchId,
    accessTokenFactory: hubAccessToken,
  })
}

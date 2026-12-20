import { appConfig } from '@/shared/config'
import { refreshSession } from '../http'
import { decodeJwt } from '../jwt'
import { accessToken } from '../tokenStorage'

/** SignalR también necesita renovar el JWT al reconectar después de una sesión larga. */
export async function hubAccessToken() {
  const token = accessToken.value
  const claims = decodeJwt(token)
  if (!token || !claims) return ''
  if (claims.exp * 1000 > Date.now() + appConfig.auth.tokenRefreshMargin) return token
  const refreshed = await refreshSession()
  return decodeJwt(refreshed)?.sub === claims.sub ? refreshed : ''
}

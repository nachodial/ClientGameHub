import { isAxiosError } from 'axios'
import type { normalizeApiError } from '@/shared/lib/apiError'

export const startFailureMessage =
  'La partida no pudo empezar. El anfitrión puede volver a intentarlo.'

const messages: Record<string, string> = {
  InvalidPassword: 'Contraseña incorrecta.',
  AccessDenied: 'No tenés permiso para realizar esta acción.',
  MatchNotFound: 'La partida no existe o la invitación ya venció.',
  UserNotFound: 'No se encontró el usuario de esta sesión.',
  InvalidSettings: 'Revisá las opciones de la partida.',
  GameUnavailable: 'El juego no está disponible en este momento.',
  InvalidState: 'La partida cambió. Actualizá la página.',
  NotEnoughPlayers: 'Todavía faltan jugadores para iniciar.',
  SeatUnavailable: 'No hay lugar disponible en la sala.',
}

export function matchError(error: Parameters<typeof normalizeApiError>[0]) {
  if (isAxiosError<{ code?: string; errors?: Record<string, string[]> }>(error)) {
    if (!error.response) return 'Revisá tu conexión y volvé a intentarlo.'
    const data = error.response.data
    const message = data?.code && messages[data.code]
    if (message && typeof message === 'string') return message
    if (data?.errors) return 'Revisá los datos que ingresaste y volvé a intentarlo.'
  }
  return 'Algo salió mal. Volvé a intentarlo.'
}

import { ref, watch } from 'vue'
import { realtimeClient } from '@/shared/composables/useRealtimeConnection'

type LobbyEvent = { matchId: number; code?: string; userId?: number }

export function useMatchLobby(
  matchId: () => number | null,
  isEnabled: () => boolean,
  onChanged: () => void,
  onNotice?: (event: string, data: LobbyEvent) => void,
) {
  const disconnected = ref(false)
  const attempt = ref(0)
  watch(
    // Leer el shallowRef con un getter evita renovar la suscripción si el detalle
    // se reemplaza pero siguen iguales el cliente, la sala y el permiso de ingreso.
    [() => realtimeClient.value, matchId, isEnabled, attempt],
    ([client, id, enabled], _, onCleanup) => {
      disconnected.value = enabled && !client
      if (!client || id === null || !enabled) return

      let disposed = false
      let joining = false
      let joined = false
      async function subscribe() {
        if (!client || id === null || joining || joined || disposed) return
        joining = true
        try {
          await client.connect()
          if (disposed) return
          await client.invoke('JoinMatchGroup', id)
          if (disposed) return
          disconnected.value = false
          joined = true
          // Cubre cambios confirmados entre la lectura HTTP y la suscripción.
          onChanged()
        } catch {
          if (!disposed) {
            disconnected.value = true
            onChanged()
          }
        } finally {
          joining = false
        }
      }

      const events = [
        'MatchUpdated',
        'MatchStarted',
        'MatchCanceled',
        'MatchStartFailed',
        'PlayerDisconnected',
        'PlayerReconnected',
      ]
      const unsubscribe = events.map((name) =>
        client.on<[LobbyEvent]>(name, (data) => {
          if (data.matchId !== id || disposed) return
          if (name === 'MatchStartFailed' || name.startsWith('Player')) onNotice?.(name, data)
          else onChanged()
        }),
      )
      unsubscribe.push(
        client.onStatusChange((status) => {
          if (status === 'reconnecting' || status === 'disconnected') {
            joined = false
            disconnected.value = true
          } else if (status === 'connected') void subscribe()
        }),
      )
      onCleanup(() => {
        disposed = true
        unsubscribe.forEach((off) => off())
        if (joined || joining) void client.invoke('LeaveMatchGroup', id).catch(() => {})
      })
      void subscribe()
    },
    { immediate: true },
  )
  return { disconnected, retry: () => attempt.value++ }
}

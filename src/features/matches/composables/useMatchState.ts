import { ref, shallowRef, watch } from 'vue'
import { createMatchHubClient } from '@/shared/lib/realtime/matchHub'
import type { JsonValue, RealtimeConnectionStatus } from '@/shared/lib/realtime/signalRConnection'
import type { StateUpdated } from '@/shared/lib/realtime/matchHubClient'

/** Una conexión por partida e identidad. El servidor envía el estado inicial al conectar. */
export function useMatchState(
  matchId: () => number | null,
  userId: () => number | null,
  refreshDetail: () => void,
  onPresence: (event: string, player: { userId: number }) => void,
) {
  const snapshot = shallowRef<StateUpdated<JsonValue> | null>(null)
  const status = ref<RealtimeConnectionStatus>('disconnected')
  const problem = ref('')
  const synced = ref(false)
  const retry = ref(0)
  let request = () => {}

  watch(
    [matchId, userId, retry],
    ([id, user], _, onCleanup) => {
      snapshot.value = null
      synced.value = false
      problem.value = ''
      status.value = 'disconnected'
      if (!id || !user) return

      const hub = createMatchHubClient(id)
      let disposed = false
      let timer: number | undefined
      function fail(message: string) {
        if (disposed) return
        window.clearTimeout(timer)
        synced.value = false
        problem.value = message
      }
      function waitForState() {
        window.clearTimeout(timer)
        timer = window.setTimeout(
          () => fail('La partida tarda en cargar. Volvé a intentarlo.'),
          8000,
        )
      }
      request = () => {
        if (hub.status !== 'connected') {
          retry.value++
          return
        }
        problem.value = ''
        waitForState()
        void hub.requestSnapshot().catch(() => fail('No pudimos actualizar la partida.'))
      }
      const off = [
        hub.onStatusChange((next) => {
          status.value = next
          if (next === 'connected') {
            problem.value = ''
            if (!synced.value) waitForState()
          } else {
            window.clearTimeout(timer)
            synced.value = false
            if (next === 'disconnected') {
              fail('Perdiste la conexión con la partida.')
              refreshDetail()
            }
          }
        }),
        hub.onStateUpdated((state) => {
          if (snapshot.value && state.revision < snapshot.value.revision) return
          window.clearTimeout(timer)
          const previous = snapshot.value
          snapshot.value = state
          synced.value = true
          problem.value = ''
          if (previous?.status !== state.status || previous?.revision !== state.revision)
            refreshDetail()
        }),
        hub.onActionRejected(({ code }) => {
          if (code === 'core.conflict') {
            synced.value = false
            waitForState()
            return
          }
          fail(
            code === 'core.game_unavailable'
              ? 'El juego no está disponible en este momento.'
              : 'No pudimos actualizar la partida.',
          )
          if (code === 'core.not_participant') refreshDetail()
        }),
        hub.onMatchEnded(refreshDetail),
        ...(['PlayerDisconnected', 'PlayerReconnected'] as const).map((event) =>
          hub.onPresence(event, (data) => {
            if (data.matchId === id) onPresence(event, data)
          }),
        ),
      ]
      onCleanup(() => {
        disposed = true
        window.clearTimeout(timer)
        off.forEach((stop) => stop())
        request = () => {}
        void hub.disconnect().catch(() => {})
      })
      void hub.connect().catch(() => fail('No se pudo conectar al juego.'))
    },
    { immediate: true },
  )

  return { snapshot, synced, status, problem, recover: () => request() }
}

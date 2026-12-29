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
  const sending = ref(false)
  const rejection = ref('')
  let dispatch = (_type: string, _payload: JsonValue, _revision: number) => {}
  let request = () => {}

  watch(
    [matchId, userId, retry],
    ([id, user], _, onCleanup) => {
      sending.value = false
      rejection.value = ''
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
      function waitForState(recoverOnTimeout = true) {
        window.clearTimeout(timer)
        timer = window.setTimeout(
          () =>
            recoverOnTimeout ? request() : fail('La partida tarda en cargar. Volvé a intentarlo.'),
          8000,
        )
      }
      request = () => {
        synced.value = false
        if (hub.status !== 'connected') {
          retry.value++
          return
        }
        problem.value = ''
        waitForState(false)
        void hub.requestSnapshot().catch(() => fail('No pudimos actualizar la partida.'))
      }
      dispatch = (type, payload, revision) => {
        if (
          disposed ||
          sending.value ||
          !synced.value ||
          hub.status !== 'connected' ||
          revision !== snapshot.value?.revision ||
          snapshot.value.status !== 1
        )
          return
        sending.value = true
        rejection.value = ''
        window.clearTimeout(timer)
        timer = window.setTimeout(request, 8000)
        void hub.sendAction(type, payload, revision).catch(() => {
          if (!disposed && sending.value && snapshot.value?.revision === revision) request()
        })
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
          if (synced.value && snapshot.value?.revision === state.revision) return
          sending.value = false
          rejection.value = ''
          window.clearTimeout(timer)
          const previous = snapshot.value
          snapshot.value = state
          synced.value = true
          problem.value = ''
          if (previous?.status !== state.status || previous?.revision !== state.revision)
            refreshDetail()
        }),
        hub.onActionRejected(({ code }) => {
          sending.value = false
          if (!code.startsWith('core.')) {
            window.clearTimeout(timer)
            rejection.value = code
            return
          }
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
          refreshDetail()
        }),
        hub.onMatchEnded(() => {
          if (snapshot.value?.status === 1) request()
          refreshDetail()
        }),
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

  return {
    snapshot,
    synced,
    status,
    problem,
    sending,
    rejection,
    send: (type: string, payload: JsonValue, revision: number) => dispatch(type, payload, revision),
    recover: () => request(),
  }
}

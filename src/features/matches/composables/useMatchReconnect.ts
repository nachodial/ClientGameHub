import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { isAxiosError } from 'axios'
import { matchesApi } from '../api/matchesApi'

/** Consulta el plazo sin crear una conexión al tablero. */
export function useMatchReconnect(matchId: number, onExpired: () => void) {
  const now = ref(Date.now())
  const deadline = ref<number | null>(null)
  const gracePeriodMs = ref(0)
  const checked = ref(false)
  const failed = ref(false)
  const remainingMs = computed(() =>
    deadline.value === null ? null : Math.max(0, deadline.value - now.value),
  )

  const controller = new AbortController()
  let tick: number | undefined
  let poll: number | undefined
  let checking = false

  async function refresh() {
    if (checking || controller.signal.aborted) return
    window.clearTimeout(poll)
    checking = true
    try {
      const started = Date.now()
      const status = await matchesApi.reconnectStatus(matchId, controller.signal)
      if (controller.signal.aborted) return
      if (status.remainingMs === 0) {
        onExpired()
        return
      }

      now.value = Date.now()
      gracePeriodMs.value = status.gracePeriodMs
      deadline.value =
        status.remainingMs === null ? null : (started + now.value) / 2 + status.remainingMs
      checked.value = true
      failed.value = false
    } catch (error) {
      if (controller.signal.aborted) return
      if (isAxiosError(error) && error.response?.status === 404) {
        onExpired()
        return
      }
      failed.value = true
    } finally {
      checking = false
    }
    const remaining = remainingMs.value
    poll = window.setTimeout(refresh, remaining && remaining < 1000 ? remaining : 1000)
  }

  function updateTime() {
    now.value = Date.now()
  }

  function onFocus() {
    updateTime()
    void refresh()
  }

  onMounted(() => {
    tick = window.setInterval(updateTime, 200)
    window.addEventListener('focus', onFocus)
    void refresh()
  })
  onBeforeUnmount(() => {
    controller.abort()
    window.clearInterval(tick)
    window.clearTimeout(poll)
    window.removeEventListener('focus', onFocus)
  })

  return { checked, failed, gracePeriodMs, remainingMs }
}

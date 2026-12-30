import { computed, onScopeDispose, shallowRef, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useAuthStore } from '@/features/auth/stores/authStore'
import { matchesApi } from '../api/matchesApi'
import type { MatchDto } from '../types'

/** Descarta respuestas anteriores al cambiar de sala, identidad o solicitud. */
export function useMatchDetail() {
  const route = useRoute()
  const auth = useAuthStore()
  const matchId = computed(() => Number(route.params.matchId))
  const currentUserId = computed(() => auth.user?.id ?? (Number(auth.claims?.sub) || null))
  const match = shallowRef<MatchDto | null>(null)
  let generation = 0
  watch(
    [matchId, currentUserId],
    () => {
      generation++
      match.value = null
    },
    { flush: 'sync' },
  )
  onScopeDispose(() => {
    generation++
  })
  async function fetchDetail() {
    const request = ++generation
    try {
      const detail = await matchesApi.show(matchId.value)
      if (request !== generation) return
      match.value = detail
      return detail
    } catch (error) {
      if (request === generation) throw error
    }
  }

  /** Adopta la respuesta de una acción y descarta lecturas anteriores de la sala. */
  function acceptDetail(detail: MatchDto) {
    generation++
    match.value = detail
  }

  return { match, matchId, currentUserId, fetchDetail, acceptDetail }
}

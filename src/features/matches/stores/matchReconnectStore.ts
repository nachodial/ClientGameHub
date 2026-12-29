import { computed, ref, shallowRef, watch } from 'vue'
import { defineStore } from 'pinia'
import { useAuthStore } from '@/features/auth/stores/authStore'
import { matchesApi } from '../api/matchesApi'
import { boardPlayer } from '../lib/boardAccess'
import { MatchStatus, type MatchDto } from '../types'

export const useMatchReconnectStore = defineStore('matchReconnect', () => {
  const auth = useAuthStore()
  const userId = computed(() => auth.user?.id ?? (Number(auth.claims?.sub) || null))
  const matches = shallowRef<MatchDto[]>([])
  const unavailableIds = ref<number[]>([])
  let discovery = 0

  watch(
    userId,
    () => {
      discovery++
      matches.value = []
      unavailableIds.value = []
    },
    { flush: 'sync' },
  )

  async function discover() {
    const playerId = userId.value
    if (!playerId) return
    const request = ++discovery

    try {
      let page = 1
      while (true) {
        const result = await matchesApi.index({
          participantUserId: playerId,
          status: MatchStatus.Started,
          page,
          pageSize: 50,
        })
        if (request !== discovery) return

        const knownIds = new Set([...unavailableIds.value, ...matches.value.map((m) => m.id)])
        const found = result.items.filter(
          (m) =>
            m.status === MatchStatus.Started && !knownIds.has(m.id) && boardPlayer(m, playerId),
        )
        if (found.length) matches.value = [...matches.value, ...found]
        if (page >= result.totalPages || !result.items.length) return
        page++
      }
    } catch {
      // Mantené las tarjetas conocidas y volvé a consultar al recuperar el foco.
    }
  }

  function track(match: MatchDto, playerId: number | null) {
    if (!playerId || playerId !== userId.value) return
    unavailableIds.value = unavailableIds.value.filter((id) => id !== match.id)
    matches.value = [match, ...matches.value.filter((m) => m.id !== match.id)]
  }

  function retire(matchId: number) {
    if (!matches.value.some((m) => m.id === matchId)) return
    // El plazo puede vencer antes de que el servidor actualice el listado general.
    unavailableIds.value.push(matchId)
    matches.value = matches.value.filter((m) => m.id !== matchId)
  }

  return { userId, matches, unavailableIds, discover, track, retire }
})

<script setup lang="ts">
import { Plus } from '@lucide/vue'
import { computed, onMounted, ref, watch } from 'vue'
import { matchesApi } from '../api/matchesApi'
import { boardPlayer } from '../lib/boardAccess'
import { MatchStatus, type MatchDto } from '../types'
import { useAuthStore } from '@/features/auth/stores/authStore'
import { RouterLink, useRoute } from 'vue-router'
import { Button } from '@/shared/ui/components/button'
import { useGamesStore } from '@/features/games/stores/gamesStore'
import type { GameDto } from '@/features/games/types'
import MatchesList from '../components/MatchesList.vue'

const route = useRoute()
const mine = computed(() => route.query.tab === 'mine')
const resume = ref<MatchDto | null>(null)
const auth = useAuthStore()
watch(
  [() => Number(route.query.resume), () => auth.user?.id ?? (Number(auth.claims?.sub) || null)],
  async ([id, user], _, cleanup) => {
    resume.value = null
    if (!id || !user) return
    let active = true
    cleanup(() => {
      active = false
    })
    try {
      const detail = await matchesApi.show(id)
      if (active && boardPlayer(detail, user)) resume.value = detail
    } catch {
      /* El listado sigue disponible. */
    }
  },
  { immediate: true },
)
const gamesStore = useGamesStore()

const gameQueryId = computed(() => {
  const value = Number(route.query.gameId)
  return Number.isInteger(value) && value > 0 ? value : null
})

const createOpen = ref(false)

const selectedGame = computed<GameDto | undefined>(() =>
  gamesStore.games.find((game) => game.id === gameQueryId.value),
)

onMounted(() => {
  void gamesStore.load()
})
</script>

<template>
  <div class="space-y-6">
    <header class="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 class="text-3xl font-bold tracking-[-0.035em] sm:text-4xl">Partidas</h1>
      </div>
      <div class="flex flex-wrap gap-2">
        <Button type="button" size="sm" class="gap-2" @click="createOpen = true">
          <Plus :size="14" data-icon="inline-start" aria-hidden="true" />
          Crear partida
        </Button>
      </div>
    </header>

    <nav class="flex flex-wrap gap-1 border-b border-border" aria-label="Listados de partidas">
      <RouterLink :to="{ name: 'Matches', query: route.query.gameId ? { gameId: route.query.gameId } : {} }"
        :aria-current-value="mine ? 'false' : 'page'"
        class="border-b-2 border-transparent px-3 py-2.5 text-sm font-semibold text-muted-foreground hover:text-foreground aria-[current=page]:border-primary aria-[current=page]:text-foreground">
        Explorar
      </RouterLink>
      <RouterLink :to="{ name: 'Matches', query: { tab: 'mine' } }" :aria-current-value="mine ? 'page' : 'false'"
        class="border-b-2 border-transparent px-3 py-2.5 text-sm font-semibold text-muted-foreground hover:text-foreground aria-[current=page]:border-primary aria-[current=page]:text-foreground">
        Mis partidas
      </RouterLink>
    </nav>

    <Button v-if="resume && resume.status !== MatchStatus.Started" as-child>
      <RouterLink :to="{ name: 'MatchPlay', params: { matchId: resume.id } }">Ver resultado</RouterLink>
    </Button>
    <MatchesList :key="mine ? 'mine' : 'explore'" :mine="mine" :game="mine ? undefined : selectedGame"
      v-model:createOpen="createOpen" />
  </div>
</template>

<script setup lang="ts">
  import { computed, onMounted, shallowRef, watch } from 'vue'
  import { ArrowRight, CircleDot, Plus } from '@lucide/vue'
  import { RouterLink, useRouter } from 'vue-router'
  import { toast } from 'vue-sonner'
  import { useAuthStore } from '@/features/auth/stores/authStore'
  import GameListItem from '@/features/games/components/GameListItem.vue'
  import { useGamesStore } from '@/features/games/stores/gamesStore'
  import { matchesApi } from '@/features/matches/api/matchesApi'
  import CreateMatchDialog from '@/features/matches/components/CreateMatchDialog.vue'
  import { boardPlayer } from '@/features/matches/lib/boardAccess'
  import { startFailureMessage } from '@/features/matches/lib/errors'
  import { MatchStatus, type MatchDto } from '@/features/matches/types'
  import { connectedUsersCount } from '@/shared/composables/useRealtimeConnection'
  import { Button } from '@/shared/ui/components/button'

  const auth = useAuthStore()
  const router = useRouter()
  const catalogue = useGamesStore()
  const nextMatch = shallowRef<MatchDto | null>(null)
  const catalogueLoaded = shallowRef(false)
  const createOpen = shallowRef(false)
  const userId = computed(() => auth.user?.id ?? (Number(auth.claims?.sub) || null))
  const playing = computed(() => nextMatch.value?.status === MatchStatus.Started)
  const gameName = computed(
    () => catalogue.games.find((game) => game.id === nextMatch.value?.gameId)?.displayName,
  )

  watch(
    userId,
    async (id, _, cleanup) => {
      nextMatch.value = null
      if (!id) return
      let current = true
      cleanup(() => {
        current = false
      })
      const [active, waiting] = await Promise.allSettled([
        matchesApi.index({ participantUserId: id, status: MatchStatus.Started }),
        matchesApi.index({ participantUserId: id, status: MatchStatus.Pending, pageSize: 1 }),
      ])
      if (!current) return
      const inPlay =
        active.status === 'fulfilled' && active.value.items.find((match) => boardPlayer(match, id))
      const inWaiting = waiting.status === 'fulfilled' && waiting.value.items[0]
      nextMatch.value = inPlay || inWaiting || null
    },
    { immediate: true },
  )

  onMounted(async () => {
    await catalogue.load()
    catalogueLoaded.value = true
  })

  async function onCreated(match: MatchDto) {
    if (match.startErrorCode) toast.error(startFailureMessage)
    await router.push({
      name: boardPlayer(match, userId.value) ? 'MatchPlay' : 'MatchWaiting',
      params: { matchId: match.id },
    })
  }
</script>

<template>
  <div class="space-y-8">
    <header class="flex flex-wrap items-end justify-between gap-6">
      <div>
        <h1 class="max-w-2xl text-4xl font-bold leading-[1.05] tracking-[-0.035em] sm:text-5xl">
          Tu próxima partida empieza acá
        </h1>
        <Button v-if="!nextMatch" class="mt-4" @click="createOpen = true">
          <Plus data-icon="inline-start" aria-hidden="true" /> Crear partida
        </Button>
      </div>

      <div
        v-if="connectedUsersCount !== null"
        class="flex items-center gap-3 rounded-lg bg-surface px-4 py-3 text-sm"
      >
        <span
          class="grid size-9 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground"
        >
          <CircleDot :size="18" aria-hidden="true" />
        </span>
        <p>
          <strong class="block">
            {{ connectedUsersCount.toLocaleString('es-UY') }}
            {{ connectedUsersCount === 1 ? 'persona' : 'personas' }}
          </strong>
          <span class="text-muted-foreground">
            {{ connectedUsersCount === 1 ? 'conectada ahora' : 'conectadas ahora' }}
          </span>
        </p>
      </div>
    </header>

    <section
      v-if="nextMatch"
      aria-labelledby="next-match-heading"
      class="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border bg-surface p-4 sm:p-5"
    >
      <div>
        <h2 id="next-match-heading" class="text-lg font-bold">
          {{ gameName ?? (playing ? 'Partida en juego' : 'Sala de espera') }}
        </h2>
        <p v-if="gameName" class="mt-1 text-sm text-muted-foreground">
          {{ playing ? 'Partida en juego' : 'Sala de espera' }}
        </p>
      </div>
      <Button as-child>
        <RouterLink
          :to="{ name: playing ? 'MatchPlay' : 'MatchWaiting', params: { matchId: nextMatch.id } }"
        >
          {{ playing ? 'Retomar partida' : 'Ir a la sala de espera' }}
          <ArrowRight data-icon="inline-end" aria-hidden="true" />
        </RouterLink>
      </Button>
    </section>

    <section aria-labelledby="games-heading">
      <div class="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 id="games-heading" class="text-2xl font-bold tracking-[-0.025em]">Juegos</h2>
        <Button as-child variant="outline" size="sm">
          <RouterLink :to="{ name: 'Games' }">Ver catálogo</RouterLink>
        </Button>
      </div>
      <div
        v-if="catalogue.games.length"
        class="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card"
      >
        <GameListItem v-for="game in catalogue.games" :key="game.id" :game="game" show-matches />
      </div>
      <p v-else-if="catalogue.error" role="alert" class="text-sm text-muted-foreground">
        {{ catalogue.error }}
        <Button size="sm" variant="outline" class="ml-2" @click="catalogue.load">Reintentar</Button>
      </p>
      <p
        v-else-if="catalogueLoaded"
        class="rounded-xl border border-dashed border-border p-5 text-sm text-muted-foreground"
      >
        Todavía no hay juegos disponibles.
      </p>
      <p v-else class="sr-only" role="status">Cargando juegos…</p>
    </section>
    <CreateMatchDialog v-model:open="createOpen" @created="onCreated" />
  </div>
</template>

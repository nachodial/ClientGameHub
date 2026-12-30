<script setup lang="ts">
  import { computed } from 'vue'
  import { ArrowRight } from '@lucide/vue'
  import { RouterLink } from 'vue-router'
  import { Button } from '@/shared/ui/components/button'
  import { getGameVisual } from '../lib/presentation'
  import type { GameDto } from '../types'

  const props = defineProps<{ game: GameDto; showMatches?: boolean }>()

  const visual = computed(() => getGameVisual(props.game))
</script>

<template>
  <article
    class="grid gap-4 p-4 sm:grid-cols-[7.5rem_minmax(0,1fr)_auto] sm:items-center sm:gap-6 sm:p-5"
  >
    <div
      :class="[
        'relative flex aspect-[16/10] items-end overflow-hidden rounded-lg p-3',
        visual.tone,
      ]"
    >
      <component
        :is="visual.icon"
        :size="42"
        :stroke-width="1.5"
        class="absolute right-3 top-3 opacity-30"
        aria-hidden="true"
      />
      <span class="relative font-heading text-sm font-bold tracking-tight">{{ visual.label }}</span>
    </div>

    <div class="min-w-0">
      <div class="flex flex-wrap items-center gap-2">
        <h3 class="text-lg font-bold tracking-[-0.02em]">{{ game.displayName }}</h3>
      </div>
      <p class="mt-1 line-clamp-2 text-sm text-muted-foreground">{{ game.description }}</p>
    </div>

    <div class="flex items-center justify-between gap-3 sm:flex-col sm:items-end">
      <Button as-child variant="outline" size="sm">
        <RouterLink
          :to="{
            name: 'GameInfo',
            params: { gameId: game.id },
            query: showMatches ? { tab: 'matches' } : {},
          }"
        >
          {{ showMatches ? 'Ver partidas' : 'Ver juego' }}
          <ArrowRight data-icon="inline-end" aria-hidden="true" />
        </RouterLink>
      </Button>
    </div>
  </article>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { ArrowRight } from '@lucide/vue'
import { Button } from '@/shared/ui/components/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/shared/ui/components/dialog'
import { getGameVisual } from '@/features/games/lib/presentation'
import { useGamesStore } from '@/features/games/stores/gamesStore'
import { matchesApi } from '../api/matchesApi'
import { useMatchReconnect } from '../composables/useMatchReconnect'
import { matchError } from '../lib/errors'
import type { MatchDto } from '../types'

const props = defineProps<{ match: MatchDto }>()
const emit = defineEmits<{ retire: [] }>()
const route = useRoute()
const games = useGamesStore()
const { checked, failed, gracePeriodMs, remainingMs } = useMatchReconnect(props.match.id, () =>
  emit('retire'),
)
const visual = computed(() => getGameVisual(props.match))
const gameName = computed(
  () => games.games.find((g) => g.id === props.match.gameId)?.displayName ?? visual.value.label,
)
const busy = ref(false)
const error = ref('')
const showConfirmation = ref(false)

watch(
  () => route.path,
  () => {
    showConfirmation.value = false
  },
)

async function abandon() {
  if (busy.value) return
  busy.value = true
  error.value = ''
  try {
    await matchesApi.leave(props.match.id)
    showConfirmation.value = false
    emit('retire')
  } catch (cause) {
    error.value = matchError(cause)
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <article class="overflow-hidden rounded-xl border bg-card text-card-foreground">
    <div class="flex items-center justify-between gap-3 p-4">
      <div class="min-w-0 space-y-1" :aria-busy="!checked && !failed">
        <div class="flex items-center gap-2">
          <span class="grid size-7 shrink-0 place-items-center rounded-md sm:size-9" :class="visual.tone">
            <component :is="visual.icon" class="size-4 sm:size-5" aria-hidden="true" />
          </span>
          <h2 class="min-w-0 wrap-anywhere text-sm leading-tight font-bold sm:text-base">
            {{ gameName }} <br /> En curso...
          </h2>
        </div>
        <p v-if="remainingMs !== null && remainingMs > 0" class="text-sm text-muted-foreground">
          Volvé en {{ Math.ceil(remainingMs / 1000) }} s para conservar tu lugar.
        </p>
      </div>

      <div class="flex shrink-0 flex-col items-end gap-2">
        <Button as-child>
          <RouterLink class="pointer-events-auto w-full" :to="{ name: 'MatchPlay', params: { matchId: match.id } }">
            Volver
            <ArrowRight data-icon="inline-end" aria-hidden="true" />
          </RouterLink>
        </Button>
        <Dialog v-model:open="showConfirmation">
          <DialogTrigger as-child>
            <Button class="pointer-events-auto" variant="outline" :disabled="busy"
              @click="error = ''">Abandonar</Button>
          </DialogTrigger>
          <DialogContent :show-close-button="false">
            <DialogHeader>
              <DialogTitle>¿Querés abandonar la partida?</DialogTitle>
              <DialogDescription>Si abandonás, podrías perder la partida.</DialogDescription>
            </DialogHeader>
            <p v-if="error" class="text-sm text-destructive" role="alert">{{ error }}</p>
            <DialogFooter>
              <DialogClose as-child>
                <Button variant="outline">Cancelar</Button>
              </DialogClose>
              <Button variant="destructive" :disabled="busy" @click="abandon">
                Abandonar partida
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </div>
    <progress v-if="remainingMs !== null" class="reconnect-progress block h-1.5 w-full appearance-none border-0"
      :max="gracePeriodMs" :value="remainingMs" aria-label="Tiempo para volver a la partida"
      :aria-valuetext="`${Math.ceil(remainingMs / 1000)} segundos`" />
  </article>
</template>

<style scoped>
.reconnect-progress,
.reconnect-progress::-webkit-progress-bar {
  background: var(--muted);
}

.reconnect-progress::-webkit-progress-value {
  background: var(--primary);
}

.reconnect-progress::-moz-progress-bar {
  background: var(--primary);
}

@media (prefers-reduced-motion: no-preference) {
  .reconnect-progress::-webkit-progress-value {
    transition: width 200ms linear;
  }

  .reconnect-progress::-moz-progress-bar {
    transition: width 200ms linear;
  }
}
</style>

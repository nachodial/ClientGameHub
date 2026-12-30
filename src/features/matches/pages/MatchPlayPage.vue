<script setup lang="ts">
  import { computed, ref, watch, onMounted, onBeforeUnmount } from 'vue'
  import { useRouter } from 'vue-router'
  import { useAuthStore } from '@/features/auth/stores/authStore'
  import { Trophy, Flag, Timer, MousePointer2, ArrowLeft, LoaderCircle } from '@lucide/vue'
  import { Button } from '@/shared/ui/components/button'
  import GameHost from '../components/GameHost.vue'
  import { isAxiosError } from 'axios'
  import type { GameInput } from '@/game-modules/contracts'
  import { matchesApi } from '../api/matchesApi'
  import { matchError } from '../lib/errors'
  import { boardPlayer } from '../lib/boardAccess'
  import { returnToMatches } from '../lib/returnToMatches'
  import { MatchStatus, MatchEndReason } from '../types'
  import { useMatchDetail } from '../composables/useMatchDetail'
  import { useMatchState } from '../composables/useMatchState'
  import { useMatchReconnectStore } from '../stores/matchReconnectStore'

  const { match: room, matchId: id, currentUserId: user, fetchDetail } = useMatchDetail()
  const router = useRouter()
  const auth = useAuthStore()
  const reconnect = useMatchReconnectStore()
  const player = computed(() => room.value && boardPlayer(room.value, user.value))
  const disconnectedUsers = ref<number[]>([])
  const error = ref('')
  const busy = ref(false)
  async function refresh() {
    try {
      const detail = await fetchDetail()
      if (!detail) return
      error.value = ''
      if (!player.value)
        await router.replace({ name: 'MatchWaiting', params: { matchId: detail.id } })
      else if (
        snapshot.value &&
        detail.revision !== null &&
        detail.revision > snapshot.value.revision
      )
        recover()
    } catch (e) {
      if (isAxiosError(e) && [403, 404].includes(e.response?.status ?? 0)) room.value = null
      error.value =
        isAxiosError(e) && e.response?.status === 404 ? 'Partida no encontrada.' : matchError(e)
    }
  }
  const { snapshot, synced, problem, status, sending, rejection, send, recover } = useMatchState(
    () => (player.value ? room.value!.id : null),
    () => user.value,
    () => void refresh(),
    (event, data) => {
      const others = disconnectedUsers.value.filter((userId) => userId !== data.userId)
      disconnectedUsers.value = event === 'PlayerDisconnected' ? [...others, data.userId] : others
    },
  )
  watch(
    [id, user],
    () => {
      room.value = null
      error.value = ''
      busy.value = false
      void refresh()
    },
    { immediate: true },
  )
  watch(status, () => {
    disconnectedUsers.value = []
  })
  const absentNames = computed(() =>
    room.value?.participants
      .filter((p) => disconnectedUsers.value.includes(p.userId))
      .map((p) => p.nickname)
      .join(', '),
  )
  const running = computed(
    () =>
      !!player.value &&
      room.value?.status === MatchStatus.Started &&
      (!snapshot.value || snapshot.value.status === MatchStatus.Started),
  )
  const canPlayTurn = computed(() => {
    const state = snapshot.value
    const seat = player.value?.seat
    return (
      !!state &&
      seat != null &&
      running.value &&
      synced.value &&
      status.value === 'connected' &&
      !busy.value &&
      state.activeSeats.includes(seat) &&
      state.revision >= (room.value?.revision ?? 0)
    )
  })
  const input = computed<GameInput | null>(() => {
    const match = room.value,
      state = snapshot.value,
      seat = player.value?.seat
    if (!match || !state || seat == null) return null
    return {
      participants: match.participants,
      configurations: match.configurations,
      snapshot: state,
      seat,
      enabled: canPlayTurn.value && !sending.value,
      rejection: rejection.value,
      send: (type, payload, revision) => {
        if (input.value?.enabled && match.id === id.value && state === snapshot.value)
          send(type, payload, revision)
      },
    }
  })
  function names(seats: number[]) {
    return seats
      .map(
        (seat) =>
          room.value?.participants.find((p) => p.seat === seat)?.nickname ?? 'Asiento ' + seat,
      )
      .join(', ')
  }
  const finished = computed(
    () =>
      snapshot.value?.status === MatchStatus.Finished ||
      snapshot.value?.status === MatchStatus.Canceled,
  )
  const visibleError = computed(() => error.value || (finished.value ? '' : problem.value))
  const feedback = computed(() => {
    const state = snapshot.value
    if (!state || (!finished.value && !synced.value))
      return {
        title: status.value === 'reconnecting' ? 'Reconectando…' : 'Sincronizando tablero…',
        detail: 'Esperá a que vuelva la conexión para jugar.',
        icon: LoaderCircle,
      }
    if (state.status === MatchStatus.Canceled)
      return { title: 'Partida cancelada', detail: 'La partida terminó sin ganador.', icon: Flag }
    if (state.status === MatchStatus.Finished) {
      const result = state.result
      if (result?.reason === MatchEndReason.Draw)
        return { title: 'Empate', detail: 'El tablero quedó completo.', icon: Flag }
      const winners = result?.winnerSeats ?? []
      if (!winners.length)
        return {
          title: 'Partida finalizada',
          detail: '',
          icon: Flag,
        }
      const won = winners.includes(player.value?.seat ?? -1)
      const reason =
        result?.reason === MatchEndReason.Abandoned
          ? ' por abandono'
          : result?.reason === MatchEndReason.Timeout
            ? ' por tiempo agotado'
            : ''
      return {
        title: won ? '¡Ganaste!' : 'Fin de la partida',
        detail: 'Ganó ' + names(winners) + reason + '.',
        icon: won ? Trophy : Flag,
      }
    }
    if (state.activeSeats.includes(player.value?.seat ?? -1))
      return { title: 'Tu turno', detail: 'Elegí tu próxima jugada.', icon: MousePointer2 }
    return {
      title: 'Turno de ' + names(state.activeSeats),
      detail: 'Esperando la jugada rival.',
      icon: Timer,
    }
  })
  async function exitView() {
    if (finished.value) {
      await router.push(returnToMatches(router) ?? { name: 'Matches', query: { tab: 'mine' } })
      return
    }

    const match = running.value ? room.value : null
    const playerId = user.value
    const failure = await router.push({ name: 'Dashboard' })
    if (!failure && match) reconnect.track(match, playerId)
  }
  async function closeMatch(action: 'cancel' | 'leave') {
    if (
      !running.value ||
      busy.value ||
      !window.confirm(
        action === 'leave'
          ? 'Si abandonás, podrías perder la partida. ¿Querés abandonar?'
          : '¿Querés cancelar la partida para todos?',
      )
    )
      return
    const target = id.value,
      identity = user.value
    busy.value = true
    try {
      await matchesApi[action](target)
      if (target === id.value && identity === user.value) await refresh()
    } catch (e) {
      if (target === id.value && identity === user.value) error.value = matchError(e)
    } finally {
      if (target === id.value && identity === user.value) busy.value = false
    }
  }
  function reload() {
    void refresh()
    if (player.value) recover()
  }
  function focus() {
    if (!finished.value) reload()
  }
  onMounted(() => window.addEventListener('focus', focus))
  onBeforeUnmount(() => {
    window.removeEventListener('focus', focus)
  })
</script>
<template>
  <div class="space-y-4">
    <p v-if="visibleError" role="alert">
      {{ visibleError }}
      <Button variant="outline" @click="reload">Reintentar</Button>
    </p>
    <p v-if="!snapshot && !synced && !problem && !error" role="status">
      {{ status === 'reconnecting' ? 'Reconectando…' : 'Cargando la partida…' }}
    </p>
    <GameHost
      :module="room?.gameModule"
      :version="room?.engineVersion"
      :input="input"
      :key="id + '/' + user"
    >
      <template #status="{ hint }"
        ><section
          v-if="snapshot"
          class="feedback"
          :class="{ active: canPlayTurn, final: finished }"
          role="status"
          aria-atomic="true"
        >
          <span class="feedback-icon"
            ><component :is="feedback.icon" aria-hidden="true" :size="24"
          /></span>
          <div class="min-w-0">
            <h2>{{ feedback.title }}</h2>
            <p v-if="feedback.detail || (canPlayTurn && hint)">
              {{ canPlayTurn && hint ? hint : feedback.detail }}
            </p>
          </div>
        </section></template
      >
      <template #default>
        <p v-if="running && absentNames" role="status" class="text-sm text-muted-foreground">
          Sin conexión · {{ absentNames }}
        </p>
        <div class="flex flex-wrap items-center gap-2">
          <Button :variant="finished ? 'default' : 'outline'" @click="exitView"
            ><ArrowLeft :size="16" />{{
              finished ? 'Volver a partidas' : 'Salir de la vista'
            }}</Button
          >
          <Button v-if="running" variant="ghost" :disabled="busy" @click="closeMatch('leave')"
            >Abandonar partida</Button
          >
          <Button
            v-if="running && auth.hasRole('Admin')"
            variant="ghost"
            :disabled="busy"
            @click="closeMatch('cancel')"
            >Cancelar partida</Button
          >
        </div>
      </template>
    </GameHost>
  </div>
</template>

<style scoped>
  .feedback {
    display: flex;
    align-items: center;
    gap: 0.9rem;
    padding: 0.9rem 1rem;
    border: 1px solid var(--border);
    border-radius: 0.85rem;
    background: var(--card);
  }
  .feedback-icon {
    display: grid;
    place-items: center;
    flex: none;
    width: 2.5rem;
    height: 2.5rem;
    border-radius: 50%;
    background: var(--secondary);
    color: var(--secondary-foreground);
  }
  .feedback h2 {
    font-size: clamp(1.1rem, 2vw, 1.45rem);
    line-height: 1.2;
    font-weight: 750;
    overflow-wrap: anywhere;
  }
  .feedback p {
    font-size: 0.875rem;
    margin-top: 0.2rem;
    color: var(--muted-foreground);
  }
  .feedback.active,
  .feedback.final {
    border-color: var(--primary);
    background: color-mix(in srgb, var(--primary) 9%, var(--card));
  }
  .active .feedback-icon,
  .final .feedback-icon {
    background: var(--primary);
    color: var(--primary-foreground);
  }
  @media (prefers-reduced-motion: no-preference) {
    .final .feedback-icon {
      animation: award 0.55s ease-out;
    }
    @keyframes award {
      0% {
        transform: scale(0.65) rotate(-15deg);
      }
      65% {
        transform: scale(1.13);
      }
      100% {
        transform: scale(1);
      }
    }
  }
</style>

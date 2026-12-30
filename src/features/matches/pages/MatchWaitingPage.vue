<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { isAxiosError } from 'axios'
import {
  ArrowLeft,
  Check,
  Copy,
  Gamepad2,
  LoaderCircle,
  RefreshCw,
  TriangleAlert,
} from '@lucide/vue'
import { RouterLink, useRouter } from 'vue-router'
import { appConfig } from '@/shared/config'
import { toast } from 'vue-sonner'
import { matchError, startFailureMessage } from '../lib/errors'
import { useMatchDetail } from '../composables/useMatchDetail'
import { useMatchJoin } from '../composables/useMatchJoin'
import { boardPlayer } from '../lib/boardAccess'
import { returnToMatches } from '../lib/returnToMatches'
import { Button } from '@/shared/ui/components/button'
import { Input } from '@/shared/ui/components/input'
import { useAuthStore } from '@/features/auth/stores/authStore'
import { gamesApi } from '@/features/games/api/gamesApi'
import type { GameDto } from '@/features/games/types'
import { matchesApi } from '../api/matchesApi'
import JoinMatchDialog from '../components/JoinMatchDialog.vue'
import MatchParticipants from '../components/MatchParticipants.vue'
import { useMatchLobby } from '../composables/useMatchLobby'
import {
  buildInviteLink,
  capacityLabel,
  formatMatchDate,
  getJoinAvailability,
  isParticipant,
  matchStatusLabel,
  matchVisibilityLabel,
  ownerParticipant,
  playerCount,
} from '../lib/presentation'
import { MatchStatus, MatchEndReason, ParticipantType } from '../types'

const { match, matchId, currentUserId, fetchDetail, acceptDetail } = useMatchDetail()
const router = useRouter()
const auth = useAuthStore()
const game = ref<GameDto | null>(null)
const loading = ref(true)
const refreshing = ref(false)
const notFound = ref(false)
const error = ref<string | null>(null)
const command = ref<'start' | 'cancel' | 'leave' | null>(null)
const confirmation = ref<'cancel' | 'leave' | null>(null)
const actionError = ref('')
const leaving = computed(() => command.value === 'leave')
const copied = ref(false)
const copyError = ref<string | null>(null)

let requestId = 0
let copiedTimer: number | undefined

const inMatch = computed(() =>
  match.value ? isParticipant(match.value, currentUserId.value) : false,
)
const joinAvailability = computed(() =>
  match.value ? getJoinAvailability(match.value, match.value.maxPlayers, currentUserId.value) : null,
)
const owner = computed(() => (match.value ? ownerParticipant(match.value) : null))
const players = computed(() => (match.value ? playerCount(match.value) : 0))
const capacity = computed(() =>
  match.value ? capacityLabel(match.value, match.value.maxPlayers) : '',
)
const inviteLink = computed(() =>
  match.value?.joinCode ? buildInviteLink(match.value.joinCode, match.value.id) : null,
)
const canShare = computed(
  () => isOwner.value && match.value?.status === MatchStatus.Pending && inviteLink.value !== null,
)
const backToGame = computed(() =>
  returnToMatches(router) ?? (match.value
    ? { name: 'GameInfo', params: { gameId: match.value.gameId }, query: { tab: 'matches' } }
    : { name: 'Games' }),
)
const minimumReached = computed(() => !!match.value && players.value >= match.value.minPlayers)
const playersToStart = computed(() => Math.max(0, (match.value?.minPlayers ?? 0) - players.value))
const pending = computed(() => match.value?.status === MatchStatus.Pending)
const started = computed(() => match.value?.status === MatchStatus.Started)
const closed = computed(
  () =>
    match.value?.status === MatchStatus.Finished || match.value?.status === MatchStatus.Canceled,
)

const player = computed(() =>
  match.value?.participants.find(
    (p) => p.userId === currentUserId.value && p.type === ParticipantType.Player,
  ),
)
const isOwner = computed(() => !!player.value && player.value.id === match.value?.ownerId)
const canLeave = computed(
  () => !!player.value && !player.value.abandonedAt && (pending.value || started.value),
)
const leaveWarning = computed(() => {
  if (started.value) return 'Si abandonás, podrías perder la partida.'
  return isOwner.value && players.value === 1 ? 'Si salís, se cancela la partida.' : ''
})
const canCancel = computed(
  () => !closed.value && (auth.hasRole('Admin') || (isOwner.value && pending.value)),
)
const winner = computed(() => {
  const room = match.value
  if (!room) return ''
  if (room.endReason === MatchEndReason.Draw) return 'Empate'
  const names = namesOf(room.winnerSeats)
  const reason =
    room.endReason === MatchEndReason.Abandoned
      ? 'Abandono'
      : room.endReason === MatchEndReason.Timeout
        ? 'Tiempo agotado'
        : ''
  return [reason, names && (room.winnerSeats.length === 1 ? 'Ganó ' : 'Ganaron ') + names]
    .filter(Boolean)
    .join(' · ')
})

const { joinOpen, joinMatch, joiningMatchId, join, finishJoin, resetJoin } = useMatchJoin({
  onJoined(updated) {
    if (updated.id === match.value?.id) acceptDetail(updated)
  },
  onError(message) {
    actionError.value = message
  },
})

function joinRoom() {
  if (!match.value || !joinAvailability.value?.allowed) return
  actionError.value = ''
  return join(match.value)
}

function namesOf(seats: number[]) {
  return seats
    .map(
      (seat) =>
        match.value?.participants.find((p) => p.seat === seat)?.nickname ?? `Asiento ${seat}`,
    )
    .join(', ')
}

async function load({ silent = false } = {}) {
  const current = ++requestId
  const id = matchId.value
  if (!Number.isSafeInteger(id) || id <= 0) {
    loading.value = false
    notFound.value = true
    return
  }
  if (silent) refreshing.value = true
  else loading.value = true
  error.value = null
  notFound.value = false
  try {
    const detail = await fetchDetail()
    if (!detail || current !== requestId) return
    // El catálogo puede ocultar un juego después de crear la sala.
    if (!silent) {
      void gamesApi
        .show(detail.gameId)
        .then((result) => {
          if (match.value?.gameId === result.id) game.value = result
        })
        .catch(() => { })
    }
  } catch (caught) {
    if (current !== requestId) return
    if (isAxiosError(caught) && caught.response?.status === 404) {
      match.value = null
      notFound.value = true
    } else if (silent && match.value) {
      actionError.value = matchError(caught)
    } else error.value = matchError(caught)
  } finally {
    if (current === requestId) {
      loading.value = false
      refreshing.value = false
    }
  }
}

function selectInviteInput(event: FocusEvent) {
  if (event.target instanceof HTMLInputElement) event.target.select()
}

async function copyInviteLink() {
  if (!inviteLink.value) return

  try {
    await navigator.clipboard.writeText(inviteLink.value)
    copied.value = true
    copyError.value = null
    window.clearTimeout(copiedTimer)
    copiedTimer = window.setTimeout(() => {
      copied.value = false
    }, 2000)
  } catch {
    copyError.value = 'No pudimos copiar el enlace. Copialo manualmente.'
  }
}

async function perform(action: 'start' | 'cancel' | 'leave') {
  const id = match.value?.id
  if (!id || command.value || joiningMatchId.value !== null) return
  const userId = currentUserId.value
  command.value = action
  actionError.value = ''
  try {
    const updated = await matchesApi[action](id)
    if (id !== matchId.value || userId !== currentUserId.value) return
    if (updated.startErrorCode) toast.error(startFailureMessage)
    if (action === 'leave' && updated.status === MatchStatus.Pending) {
      await router.push(backToGame.value)
    } else {
      await load({ silent: true })
    }
  } catch (caught) {
    if (id !== matchId.value || userId !== currentUserId.value) return
    actionError.value = matchError(caught)
    await load({ silent: true })
  } finally {
    if (id === matchId.value && userId === currentUserId.value) {
      command.value = null
      confirmation.value = null
    }
  }
}

function notice(event: string, data: { userId?: number }) {
  if (event === 'MatchStartFailed') {
    toast.error(startFailureMessage)
    return
  }
  const name = match.value?.participants.find((p) => p.userId === data.userId)?.nickname
  if (name)
    toast.info(
      name + (event === 'PlayerDisconnected' ? ' se desconectó.' : ' volvió a conectarse.'),
    )
}
function refresh() {
  void load({ silent: true })
}
const lobby = useMatchLobby(
  () => matchId.value,
  () => !!player.value && pending.value,
  refresh,
  notice,
)
watch([match, currentUserId], ([room, user]) => {
  if (room && boardPlayer(room, user))
    void router.replace({ name: 'MatchPlay', params: { matchId: room.id } })
})
function reload() {
  actionError.value = ''
  refresh()
  if (lobby.disconnected.value) lobby.retry()
}

onMounted(() => window.addEventListener('focus', reload))
onBeforeUnmount(() => {
  requestId++
  window.clearTimeout(copiedTimer)
  window.removeEventListener('focus', reload)
})
watch(
  [matchId, currentUserId],
  () => {
    match.value = null
    game.value = null
    copied.value = false
    copyError.value = null
    actionError.value = ''
    command.value = null
    confirmation.value = null
    resetJoin()
    void load()
  },
  { immediate: true },
)
watch(
  [match, game],
  () => {
    if (match.value)
      document.title = `${game.value?.displayName ?? 'Partida'} - ${appConfig.app.name}`
  },
  { immediate: true },
)
</script>

<template>
  <div class="mx-auto w-full max-w-5xl space-y-6">
    <nav aria-label="Migas de pan" class="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
      <RouterLink :to="{ name: 'Games' }" class="font-semibold hover:text-foreground">
        Juegos
      </RouterLink>
      <span aria-hidden="true">/</span>
      <RouterLink v-if="game" :to="{ name: 'GameInfo', params: { gameId: game.id }, query: { tab: 'matches' } }"
        class="font-semibold hover:text-foreground">
        {{ game.displayName }}
      </RouterLink>
      <span v-else aria-hidden="true">Juego</span>
      <span aria-hidden="true">/</span>
      <span class="text-foreground" aria-current="page">{{
        pending ? 'Sala de espera' : 'Partida'
      }}</span>
    </nav>

    <div v-if="loading" class="space-y-4" aria-busy="true">
      <p class="sr-only" role="status">Cargando partida…</p>
      <div class="h-36 rounded-xl bg-surface motion-safe:animate-pulse" />
      <div class="grid gap-4 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <div class="h-64 rounded-xl bg-surface motion-safe:animate-pulse" />
        <div class="h-64 rounded-xl bg-surface motion-safe:animate-pulse" />
      </div>
    </div>

    <section v-else-if="notFound" class="rounded-xl border border-dashed border-border p-10 text-center sm:p-14">
      <span class="mx-auto grid size-12 place-items-center rounded-full bg-surface text-muted-foreground">
        <Gamepad2 :size="22" aria-hidden="true" />
      </span>
      <h1 class="mt-4 text-2xl font-bold tracking-[-0.03em]">Partida no encontrada</h1>
      <p class="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
        Puede que ya no exista o que el enlace esté incompleto.
      </p>
      <Button as-child class="mt-5" variant="outline">
        <RouterLink :to="{ name: 'Games' }">
          <ArrowLeft data-icon="inline-start" /> Volver al catálogo
        </RouterLink>
      </Button>
    </section>

    <section v-else-if="error" role="alert" class="rounded-xl border border-danger/40 bg-danger-surface p-5 sm:p-6">
      <div class="flex gap-3">
        <TriangleAlert :size="20" class="mt-0.5 shrink-0 text-danger" aria-hidden="true" />
        <div>
          <h1 class="font-semibold text-danger">No pudimos cargar la partida</h1>
          <p class="mt-1 text-sm text-danger/90">{{ error }}</p>
          <div class="mt-4 flex flex-wrap gap-2">
            <Button size="sm" variant="outline" @click="load()">Reintentar</Button>
            <Button as-child size="sm" variant="ghost">
              <RouterLink :to="{ name: 'Games' }">Volver al catálogo</RouterLink>
            </Button>
          </div>
        </div>
      </div>
    </section>

    <template v-else-if="match">
      <header class="rounded-xl bg-surface p-5 sm:p-6">
        <div class="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div class="flex flex-wrap items-center gap-2 text-xs font-semibold">
              <span class="rounded-md bg-secondary px-2 py-1 text-secondary-foreground">
                {{ matchStatusLabel(match.status) }}
              </span>
              <span class="rounded-md bg-background px-2 py-1 text-muted-foreground">
                {{ matchVisibilityLabel(match.visibility) }}
              </span>
            </div>
            <h1 class="mt-3 text-3xl font-bold tracking-[-0.035em]">
              {{ game?.displayName ?? 'Partida' }}
            </h1>
            <p class="mt-2 text-sm text-muted-foreground">
              {{ capacity }}
              <template v-if="owner"> · Anfitrión: {{ owner.nickname }}</template>
            </p>
            <p class="mt-1 text-xs text-muted-foreground">
              Creada el {{ formatMatchDate(match.createdAt) }}
            </p>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <Button v-if="joinAvailability?.allowed" size="sm" :disabled="joiningMatchId !== null || !!command"
              :aria-busy="joiningMatchId !== null" @click="joinRoom">
              Unirse a la partida
            </Button>
            <Button variant="outline" size="sm" class="w-8 px-0 sm:w-auto sm:px-3" :disabled="refreshing"
              aria-label="Recargar" @click="reload">
              <RefreshCw :size="16" class="shrink-0" :class="refreshing ? 'motion-safe:animate-spin' : ''"
                aria-hidden="true" />
              <span class="hidden sm:inline">Recargar</span>
            </Button>
            <Button as-child variant="ghost" size="sm">
              <RouterLink :to="backToGame">
                <ArrowLeft data-icon="inline-start" /> Volver
              </RouterLink>
            </Button>
            <Button v-if="canLeave" variant="outline" size="sm" :disabled="!!command"
              :aria-expanded="confirmation === 'leave'" aria-controls="leave-confirmation"
              @click="confirmation = confirmation === 'leave' ? null : 'leave'">
              {{ pending ? 'Salir de la sala' : 'Abandonar la partida' }}
            </Button>
          </div>
        </div>
        <div v-if="canLeave" v-show="confirmation === 'leave'" id="leave-confirmation"
          class="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-border pt-4 sm:justify-end">
          <p v-if="leaveWarning" class="text-sm text-muted-foreground">{{ leaveWarning }}</p>
          <div class="flex flex-wrap gap-2">
            <Button variant="destructive" size="sm" :disabled="!!command" @click="perform('leave')">
              {{ leaving ? 'Saliendo…' : pending ? 'Confirmar salida' : 'Confirmar abandono' }}
            </Button>
            <Button variant="ghost" size="sm" :disabled="!!command" @click="confirmation = null">
              Cancelar
            </Button>
          </div>
        </div>
      </header>

      <p v-if="actionError" role="alert" class="text-sm text-danger">{{ actionError }}</p>
      <p v-if="pending && lobby.disconnected.value" role="alert" class="text-sm text-danger">
        Perdiste la conexión con la sala. Pulsá «Recargar» para volver.
      </p>

      <div class="grid gap-6 lg:grid-cols-[minmax(0,1fr)_18rem] lg:items-start">
        <section class="rounded-xl border border-border bg-card p-5" aria-labelledby="participants-heading">
          <div class="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 id="participants-heading" class="text-xl font-bold tracking-[-0.02em]">
                Participantes
              </h2>
              <p class="mt-1 text-sm text-muted-foreground">
                {{ players }} {{ players === 1 ? 'jugador' : 'jugadores' }} en la sala.
              </p>
            </div>
            <span class="rounded-md bg-muted px-2 py-1 text-xs font-semibold text-muted-foreground">
              {{ capacity }}
            </span>
          </div>

          <p v-if="pending && !inMatch && joinAvailability?.reason" class="mt-4 text-sm text-muted-foreground">
            {{ joinAvailability.reason }}
          </p>

          <div v-if="pending" class="mt-5 rounded-lg border border-border p-4">
            <div class="flex items-center justify-between gap-3 text-sm">
              <p class="flex items-center gap-2 font-semibold">
                Progreso para iniciar
                <LoaderCircle v-if="!minimumReached" class="size-4 text-primary motion-safe:animate-spin"
                  aria-hidden="true" />
                <Check v-else class="size-4 text-primary" aria-hidden="true" />
                <span v-if="minimumReached" class="sr-only" role="status">
                  Mínimo de jugadores alcanzado.
                </span>
                <span v-else class="sr-only" role="status">Esperando más jugadores…</span>
              </p>
              <p class="text-muted-foreground">
                {{ Math.min(players, match.minPlayers) }}/{{ match.minPlayers }} mínimo
              </p>
            </div>
            <progress class="mt-2 h-2 w-full overflow-hidden rounded-full accent-primary"
              :value="Math.min(players, match.minPlayers)" :max="match.minPlayers"
              :aria-label="`${players} de ${match.minPlayers} jugadores mínimos`" />
            <p class="mt-2 text-xs text-muted-foreground">
              {{
                minimumReached
                  ? 'El mínimo de jugadores está completo.'
                  : playersToStart === 1
                    ? 'Falta 1 jugador para iniciar.'
                    : `Faltan ${playersToStart} jugadores para iniciar.`
              }}
            </p>
          </div>

          <div class="mt-5">
            <MatchParticipants :match="match" />
          </div>
        </section>

        <aside class="space-y-4">
          <Button v-if="pending && isOwner" class="w-full" :disabled="!minimumReached || !!command"
            @click="perform('start')">
            {{ command === 'start' ? 'Iniciando…' : 'Iniciar partida' }}
          </Button>
          <section v-if="canCancel" class="rounded-xl border border-border bg-card p-5">
            <Button v-if="confirmation !== 'cancel'" variant="outline" :disabled="!!command || joiningMatchId !== null"
              @click="confirmation = 'cancel'">Cancelar
              partida</Button>
            <template v-else>
              <p class="mb-3 text-sm">La partida se cerrará para todos sin ganador.</p>
              <Button variant="destructive" size="sm" :disabled="!!command || joiningMatchId !== null"
                @click="perform('cancel')">Confirmar
                cancelación</Button>
              <Button variant="ghost" size="sm" :disabled="!!command" @click="confirmation = null">Volver</Button>
            </template>
          </section>
          <section v-if="canShare && inviteLink" class="rounded-xl border border-border bg-card p-5"
            aria-labelledby="invite-heading">
            <h2 id="invite-heading" class="font-bold tracking-[-0.02em]">Invitar jugadores</h2>
            <Input class="mt-3 font-mono text-xs" :model-value="inviteLink" readonly aria-label="Enlace de invitación"
              @focus="selectInviteInput" />
            <Button class="mt-2 w-full" variant="outline" size="sm" @click="copyInviteLink">
              <Check v-if="copied" :size="16" />
              <Copy v-else :size="16" />
              {{ copied ? 'Copiado' : 'Copiar enlace' }}
            </Button>
            <p v-if="copyError" role="alert" class="mt-2 text-xs font-medium text-danger">
              {{ copyError }}
            </p>
          </section>

          <section class="rounded-xl border border-border bg-card p-5" aria-labelledby="details-heading">
            <h2 id="details-heading" class="font-bold tracking-[-0.02em]">Detalles</h2>
            <dl class="mt-3 divide-y divide-border text-sm">
              <div class="flex items-baseline justify-between gap-4 py-2">
                <dt class="text-muted-foreground">Estado</dt>
                <dd class="font-semibold">{{ matchStatusLabel(match.status) }}</dd>
              </div>
              <div class="flex items-baseline justify-between gap-4 py-2">
                <dt class="text-muted-foreground">Visibilidad</dt>
                <dd class="font-semibold">{{ matchVisibilityLabel(match.visibility) }}</dd>
              </div>
              <div class="flex items-baseline justify-between gap-4 py-2">
                <dt class="text-muted-foreground">Jugadores</dt>
                <dd class="font-semibold">{{ capacity }}</dd>
              </div>
              <div v-for="setting in match.configurations" :key="setting.id" class="flex justify-between gap-4 py-2">
                <dt class="text-muted-foreground">{{ setting.displayName }}</dt>
                <dd class="break-all font-semibold">
                  {{ setting.optionDisplayName ?? setting.value }}
                </dd>
              </div>
            </dl>
          </section>
        </aside>
      </div>

      <p v-if="started && player?.abandonedAt" role="status">
        Abandonaste la partida. Podrás consultar el resultado cuando termine.
      </p>
      <section v-if="closed" class="rounded-xl border border-border bg-surface p-5" aria-labelledby="closed-heading">
        <h2 id="closed-heading" class="font-semibold">
          {{ match.status === MatchStatus.Canceled ? 'Partida cancelada' : 'Partida finalizada' }}
        </h2>
        <p class="mt-1 text-sm text-muted-foreground">
          {{ winner || 'Podés volver al juego para buscar otra partida.' }}
        </p>
      </section>
      <JoinMatchDialog v-model:open="joinOpen" :match="joinMatch" @joined="finishJoin" />
    </template>
  </div>
</template>

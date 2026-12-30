<script setup lang="ts">
  import { computed, onBeforeUnmount, shallowRef, watch } from 'vue'
  import { isAxiosError } from 'axios'
  import { RouterLink, useRoute, useRouter } from 'vue-router'
  import { toast } from 'vue-sonner'
  import { useAuthStore } from '@/features/auth/stores/authStore'
  import { gamesApi } from '@/features/games/api/gamesApi'
  import { getGameVisual } from '@/features/games/lib/presentation'
  import { Button } from '@/shared/ui/components/button'
  import { matchesApi } from '../api/matchesApi'
  import { boardPlayer } from '../lib/boardAccess'
  import { matchError, startFailureMessage } from '../lib/errors'
  import {
    capacityLabel,
    getJoinAvailability,
    isParticipant,
    ownerParticipant,
  } from '../lib/presentation'
  import { ParticipantType, type MatchDto } from '../types'

  const route = useRoute()
  const router = useRouter()
  const auth = useAuthStore()
  const userId = computed(() => auth.user?.id ?? (Number(auth.claims?.sub) || null))
  const code = computed(() => (typeof route.query.code === 'string' ? route.query.code.trim() : ''))
  const matchIdHint = computed(() => {
    const hint = typeof route.query.matchId === 'string' ? Number(route.query.matchId) : 0
    return Number.isSafeInteger(hint) && hint > 0 ? hint : null
  })
  const preview = shallowRef<MatchDto | null>(null)
  const relatedGameId = shallowRef<number | null>(null)
  const gameName = shallowRef('')
  const loading = shallowRef(true)
  const joining = shallowRef(false)
  const problem = shallowRef('')
  const retryPreview = shallowRef(false)

  const owner = computed(() => (preview.value ? ownerParticipant(preview.value) : null))
  const availability = computed(() =>
    preview.value
      ? getJoinAvailability(preview.value, preview.value.maxPlayers, userId.value)
      : null,
  )
  const otherMatches = computed(() =>
    relatedGameId.value
      ? { name: 'GameInfo', params: { gameId: relatedGameId.value }, query: { tab: 'matches' } }
      : { name: 'Matches' },
  )

  let attempt = 0

  function openMatch(match: MatchDto) {
    return router.replace({
      name: boardPlayer(match, userId.value) ? 'MatchPlay' : 'MatchWaiting',
      params: { matchId: match.id },
    })
  }

  async function loadPreview() {
    const current = ++attempt
    const inviteCode = code.value
    const hint = matchIdHint.value
    loading.value = !!inviteCode
    joining.value = false
    preview.value = null
    relatedGameId.value = null
    gameName.value = ''
    problem.value = ''
    retryPreview.value = false
    if (!inviteCode) return

    try {
      const match = await matchesApi.previewInvitation(inviteCode)
      if (current !== attempt) return
      if (isParticipant(match, userId.value)) {
        await openMatch(match)
        return
      }

      preview.value = match
      relatedGameId.value = match.gameId
      gameName.value = getGameVisual(match).label
      loading.value = false
      const game = await gamesApi.show(match.gameId).catch(() => null)
      if (current === attempt && game) gameName.value = game.displayName
    } catch (caught) {
      if (current !== attempt) return
      const expired = isAxiosError(caught) && caught.response?.status === 404
      if (expired && hint !== null) {
        // El servidor puede haber retirado el enlace al iniciar la partida.
        const previous = await matchesApi.show(hint).catch(() => null)
        if (current !== attempt) return
        if (previous && isParticipant(previous, userId.value)) {
          await openMatch(previous)
          return
        }
        relatedGameId.value = previous?.gameId ?? null
      }
      retryPreview.value = !expired
      problem.value = expired ? 'Esta invitación ya no está disponible.' : matchError(caught)
    } finally {
      if (current === attempt) loading.value = false
    }
  }

  async function join() {
    if (joining.value || loading.value || !code.value || !availability.value?.allowed) return
    const current = attempt
    joining.value = true
    problem.value = ''
    try {
      const match = await matchesApi.joinByCode(code.value, { type: ParticipantType.Player })
      if (current !== attempt) return
      if (match.startErrorCode) toast.error(startFailureMessage)
      await openMatch(match)
    } catch (caught) {
      if (current === attempt) {
        problem.value = matchError(caught)
        const changed = isAxiosError(caught) && [404, 409].includes(caught.response?.status ?? 0)
        if (changed) preview.value = null
      }
    } finally {
      if (current === attempt) joining.value = false
    }
  }

  watch([code, matchIdHint, userId], loadPreview, { immediate: true })
  onBeforeUnmount(() => {
    attempt++
  })
</script>

<template>
  <div class="mx-auto w-full max-w-lg">
    <section
      class="space-y-4 rounded-xl border border-border bg-card p-5 sm:p-7"
      :aria-busy="loading || joining"
    >
      <h1 class="text-2xl font-bold tracking-[-0.025em]">
        {{ !code ? 'Enlace inválido' : preview ? gameName : 'Invitación a una partida' }}
      </h1>

      <p v-if="loading" role="status" class="text-sm text-muted-foreground">Cargando invitación…</p>
      <p v-else-if="!code" class="text-sm text-muted-foreground">
        Pedile a quien organizó la partida que te mande el enlace.
      </p>
      <div v-else-if="preview" class="space-y-1">
        <p>{{ owner ? `${owner.nickname} te invitó a jugar.` : 'Te invitaron a jugar.' }}</p>
        <p class="text-sm text-muted-foreground">
          {{ capacityLabel(preview, preview.maxPlayers) }}
        </p>
        <p v-if="!availability?.allowed" class="text-sm text-muted-foreground">
          {{ availability?.reason }}
        </p>
      </div>

      <p v-if="problem" role="alert" class="text-sm text-danger">{{ problem }}</p>
      <div v-if="!loading" class="flex flex-wrap gap-2">
        <Button v-if="availability?.allowed" :disabled="joining" @click="join">Unirse</Button>
        <Button v-if="retryPreview" variant="outline" @click="loadPreview">Reintentar</Button>
        <Button as-child :variant="availability?.allowed || retryPreview ? 'ghost' : 'outline'">
          <RouterLink :to="otherMatches">Ver otras partidas</RouterLink>
        </Button>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { Button } from '@/shared/ui/components/button'
import { boardPlayer } from '../lib/boardAccess'
import { getJoinAvailability, isParticipant } from '../lib/presentation'
import { MatchStatus, type MatchDto } from '../types'

const props = defineProps<{
  match: MatchDto
  currentUserId: number | null
  joiningMatchId: number | null
}>()
const emit = defineEmits<{ join: [match: MatchDto] }>()

const participant = computed(() => isParticipant(props.match, props.currentUserId))
const canOpenBoard = computed(() => !!boardPlayer(props.match, props.currentUserId))
const availability = computed(() =>
  getJoinAvailability(props.match, props.match.maxPlayers, props.currentUserId),
)
const actionLabel = computed(() => {
  if (props.match.status === MatchStatus.Pending) return 'Ir a la sala de espera'
  if (!canOpenBoard.value) return 'Ver detalle'
  return props.match.status === MatchStatus.Started ? 'Retomar partida' : 'Ver resultado'
})
</script>

<template>
  <Button v-if="participant" as-child size="sm" class="max-w-full">
    <RouterLink :to="{ name: canOpenBoard ? 'MatchPlay' : 'MatchWaiting', params: { matchId: match.id } }">
      {{ actionLabel }}
    </RouterLink>
  </Button>
  <Button v-else-if="availability.allowed" size="sm" :disabled="joiningMatchId !== null"
    :aria-busy="joiningMatchId === match.id" @click="emit('join', match)">
    Unirse
  </Button>
  <span v-else-if="match.status === MatchStatus.Pending" class="text-sm font-medium text-muted-foreground">
    {{ availability.reason }}
  </span>
</template>

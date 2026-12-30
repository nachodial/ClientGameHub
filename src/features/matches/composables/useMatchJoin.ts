import { onScopeDispose, shallowRef } from 'vue'
import { toast } from 'vue-sonner'
import { matchesApi } from '../api/matchesApi'
import { matchError, startFailureMessage } from '../lib/errors'
import { isPrivateMatch } from '../lib/presentation'
import { ParticipantType, type MatchDto } from '../types'

/** Gestiona el ingreso directo y la apertura del diálogo si la partida requiere contraseña. */
export function useMatchJoin({
  onJoined,
  onError = toast.error,
}: {
  onJoined: (match: MatchDto) => void | Promise<void>
  onError?: (message: string) => void
}) {
  const joinOpen = shallowRef(false)
  const joinMatch = shallowRef<MatchDto | null>(null)
  const joiningMatchId = shallowRef<number | null>(null)
  let attempt = 0

  function resetJoin() {
    attempt++
    joinOpen.value = false
    joinMatch.value = null
    joiningMatchId.value = null
  }
  onScopeDispose(resetJoin)

  async function finishJoin(match: MatchDto) {
    joinOpen.value = false
    if (match.startErrorCode) toast.error(startFailureMessage)
    await onJoined(match)
  }

  async function join(match: MatchDto) {
    if (joiningMatchId.value !== null || joinOpen.value) return
    if (isPrivateMatch(match)) {
      joinMatch.value = match
      joinOpen.value = true
      return
    }

    const current = ++attempt
    joiningMatchId.value = match.id
    try {
      const updated = await matchesApi.join(match.id, {
        type: ParticipantType.Player,
        password: null,
      })
      if (current !== attempt) return
      if (!updated.startErrorCode) toast.success('Te uniste a la partida.')
      await finishJoin(updated)
    } catch (caught) {
      if (current === attempt) onError(matchError(caught))
    } finally {
      if (current === attempt) joiningMatchId.value = null
    }
  }

  return { joinOpen, joinMatch, joiningMatchId, join, finishJoin, resetJoin }
}

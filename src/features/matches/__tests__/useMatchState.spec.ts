import { effectScope } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { MatchHubClient } from '@/shared/lib/realtime/matchHubClient'
import { useMatchState } from '../composables/useMatchState'
import { MatchStatus } from '../types'

describe('Envío y recuperación de jugadas', () => {
  afterEach(() => vi.restoreAllMocks())
  it('bloquea el doble envío y espera confirmación incluso si se resuelve la invocación', async () => {
    const proto = MatchHubClient.prototype
    vi.spyOn(proto, 'connect').mockResolvedValue()
    vi.spyOn(proto, 'disconnect').mockResolvedValue()
    vi.spyOn(proto, 'status', 'get').mockReturnValue('connected')
    const listen = vi.spyOn(proto, 'onStateUpdated')
    const rejected = vi.spyOn(proto, 'onActionRejected')
    const send = vi.spyOn(proto, 'sendAction').mockResolvedValue(null)
    const scope = effectScope()
    try {
      const session = scope.run(() =>
        useMatchState(
          () => 42,
          () => 1,
          vi.fn(),
          vi.fn(),
        ),
      )!
      const state = {
        revision: 1,
        status: MatchStatus.Started,
        state: {},
        activeSeats: [1],
        result: null,
      }
      const update = listen.mock.calls[0]![0]
      const reject = rejected.mock.calls[0]![0]
      update(state)
      session.send('PlacePiece', { column: 1 }, 1)
      await Promise.resolve()
      update(state)
      session.send('PlacePiece', { column: 1 }, 1)
      expect(send).toHaveBeenCalledTimes(1)
      reject({ code: 'core.conflict', message: '' })
      session.send('PlacePiece', { column: 1 }, 1)
      expect(send).toHaveBeenCalledTimes(1)
      update({ ...state, revision: 2 })
      session.send('PlacePiece', { column: 2 }, 1)
      expect(send).toHaveBeenCalledTimes(1)
      session.send('PlacePiece', { column: 2 }, 2)
      expect(send).toHaveBeenLastCalledWith('PlacePiece', { column: 2 }, 2)
      reject({ code: 'connect-four.column_full', message: '' })
      expect(session.synced.value).toBe(true)
      expect(session.sending.value).toBe(false)
      expect(session.rejection.value).toBe('connect-four.column_full')
    } finally {
      scope.stop()
    }
  })
})

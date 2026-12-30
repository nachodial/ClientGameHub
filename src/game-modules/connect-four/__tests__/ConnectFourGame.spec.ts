import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import ConnectFourGame from '../ConnectFourGame.vue'
import type { GameInput } from '../../contracts'
import { resolveGame } from '../../registry'

function game(): GameInput {
  return {
    participants: [
      { id: 1, userId: 9, seat: 1, nickname: 'Sol', type: 0, avatar: null, abandonedAt: null },
    ],
    configurations: [],
    seat: 1,
    enabled: true,
    rejection: '',
    send: vi.fn(),
    snapshot: {
      revision: 4,
      status: 1,
      result: null,
      activeSeats: [1],
      state: { boardState: Array.from({ length: 6 }, () => Array<number>(7).fill(0)), turn: 1 },
    },
  }
}

describe('4 en línea', () => {
  it('carga solo la pareja registrada', async () => {
    expect((await resolveGame('connect-four', 1)?.())?.default).toBe(ConnectFourGame)
    expect(resolveGame('connect-four', 2)).toBeUndefined()
    expect(resolveGame('chess', 1)).toBeUndefined()
  })
  it('envía la columna y revisión visibles y espera el tablero confirmado', async () => {
    const input = game()
    const wrapper = mount(ConnectFourGame, { props: { input } })
    await wrapper.get('[aria-label="Soltar ficha en columna 4"]').trigger('click')
    expect(input.send).toHaveBeenCalledWith('PlacePiece', { column: 3 }, 4)
    expect(wrapper.findAll('[data-piece="1"]')).toHaveLength(0)
    await wrapper.setProps({ input: { ...input, enabled: false } })
    expect(wrapper.findAll('button:disabled')).toHaveLength(7)
  })
  it('rechaza estados incompatibles y bloquea columnas llenas', async () => {
    const input = game()
    const rows = Array.from({ length: 6 }, () => [1, 0, 0, 0, 0, 0, 0])
    const wrapper = mount(ConnectFourGame, {
      props: {
        input: { ...input, snapshot: { ...input.snapshot, state: { boardState: rows, turn: 2 } } },
      },
    })
    expect(wrapper.get('button').attributes('disabled')).toBeDefined()
    await wrapper.setProps({
      input: { ...input, snapshot: { ...input.snapshot, state: { boardState: [], turn: 1 } } },
    })
    expect(wrapper.get('[role="alert"]').text()).toContain('leer el tablero')
    expect(wrapper.find('button').exists()).toBe(false)
  })

  it('muestra las fichas y la línea ganadora del tablero final sin controles de jugada', async () => {
    const input = game()
    const rows = Array.from({ length: 6 }, () => Array<number>(7).fill(0))
    rows[5] = [1, 1, 1, 1, 0, 0, 0]
    const wrapper = mount(ConnectFourGame, { props: { input } })
    await wrapper.setProps({
      input: {
        ...input,
        enabled: false,
        snapshot: {
          status: 2,
          revision: 5,
          activeSeats: [],
          result: { reason: 0, winnerSeats: [1] },
          state: { boardState: rows, turn: 2 },
        },
      },
    })

    expect(wrapper.get('#final-board-title').text()).toBe('Tablero final')
    expect(wrapper.get('table').attributes('aria-label')).toBe('Fichas del tablero final')
    expect(wrapper.findAll('button')).toHaveLength(0)
    expect(wrapper.findAll('.cell.win')).toHaveLength(4)
    await wrapper.get('.column').trigger('click')
    expect(input.send).not.toHaveBeenCalled()
  })
})

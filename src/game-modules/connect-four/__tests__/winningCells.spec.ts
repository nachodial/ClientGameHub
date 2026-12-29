import { describe, expect, it } from 'vitest'
import { winningCells } from '../winningCells'
describe('línea ganadora', () => {
  it.each([
    [0, 1, 0, 0],
    [1, 0, 1, 2],
    [1, 1, 2, 0],
    [1, -1, 0, 5],
  ])('resalta cuatro fichas en la dirección %i,%i', (dx, dy, x, y) => {
    const rows = Array.from({ length: 6 }, () => Array<number>(7).fill(0))
    const cells = new Set<number>()
    for (let n = 0; n < 4; n++) {
      rows[y + n * dy]![x + n * dx] = 2
      cells.add((y + n * dy) * 7 + x + n * dx)
    }
    expect(winningCells(rows, 2)).toEqual(cells)
    expect(winningCells(rows, 1).size).toBe(0)
    expect(winningCells(rows, undefined).size).toBe(0)
  })
})

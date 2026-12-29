/** Solo resalta líneas del asiento que el servidor declaró ganador. */
export function winningCells(rows: number[][], seat: number | undefined) {
  const cells = new Set<number>()
  if (!seat) return cells
  for (const [y, row] of rows.entries()) {
    for (const [x, cell] of row.entries()) {
      if (cell !== seat) continue
      for (const [dx, dy] of [
        [1, 0],
        [0, 1],
        [1, 1],
        [1, -1],
      ] as const) {
        if ([1, 2, 3].every((n) => rows[y + n * dy]?.[x + n * dx] === seat)) {
          for (const n of [0, 1, 2, 3]) cells.add((y + n * dy) * 7 + x + n * dx)
        }
      }
    }
  }
  return cells
}

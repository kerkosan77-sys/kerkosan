/**
 * Circles the player draws on a board with right-clicks (in every game but Minesweeper, where the
 * right button plants flags). Right-click a cell: a circle in the first color; right-click it again:
 * the next color, and after the last color the circle goes. Right-clicking off the cells, or any left
 * click on the board, wipes them all.
 */

/** Cell code → its circle's color (an index into CIRCLE_COLORS). */
export type Circles = Readonly<Record<string, number>>

/** The colors a circle goes through, one per right-click: green, red, blue, yellow, purple. */
export const CIRCLE_COLORS = ['#2ea043', '#e5483b', '#2f81f7', '#f2b705', '#a371f7'] as const

export const NO_CIRCLES: Circles = {}

/** `circles` after a right-click on `cell`. */
export function cycleCircle(circles: Circles, cell: string): Circles {
  const current = circles[cell]
  const next: Record<string, number> = { ...circles }
  if (current === undefined) next[cell] = 0
  else if (current < CIRCLE_COLORS.length - 1) next[cell] = current + 1
  else delete next[cell]
  return next
}

export function circleColor(index: number): string {
  return CIRCLE_COLORS[((index % CIRCLE_COLORS.length) + CIRCLE_COLORS.length) % CIRCLE_COLORS.length]
}

export interface Grid {
  /** Where the first column / row starts. */
  left: number
  top: number
  /** One cell's size. */
  cell: number
  columns: number
  rows: number
}

/** The cell (column and row on screen) under a point, or null off the grid. */
export function gridCellAt(x: number, y: number, grid: Grid): { col: number; row: number } | null {
  const col = Math.floor((x - grid.left) / grid.cell)
  const row = Math.floor((y - grid.top) / grid.cell)
  if (!Number.isFinite(col) || !Number.isFinite(row)) return null
  if (col < 0 || row < 0 || col >= grid.columns || row >= grid.rows) return null
  return { col, row }
}

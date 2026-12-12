/**
 * The coach of Sayı Birleştir: it looks two moves ahead (every place and value the new tile could
 * take in between, weighted by how likely it is) and picks the move that keeps the board best. A
 * board is good when it has empty squares, its numbers grow steadily towards one edge, neighbours
 * are close in value (easy to merge) and the biggest tile sits in a corner.
 */
import { DIRECTIONS, DIRECTION_LABELS, gridOf, slideGrid, type Direction, type MergeBoard } from './logic'

const log2 = (value: number) => (value === 0 ? 0 : Math.log2(value))

function corners(size: number): number[] {
  return [0, size - 1, size * (size - 1), size * size - 1]
}

/** How good a board is for the player (higher is better). */
export function boardScore(grid: number[], size: number): number {
  let empty = 0
  let max = 0
  for (const value of grid) {
    if (value === 0) empty++
    if (value > max) max = value
  }
  // Numbers rising steadily along each row and column, whichever way.
  let mono = 0
  let smooth = 0
  for (let a = 0; a < size; a++) {
    let upRow = 0
    let downRow = 0
    let upCol = 0
    let downCol = 0
    for (let b = 0; b + 1 < size; b++) {
      const r1 = log2(grid[a * size + b])
      const r2 = log2(grid[a * size + b + 1])
      if (r1 > r2) downRow += r1 - r2
      else upRow += r2 - r1
      const c1 = log2(grid[b * size + a])
      const c2 = log2(grid[(b + 1) * size + a])
      if (c1 > c2) downCol += c1 - c2
      else upCol += c2 - c1
      if (r1 && r2) smooth -= Math.abs(r1 - r2)
      if (c1 && c2) smooth -= Math.abs(c1 - c2)
    }
    mono -= Math.min(upRow, downRow) + Math.min(upCol, downCol)
  }
  const cornerBonus = corners(size).some((cell) => grid[cell] === max) ? log2(max) : 0
  return empty * 2.7 + mono * 1.0 + smooth * 0.1 + cornerBonus * 1.0
}

/** The expected score after the new tile appears and the player answers with their best move. */
function chance(grid: number[], size: number, depth: number): number {
  const empties: number[] = []
  grid.forEach((value, cell) => value === 0 && empties.push(cell))
  if (empties.length === 0) return best(grid, size, depth).score
  // With many empty squares, a few of them stand for all (the search stays quick on big boards).
  const step = Math.max(1, Math.floor(empties.length / 8))
  let total = 0
  let weight = 0
  for (let k = 0; k < empties.length; k += step) {
    const cell = empties[k]
    for (const [value, p] of [
      [2, 0.9],
      [4, 0.1],
    ]) {
      grid[cell] = value
      total += p * best(grid, size, depth).score
      weight += p
      grid[cell] = 0
    }
  }
  return total / weight
}

function best(grid: number[], size: number, depth: number): { score: number; direction: Direction | null } {
  let top = -Infinity
  let choice: Direction | null = null
  for (const direction of DIRECTIONS) {
    const slid = slideGrid(grid, size, direction)
    if (!slid) continue
    const score = depth <= 1 ? boardScore(slid.grid, size) + slid.gained * 0.02 : chance(slid.grid, size, depth - 1) + slid.gained * 0.02
    if (score > top) {
      top = score
      choice = direction
    }
  }
  // No move left: as bad as it gets.
  return { score: choice === null ? -1e6 : top, direction: choice }
}

export interface MergeHint {
  direction: Direction
  text: string
}

/** The coach's move and why, or null when no move is left. */
export function findMergeHint(board: MergeBoard): MergeHint | null {
  const grid = gridOf(board)
  const size = board.size
  const empties = grid.filter((value) => value === 0).length
  // Looking further ahead when the board is nearly full, where one wrong move ends the game.
  const depth = empties <= 3 && size <= 4 ? 3 : 2
  const choice = best(grid.slice(), size, depth).direction
  if (!choice) return null
  const playable = DIRECTIONS.filter((direction) => slideGrid(grid, size, direction))
  return { direction: choice, text: hintText(grid, size, choice, playable.length) }
}

function hintText(grid: number[], size: number, direction: Direction, playable: number): string {
  const slid = slideGrid(grid, size, direction)!
  const max = Math.max(...grid)
  const cornerBefore = corners(size).some((cell) => grid[cell] === max)
  const cornerAfter = corners(size).some((cell) => slid.grid[cell] === max * 2 || slid.grid[cell] === max)
  const emptyBefore = grid.filter((value) => value === 0).length
  const emptyAfter = slid.grid.filter((value) => value === 0).length
  const parts: string[] = []
  if (playable === 1) parts.push('Oynanabilecek tek yön bu')
  if (slid.merges > 0) parts.push(`${slid.merges} birleşme yapar (+${slid.gained} puan)`)
  if (cornerAfter) parts.push(cornerBefore ? `en büyük taşın (${max}) köşede kalır` : `en büyük taşın (${max}) köşeye gider`)
  if (emptyAfter > emptyBefore) parts.push(`${emptyAfter - emptyBefore} kare boşalır`)
  if (parts.length === 0) parts.push('tahta en düzenli böyle kalır; sonraki hamlede birleşme fırsatı açılır')
  const reasons = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} ve ${parts[parts.length - 1]}` : parts[0]
  return `Önerim: ${DIRECTION_LABELS[direction]}. ${reasons[0].toLocaleUpperCase('tr-TR')}${reasons.slice(1)}.`
}

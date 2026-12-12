/**
 * Sudoku: fill the 9×9 grid so that every row, every column and every 3×3 box holds 1 to 9 once.
 * Puzzles are made here: a full grid is filled at random, then numbers are taken away (in pairs
 * that mirror each other through the centre) as long as the puzzle keeps exactly one solution and
 * can still be solved step by step with the two plain techniques the hints explain (a square where
 * only one number fits, and a number that fits only one square of a row, column or box).
 * A grid is 81 numbers, row by row; 0 is an empty square.
 */

export interface SudokuLevel {
  id: number
  name: string
  /** Numbers given at the start (Zor gives as few as the rules above allow). */
  clues: number
}

export const SUDOKU_LEVELS: SudokuLevel[] = [
  { id: 1, name: 'Çok kolay', clues: 46 },
  { id: 2, name: 'Kolay', clues: 38 },
  { id: 3, name: 'Orta', clues: 32 },
  { id: 4, name: 'Zor', clues: 24 },
]

export const sudokuLevelById = (id: number): SudokuLevel => SUDOKU_LEVELS.find((level) => level.id === id) ?? SUDOKU_LEVELS[1]

export type Random = () => number

export const rowOf = (cell: number) => Math.floor(cell / 9)
export const colOf = (cell: number) => cell % 9
export const boxOf = (cell: number) => Math.floor(rowOf(cell) / 3) * 3 + Math.floor(colOf(cell) / 3)

export type UnitKind = 'row' | 'col' | 'box'

/** The squares of each row, column and box. */
export const UNITS: Record<UnitKind, number[][]> = {
  row: Array.from({ length: 9 }, (_, r) => Array.from({ length: 9 }, (_, c) => r * 9 + c)),
  col: Array.from({ length: 9 }, (_, c) => Array.from({ length: 9 }, (_, r) => r * 9 + c)),
  box: Array.from({ length: 9 }, (_, b) =>
    Array.from({ length: 9 }, (_, k) => (Math.floor(b / 3) * 3 + Math.floor(k / 3)) * 9 + (b % 3) * 3 + (k % 3)),
  ),
}

/** The 20 squares that share a row, column or box with each square. */
export const PEERS: number[][] = Array.from({ length: 81 }, (_, cell) => {
  const peers = new Set<number>([...UNITS.row[rowOf(cell)], ...UNITS.col[colOf(cell)], ...UNITS.box[boxOf(cell)]])
  peers.delete(cell)
  return [...peers]
})

const ALL = 0b1111111110 // bits 1..9

const bitCount = (mask: number) => {
  let n = 0
  for (let m = mask; m; m &= m - 1) n++
  return n
}

export const digitsOf = (mask: number): number[] => [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((d) => mask & (1 << d))

/** The numbers that can still go on a square (as bits 1..9). */
export function candidatesOf(grid: number[], cell: number): number {
  let used = 0
  for (const peer of PEERS[cell]) used |= 1 << grid[peer]
  return ALL & ~used
}

function shuffled<T>(items: T[], random: Random): T[] {
  const out = items.slice()
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

/**
 * Counts the solutions up to `limit` (backtracking, the square with fewest choices first).
 * With `random`, choices are tried in random order (to fill a new grid).
 */
export function solve(puzzle: number[], limit = 2, random?: Random): { count: number; solution: number[] | null } {
  const grid = puzzle.slice()
  let count = 0
  let solution: number[] | null = null
  const search = (): boolean => {
    let bestCell = -1
    let bestMask = 0
    let bestCount = 10
    for (let cell = 0; cell < 81; cell++) {
      if (grid[cell] !== 0) continue
      const mask = candidatesOf(grid, cell)
      const n = bitCount(mask)
      if (n === 0) return false
      if (n < bestCount) {
        bestCount = n
        bestCell = cell
        bestMask = mask
        if (n === 1) break
      }
    }
    if (bestCell === -1) {
      count++
      if (!solution) solution = grid.slice()
      return count >= limit
    }
    const digits = random ? shuffled(digitsOf(bestMask), random) : digitsOf(bestMask)
    for (const digit of digits) {
      grid[bestCell] = digit
      if (search()) return true
    }
    grid[bestCell] = 0
    return false
  }
  // A puzzle that breaks the rules already has no solution.
  for (let cell = 0; cell < 81; cell++) {
    if (puzzle[cell] !== 0 && PEERS[cell].some((peer) => puzzle[peer] === puzzle[cell])) return { count: 0, solution: null }
  }
  search()
  return { count, solution }
}

export interface SinglesStep {
  cell: number
  digit: number
  /** naked: only this number fits the square; hidden: the number fits only this square of the unit. */
  kind: 'naked' | 'hidden'
  unit?: UnitKind
}

/** The next step a person can find without guessing, or null. */
export function findSingle(grid: number[]): SinglesStep | null {
  const cands = grid.map((value, cell) => (value === 0 ? candidatesOf(grid, cell) : 0))
  const hidden = (unit: UnitKind): SinglesStep | null => {
    for (const cells of UNITS[unit]) {
      for (let digit = 1; digit <= 9; digit++) {
        const bit = 1 << digit
        let spot = -1
        let spots = 0
        for (const cell of cells) {
          if (grid[cell] === digit) {
            spots = -1
            break
          }
          if (cands[cell] & bit) {
            spot = cell
            spots++
          }
        }
        if (spots === 1) return { cell: spot, digit, kind: 'hidden', unit }
      }
    }
    return null
  }
  // A number with one place left in a box is the easiest to see, then a square with one number left.
  const boxStep = hidden('box')
  if (boxStep) return boxStep
  for (let cell = 0; cell < 81; cell++) {
    if (grid[cell] === 0 && bitCount(cands[cell]) === 1) return { cell, digit: digitsOf(cands[cell])[0], kind: 'naked' }
  }
  return hidden('row') ?? hidden('col')
}

/** Whether the puzzle can be finished with single steps alone. */
export function solvableWithSingles(puzzle: number[]): boolean {
  const grid = puzzle.slice()
  for (;;) {
    if (!grid.includes(0)) return true
    const step = findSingle(grid)
    if (!step) return false
    grid[step.cell] = step.digit
  }
}

export interface SudokuPuzzle {
  puzzle: number[]
  solution: number[]
}

/** A new puzzle of the level: one solution, solvable step by step. */
export function generatePuzzle(level: SudokuLevel, random: Random = Math.random): SudokuPuzzle {
  const solution = solve(new Array<number>(81).fill(0), 1, random).solution!
  const puzzle = solution.slice()
  let clues = 81
  // Squares go in mirrored pairs (the centre alone), so the puzzle looks balanced.
  const order = shuffled(
    Array.from({ length: 41 }, (_, i) => i),
    random,
  )
  for (const cell of order) {
    if (clues <= level.clues) break
    const pair = cell === 40 ? [40] : [cell, 80 - cell]
    if (clues - pair.length < level.clues - 1) continue
    const kept = pair.map((c) => puzzle[c])
    for (const c of pair) puzzle[c] = 0
    if (solve(puzzle, 2).count === 1 && solvableWithSingles(puzzle)) clues -= pair.length
    else pair.forEach((c, k) => (puzzle[c] = kept[k]))
  }
  return { puzzle, solution }
}

/** Squares that break a rule: the same number twice in a row, column or box. */
export function conflicts(grid: number[]): Set<number> {
  const out = new Set<number>()
  for (let cell = 0; cell < 81; cell++) {
    if (grid[cell] === 0) continue
    for (const peer of PEERS[cell]) if (grid[peer] === grid[cell]) out.add(cell)
  }
  return out
}

const UNIT_WORDS: Record<UnitKind, { in: string; of: string; others: string }> = {
  row: { in: 'satırda', of: 'satırın', others: 'sütununda ya da kutusunda' },
  col: { in: 'sütunda', of: 'sütunun', others: 'satırında ya da kutusunda' },
  box: { in: 'kutuda', of: 'kutunun', others: 'satırında ya da sütununda' },
}

export interface SudokuHint {
  /** The square the hint is about. */
  cell: number
  /** The number that goes there (null when the hint is about a wrong number). */
  digit: number | null
  /** Squares to light up: the row, column or box the reasoning uses. */
  area: number[]
  /** Squares whose numbers the reasoning uses. */
  clues: number[]
  text: string
}

/** The coach's hint: first a wrong number, then the easiest next step, with the reason. */
export function findSudokuHint(values: number[], solution: number[]): SudokuHint | null {
  const wrong = values.findIndex((value, cell) => value !== 0 && value !== solution[cell])
  if (wrong >= 0) {
    const value = values[wrong]
    const clash = PEERS[wrong].find((peer) => values[peer] === value)
    if (clash !== undefined) {
      const unit: UnitKind = rowOf(clash) === rowOf(wrong) ? 'row' : colOf(clash) === colOf(wrong) ? 'col' : 'box'
      return {
        cell: wrong,
        digit: null,
        area: unitOf(wrong, unit),
        clues: [clash],
        text: `Bu karedeki ${value} kurala uymuyor: aynı ${UNIT_WORDS[unit].in} başka bir ${value} daha var. Onu sil.`,
      }
    }
    return {
      cell: wrong,
      digit: null,
      area: [],
      clues: [],
      text: `Bu karedeki ${value} yanlış: şimdilik bir kuralı bozmuyor ama çözüme uymuyor, ileride bir yerde çıkmaza sokar. Onu sil.`,
    }
  }
  if (!values.includes(0)) return null
  const step = findSingle(values)
  if (!step) {
    // Not reachable in puzzles made here (they are solvable step by step); kept for safety.
    const cell = values.findIndex((value) => value === 0)
    return { cell, digit: solution[cell], area: [], clues: [], text: `Buraya ${solution[cell]} gelir.` }
  }
  const { cell, digit } = step
  if (step.kind === 'naked') {
    const clues = PEERS[cell].filter((peer) => values[peer] !== 0)
    const area = [...new Set([...UNITS.row[rowOf(cell)], ...UNITS.col[colOf(cell)], ...UNITS.box[boxOf(cell)]])]
    return {
      cell,
      digit,
      area,
      clues,
      text: `Bu kareye yalnızca ${digit} gelebilir: satırında, sütununda ve kutusunda ${digit} dışındaki bütün sayılar (1-9) zaten var.`,
    }
  }
  const unit = step.unit!
  const area = unitOf(cell, unit)
  // The same number elsewhere that rules out the other empty squares of the unit.
  const blockers = new Set<number>()
  for (const other of area) {
    if (other === cell || values[other] !== 0) continue
    const blocker = PEERS[other].find((peer) => values[peer] === digit)
    if (blocker !== undefined) blockers.add(blocker)
  }
  const words = UNIT_WORDS[unit]
  return {
    cell,
    digit,
    area,
    clues: [...blockers],
    text: `Bu ${words.in} ${digit} yalnızca buraya gelebilir: ${words.of} diğer boş karelerinin her birinin ${words.others} zaten bir ${digit} var.`,
  }
}

function unitOf(cell: number, unit: UnitKind): number[] {
  return unit === 'row' ? UNITS.row[rowOf(cell)] : unit === 'col' ? UNITS.col[colOf(cell)] : UNITS.box[boxOf(cell)]
}

/** Kept between visits: the puzzle in progress. */
export interface SavedSudoku {
  level: number
  puzzle: number[]
  solution: number[]
  values: number[]
  /** Pencil marks of each square, as bits 1..9. */
  notes: number[]
  mistakes: number
  hints: number
  /** Seconds spent so far. */
  seconds: number
}

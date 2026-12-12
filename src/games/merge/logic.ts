/**
 * Sayı Birleştir: every move slides all the tiles one way (up, down, left or right). Two tiles with
 * the same number that meet become one tile with their sum, and the sum is added to the score.
 * After every move that changes the board a new tile (2, sometimes 4) appears on an empty square.
 * The aim is to build the level's target tile; the game ends when no move changes the board.
 * Boards are plain values: every move returns a new board.
 */

export type Direction = 'up' | 'down' | 'left' | 'right'

export const DIRECTIONS: Direction[] = ['up', 'down', 'left', 'right']

export const DIRECTION_LABELS: Record<Direction, string> = {
  up: '⬆ Yukarı',
  down: '⬇ Aşağı',
  left: '⬅ Sola',
  right: '➡ Sağa',
}

export interface MergeLevel {
  id: number
  name: string
  /** Squares on a side. */
  size: number
  /** The tile to build. */
  target: number
}

export const MERGE_LEVELS: MergeLevel[] = [
  { id: 1, name: 'Kolay', size: 5, target: 2048 },
  { id: 2, name: 'Normal', size: 4, target: 2048 },
  { id: 3, name: 'Zor', size: 3, target: 256 },
]

export const mergeLevelById = (id: number): MergeLevel => MERGE_LEVELS.find((level) => level.id === id) ?? MERGE_LEVELS[1]

/** A numbered tile. Its id stays the same while it slides, so the board can animate it. */
export interface Tile {
  id: number
  value: number
  /** Square: row * size + col. */
  cell: number
}

export interface MergeBoard {
  size: number
  tiles: Tile[]
  score: number
  /** Moves made. */
  moves: number
  nextId: number
}

/** What a move did, for the animation: tiles that slid into another and vanished, tiles born from a merge, the new tile. */
export interface MoveResult {
  board: MergeBoard
  /** The tiles that were merged away, at the square they slid to. */
  ghosts: Tile[]
  /** Ids of the tiles made by merges. */
  merged: number[]
  /** Id of the tile that appeared after the move, or null (no empty square). */
  spawned: number | null
  /** Points this move earned. */
  gained: number
}

export type Random = () => number

/** The squares of each line, starting from the edge the tiles slide towards. */
export function linesOf(size: number, direction: Direction): number[][] {
  const lines: number[][] = []
  for (let a = 0; a < size; a++) {
    const line: number[] = []
    for (let b = 0; b < size; b++) {
      const k = direction === 'left' || direction === 'up' ? b : size - 1 - b
      line.push(direction === 'left' || direction === 'right' ? a * size + k : k * size + a)
    }
    lines.push(line)
  }
  return lines
}

export function emptyCells(board: Pick<MergeBoard, 'size' | 'tiles'>): number[] {
  const taken = new Set(board.tiles.map((tile) => tile.cell))
  const cells: number[] = []
  for (let cell = 0; cell < board.size * board.size; cell++) if (!taken.has(cell)) cells.push(cell)
  return cells
}

/** A new tile on a random empty square: a 2, or a 4 one time in ten. */
export function spawn(board: MergeBoard, random: Random = Math.random): { board: MergeBoard; id: number | null } {
  const cells = emptyCells(board)
  if (cells.length === 0) return { board, id: null }
  const cell = cells[Math.min(cells.length - 1, Math.floor(random() * cells.length))]
  const value = random() < 0.1 ? 4 : 2
  const id = board.nextId
  return { board: { ...board, tiles: [...board.tiles, { id, value, cell }], nextId: id + 1 }, id }
}

export function newMergeBoard(size: number, random: Random = Math.random): MergeBoard {
  let board: MergeBoard = { size, tiles: [], score: 0, moves: 0, nextId: 1 }
  board = spawn(board, random).board
  board = spawn(board, random).board
  return board
}

/** The tiles slid one way, without the new tile; null if nothing would move. */
export function slide(board: MergeBoard, direction: Direction): Omit<MoveResult, 'spawned'> | null {
  const byCell = new Map(board.tiles.map((tile) => [tile.cell, tile]))
  const tiles: Tile[] = []
  const ghosts: Tile[] = []
  const merged: number[] = []
  let nextId = board.nextId
  let gained = 0
  let moved = false
  for (const line of linesOf(board.size, direction)) {
    const items = line.map((cell) => byCell.get(cell)).filter((tile): tile is Tile => tile !== undefined)
    let slot = 0
    for (let i = 0; i < items.length; slot++) {
      const a = items[i]
      const b = items[i + 1]
      const cell = line[slot]
      if (b && a.value === b.value) {
        const value = a.value * 2
        ghosts.push({ ...a, cell }, { ...b, cell })
        const made = { id: nextId++, value, cell }
        tiles.push(made)
        merged.push(made.id)
        gained += value
        moved = true
        i += 2
      } else {
        if (a.cell !== cell) moved = true
        tiles.push({ ...a, cell })
        i += 1
      }
    }
  }
  if (!moved) return null
  return { board: { ...board, tiles, score: board.score + gained, moves: board.moves + 1, nextId }, ghosts, merged, gained }
}

/** A move: slide, then a new tile appears. Null if the move changes nothing. */
export function move(board: MergeBoard, direction: Direction, random: Random = Math.random): MoveResult | null {
  const slid = slide(board, direction)
  if (!slid) return null
  const { board: next, id } = spawn(slid.board, random)
  return { ...slid, board: next, spawned: id }
}

export function canMove(board: MergeBoard): boolean {
  return DIRECTIONS.some((direction) => slide(board, direction) !== null)
}

export function maxTile(board: Pick<MergeBoard, 'tiles'>): number {
  return board.tiles.reduce((max, tile) => Math.max(max, tile.value), 0)
}

/** The board as numbers, square by square (0 = empty). */
export function gridOf(board: Pick<MergeBoard, 'size' | 'tiles'>): number[] {
  const grid = new Array<number>(board.size * board.size).fill(0)
  for (const tile of board.tiles) grid[tile.cell] = tile.value
  return grid
}

/** A board from numbers (for tests and the coach). */
export function boardFromGrid(grid: number[], score = 0): MergeBoard {
  const size = Math.round(Math.sqrt(grid.length))
  const tiles: Tile[] = []
  grid.forEach((value, cell) => value > 0 && tiles.push({ id: tiles.length + 1, value, cell }))
  return { size, tiles, score, moves: 0, nextId: tiles.length + 1 }
}

/** Slides a board of numbers (fast, for the coach's search). */
export function slideGrid(grid: number[], size: number, direction: Direction): { grid: number[]; gained: number; merges: number } | null {
  const out = new Array<number>(grid.length).fill(0)
  let gained = 0
  let merges = 0
  let moved = false
  for (const line of linesOf(size, direction)) {
    let slot = 0
    let pending = 0
    for (const cell of line) {
      const value = grid[cell]
      if (value === 0) continue
      if (pending === value) {
        out[line[slot]] = value * 2
        gained += value * 2
        merges++
        slot++
        pending = 0
      } else {
        if (pending !== 0) {
          out[line[slot]] = pending
          slot++
        }
        pending = value
      }
    }
    if (pending !== 0) out[line[slot]] = pending
    for (const cell of line) if (out[cell] !== grid[cell]) moved = true
  }
  return moved ? { grid: out, gained, merges } : null
}

/** Kept between visits: the game in progress. */
export interface SavedMerge {
  level: number
  board: MergeBoard
  /** Hints or take-backs were used: the game does not count for the best score. */
  helped: boolean
  /** The target was reached (the message was shown once). */
  reached: boolean
}

import type { GameModule, Side } from './types'

/**
 * Well-known openings of a game, for the "Açılışlar" part of the lessons: each one is a line of
 * moves from the start with its name and idea. In chess the positions of these lines also make the
 * opening book: a move that keeps the game inside it is a "Kitap" move in the analysis.
 */

export interface Opening {
  /** Stable id: progress and links use it. */
  id: string
  name: string
  /** Other names ("Ruy Lopez"). */
  aka?: string
  group: string
  /** The game's own move codes (UCI in chess, "f5" in Reversi, "Q16" in Go). */
  moves: string[]
  /** How the moves are shown; worked out from the moves when missing. */
  labels?: string[]
  /** The side that chooses the opening: the learner plays it by default. */
  side: Side
  /** One to three short sentences: what the opening is about. */
  idea: string
  /** Notes on single moves, by ply (0 = the first move). */
  notes?: Record<number, string>
  /** One of the openings to learn first. */
  popular?: boolean
  /** A trap or a quick mate: taught so it can be used or avoided, not counted as book. */
  trap?: boolean
  /** Starting position when it is not the game's usual one (Go: its own board size). */
  start?: string
}

export interface OpeningGroup {
  id: string
  title: string
  text: string
}

export interface OpeningSet {
  /** A few sentences at the top of the list. */
  intro: string
  groups: OpeningGroup[]
  /** The openings, in the order they are listed; built on first use. */
  list(): Opening[]
  /** The same line seen from the board's symmetries (Reversi, Go), so a mirrored game is still named. */
  variants?(moves: string[], opening: Opening): string[][]
  /** The position without what does not matter for the opening (move counters in chess). */
  key?(position: string): string
  /** Moves along these lines are "Kitap" moves in the analysis (chess). */
  book?: boolean
}

export const openingStart = (game: GameModule, opening: Opening): string => opening.start ?? game.position(game.newState())

interface OpeningIndex {
  /** Last position of a line -> its opening (the first one listed wins). */
  named: Map<string, Opening>
  /** Every position along the lines that are not traps. */
  book: Set<string>
  /** Positions of each opening's own line: start, then after every move. */
  positions: Map<string, string[]>
}

const indexes = new Map<string, OpeningIndex>()

const keyOf = (set: OpeningSet, position: string) => (set.key ? set.key(position) : position)

/** Plays a line from `start`; null if a move cannot be played. `cache` keeps lines that share moves from being played twice. */
function playLine(game: GameModule, start: string, moves: string[], cache: Map<string, string | null>): string[] | null {
  const positions = [start]
  let position = start
  for (const move of moves) {
    const id = `${position}|${move}`
    let next = cache.get(id)
    if (next === undefined) {
      next = game.playAt(position, move)?.position ?? null
      cache.set(id, next)
    }
    if (!next) return null
    positions.push(next)
    position = next
  }
  return positions
}

/** Worked out once per game, the first time a name or a book move is needed. */
function indexFor(game: GameModule): OpeningIndex | null {
  const set = game.openings
  if (!set) return null
  const known = indexes.get(game.id)
  if (known) return known
  const index: OpeningIndex = { named: new Map(), book: new Set(), positions: new Map() }
  const cache = new Map<string, string | null>()
  for (const opening of set.list()) {
    const start = openingStart(game, opening)
    const lines = [opening.moves, ...(set.variants?.(opening.moves, opening) ?? [])]
    lines.forEach((moves, i) => {
      const positions = playLine(game, start, moves, cache)
      if (!positions) return
      if (i === 0) index.positions.set(opening.id, positions)
      const last = keyOf(set, positions[positions.length - 1])
      if (!index.named.has(last)) index.named.set(last, opening)
      if (!opening.trap) for (const position of positions) index.book.add(keyOf(set, position))
    })
  }
  indexes.set(game.id, index)
  return index
}

/** Positions of an opening's line: the start, then the position after each move (empty if it cannot be played). */
export function openingPositions(game: GameModule, opening: Opening): string[] {
  return indexFor(game)?.positions.get(opening.id) ?? []
}

/** How the moves of an opening are shown ("♘f3", "F5", "Q16"). */
export function openingLabels(game: GameModule, opening: Opening): string[] {
  if (opening.labels) return opening.labels
  const positions = openingPositions(game, opening)
  return opening.moves.map((move, i) => (positions[i] ? game.moveLabel(positions[i], move) : move))
}

/** Chess numbers a move of each side together ("1.e4 e5"); Go and Reversi number every stone. */
const pairedNumbers = (game: GameModule) => game.id === 'chess'

/** The label of move `i` with its number: "1.e4", "e5" in chess, "3. Q4" elsewhere. */
export function numberedLabel(game: GameModule, label: string, i: number): string {
  if (!pairedNumbers(game)) return `${i + 1}. ${label}`
  return i % 2 === 0 ? `${i / 2 + 1}.${label}` : label
}

/** "1.e4 e5 2.♘f3" in chess, "f5 d6 c3" in other games. */
export function openingMoveText(game: GameModule, opening: Opening, count = opening.moves.length): string {
  const labels = openingLabels(game, opening).slice(0, count)
  if (!pairedNumbers(game)) return labels.join(' ')
  return labels.map((label, i) => numberedLabel(game, label, i)).join(' ')
}

/**
 * The opening a game went into: the last of its positions that ends a known line, and how many moves
 * in it is. `positions` are the start and the position after each move.
 */
export function findOpening(game: GameModule, positions: string[]): { opening: Opening; ply: number } | null {
  const set = game.openings
  const index = indexFor(game)
  if (!set || !index) return null
  for (let ply = positions.length - 1; ply > 0; ply--) {
    const opening = index.named.get(keyOf(set, positions[ply]))
    if (opening) return { opening, ply }
  }
  return null
}

/**
 * A move that leads to a position of the known lines (chess only), also when the game got there in
 * another move order.
 */
export function isBookMove(game: GameModule, after: string): boolean {
  const set = game.openings
  if (!set?.book) return false
  const index = indexFor(game)
  return !!index && index.book.has(keyOf(set, after))
}

/** Openings that go on from this one (their line starts with all of its moves), nearest first. */
export function continuationsOf(game: GameModule, opening: Opening): Opening[] {
  const list = game.openings?.list() ?? []
  const starts = (other: Opening) =>
    other.id !== opening.id &&
    other.moves.length > opening.moves.length &&
    opening.moves.every((move, i) => other.moves[i] === move)
  const longer = list.filter(starts)
  // Only the next step: leave out lines that go on from another line in the list.
  return longer.filter((other) => !longer.some((middle) => middle !== other && middle.moves.length < other.moves.length && middle.moves.every((m, i) => other.moves[i] === m)))
}

/** The line this opening goes on from (the longest listed line its moves start with). */
export function parentOf(game: GameModule, opening: Opening): Opening | null {
  const list = game.openings?.list() ?? []
  let parent: Opening | null = null
  for (const other of list) {
    if (other.id === opening.id || other.moves.length >= opening.moves.length) continue
    if (!other.moves.every((move, i) => opening.moves[i] === move)) continue
    if (!parent || other.moves.length > parent.moves.length) parent = other
  }
  return parent
}

/** Clears the worked-out lines (tests). */
export function resetOpeningIndex(): void {
  indexes.clear()
}

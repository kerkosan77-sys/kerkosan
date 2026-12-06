import { isDue, startOfDay } from './leitner'

/**
 * Puzzles come in a mixed order that changes every day: the day (and the game) is the seed of the
 * shuffle, so the order stays the same all day (leaving and coming back finds the same puzzles)
 * and is different tomorrow. Puzzles from the same game are spread apart.
 */

/** How many puzzles "Günün bulmacaları" has when fewer are due for review. */
export const DAILY_SET_SIZE = 10

/** The local calendar day, "2026-12-06". */
export function dayKey(now: number): string {
  const date = new Date(now)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/** Repeatable random numbers (0 ≤ x < 1) from a text. */
export function seededRandom(seed: string): () => number {
  let h = 1779033703 ^ seed.length
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 3432918353)
    h = (h << 13) | (h >>> 19)
  }
  let state = h >>> 0
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/**
 * The puzzles shuffled with `seed`, then spread out: a puzzle never follows one from the same game
 * when a puzzle from another game can go between them (the game with the most puzzles left goes
 * first, so the last ones do not end up side by side).
 */
export function mixedOrder<T extends { gameId: string }>(puzzles: T[], seed: string): T[] {
  const random = seededRandom(seed)
  const rest = [...puzzles]
  for (let i = rest.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[rest[i], rest[j]] = [rest[j], rest[i]]
  }
  const left = new Map<string, number>()
  for (const puzzle of rest) left.set(puzzle.gameId, (left.get(puzzle.gameId) ?? 0) + 1)
  const out: T[] = []
  while (rest.length > 0) {
    const previous = out[out.length - 1]?.gameId
    let pick = -1
    for (let i = 0; i < rest.length; i++) {
      const game = rest[i].gameId
      if (game === previous) continue
      if (pick < 0 || left.get(game)! > left.get(rest[pick].gameId)!) pick = i
    }
    const [puzzle] = rest.splice(Math.max(0, pick), 1)
    left.set(puzzle.gameId, left.get(puzzle.gameId)! - 1)
    out.push(puzzle)
  }
  return out
}

interface DailyPuzzle {
  gameId: string
  dueAt: number
  lastReviewedAt?: number
}

/**
 * Today's puzzles, in today's mixed order: every puzzle due for review and, when fewer than
 * DAILY_SET_SIZE are due, others picked for today to make up the number. Puzzles already solved
 * today are left out, so after one set the next one brings different puzzles. `salt` (the game)
 * gives every game its own order.
 */
export function todaysPuzzles<T extends DailyPuzzle>(pool: T[], now: number, salt = ''): T[] {
  const seed = `${dayKey(now)}|${salt}`
  const today = startOfDay(now)
  const fresh = pool.filter((puzzle) => (puzzle.lastReviewedAt ?? -Infinity) < today)
  const due = fresh.filter((puzzle) => isDue(puzzle, now))
  if (due.length >= DAILY_SET_SIZE) return mixedOrder(due, seed)
  const extra = mixedOrder(
    fresh.filter((puzzle) => !isDue(puzzle, now)),
    `${seed}|extra`,
  ).slice(0, DAILY_SET_SIZE - due.length)
  return mixedOrder([...due, ...extra], seed)
}

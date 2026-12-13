import { EngineCancelledError } from './engine'
import { scoreToCp } from './humanize'
import type { EngineLine, GameEngine, GameModule, GamePhase, Side } from './types'

/**
 * Starting a game from its middle or its end: two computers play the game from the start, both
 * near their best and a little differently every time, until the wanted part of the game is
 * reached; then the game is handed over in a balanced position. Their moves stay in the game (the
 * analysis shows them greyed and counts none of them), so the game is still an ordinary one.
 */

/** Candidate moves each computer picks from. */
const CANDIDATES = 4
/** A candidate this much worse than the best one (engine units) is never picked. */
const MARGIN = 35
/** The position handed over counts as balanced when the chances of the side to move are this close to 50%. */
export const BALANCED = 12
/** While the computers play, a side this far ahead (chances away from 50%) sends the game back a few moves. */
const DRIFT = 18
/** How many moves the game goes back then, and how often a try may do it. */
const REWIND = 6
const MAX_REWINDS = 12
/** Tries from the start before the most balanced position found is taken anyway. */
const MAX_TRIES = 4

const ORDER: GamePhase[] = ['opening', 'middlegame', 'endgame']

export interface PreparedStart {
  /** The game state handed over: the computers' moves are its history. */
  state: unknown
  /** How many moves the computers played. */
  plies: number
  /** The chances (0-100) of the side to move in the position handed over. */
  win: number
}

export interface PrepareOptions {
  /** The part of the game to start from. */
  phase: Exclude<GamePhase, 'opening'>
  /** The side to move when the game is handed over (the user); any side when missing (two players). */
  turn?: Side
  random?: () => number
  signal?: AbortSignal
  /** Called after each of the computers' moves, to show them playing. */
  onMove?: (state: unknown, plies: number) => void
}

/** The computers' move: any of the candidates close enough to the best one, picked at random. */
export function pickPrepMove(lines: EngineLine[], random: () => number = Math.random): string | null {
  const candidates = lines.filter((line) => line.pv[0])
  if (candidates.length === 0) return null
  const values = candidates.map((line) => scoreToCp(line.score))
  const best = Math.max(...values)
  const close = candidates.filter((_, i) => values[i] >= best - MARGIN)
  return close[Math.floor(random() * close.length)]?.pv[0] ?? candidates[0].pv[0]
}

/** Plays a game with two computers up to the wanted part and returns the position to hand over. */
export async function prepareStart(game: GameModule, engine: GameEngine, options: PrepareOptions): Promise<PreparedStart> {
  if (!game.phaseStart || !game.phaseOf) throw new Error(`${game.name} oyununda bölümden başlanamıyor.`)
  let best: PreparedStart | null = null
  for (let attempt = 0; attempt < MAX_TRIES; attempt++) {
    const found = await oneTry(game, engine, options)
    if (!found) continue
    if (Math.abs(found.win - 50) <= BALANCED) return found
    if (!best || Math.abs(found.win - 50) < Math.abs(best.win - 50)) best = found
  }
  if (best) return best
  throw new Error('Bilgisayarlar uygun bir pozisyon bulamadı. Tekrar dene.')
}

/** One game from the start; null when it ended, went past the wanted part or kept tipping to one side. */
async function oneTry(game: GameModule, engine: GameEngine, options: PrepareOptions): Promise<PreparedStart | null> {
  const settings = game.phaseStart!
  const phaseOf = game.phaseOf!
  const random = options.random ?? Math.random
  const target = ORDER.indexOf(options.phase)
  const extra = Math.floor(random() * ((settings.extraPlies[options.phase] ?? 0) + 1))
  const cancelled = () => {
    if (options.signal?.aborted) throw new EngineCancelledError()
  }

  /** states[i]: the game after i of the computers' moves. */
  const states: unknown[] = [game.newState()]
  let reachedAt: number | null = null
  let rewinds = 0

  while (states.length - 1 < settings.maxPlies) {
    cancelled()
    const ply = states.length - 1
    const state = states[ply]
    if (game.end(state, 'w')) return null
    const position = game.position(state)
    const phase = ORDER.indexOf(phaseOf(position, ply))
    if (phase > target) return null
    if (phase === target) {
      reachedAt ??= ply
      const ready =
        ply >= reachedAt + extra &&
        (!options.turn || game.turn(state) === options.turn) &&
        (settings.accept?.(position, options.phase) ?? true)
      if (ready) {
        const top = (await engine.analyze(position, { depth: settings.checkDepth, multiPV: 1 }))[0]
        cancelled()
        return top ? { state, plies: ply, win: game.winPercent(top.score) } : null
      }
    }

    const lines = await engine.analyze(position, { depth: settings.depth, multiPV: CANDIDATES })
    cancelled()
    const top = lines[0]
    if (!top) return null
    // One side got clearly ahead: back a few moves, where the computers will choose differently.
    if (Math.abs(game.winPercent(top.score) - 50) > DRIFT) {
      if (ply === 0 || rewinds >= MAX_REWINDS) return null
      rewinds++
      states.length = Math.max(1, ply - REWIND + 1)
      if (reachedAt !== null && states.length - 1 < reachedAt) reachedAt = null
      options.onMove?.(states[states.length - 1], states.length - 1)
      continue
    }
    const move = pickPrepMove(lines, random)
    const next = move ? game.play(state, move) : null
    if (!next) return null
    states.push(next)
    options.onMove?.(next, ply + 1)
  }
  return null
}

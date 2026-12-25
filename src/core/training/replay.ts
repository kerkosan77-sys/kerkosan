import { getGame, listGames } from '../../db/db'
import type { GameRecord } from '../../db/types'
import type { MoveAnalysis } from '../analysis/types'
import type { GameModule, GamePhase, Side } from '../types'
import { statFor } from './profile'
import { cachedTraining, loadTraining } from './store'
import type { Topic } from './types'

/** Winning chances from which a game counts as won. */
const WINNING = 85
/** How far before the slip a mission game starts at most (six moves of each side). */
const BACK_PLIES = 12
/** A win this few moves away needs no mission. */
const TOO_EASY = 3
/** The opening is no place to go on from. */
const FIRST_PLY = 16
/** Of the user's latest games, the ones looked at for a place where they were ahead. */
const LATEST = 12

const winning = (move: MoveAnalysis) => (move.winBefore ?? 0) >= WINNING
const nearMate = (move: MoveAnalysis) => move.evalBefore?.kind === 'mate' && Math.abs(move.evalBefore.value) <= TOO_EASY

/**
 * Where a mission game goes on from: a few moves before the win slipped away at `ply`, from where it
 * was there all along, and never right in front of the end. Null when there is no such place.
 */
export function replayPly(moves: MoveAnalysis[], ply: number): number | null {
  let start: number | null = null
  for (let at = ply; at >= Math.max(0, ply - BACK_PLIES); at -= 1) {
    const move = moves[at]
    if (!move || move.prep) break
    if (!move.isUserMove) continue
    if (!winning(move)) break
    if (!nearMate(move)) start = at
  }
  return start
}

/** The first place in a game where the user was clearly ahead, and still was a move later. */
export function aheadPly(moves: MoveAnalysis[]): number | null {
  const own = moves.filter((move) => move.isUserMove && !move.prep && move.ply >= FIRST_PLY)
  const index = own.findIndex((move, i) => winning(move) && !nearMate(move) && own[i + 1] !== undefined && winning(own[i + 1]))
  return index < 0 ? null : own[index].ply
}

export interface ReplayStart {
  side: Side
  /** The game up to there, as Play saves games. */
  record: string
  prep: { plies: number; phase: GamePhase }
}

/** The start of a recorded game, up to `ply`. */
function startAt(game: GameModule, source: GameRecord, ply: number): ReplayStart | null {
  let state = game.newState()
  for (const move of game.history(game.stateFromRecord(source.record)).slice(0, ply)) {
    const next = game.play(state, move.code)
    if (next === null) return null
    state = next
  }
  const position = game.position(state)
  if (position !== source.analysis?.moves[ply]?.before) return null
  return { side: source.userSide, record: game.stateToRecord(state), prep: { plies: ply, phase: game.phaseOf?.(position, ply) ?? 'middlegame' } }
}

/** One of the items, each as likely as the others, tried until one works. */
function anyOf<T, R>(items: T[], random: () => number, use: (item: T) => R | null): R | null {
  const left = [...items]
  while (left.length > 0) {
    const [item] = left.splice(Math.floor(random() * left.length), 1)
    const result = use(item)
    if (result !== null) return result
  }
  return null
}

/**
 * A mission that goes on from one of the user's own games: from a win that slipped away, or else
 * from a game in which they were ahead. Null when there is neither.
 */
export async function replayStart(game: GameModule, topic: Topic, random: () => number = Math.random): Promise<ReplayStart | null> {
  const training = cachedTraining(game.id) ?? (await loadTraining(game))
  const spots = (training && statFor(training.profile, topic.id)?.spots) ?? []
  const lost = await Promise.all(spots.map(async (spot) => ({ ply: spot.ply, source: await getGame(spot.gameId) })))
  const again = anyOf(lost, random, ({ ply, source }) => {
    const start = replayPly(source?.analysis?.moves ?? [], ply)
    return source && start !== null ? startAt(game, source, start) : null
  })
  if (again) return again
  const games = (await listGames(game.id)).filter((record) => record.analysis && !record.twoPlayer).slice(0, LATEST)
  return anyOf(games, random, (source) => {
    const start = aheadPly(source.analysis!.moves)
    return start === null ? null : startAt(game, source, start)
  })
}

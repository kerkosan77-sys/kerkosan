import type { GameRecord } from '../../db/types'
import { outcomeFor, type RecordOutcome } from '../records'
import type { GameModule, GamePhase } from '../types'
import { analysable } from '../analysable'
import { levelFromGames, type BotLevel } from './level'
import { pointsTotal } from './points'

/**
 * The player summary on the home screen: how strong the user plays (as a bot level, not points),
 * which bot to play next, which part of the game goes wrong most, and the latest games.
 */

/** Games used for the playing level and the error figures. */
export const SUMMARY_WINDOW = 10
const RECENT_GAMES = 6
const PHASES: GamePhase[] = ['opening', 'middlegame', 'endgame']

export interface PhaseStat {
  phase: GamePhase
  moves: number
  errors: number
  /** Mistakes and blunders per 10 of the user's moves. */
  per10: number
}

export interface RecentGame {
  id: string
  outcome: RecordOutcome
  level: number | null
  createdAt: number
  /** The user's mistakes and blunders, if analysed. */
  errors: number | null
  /** False for games whose moves are never analysed (Go on the big boards). */
  analysable: boolean
  /** Points this game added to the total. */
  points: number
}

export interface PlayerSummary {
  /** Games against the computer used for the level. */
  rated: number
  /** The bot level the user plays like (1..max), or null with too few games. */
  level: number | null
  /** The level from wins against the bots (see level.ts): the strongest bot beaten regularly. */
  botLevel: BotLevel
  /** The bot level to play next. */
  recommended: number
  /** Why that level is suggested. */
  reason: string
  phases: PhaseStat[]
  /** The part of the game with the most errors (enough moves only), or null. */
  weakest: GamePhase | null
  recent: RecentGame[]
  /** Total points. */
  points: number
}

type ModuleInfo = Pick<GameModule, 'levels' | 'defaultLevel' | 'phaseOf'> &
  Partial<Pick<GameModule, 'canAnalyse' | 'position' | 'stateFromRecord'>>

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value))

/** `games` newest first (as listGames returns them). */
export function playerSummary(allGames: GameRecord[], game: ModuleInfo): PlayerSummary {
  // Two-player games on one device say nothing about the user's own play.
  const games = allGames.filter((g) => !g.twoPlayer)
  const maxLevel = Math.max(...game.levels.map((l) => l.id))
  const minLevel = Math.min(...game.levels.map((l) => l.id))

  // Playing level: beating a bot of level L counts as playing at L+1, losing as L-1, a draw as L.
  const rated = games
    .filter((g) => g.source === 'play' && typeof g.level === 'number')
    .map((g) => ({ level: g.level as number, outcome: outcomeFor(g.result, g.userSide) }))
    .filter((g) => g.outcome !== 'unknown')
    .slice(0, SUMMARY_WINDOW)
  const performance = rated.map((g) => clamp(g.level + (g.outcome === 'win' ? 1 : g.outcome === 'loss' ? -1 : 0), minLevel, maxLevel))
  const level = performance.length >= 2 ? Math.round(performance.reduce((a, b) => a + b, 0) / performance.length) : null

  // Next bot: move up after winning two of the last three games at the same level, down after losing two.
  let recommended = game.defaultLevel
  let reason = 'Başlamak için önerilen seviye.'
  if (rated.length > 0) {
    const current = rated[0].level
    const sameLevel = rated.filter((g) => g.level === current).slice(0, 3)
    const wins = sameLevel.filter((g) => g.outcome === 'win').length
    const losses = sameLevel.filter((g) => g.outcome === 'loss').length
    if (wins >= 2 && current < maxLevel) {
      recommended = current + 1
      reason = `Bu seviyede son ${sameLevel.length} oyunun ${wins} tanesini kazandın: bir üst seviyeyi dene.`
    } else if (losses >= 2 && current > minLevel) {
      recommended = current - 1
      reason = `Bu seviyede son ${sameLevel.length} oyunun ${losses} tanesini kaybettin: bir alt seviyede pekiş.`
    } else {
      recommended = current
      reason = 'Bu seviye sana uygun: biraz daha bu seviyede oyna.'
    }
  }

  // Errors by part of the game, from the latest analysed games.
  const analysed = games.filter((g) => g.analysis).slice(0, SUMMARY_WINDOW)
  const byPhase = new Map<GamePhase, { moves: number; errors: number }>(PHASES.map((p) => [p, { moves: 0, errors: 0 }]))
  for (const record of analysed) {
    for (const move of record.analysis!.moves) {
      if (!move.isUserMove || !move.classification) continue
      const phase = game.phaseOf?.(move.before, move.ply) ?? 'middlegame'
      const stat = byPhase.get(phase)!
      stat.moves++
      if (move.classification === 'mistake' || move.classification === 'blunder') stat.errors++
    }
  }
  const phases = PHASES.map((phase) => {
    const { moves, errors } = byPhase.get(phase)!
    return { phase, moves, errors, per10: moves > 0 ? (errors / moves) * 10 : 0 }
  })
  const candidates = phases.filter((p) => p.moves >= 5 && p.errors > 0)
  const weakest = candidates.length > 0 ? candidates.reduce((a, b) => (b.per10 > a.per10 ? b : a)).phase : null

  const { total, perGame } = pointsTotal(games)
  const recent = games.slice(0, RECENT_GAMES).map((g) => ({
    id: g.id,
    outcome: outcomeFor(g.result, g.userSide),
    level: typeof g.level === 'number' ? g.level : null,
    createdAt: g.playedAt ?? g.createdAt,
    errors: g.analysis ? g.analysis.summary.counts.mistake + g.analysis.summary.counts.blunder : null,
    analysable: g.analysis ? true : analysable(game, g.record),
    points: perGame.get(g.id) ?? 0,
  }))

  return {
    rated: rated.length,
    level,
    botLevel: levelFromGames(games, maxLevel),
    recommended,
    reason,
    phases,
    weakest,
    recent,
    points: total,
  }
}

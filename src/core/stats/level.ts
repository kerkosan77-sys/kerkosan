/**
 * The user's level in a game is the strongest bot they beat regularly, worked out from their games
 * against the computer (oldest first):
 * - Up: beating a bot above the level makes its level the user's, once that bot is beaten in at
 *   least WINS_NEEDED of the user's last WINDOW games against it (the game just won included).
 * - Down: LOSSES_TO_DROP losses in a row against bots at or below the level take it down one.
 *   Losing to a stronger bot never does.
 * Points are counted apart from this (they reward playing and good moves); the level only says
 * which bots the user can beat.
 */

import type { GameRecord } from '../../db/types'
import { outcomeFor } from '../records'

export const WINS_NEEDED = 3
export const WINDOW = 5
export const LOSSES_TO_DROP = 3

export type LevelOutcome = 'win' | 'loss' | 'draw'

export interface LevelGame {
  /** The bot's level. */
  level: number
  outcome: LevelOutcome
}

export interface BotLevel {
  /** The user's level: the strongest bot beaten regularly (0 = none yet). */
  level: number
  /** The level before the latest game (to tell a step up or down). */
  previous: number
  /** The way to the next level: its bot, wins in the last WINDOW games against it, and wins still needed. */
  next: { level: number; wins: number; played: number; winsNeeded: number } | null
  /** Losses in a row against bots at or below the level (LOSSES_TO_DROP of them take it down). */
  lossStreak: number
}

const winsIn = (outcomes: LevelOutcome[]) => outcomes.slice(-WINDOW).filter((o) => o === 'win').length

/** How many wins in a row would make WINS_NEEDED of the last WINDOW games wins. */
function winsStillNeeded(outcomes: LevelOutcome[]): number {
  const list = [...outcomes]
  let added = 0
  while (winsIn(list) < WINS_NEEDED) {
    list.push('win')
    added++
  }
  return added
}

/** The level from the user's games against the bots, oldest first. */
export function botLevel(games: LevelGame[], maxLevel: number): BotLevel {
  const byBot = new Map<number, LevelOutcome[]>()
  let level = 0
  let previous = 0
  let lossStreak = 0
  for (const game of games) {
    previous = level
    const outcomes = byBot.get(game.level) ?? []
    outcomes.push(game.outcome)
    byBot.set(game.level, outcomes)
    if (game.level > level && game.outcome === 'win' && winsIn(outcomes) >= WINS_NEEDED) {
      level = game.level
      lossStreak = 0
      continue
    }
    if (level > 0 && game.level <= level) {
      if (game.outcome !== 'loss') lossStreak = 0
      else if (++lossStreak >= LOSSES_TO_DROP) {
        level--
        lossStreak = 0
      }
    }
  }
  const target = level + 1
  const outcomes = byBot.get(target) ?? []
  return {
    level,
    previous,
    next:
      target <= maxLevel
        ? { level: target, wins: winsIn(outcomes), played: Math.min(WINDOW, outcomes.length), winsNeeded: winsStillNeeded(outcomes) }
        : null,
    lossStreak,
  }
}

/** The level from saved games (newest first, as listGames gives them): only games against the computer count. */
export function levelFromGames(games: Pick<GameRecord, 'source' | 'level' | 'result' | 'userSide'>[], maxLevel: number): BotLevel {
  const list: LevelGame[] = []
  for (let i = games.length - 1; i >= 0; i--) {
    const game = games[i]
    if (game.source !== 'play' || typeof game.level !== 'number') continue
    const outcome = outcomeFor(game.result, game.userSide)
    if (outcome !== 'unknown') list.push({ level: game.level, outcome })
  }
  return botLevel(list, maxLevel)
}

/** "Orta botunu son 5 oyunda 1 kez yendin; 2 galibiyet daha." */
export function nextLevelText(state: BotLevel, nameOf: (level: number) => string): string {
  const next = state.next
  if (!next) return 'En üst düzeydesin.'
  const name = nameOf(next.level)
  const so = next.played === 0 ? `${name} botuyla henüz oynamadın` : `${name} botunu son ${next.played} oyunda ${next.wins} kez yendin`
  // A win about to drop out of the last games makes more wins needed than the count suggests.
  const why = next.winsNeeded > WINS_NEEDED - next.wins ? ` (yalnızca son ${WINDOW} oyun sayılır)` : ''
  return `${so}; ${name} düzeyi için ${next.winsNeeded} galibiyet daha${why}.`
}

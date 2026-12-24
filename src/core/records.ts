import type { GameEnd, Outcome, Side } from './types'

/** PGN-style result where `loser` lost. */
export const lossResult = (loser: Side): GameEnd['result'] => (loser === 'w' ? '0-1' : '1-0')

export function resignation(userSide: Side): GameEnd {
  return {
    result: lossResult(userSide),
    outcome: 'loss',
    title: 'Teslim oldun',
    detail: '',
  }
}

export type RecordOutcome = Outcome | 'unknown'

export function outcomeFor(result: string, side: Side): RecordOutcome {
  if (result === '1/2-1/2') return 'draw'
  if (result === '1-0') return side === 'w' ? 'win' : 'loss'
  if (result === '0-1') return side === 'b' ? 'win' : 'loss'
  return 'unknown'
}

export const OUTCOME_LABELS: Record<RecordOutcome, string> = {
  win: 'Kazandın',
  loss: 'Kaybettin',
  draw: 'Berabere',
  unknown: 'Sonuç yok',
}

/** Who the user played; a computer opponent by its level ("Kolay bot"), short enough for a phone. */
export function opponentName(game: { names: Record<Side, string>; userSide: Side }): string {
  const name = game.userSide === 'w' ? game.names.b : game.names.w
  const bot = /^(?:Stockfish|Bilgisayar) \((.+)\)$/.exec(name)
  return bot ? `${bot[1]} bot` : name
}

/** Two-player games: "Ali kazandı", "Berabere". */
export function duoResultText(result: string, names: Record<Side, string>): string {
  if (result === '1-0') return `${names.w} kazandı`
  if (result === '0-1') return `${names.b} kazandı`
  if (result === '1/2-1/2') return 'Berabere'
  return 'Sonuç yok'
}

/** A two-player game's name for a side: what the player typed, or the side's own name. */
export function playerName(names: Partial<Record<Side, string>> | undefined, side: Side, sideLabels: Record<Side, string>): string {
  return names?.[side]?.trim() || sideLabels[side]
}

/** "12 Ara"; games of other years also show the year. */
export function formatDate(timestamp: number): string {
  const date = new Date(timestamp)
  const thisYear = date.getFullYear() === new Date().getFullYear()
  return date.toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', year: thisYear ? undefined : 'numeric' })
}

/** Short unique id. (crypto.randomUUID is unavailable on plain-http LAN addresses, e.g. phone testing.) */
export function newId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 10)
}

/** Colour of a player's dot: the side id unless the game says otherwise (Go: the first player is black). */
export function dotColor(game: { sideColors?: Record<Side, 'w' | 'b'> }, side: Side): 'w' | 'b' {
  return game.sideColors?.[side] ?? side
}

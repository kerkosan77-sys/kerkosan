import type { GameEnd, GamePhase, Outcome, Side } from './types'
import type { CoachStats, PlayMode } from '../db/types'

export const MODE_LABELS: Record<PlayMode, string> = { learn: 'Öğrenme modu', play: 'Oynama modu' }

/** "Öğrenme modunda oynandı · Koç 3 kez uyardı, 2 kez geri aldın." (null for imported games) */
export function modeSummary(game: { mode?: PlayMode; coachStats?: CoachStats; twoPlayer?: boolean }): string | null {
  if (game.twoPlayer) return `İki kişi aynı cihazda oynandı · ${MODE_LABELS[game.mode ?? 'play']}.`
  if (game.mode === 'play') return 'Oynama modunda oynandı (yardımsız).'
  if (game.mode !== 'learn') return null
  const stats = game.coachStats
  if (!stats || stats.warnings === 0) return 'Öğrenme modunda oynandı · Koç bu oyunda uyarı vermedi.'
  const takebacks = stats.takebacks === 0 ? 'hiç geri almadın' : `${stats.takebacks} kez geri aldın`
  return `Öğrenme modunda oynandı · Koç ${stats.warnings} kez uyardı, ${takebacks}.`
}

/** Where a game started (games started from a later part of the game). */
export const START_PHASE_LABELS: Record<GamePhase, string> = {
  opening: 'Baştan',
  middlegame: 'Oyun ortasından',
  endgame: 'Oyun sonundan',
}

/** "Oyun ortasından başladın: ilk 24 hamleyi bilgisayarlar oynadı …" (during the game). */
export function startNote(phase: GamePhase, plies: number, duo = false): string {
  return `${START_PHASE_LABELS[phase]} başladın${duo ? 'ız' : ''}: ilk ${plies} hamleyi iki bilgisayar oynadı (listede gri). ${
    duo ? 'Analizde bu hamleler kimseye sayılmaz.' : 'Bu hamleler puanına sayılmaz.'
  }`
}

/** The same for a saved game, or null if it started from the beginning. */
export function recordStartNote(game: { prepPlies?: number; startPhase?: GamePhase }): string | null {
  if (!game.prepPlies || !game.startPhase) return null
  return `${START_PHASE_LABELS[game.startPhase]} başladı: ilk ${game.prepPlies} hamleyi iki bilgisayar oynadı; bu hamleler değerlendirilmez ve puana sayılmaz.`
}

/** PGN-style result where `loser` lost. */
export const lossResult = (loser: Side): GameEnd['result'] => (loser === 'w' ? '0-1' : '1-0')

export function resignation(userSide: Side): GameEnd {
  return {
    result: lossResult(userSide),
    outcome: 'loss',
    title: 'Teslim oldun',
    detail: 'Olur böyle şeyler. Analize bakıp neyin ters gittiğini görelim.',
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

export function opponentName(game: { names: Record<Side, string>; userSide: Side }): string {
  return game.userSide === 'w' ? game.names.b : game.names.w
}

/** Two-player games: "Ali kazandı", "Berabere". */
export function duoResultText(result: string, names: Record<Side, string>): string {
  if (result === '1-0') return `${names.w} kazandı`
  if (result === '0-1') return `${names.b} kazandı`
  if (result === '1/2-1/2') return 'Berabere'
  return 'Sonuç yok'
}

/** The heading of a saved game: "vs. Bilgisayar (Kolay)", or both names for two-player games. */
export function matchTitle(game: { names: Record<Side, string>; userSide: Side; twoPlayer?: boolean }): string {
  return game.twoPlayer ? `${game.names.w} – ${game.names.b}` : `vs. ${opponentName(game)}`
}

/** A two-player game's name for a side: what the player typed, or the side's own name. */
export function playerName(names: Partial<Record<Side, string>> | undefined, side: Side, sideLabels: Record<Side, string>): string {
  return names?.[side]?.trim() || sideLabels[side]
}

export function formatDate(timestamp: number): string {
  return new Date(timestamp).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', year: 'numeric' })
}

/** Short unique id. (crypto.randomUUID is unavailable on plain-http LAN addresses, e.g. phone testing.) */
export function newId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 10)
}

/** Colour of a player's dot: the side id unless the game says otherwise (Go: the first player is black). */
export function dotColor(game: { sideColors?: Record<Side, 'w' | 'b'> }, side: Side): 'w' | 'b' {
  return game.sideColors?.[side] ?? side
}

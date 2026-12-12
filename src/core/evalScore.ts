import type { GameModule, MoverResult, Score, Side } from './types'

/**
 * An engine evaluation from the first player's point of view ('w': White in chess), shown as
 * points the way Chess.com does. 'over' is a finished game: 1 the first player won, -1 the second
 * one, 0 a draw.
 */
export type Eval = Score | { kind: 'over'; value: -1 | 0 | 1 }

/** The typographic minus, as wide as the plus sign. */
const MINUS = '−'

/** Pawns with one decimal, rounded half up (35 centipawns: "0.4"; toFixed alone gives "0.3"). */
const pawns1 = (cp: number) => (Math.round(Math.abs(cp) / 10) / 10).toFixed(1)

/** A score searched with `toMove` to play, from the first player's point of view. */
export function evalFor(score: Score, toMove: Side): Eval {
  // "mate 0": the side to move is already mated.
  if (score.kind === 'mate' && score.value === 0) return { kind: 'over', value: toMove === 'w' ? -1 : 1 }
  if (toMove === 'w') return score
  return { kind: score.kind, value: score.value === 0 ? 0 : -score.value }
}

/** The evaluation once a move has ended the game; `result` is for the side that made it. */
export function endedEval(mover: Side, result: MoverResult): Eval {
  if (result === 'draw') return { kind: 'over', value: 0 }
  return { kind: 'over', value: (mover === 'w') === (result === 'win') ? 1 : -1 }
}

/** Points like Chess.com: "+0.35", "−1.20", "0.00", "M3", "−M3"; a finished game "1-0", "0-1", "½-½". */
export function evalText(e: Eval): string {
  if (e.kind === 'over') return e.value > 0 ? '1-0' : e.value < 0 ? '0-1' : '½-½'
  if (e.kind === 'mate') return `${e.value < 0 ? MINUS : ''}M${Math.abs(e.value)}`
  const text = (Math.abs(e.value) / 100).toFixed(2)
  if (text === '0.00') return text
  return `${e.value > 0 ? '+' : MINUS}${text}`
}

/** Shorter and without a sign, for the bar next to the board (its colours say who is ahead): "0.4", "12", "M3". */
export function evalBarText(e: Eval): string {
  if (e.kind === 'over') return evalText(e)
  if (e.kind === 'mate') return `M${Math.abs(e.value)}`
  const text = pawns1(e.value)
  return Number(text) >= 10 ? String(Math.round(Math.abs(e.value) / 100)) : text
}

/** In words: "Beyaz 1.2 puan önde", "Siyah 3 hamlede mat ediyor", "Durum eşit", "Beyaz kazandı". */
export function evalWords(e: Eval, names: Record<Side, string>): string {
  const leader: Side = e.value > 0 ? 'w' : 'b'
  if (e.kind === 'over') return e.value === 0 ? 'Oyun berabere bitti' : `${names[leader]} kazandı`
  if (e.kind === 'mate') return `${names[leader]} ${Math.abs(e.value)} hamlede mat ediyor`
  const pawns = pawns1(e.value)
  if (pawns === '0.0') return 'Durum eşit'
  return `${names[leader]} ${pawns} puan önde`
}

/** The user's winning chances (0-100) for an evaluation. */
export function evalWin(game: Pick<GameModule, 'winPercent'>, e: Eval, userSide: Side): number {
  const forFirst = e.kind === 'over' ? 50 + 50 * e.value : game.winPercent(e)
  return userSide === 'w' ? forFirst : 100 - forFirst
}

/** What the signs mean, shown once next to the numbers. */
export const EVAL_HINT = '+ beyaz önde, − siyah önde · 1 puan ≈ 1 piyon'

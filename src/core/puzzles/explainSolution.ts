import { percentTo } from '../analysis/moveText'
import { evalText, type Eval } from '../evalScore'

/**
 * The explanation shown when a puzzle is over: what was wrong with the move played in the game, what
 * the right move does, and how much winning chance it kept. The analysis text of the game's move
 * ends with "Daha iyisi … idi."; that sentence is taken out (the right move gets its own part) and,
 * when it says what the right move was for ("… ile taşlarını kaçırmaktı"), that purpose is kept.
 */

export interface SolutionText {
  /** Why the move played in the game was bad. */
  mistake: string
  /**
   * What the right move does, or null when it does nothing that stands out (no capture, threat or
   * other fact): then the screen says so and shows how the game goes on instead.
   */
  right: string | null
}

/** Said of a right move with nothing that stands out; the expected continuation is shown with it. */
export const QUIET_RIGHT_MOVE = 'Hemen göze çarpan bir alış ya da tehdit yok; bu hamlenin değeri sonraki hamlelerde ortaya çıkıyor.'

const BETTER = /\s*Daha iyisi[^.]*\./g
const PURPOSE = /Daha iyisi \S+ ile ([^.]+?)(mak|mek)tı\./

export function explainSolution(explanation: string, rightFacts: string | null): SolutionText {
  const mistake = explanation.replace(BETTER, '').trim() || 'Bu hamle kazanma şansını düşürdü.'
  const purpose = PURPOSE.exec(explanation)
  const parts = [rightFacts?.trim() || null, purpose ? `Amacı: ${purpose[1]}${purpose[2]}.` : null].filter(Boolean)
  return { mistake, right: parts.join(' ') || null }
}

/** "Doğru hamleyle kazanma şansın %62 kalıyordu; oyundaki hamlenle %18'e düştü." (null without numbers) */
export function winChangeText(winBefore: number | undefined, winAfter: number | undefined): string | null {
  if (winBefore === undefined || winAfter === undefined) return null
  const a = Math.round(winBefore)
  const b = Math.round(winAfter)
  if (a - b < 3) return null
  return `Doğru hamleyle kazanma şansın %${a} kalıyordu; oyundaki hamlenle ${percentTo(b)} düştü.`
}

/** The same in points, for games that show them (chess): "Doğru hamleyle puan +1.20 olacaktı; oyundaki hamlenle −0.80 oldu (…)." */
export function pointChangeText(before: Eval, after: Eval): string {
  return `Doğru hamleyle puan ${evalText(before)} olacaktı; oyundaki hamlenle ${evalText(after)} oldu (+ beyaz önde, − siyah önde).`
}

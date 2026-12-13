import { lineLabels } from '../analysis/evaluateMove'
import { percentTo } from '../analysis/moveText'
import type { GameModule, Score } from '../types'
import type { PuzzleRecord } from '../../db/types'
import type { WrongWhy } from './checkAnswer'
import { BETTER } from './explainSolution'

const flip = (score: Score): Score => ({ kind: score.kind, value: -score.value })

/**
 * Why a puzzle answer was not accepted, in a sentence or two and without giving the answer away:
 * the game's own explanation of the move, as the analysis would give it (a piece left to be taken,
 * a fork allowed, what the opponent's reply does), or else the opponent's reply and what the move
 * costs.
 */
export function explainTry(
  game: Pick<GameModule, 'explain' | 'playAt' | 'moveLabel' | 'describeMove'>,
  puzzle: Pick<PuzzleRecord, 'position' | 'bestMove' | 'bestLabel' | 'userSide'>,
  move: string,
  label: string,
  why: WrongWhy | undefined,
): string {
  if (why?.original) return `${label} oyunda oynadığın hamleydi; hata buydu. Başka bir hamle dene.`
  if (why?.near) return `${label} fena değil ama daha iyisi var. Biraz daha düşün.`
  const line = why?.line ?? null
  const reply = line?.pv[0]
  const after = why?.after
  const chance = why?.win !== undefined && why.bestWin !== undefined ? ` Kazanma şansın ${percentTo(Math.round(why.win))} düşüyor.` : ''
  if (!why || !after || !line || !reply || why.win === undefined || why.bestWin === undefined) return `${label} olmadı.${chance}`

  try {
    const explained = game.explain({
      before: puzzle.position,
      move,
      userSide: puzzle.userSide,
      best: why.bestLine ? { pv: [puzzle.bestMove, ...why.bestLine.pv], score: flip(why.bestLine.score) } : { pv: [puzzle.bestMove], score: { kind: 'cp', value: 0 } },
      reply: { pv: line.pv, score: line.score },
      winBefore: why.bestWin,
      winAfter: why.win,
      replyLabels: lineLabels(game, after, line.pv, 3),
      replyByMover: game.playAt(puzzle.position, move)?.turn === puzzle.userSide,
      replyFacts: game.describeMove?.(after, reply)?.text ?? null,
    })
    const text = explained.text.replace(BETTER, '').trim()
    // Some explanations name the move that should have been played ("… alabilirdin: ♗xe5."): not here.
    if (text && !text.includes(puzzle.bestLabel)) return `${label} olmadı. ${text}`
  } catch {
    // The plain sentence below.
  }
  return `${label} olmadı: rakip ${game.moveLabel(after, reply)} ile cevap veriyor.${chance}`
}

import { ALTERNATIVE_MARGIN } from '../analysis/analyzeGame'
import type { CandidateMove } from '../analysis/types'
import { THRESHOLDS } from '../classify'
import type { EngineLine, GameEngine, GameModule, PlayedMove, Side } from '../types'
import type { PuzzleRecord } from '../../db/types'

/** Why an answer was not accepted, so the screen can say more than "olmadı". */
export interface WrongWhy {
  /** The move played in the game: the puzzle's own mistake. */
  original?: boolean
  /** Not bad (a small inaccuracy at most), but clearly worse than the best move. */
  near?: boolean
  /** The position after the answer and the engine's line from it (the opponent's best reply first). */
  after?: string
  line?: EngineLine | null
  /** The solver's winning chances after the answer, and after the best move (the same kind of search). */
  win?: number
  bestWin?: number
  /** The engine's line after the best move (the opponent's best reply first). */
  bestLine?: EngineLine | null
}

export type Verdict =
  | {
      correct: true
      isBest: boolean
      label: string
      /** As good as the best move; otherwise a good move the best one beats a little. */
      equal: boolean
    }
  | { correct: false; label: string | null; why?: WrongWhy }

/** What an answer leads to: the solver's winning chances, and the engine's line from the position after it. */
export interface Judged {
  win: number
  line: EngineLine | null
}

export type Evaluator = (played: PlayedMove, solver: Side) => Promise<Judged>

type PuzzleAnswerData = Pick<PuzzleRecord, 'position' | 'playedMove' | 'bestMove' | 'candidates' | 'userSide'>

const normalize = (move: string) => move.trim().toLowerCase()

/**
 * An answer is accepted when it loses less than this against the best move: a "good" move or better,
 * as the analysis would call it. A puzzle comes from a mistake (10 points at least), so an accepted
 * answer always does clearly better than the game's move.
 */
export const ACCEPT_MARGIN = THRESHOLDS.inaccuracy

export function matchCandidate(puzzle: Pick<PuzzleRecord, 'candidates'>, move: string): CandidateMove | null {
  const wanted = normalize(move)
  return puzzle.candidates.find((c) => normalize(c.move) === wanted) ?? null
}

/** A move is accepted if it keeps the winning chances within `margin` points of the best move. */
export function isAcceptable(bestWin: number, moveWin: number, margin = ACCEPT_MARGIN): boolean {
  return bestWin - moveWin <= margin
}

export function bestWinOf(puzzle: Pick<PuzzleRecord, 'candidates'>): number {
  return puzzle.candidates.reduce((best, c) => Math.max(best, c.win), 0)
}

/**
 * Checks a puzzle answer. Known good moves are accepted right away, the original mistake is
 * rejected right away, a winning move is always accepted. Any other legal move is searched by the
 * engine together with the best move, the same way, so two moves that do the same job (taking the
 * same piece with another piece, saving a piece on another square) come out alike: it is accepted
 * when it is a good move by the analysis' own measure.
 */
export async function checkAnswer(
  game: Pick<GameModule, 'playAt'>,
  puzzle: PuzzleAnswerData,
  move: string,
  evaluate: Evaluator,
): Promise<Verdict> {
  const played = game.playAt(puzzle.position, move)
  if (!played) return { correct: false, label: null }

  if (matchCandidate(puzzle, move)) {
    return { correct: true, isBest: normalize(move) === normalize(puzzle.bestMove), label: played.label, equal: true }
  }
  if (normalize(move) === normalize(puzzle.playedMove)) return { correct: false, label: played.label, why: { original: true } }
  if (played.ended === 'win') return { correct: true, isBest: false, label: played.label, equal: true }

  const answer = await evaluate(played, puzzle.userSide)
  const afterBest = game.playAt(puzzle.position, puzzle.bestMove)
  const best = afterBest ? await evaluate(afterBest, puzzle.userSide) : { win: bestWinOf(puzzle), line: null }
  const drop = best.win - answer.win
  if (isAcceptable(best.win, answer.win)) {
    return { correct: true, isBest: false, label: played.label, equal: drop <= ALTERNATIVE_MARGIN }
  }
  return {
    correct: false,
    label: played.label,
    why: {
      near: drop < THRESHOLDS.mistake,
      after: played.position,
      line: answer.line,
      win: answer.win,
      bestWin: best.win,
      bestLine: best.line,
    },
  }
}

/**
 * Evaluator backed by the game's engine. Each position is searched once (the best move's position
 * comes up again with every try).
 */
export function engineEvaluator(game: Pick<GameModule, 'winPercent'>, engine: GameEngine, depth: number): Evaluator {
  const known = new Map<string, Promise<Judged>>()
  const search = async (played: PlayedMove, solver: Side): Promise<Judged> => {
    if (played.ended === 'win') return { win: 100, line: null }
    if (played.ended === 'loss') return { win: 0, line: null }
    if (played.ended === 'draw') return { win: 50, line: null }
    const line = (await engine.analyze(played.position, { depth, multiPV: 1 }))[0] ?? null
    if (!line) return { win: 50, line: null }
    const win = game.winPercent(line.score)
    return { win: played.turn === solver ? win : 100 - win, line }
  }
  return (played, solver) => {
    const key = `${solver}|${played.ended ?? '-'}|${played.position}`
    let found = known.get(key)
    if (!found) {
      found = search(played, solver)
      known.set(key, found)
      // A failed search (cancelled, say) is tried again next time.
      found.catch(() => known.delete(key))
    }
    return found
  }
}

import { describe, expect, it } from 'vitest'
import { Chess } from 'chess.js'
import { bestWinOf, checkAnswer, engineEvaluator, isAcceptable, matchCandidate } from './checkAnswer'
import type { GameEngine, PlayedMove, Score } from '../types'
import { chessModule } from '../../games/chess'

// After 1.e4 e5 2.Nf3 Nc6 3.Bc4 Nd4: the user (white) played 4.Nxe5? here.
const position = (() => {
  const chess = new Chess()
  for (const move of ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nd4']) chess.move(move)
  return chess.fen()
})()

const puzzle = {
  position,
  userSide: 'w' as const,
  playedMove: 'f3e5',
  bestMove: 'f3d4',
  candidates: [
    { move: 'f3d4', label: '♘xd4', win: 61 },
    { move: 'e1g1', label: 'O-O', win: 59.5 },
  ],
}

/** Evaluator that must not be called. */
const noEngine = async () => {
  throw new Error('engine should not be needed')
}

describe('matching and margins', () => {
  it('finds stored candidates case-insensitively', () => {
    expect(matchCandidate(puzzle, 'F3D4')?.label).toBe('♘xd4')
    expect(matchCandidate(puzzle, 'b1c3')).toBeNull()
  })

  it('accepts moves within 5 winning-chance points of the best: good moves', () => {
    expect(isAcceptable(61, 56)).toBe(true)
    expect(isAcceptable(61, 55.9)).toBe(false)
    expect(isAcceptable(99.6, 99.1)).toBe(true)
  })

  it('takes the best stored winning chance', () => {
    expect(bestWinOf(puzzle)).toBe(61)
  })
})

/** Evaluator answering from a table of positions after the move (the best move's too). */
function table(wins: Record<string, number>) {
  const seen: PlayedMove[] = []
  const evaluate = async (played: PlayedMove, solver: 'w' | 'b') => {
    seen.push(played)
    expect(solver).toBe('w')
    const key = Object.keys(wins).find((san) => played.label === san)
    return { win: key ? wins[key] : 50, line: { score: { kind: 'cp' as const, value: 0 }, pv: ['e8e7'] } }
  }
  return { evaluate, seen }
}

describe('checkAnswer (chess)', () => {
  it('accepts the best move without asking the engine', async () => {
    expect(await checkAnswer(chessModule, puzzle, 'f3d4', noEngine)).toEqual({ correct: true, isBest: true, label: '♘xd4', equal: true })
  })

  it('accepts a stored near-equal alternative', async () => {
    expect(await checkAnswer(chessModule, puzzle, 'e1g1', noEngine)).toEqual({ correct: true, isBest: false, label: 'O-O', equal: true })
  })

  it('rejects the original mistake without asking the engine', async () => {
    expect(await checkAnswer(chessModule, puzzle, 'f3e5', noEngine)).toEqual({ correct: false, label: '♘xe5', why: { original: true } })
  })

  it('rejects illegal moves', async () => {
    expect(await checkAnswer(chessModule, puzzle, 'e1e3', noEngine)).toEqual({ correct: false, label: null })
  })

  it('compares other moves with the best move searched the same way', async () => {
    // The stored number (61) is higher than what a search after the best move says (58).
    const { evaluate, seen } = table({ '♘xd4': 58, d3: 57 })
    expect(await checkAnswer(chessModule, puzzle, 'd2d3', evaluate)).toEqual({ correct: true, isBest: false, label: 'd3', equal: true })
    expect(seen.map((p) => p.label)).toEqual(['d3', '♘xd4'])
    expect(seen[0].turn).toBe('b')
  })

  it('accepts a good move the best one beats a little, and says so', async () => {
    const { evaluate } = table({ '♘xd4': 58, d3: 54 })
    expect(await checkAnswer(chessModule, puzzle, 'd2d3', evaluate)).toEqual({ correct: true, isBest: false, label: 'd3', equal: false })
  })

  it('rejects clearly worse moves, telling a near miss from a real one', async () => {
    const { evaluate } = table({ '♘xd4': 58, a3: 50, h3: 30 })
    expect(await checkAnswer(chessModule, puzzle, 'a2a3', evaluate)).toMatchObject({ correct: false, label: 'a3', why: { near: true, win: 50, bestWin: 58 } })
    const far = await checkAnswer(chessModule, puzzle, 'h2h3', evaluate)
    expect(far).toMatchObject({ correct: false, label: 'h3', why: { near: false, win: 30 } })
    expect(far.correct === false && far.why?.line?.pv).toEqual(['e8e7'])
  })

  it('always accepts a checkmate', async () => {
    const mateIn1 = {
      position: '6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1',
      userSide: 'w' as const,
      playedMove: 'h2h3',
      bestMove: 'g1f1',
      candidates: [{ move: 'g1f1', label: '♔f1', win: 99 }],
    }
    expect(await checkAnswer(chessModule, mateIn1, 'a1a8', noEngine)).toMatchObject({ correct: true, isBest: false })
  })
})

describe('engineEvaluator', () => {
  const fakeEngine = (score: Score): GameEngine => ({
    start: async () => undefined,
    newGame: async () => undefined,
    chooseMove: async () => null,
    cancelAll: () => undefined,
    analyze: async () => [{ score, pv: ['e7e5'] }],
  })
  const played = (turn: 'w' | 'b', ended: PlayedMove['ended'] = null): PlayedMove => ({ position: 'x', label: 'x', turn, ended })

  it("converts the opponent's score into the solver's winning chances", async () => {
    // The opponent (to move) is clearly worse: the solver is clearly better.
    const { win, line } = await engineEvaluator(chessModule, fakeEngine({ kind: 'cp', value: -300 }), 14)(played('b'), 'w')
    expect(win).toBeGreaterThan(70)
    expect(line?.pv).toEqual(['e7e5'])
  })

  it('keeps the score as is when the solver is to move again (extra turns)', async () => {
    const { win } = await engineEvaluator(chessModule, fakeEngine({ kind: 'cp', value: -300 }), 14)(played('w'), 'w')
    expect(win).toBeLessThan(30)
  })

  it('returns 100 for a win and 50 for a draw without searching', async () => {
    const evaluate = engineEvaluator(chessModule, fakeEngine({ kind: 'cp', value: 0 }), 14)
    expect(await evaluate(played('b', 'win'), 'w')).toEqual({ win: 100, line: null })
    expect(await evaluate(played('b', 'draw'), 'w')).toEqual({ win: 50, line: null })
  })

  it('searches each position once', async () => {
    let searches = 0
    const engine = { ...fakeEngine({ kind: 'cp', value: 0 }), analyze: async () => (searches++, [{ score: { kind: 'cp' as const, value: 0 }, pv: ['e7e5'] }]) }
    const evaluate = engineEvaluator(chessModule, engine, 14)
    await evaluate(played('b'), 'w')
    await evaluate(played('b'), 'w')
    expect(searches).toBe(1)
  })
})

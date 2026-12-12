import { describe, expect, it } from 'vitest'
import { chessModule } from '../games/chess'
import { endedEval, evalBarText, evalFor, evalText, evalWin, evalWords } from './evalScore'

const NAMES = { w: 'Beyaz', b: 'Siyah' }

describe('engine scores as points, like Chess.com', () => {
  it('turns scores to White’s point of view', () => {
    expect(evalFor({ kind: 'cp', value: 35 }, 'w')).toEqual({ kind: 'cp', value: 35 })
    expect(evalFor({ kind: 'cp', value: 35 }, 'b')).toEqual({ kind: 'cp', value: -35 })
    expect(evalFor({ kind: 'cp', value: 0 }, 'b')).toEqual({ kind: 'cp', value: 0 })
    expect(evalFor({ kind: 'mate', value: 3 }, 'b')).toEqual({ kind: 'mate', value: -3 })
    // "mate 0": the side to move is already mated.
    expect(evalFor({ kind: 'mate', value: 0 }, 'b')).toEqual({ kind: 'over', value: 1 })
    expect(evalFor({ kind: 'mate', value: 0 }, 'w')).toEqual({ kind: 'over', value: -1 })
  })

  it('knows who won when a move ends the game', () => {
    expect(endedEval('w', 'win')).toEqual({ kind: 'over', value: 1 })
    expect(endedEval('b', 'win')).toEqual({ kind: 'over', value: -1 })
    expect(endedEval('b', 'loss')).toEqual({ kind: 'over', value: 1 })
    expect(endedEval('w', 'draw')).toEqual({ kind: 'over', value: 0 })
  })

  it('writes points with a sign, mates and results', () => {
    expect(evalText({ kind: 'cp', value: 35 })).toBe('+0.35')
    expect(evalText({ kind: 'cp', value: -120 })).toBe('−1.20')
    expect(evalText({ kind: 'cp', value: 0 })).toBe('0.00')
    expect(evalText({ kind: 'cp', value: -0.4 })).toBe('0.00')
    expect(evalText({ kind: 'mate', value: 3 })).toBe('M3')
    expect(evalText({ kind: 'mate', value: -2 })).toBe('−M2')
    expect(evalText({ kind: 'over', value: 1 })).toBe('1-0')
    expect(evalText({ kind: 'over', value: -1 })).toBe('0-1')
    expect(evalText({ kind: 'over', value: 0 })).toBe('½-½')
  })

  it('writes the bar’s short text without a sign', () => {
    expect(evalBarText({ kind: 'cp', value: 35 })).toBe('0.4')
    expect(evalBarText({ kind: 'cp', value: -120 })).toBe('1.2')
    expect(evalBarText({ kind: 'cp', value: 1543 })).toBe('15')
    expect(evalBarText({ kind: 'mate', value: -4 })).toBe('M4')
    expect(evalBarText({ kind: 'over', value: -1 })).toBe('0-1')
  })

  it('says it in words', () => {
    expect(evalWords({ kind: 'cp', value: 120 }, NAMES)).toBe('Beyaz 1.2 puan önde')
    expect(evalWords({ kind: 'cp', value: -250 }, NAMES)).toBe('Siyah 2.5 puan önde')
    expect(evalWords({ kind: 'cp', value: 3 }, NAMES)).toBe('Durum eşit')
    expect(evalWords({ kind: 'mate', value: -3 }, NAMES)).toBe('Siyah 3 hamlede mat ediyor')
    expect(evalWords({ kind: 'over', value: 1 }, NAMES)).toBe('Beyaz kazandı')
    expect(evalWords({ kind: 'over', value: 0 }, NAMES)).toBe('Oyun berabere bitti')
  })

  it('fills the bar by the user’s winning chances', () => {
    expect(evalWin(chessModule, { kind: 'cp', value: 0 }, 'w')).toBeCloseTo(50)
    expect(evalWin(chessModule, { kind: 'cp', value: 300 }, 'w')).toBeGreaterThan(70)
    expect(evalWin(chessModule, { kind: 'cp', value: 300 }, 'b')).toBeLessThan(30)
    expect(evalWin(chessModule, { kind: 'mate', value: -2 }, 'b')).toBe(100)
    expect(evalWin(chessModule, { kind: 'over', value: 1 }, 'b')).toBe(0)
    expect(evalWin(chessModule, { kind: 'over', value: 0 }, 'b')).toBe(50)
  })
})

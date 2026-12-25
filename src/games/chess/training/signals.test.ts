import { describe, expect, it } from 'vitest'
import type { MoveAnalysis } from '../../../core/analysis/types'
import { chessSignals, guardHabits, isFork, mateHabit, matesInOne } from './signals'
import { ITALIAN, analysedGame } from './testGame'

const SCHOLAR = ['e2e4', 'e7e5', 'f1c4', 'b8c6', 'd1h5', 'g8f6', 'h5f7']

describe('chessSignals: pieces left and taken', () => {
  it('counts a piece left, with what the move did and what takes the piece', () => {
    const game = analysedGame(['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f3e5', 'c6e5'], {
      4: { classification: 'blunder', errorType: 'hung_piece', drop: 30, bestMove: 'f1c4' },
    })
    const { topics, spots, moves } = chessSignals(game)
    expect(moves).toBe(3)
    expect(topics.guard).toEqual({ chances: 3, missed: 1, cost: 30, habits: { koydu: 1, at: 1 } })
    expect(spots).toEqual([expect.objectContaining({ topic: 'guard', ply: 4, side: 'w', move: 'f3e5', best: 'f1c4', cost: 30 })])
  })

  it('counts a move taken back after the warning: without the coach it had happened', () => {
    const game = analysedGame(ITALIAN, {}, { coachStats: { warnings: 3, takebacks: 2 } })
    expect(chessSignals(game).topics.guard).toMatchObject({ missed: 2, chances: 15 })
  })

  it("knows a rook's long line from a step nearby, a pawn's diagonal and a knight's jump", () => {
    // White's bishop walks onto a square seen by a far rook, a near king's queen, a pawn, a knight.
    expect(guardHabits('4k2r/8/8/8/8/8/8/2B1K3 w - - 0 1', 'c1h6')).toEqual(['koydu', 'yakin'])
    expect(guardHabits('4k2r/8/8/8/8/8/3B4/4K3 w - - 0 1', 'd2h6')).toEqual(['koydu', 'yakin'])
    expect(guardHabits('7r/8/8/8/8/k7/3B4/4K3 w - - 0 1', 'd2h6')).toEqual(['koydu', 'yakin'])
    expect(guardHabits('7r/8/8/8/3B4/8/1k6/4K3 w - - 0 1', 'd4h4')).toEqual([])
    expect(guardHabits('r6k/8/8/8/3B4/8/8/4K3 w - - 0 1', 'd4a7')).toEqual(['koydu', 'yakin'])
    expect(guardHabits('r6k/8/8/8/8/8/3B4/4K3 w - - 0 1', 'd2a5')).toEqual(['koydu', 'uzak'])
    expect(guardHabits('7k/1p6/8/8/8/8/3B4/4K3 w - - 0 1', 'd2a5')).toEqual([])
    expect(guardHabits('7k/8/1p6/8/8/8/3B4/4K3 w - - 0 1', 'd2a5')).toEqual(['koydu', 'piyon'])
    expect(guardHabits('7k/1n6/8/8/8/8/3B4/4K3 w - - 0 1', 'd2a5')).toEqual(['koydu', 'at'])
  })

  it('tells a threat overlooked from a guard moved away', () => {
    // The knight on c3 is attacked by the rook; White moves the king. Or the guarding pawn leaves.
    expect(guardHabits('2r4k/8/8/8/8/2N5/8/6K1 w - - 0 1', 'g1h1')).toEqual(['gormedi', 'uzak'])
    expect(guardHabits('2r4k/8/8/8/8/2N5/3K4/8 w - - 0 1', 'd2e1')).toEqual(['acti', 'uzak'])
  })

  it('counts free pieces taken and left, but not a piece won back', () => {
    const left = analysedGame(['e2e4', 'd7d5', 'g1f3', 'd8d6', 'b1c3', 'd6g3'], {})
    expect(chessSignals(left).topics.take).toBeUndefined()
    // Black gives the queen: 4.hxg3 takes it, another move leaves it.
    const moves = ['e2e4', 'd7d5', 'g1f3', 'd8d6', 'b1c3', 'd6g3']
    expect(chessSignals(analysedGame([...moves, 'h2g3'])).topics.take).toMatchObject({ chances: 1, missed: 0 })
    const missed = analysedGame([...moves, 'd2d4'], { 6: { classification: 'mistake', errorType: 'missed_capture', bestMove: 'h2g3', drop: 40 } })
    expect(chessSignals(missed).topics.take).toEqual({ chances: 1, missed: 1, cost: 40, habits: { piyon: 1 } })
    // 2.exd5 Qxd5 is a trade of pawns: no free piece for Black, who takes back.
    expect(chessSignals(analysedGame(['e2e4', 'd7d5', 'e4d5', 'd8d5'], {}, { userSide: 'b' })).topics.take).toBeUndefined()
  })
})

describe('chessSignals: mates', () => {
  const mateThere = { evalBefore: { kind: 'mate', value: 1 }, winBefore: 100 } satisfies Partial<MoveAnalysis>

  it('counts a mate found and a mate missed', () => {
    const found = analysedGame(SCHOLAR, { 6: { ...mateThere, evalAfter: { kind: 'over', value: 1 } } })
    expect(chessSignals(found).topics.mate).toMatchObject({ chances: 1, missed: 0 })
    const missed = analysedGame([...SCHOLAR.slice(0, 6), 'h5e5'], { 6: { ...mateThere, evalAfter: { kind: 'cp', value: 300 }, classification: 'good', drop: 2, bestMove: 'h5f7' } })
    const { topics, spots } = chessSignals(missed)
    expect(topics.mate).toEqual({ chances: 1, missed: 1, cost: 10, habits: { vezir: 1 } })
    expect(spots.find((spot) => spot.topic === 'mate')).toMatchObject({ best: 'h5f7', move: 'h5e5' })
  })

  it("counts the opponent's mates let in and seen in time", () => {
    const letIn = analysedGame(SCHOLAR, { 5: { classification: 'blunder', errorType: 'allowed_mate', drop: 50, bestMove: 'g7g6' } }, { userSide: 'b' })
    expect(chessSignals(letIn).topics.mateguard).toEqual({ chances: 1, missed: 1, cost: 50, habits: { vezir: 1 } })
    const seen = analysedGame([...SCHOLAR.slice(0, 5), 'g7g6'], {}, { userSide: 'b' })
    expect(chessSignals(seen).topics.mateguard).toMatchObject({ chances: 1, missed: 0 })
  })

  it('finds mates in one for either side and names the back rank', () => {
    const fen = '6k1/5ppp/8/8/8/8/8/R5K1 b - - 0 1'
    const [mate] = matesInOne(fen, 'w')
    expect(mate).toMatchObject({ uci: 'a1a8', piece: 'r' })
    expect(mateHabit(fen, mate, 'b')).toBe('arka')
    expect(matesInOne(fen, 'b')).toEqual([])
  })
})

describe('chessSignals: opening, wins and endgames', () => {
  it('judges the first ten moves: pieces out and castling', () => {
    const { topics } = chessSignals(analysedGame(ITALIAN))
    // Three of the four minor pieces came out, and White castled.
    expect(topics.opening).toMatchObject({ chances: 5, missed: 1, habits: {} })
    const lazy = ['a2a3', 'e7e5', 'b2b3', 'd7d5', 'c2c3', 'g8f6', 'd2d3', 'f8c5', 'h2h3', 'e8g8', 'g2g3', 'b8c6', 'd1c2', 'c8e6', 'c2b2', 'a7a6', 'b2c2', 'h7h6', 'c2b2', 'f8e8']
    expect(chessSignals(analysedGame(lazy)).topics.opening).toMatchObject({ chances: 5, missed: 5, habits: { rok: 1, piyon: 1 } })
  })

  it('says nothing about the opening of games started later or ended early', () => {
    expect(chessSignals(analysedGame(ITALIAN, {}, { prepPlies: 4, startPhase: 'middlegame' })).topics.opening).toBeUndefined()
    expect(chessSignals(analysedGame(ITALIAN.slice(0, 12))).topics.opening).toBeUndefined()
  })

  it('counts games that were won at some point, and those not won in the end', () => {
    const ahead = Object.fromEntries([20, 22, 24, 26].map((ply) => [ply, { winBefore: 95, winAfter: 94 }]))
    expect(chessSignals(analysedGame(ITALIAN, ahead)).topics.convert).toMatchObject({ chances: 1, missed: 0 })
    const lost = chessSignals(analysedGame(ITALIAN, ahead, { result: '0-1' }))
    expect(lost.topics.convert).toMatchObject({ chances: 1, missed: 1, cost: 60 })
    expect(lost.spots.find((spot) => spot.topic === 'convert')?.ply).toBe(26)
    expect(chessSignals(analysedGame(ITALIAN)).topics.convert).toBeUndefined()
  })

  it('leaves out what the computers played before the game was handed over', () => {
    const prep = Object.fromEntries([0, 1, 2, 3, 4, 5].map((ply) => [ply, { prep: true, classification: undefined }]))
    expect(chessSignals(analysedGame(ITALIAN, prep, { prepPlies: 6 })).moves).toBe(12)
  })

  it('keeps some positions of the game for the bots to play on from', () => {
    const { starts } = chessSignals(analysedGame(ITALIAN))
    const { moves } = analysedGame(ITALIAN).analysis!
    expect(starts).toEqual([6, 10, 14, 18, 24].map((ply) => moves[ply].before))
  })
})

describe('isFork', () => {
  it('needs two real targets and a square the forking piece survives on', () => {
    expect(isFork('r3k3/8/8/3N4/8/8/8/4K3 w - - 0 1', 'd5c7')).toBe(true)
    // The queen's bishop guards c7.
    expect(isFork('r3k3/8/3b4/3N4/8/8/8/4K3 w - - 0 1', 'd5c7')).toBe(false)
    expect(isFork('r3k3/8/8/3N4/8/8/8/4K3 w - - 0 1', 'd5e7')).toBe(false)
  })
})

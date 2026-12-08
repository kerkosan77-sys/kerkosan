import { describe, expect, it } from 'vitest'
import { describeChessMove, offeredMaterial } from './describe'
import { playUci } from './motifs'

describe('sacrifices', () => {
  it('sees a piece put where it can be taken', () => {
    // 1.♗xh7+: the bishop takes a pawn and the king can take it back.
    const fen = 'r1bq1rk1/pppn1ppp/4p3/3pP3/1b1P4/2NB1N2/PPP2PPP/R2QK2R w KQ - 0 1'
    expect(describeChessMove(fen, 'd3h7')?.sacrifice).toBe(true)
  })

  it('sees another piece left to be taken', () => {
    // The rook stops guarding the bishop, which the black rook can now take for free.
    const before = '3r2k1/8/8/8/3B4/8/8/3R2K1 w - - 0 1'
    const after = playUci(before, 'd1a1')!.fen
    expect(offeredMaterial(before, after, 'a1', 'w')).toBe(3)
    expect(describeChessMove(before, 'd1a1')?.sacrifice).toBe(true)
  })

  it('does not call a fair trade or a pawn a sacrifice', () => {
    // ♗xf6 ♛xf6: a bishop for a knight.
    const fen = 'rnbqkb1r/pppp1ppp/5n2/4p1B1/4P3/8/PPPP1PPP/RN1QKBNR w KQkq - 0 1'
    expect(describeChessMove(fen, 'g5f6')?.sacrifice).toBe(false)
    expect(describeChessMove('rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2', 'd2d4')?.sacrifice).toBe(false)
  })
})

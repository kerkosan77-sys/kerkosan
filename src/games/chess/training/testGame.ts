import { Chess } from 'chess.js'
import type { MoveAnalysis } from '../../../core/analysis/types'
import type { GameRecord } from '../../../db/types'

/**
 * For tests only: an analysed game from its moves, with what the analysis said about some of them
 * (`notes`, by ply). Moves without a note are good ones in an even game.
 */
export function analysedGame(moves: string[], notes: Record<number, Partial<MoveAnalysis>> = {}, rest: Partial<GameRecord> = {}): GameRecord {
  const board = new Chess()
  const userSide = rest.userSide ?? 'w'
  const list = moves.map((code, ply): MoveAnalysis => {
    const before = board.fen()
    const side = board.turn()
    const move = board.move({ from: code.slice(0, 2), to: code.slice(2, 4), promotion: code[4] })
    return {
      ply,
      label: move.san,
      code,
      side,
      before,
      after: board.fen(),
      isUserMove: side === userSide,
      classification: 'good',
      drop: 0,
      winBefore: 50,
      winAfter: 50,
      ...notes[ply],
    }
  })
  return {
    id: 'oyun',
    gameType: 'chess',
    createdAt: 1000,
    source: 'play',
    record: board.pgn(),
    names: { w: 'Sen', b: 'Bilgisayar' },
    result: '1-0',
    ...rest,
    userSide,
    analysis: { version: 1, depth: 12, analyzedAt: 1, moves: list, summary: { userMoves: 0, counts: {}, errorTypes: {} } as never },
  }
}

/** Quiet, sound opening moves for both sides (White castles; the queen's bishop stays at home). */
export const ITALIAN = [
  'e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'f8c5', 'c2c3', 'g8f6', 'd2d3', 'd7d6',
  'e1g1', 'e8g8', 'b1d2', 'a7a6', 'c4b3', 'c5a7', 'h2h3', 'h7h6', 'f1e1', 'f8e8',
  'd2f1', 'c8e6', 'f1g3', 'd6d5', 'd1e2', 'd8d6', 'g3f5', 'e6f5', 'e4f5', 'a8d8',
]

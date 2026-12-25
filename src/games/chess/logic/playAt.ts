import { Chess } from 'chess.js'
import type { PlayedMove } from '../../../core/types'
import { playUci } from './motifs'
import { formatSan } from './pieces'

/** Plays a move on a bare position: the new position, how the move is shown, and whether it ended the game. */
export function playChessAt(position: string, move: string): PlayedMove | null {
  const played = playUci(position, move)
  if (!played) return null
  const after = new Chess(played.fen)
  return {
    position: played.fen,
    label: formatSan(played.move.san),
    turn: after.turn(),
    ended: after.isCheckmate() ? 'win' : after.isDraw() ? 'draw' : null,
  }
}

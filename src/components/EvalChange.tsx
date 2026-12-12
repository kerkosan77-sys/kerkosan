import type { MoveAnalysis } from '../core/analysis/types'
import { evalText } from '../core/evalScore'
import type { GameModule } from '../core/types'

const percent = (value: number | undefined) => `%${Math.round(value ?? 0)}`

/**
 * How a move changed the game: points in games that show them, like Chess.com ("Puan: +0.35 →
 * −1.20"), the user's winning chances in the others ("Kazanma şansın: %62 → %18"). With `change`
 * off, only where the move left the game.
 */
export default function EvalChange({
  game,
  move,
  change,
  player,
}: {
  game: Pick<GameModule, 'pointScores'>
  move: Pick<MoveAnalysis, 'winBefore' | 'winAfter' | 'evalBefore' | 'evalAfter' | 'isUserMove'>
  change: boolean
  /** Two-player games: the name of the player who moved; the chances are shown for that player. */
  player?: string
}) {
  const points = game.pointScores && move.evalBefore && move.evalAfter ? { before: move.evalBefore, after: move.evalAfter } : null
  // The stored chances are the user's ('w' in two-player games): turned round for the other player.
  const mover = (win: number | undefined) => (player && !move.isUserMove && win !== undefined ? 100 - win : win)
  const before = points ? evalText(points.before) : percent(mover(move.winBefore))
  const after = points ? evalText(points.after) : percent(mover(move.winAfter))
  return (
    <>
      {points ? 'Puan' : player ? `${player} için kazanma şansı` : 'Kazanma şansın'}:{' '}
      {change ? (
        <>
          {before} → <strong>{after}</strong>
        </>
      ) : (
        after
      )}
      {points && <span className="eval-hint"> (+ beyaz önde, − siyah önde)</span>}
    </>
  )
}

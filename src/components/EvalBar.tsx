import type { Side } from '../core/types'

interface EvalBarProps {
  /** The user's winning chances (0-100), or null while not known yet. Sets how full the bar is. */
  win: number | null
  /** Colour of the user's pieces (bottom part of the bar) and of the opponent's (top part). */
  userColor: Side
  /** Text on the bar instead of the winning chances (points in chess: "1.2", "M3"). */
  label?: string | null
  /** Longer text for the tooltip ("Beyaz 1.2 puan önde"). */
  title?: string | null
}

/**
 * Vertical "who is better" bar next to the board, like Chess.com's: the user's share grows from the
 * bottom. Shows the user's winning chances, or the engine's points in games that show points.
 */
export default function EvalBar({ win, userColor, label, title }: EvalBarProps) {
  const known = win !== null
  const value = known ? Math.max(0, Math.min(100, win)) : 50
  // Keep a sliver of each colour visible so the bar never looks empty.
  const height = Math.max(3, Math.min(97, value))
  const ahead = value >= 50
  const text = known ? (label ?? `%${Math.round(value)}`) : '…'
  const words = known ? (title ?? `Kazanma şansın: ${text}`) : 'Hesaplanıyor…'
  return (
    <div
      className={`eval-bar user-${userColor === 'w' ? 'light' : 'dark'}${known ? '' : ' unknown'}`}
      role="meter"
      aria-label={label ? 'Durum' : 'Kazanma şansın'}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={known ? Math.round(value) : undefined}
      aria-valuetext={known ? words : undefined}
      title={words}
    >
      <div className="eval-fill" style={{ height: `${height}%` }} />
      <span className={`eval-label ${ahead ? 'bottom' : 'top'}`}>{text}</span>
    </div>
  )
}

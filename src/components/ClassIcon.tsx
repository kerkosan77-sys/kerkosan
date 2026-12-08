import type { Classification } from '../core/classify'

/** The mark inside each class's round icon: a star for the best move, ✕ for a mistake, ?? for a blunder. */
export const CLASS_GLYPHS: Record<Classification, string> = {
  brilliant: '!!',
  great: '!',
  best: '★',
  excellent: '✓',
  good: '✓',
  book: '',
  forced: '□',
  inaccuracy: '?',
  mistake: '✕',
  blunder: '??',
}

/** A move class as a small coloured circle with its mark, as in the analysis summary. */
export default function ClassIcon({ classification, size }: { classification: Classification; size?: 'small' }) {
  return (
    <span className={`class-icon ci-${classification}${size ? ` ${size}` : ''}`} aria-hidden="true">
      {CLASS_GLYPHS[classification]}
    </span>
  )
}

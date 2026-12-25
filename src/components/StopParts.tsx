import type { Stop } from '../core/training/roadmap'
import { SHOWN_NEEDED } from '../core/training/roadmap'

const PARTS = [
  { id: 'lesson', label: 'Öğren' },
  { id: 'practice', label: 'Pekiştir' },
  { id: 'games', label: 'Oyunda göster' },
] as const

/** The three parts of a stop on the road map, filled as they are done; `labels` also names them. */
export default function StopParts({ stop, labels = false }: { stop: Pick<Stop, 'parts' | 'shown'>; labels?: boolean }) {
  const done = PARTS.filter((part) => stop.parts[part.id]).length
  return (
    <span className={`stop-parts${labels ? ' labelled' : ''}`} role="img" aria-label={`3 bölümden ${done} tanesi bitti`}>
      {PARTS.map((part) => {
        // Two good games are needed: one of them fills half of the part.
        const half = part.id === 'games' && !stop.parts.games && stop.shown.good > 0 && stop.shown.good < SHOWN_NEEDED
        return (
          <span key={part.id} className={`stop-part${stop.parts[part.id] ? ' done' : ''}${half ? ' half' : ''}`}>
            <span className="stop-part-bar" />
            {labels && <span className="stop-part-name">{part.label}</span>}
          </span>
        )
      })}
    </span>
  )
}

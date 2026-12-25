import { useEffect } from 'react'
import { stepLink } from '../core/training/links'
import { finishedShown, type Training } from '../core/training/store'
import type { GameModule } from '../core/types'
import StopParts from './StopParts'

/** The one thing to do now, as a button; `parts` also shows how far that stop of the road map is. */
export default function NextStep({ game, training, parts = false }: { game: GameModule; training: Training; parts?: boolean }) {
  const { next, map } = training
  const link = stepLink(game, next, training.half)
  const stop = 'topic' in next ? map.stops.find((entry) => entry.topic.id === next.topic.id) : undefined
  return (
    <>
      <a className="btn primary next-step" href={link.href}>
        <span className="next-step-icon" aria-hidden="true">
          {link.icon}
        </span>
        <span className="next-step-text">
          <strong>{link.action}</strong>
          <span>{link.title}</span>
        </span>
        <span className="next-step-arrow" aria-hidden="true">
          →
        </span>
      </a>
      {parts && stop && <StopParts stop={stop} labels />}
    </>
  )
}

/** "🎉 Taşını koru tamam!": stops of the road map finished since the last time a screen said so. */
export function FinishedStops({ training }: { training: Training }) {
  const { finished, gameId } = training
  useEffect(() => {
    if (finished.length > 0) finishedShown(gameId)
  }, [finished, gameId])
  if (finished.length === 0) return null
  return (
    <p className="finished-stops" role="status">
      🎉 {finished.map((topic) => topic.title).join(', ')}: durak tamam!
    </p>
  )
}

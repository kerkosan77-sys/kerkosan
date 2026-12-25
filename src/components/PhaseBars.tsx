import type { PlayerSummary } from '../core/stats/player'
import { PHASE_LABELS } from '../core/types'

const oneDecimal = (value: number) => value.toLocaleString('tr-TR', { maximumFractionDigits: 1 })

/** How often each part of the game goes wrong; the weakest one stands out. */
export default function PhaseBars({ summary }: { summary: PlayerSummary }) {
  if (!summary.phases.some((p) => p.moves > 0)) return null
  const top = Math.max(1, ...summary.phases.map((p) => p.per10))
  return (
    <div className="phase-block">
      <h3>10 hamlede hata</h3>
      <ul className="phase-bars">
        {summary.phases.map((p) => (
          <li key={p.phase} className={p.phase === summary.weakest ? 'weak' : ''}>
            <span className="phase-name">{PHASE_LABELS[p.phase]}</span>
            <span className="phase-bar">
              <span style={{ width: `${(p.per10 / top) * 100}%` }} />
            </span>
            <span className="phase-value">{p.moves === 0 ? '–' : oneDecimal(p.per10)}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

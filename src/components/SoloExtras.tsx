import { useState } from 'react'
import Modal from './Modal'

interface SoloExtrasProps {
  onNew: () => void
  /** The game is over: a new one is the next step. */
  over: boolean
  disabled?: boolean
  /** The difficulty the results are for. */
  levelName: string
  results: [label: string, value: string | number][]
  rules: string[]
}

/**
 * The last row of a single-player game: a new game, the player's results and the rules. The last two
 * open in a window, so the page itself never grows taller than the screen.
 */
export default function SoloExtras({ onNew, over, disabled, levelName, results, rules }: SoloExtrasProps) {
  const [open, setOpen] = useState<'results' | 'rules' | null>(null)
  return (
    <div className="button-row solo-extras">
      <button type="button" className={`btn${over ? ' primary' : ''}`} onClick={onNew} disabled={disabled}>
        <span aria-hidden="true">↻</span> Yeni oyun
      </button>
      <button type="button" className="btn" onClick={() => setOpen('results')}>
        <span aria-hidden="true">🏆</span> Sonuçlar
      </button>
      <button type="button" className="btn" onClick={() => setOpen('rules')}>
        <span aria-hidden="true">📖</span> Kurallar
      </button>
      {open === 'results' && (
        <Modal title={`Sonuçlar · ${levelName}`} onClose={() => setOpen(null)}>
          <div className="player-levels">
            {results.map(([label, value]) => (
              <div key={label} className="level-box">
                <span>{label}</span>
                <strong>{value}</strong>
              </div>
            ))}
          </div>
        </Modal>
      )}
      {open === 'rules' && (
        <Modal title="Kurallar" onClose={() => setOpen(null)}>
          <ul className="solo-rules">
            {rules.map((rule) => (
              <li key={rule}>{rule}</li>
            ))}
          </ul>
        </Modal>
      )}
    </div>
  )
}

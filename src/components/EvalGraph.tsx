import { useRef, type PointerEvent } from 'react'

interface EvalGraphProps {
  /** The user's winning chances (0-100) at every position: before the first move, then after each move. */
  values: number[]
  /** The position on the board (0 = before the first move). */
  current: number
  /** The user's errors: the position right after the move, and its class (for the colour). */
  marks: { index: number; className: string; title: string }[]
  /** Where each part of the game begins. */
  phases: { index: number; label: string }[]
  /** Games started from a later part: the computers' moves at the start, shaded. */
  prep?: number
  onSelect: (index: number) => void
}

const W = 1000
const H = 100

/**
 * The game at a glance: the user's winning chances move by move, above the middle line when the user
 * is better. Errors are coloured dots, the parts of the game are separated by thin lines. Touching or
 * dragging along it jumps to that moment.
 */
export default function EvalGraph({ values, current, marks, phases, prep = 0, onSelect }: EvalGraphProps) {
  const ref = useRef<HTMLDivElement>(null)
  const last = Math.max(1, values.length - 1)
  const x = (i: number) => (i / last) * W
  const y = (v: number) => H - (Math.max(0, Math.min(100, v)) / 100) * H
  const points = values.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`)
  const line = `M${points.join(' L')}`
  const area = `M0,${H / 2} L${points.join(' L')} L${x(values.length - 1).toFixed(1)},${H / 2} Z`
  const percent = (i: number) => `${(i / last) * 100}%`

  function select(event: PointerEvent<HTMLDivElement>) {
    const box = ref.current?.getBoundingClientRect()
    if (!box || box.width === 0) return
    const fraction = Math.max(0, Math.min(1, (event.clientX - box.left) / box.width))
    onSelect(Math.round(fraction * last))
  }

  return (
    <div
      ref={ref}
      className="eval-graph"
      role="slider"
      aria-label="Oyunun grafiği: hamleye gitmek için dokun"
      aria-valuemin={0}
      aria-valuemax={values.length - 1}
      aria-valuenow={current}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId)
        select(event)
      }}
      onPointerMove={(event) => {
        if (event.buttons > 0) select(event)
      }}
    >
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <clipPath id="eval-graph-up">
            <rect x="0" y="0" width={W} height={H / 2} />
          </clipPath>
          <clipPath id="eval-graph-down">
            <rect x="0" y={H / 2} width={W} height={H / 2} />
          </clipPath>
        </defs>
        <path d={area} className="eg-area-up" clipPath="url(#eval-graph-up)" />
        <path d={area} className="eg-area-down" clipPath="url(#eval-graph-down)" />
        <line x1="0" y1={H / 2} x2={W} y2={H / 2} className="eg-mid" vectorEffect="non-scaling-stroke" />
        {phases
          .filter((phase) => phase.index > 0)
          .map((phase) => (
            <line key={phase.index} x1={x(phase.index)} y1="0" x2={x(phase.index)} y2={H} className="eg-phase" vectorEffect="non-scaling-stroke" />
          ))}
        {prep > 0 && <rect x="0" y="0" width={x(Math.min(prep, last))} height={H} className="eg-prep" />}
        <path d={line} className="eg-line" vectorEffect="non-scaling-stroke" />
      </svg>
      {prep > 0 && (
        <span className="eg-prep-label" style={{ left: percent(Math.min(prep, last)) }}>
          sana geçti
        </span>
      )}
      {phases.map((phase) => (
        <span key={phase.index} className="eg-phase-label" style={{ left: percent(phase.index) }}>
          {phase.label}
        </span>
      ))}
      {marks.map((mark) => (
        <span
          key={mark.index}
          className={`eg-dot ci-${mark.className}`}
          title={mark.title}
          style={{ left: percent(mark.index), top: `${(y(values[mark.index] ?? 50) / H) * 100}%` }}
        />
      ))}
      <span className="eg-current" style={{ left: percent(Math.min(current, values.length - 1)) }} />
    </div>
  )
}

import { useEffect, useRef, useState } from 'react'
import { quickSettings } from '../core/analysis/quick'
import type { EngineLine, GameModule } from '../core/types'

/** How many moves the engine shows for the position on the board. */
export const LINE_COUNT = 3

/** Waits this long after the board changes before searching (stepping through moves quickly starts no search). */
const SETTLE_MS = 150

export interface EngineView {
  position: string
  lines: EngineLine[]
  depth: number
  /** Still searching deeper. */
  thinking: boolean
}

/** What the engine found for a position, and how deep it looked. */
export interface EngineResult {
  lines: EngineLine[]
  depth: number
}

export interface EngineLinesState {
  /** The engine's lines for the position on the board (null until it has looked). */
  view: EngineView | null
  /** Every position searched on this page so far, the board's and the extra ones. */
  known: ReadonlyMap<string, EngineResult>
  /** Goes up whenever something new is known. */
  revision: number
}

/**
 * Searches deeper and deeper: a quick look first (answers in a moment), then the full analysis
 * depth, stopped by the clock on engines that can be.
 */
export function engineSteps(game: Pick<GameModule, 'quickAnalysis' | 'analysisDepth'>): { depth: number; maxMs?: number }[] {
  const quick = quickSettings(game)
  return [quick, { depth: Math.max(quick.depth + 1, game.analysisDepth), maxMs: 5000 }]
}

/**
 * The engine's best lines for the position on the board in the analysis, worked out again whenever
 * the board changes (a move played there, or stepping through the game). Uses the "coach" engine,
 * so the full analysis running in the background is not disturbed.
 *
 * `extra` positions get a quick look too, after the board's first one (the positions before and
 * after the moves the user tried, so each of those moves can be judged). Positions already
 * searched are not searched again; a null position searches only the extra ones.
 */
export function useEngineLines(game: GameModule, position: string | null, enabled: boolean, extra: readonly string[] = []): EngineLinesState {
  const [view, setView] = useState<EngineView | null>(null)
  const [revision, setRevision] = useState(0)
  const knownRef = useRef<{ game: GameModule; map: Map<string, EngineResult> }>({ game, map: new Map() })
  if (knownRef.current.game !== game) knownRef.current = { game, map: new Map() }
  const known = knownRef.current.map
  const extraKey = extra.join('\n')

  useEffect(() => {
    if (!enabled) return
    let alive = true
    const engine = game.engine('coach')
    const steps = engineSteps(game)
    const others = extraKey ? extraKey.split('\n') : []
    const remember = (at: string, lines: EngineLine[], depth: number) => {
      const old = known.get(at)
      if (!old || old.depth <= depth) known.set(at, { lines, depth })
      setRevision((n) => n + 1)
    }
    const timer = window.setTimeout(async () => {
      try {
        for (let i = 0; i < steps.length && alive; i++) {
          if (position) {
            const found = known.get(position)
            const last = i === steps.length - 1
            if (found && found.depth >= steps[i].depth) {
              // Searched as deep before (stepping back to a position seen already): shown at once.
              setView({ position, lines: found.lines, depth: found.depth, thinking: !last && found.depth < steps[steps.length - 1].depth })
            } else {
              setView((previous) => (previous?.position === position ? { ...previous, thinking: true } : { position, lines: [], depth: 0, thinking: true }))
              const lines = await engine.analyze(position, { depth: steps[i].depth, multiPV: LINE_COUNT, maxMs: steps[i].maxMs })
              if (!alive) return
              remember(position, lines, steps[i].depth)
              setView({ position, lines, depth: steps[i].depth, thinking: !last })
            }
          }
          // After the board's quick look: a quick look at the extra positions not searched yet.
          if (i === 0) {
            for (const at of others) {
              if (!alive) return
              if (known.has(at) || at === position) continue
              const lines = await engine.analyze(at, { depth: steps[0].depth, multiPV: LINE_COUNT, maxMs: steps[0].maxMs })
              if (!alive) return
              remember(at, lines, steps[0].depth)
            }
          }
        }
      } catch {
        if (alive && position) setView((previous) => (previous?.position === position ? { ...previous, thinking: false } : null))
      }
    }, SETTLE_MS)
    return () => {
      alive = false
      window.clearTimeout(timer)
      // A search for a position no longer on the board is not needed: stop it.
      engine.cancelAll()
    }
  }, [game, position, enabled, extraKey, known])

  return { view: enabled && position && view?.position === position ? view : null, known, revision }
}

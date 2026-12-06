import { useEffect, useState } from 'react'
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
 */
export function useEngineLines(game: GameModule, position: string, enabled: boolean): EngineView | null {
  const [view, setView] = useState<EngineView | null>(null)

  useEffect(() => {
    if (!enabled || !position) return
    let alive = true
    const engine = game.engine('coach')
    const steps = engineSteps(game)
    const timer = window.setTimeout(async () => {
      for (let i = 0; i < steps.length && alive; i++) {
        setView((previous) => (previous?.position === position ? { ...previous, thinking: true } : { position, lines: [], depth: 0, thinking: true }))
        try {
          const lines = await engine.analyze(position, { depth: steps[i].depth, multiPV: LINE_COUNT, maxMs: steps[i].maxMs })
          if (!alive) return
          setView({ position, lines, depth: steps[i].depth, thinking: i < steps.length - 1 })
        } catch {
          if (alive) setView((previous) => (previous?.position === position ? { ...previous, thinking: false } : null))
          return
        }
      }
    }, SETTLE_MS)
    return () => {
      alive = false
      window.clearTimeout(timer)
      // A search for a position no longer on the board is not needed: stop it.
      engine.cancelAll()
    }
  }, [game, position, enabled])

  return enabled && view?.position === position ? view : null
}

import { describe, expect, it } from 'vitest'
import { chessModule } from '../games/chess'
import { engineSteps } from './useEngineLines'

describe('engine lines in the analysis', () => {
  it('looks quickly first, then to the full analysis depth', () => {
    expect(engineSteps(chessModule)).toEqual([
      { depth: 10, maxMs: 250 },
      { depth: 14, maxMs: 5000 },
    ])
    expect(engineSteps({ analysisDepth: 7, quickAnalysis: { depth: 5, maxMs: 300 } })).toEqual([
      { depth: 5, maxMs: 300 },
      { depth: 7, maxMs: 5000 },
    ])
    // The second look is always deeper than the first.
    expect(engineSteps({ analysisDepth: 4, quickAnalysis: { depth: 6 } })[1].depth).toBe(7)
  })
})

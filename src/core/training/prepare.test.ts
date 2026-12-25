import { describe, expect, it } from 'vitest'
import { chessModule } from '../../games/chess'
import { chessTraining as kit } from '../../games/chess/training/kit'
import { buildProfile } from './profile'
import { missingFor, startFor } from './prepare'
import { EMPTY_STATE, buildRoadMap } from './roadmap'
import { needsOf } from './session'
import type { GameSignals } from './types'

const map = buildRoadMap(kit.topics, buildProfile(kit.topics, []), EMPTY_STATE, [])
const pool = await kit.pool()

describe('missingFor', () => {
  it('wants the exercises of the next three stops, the current one first', () => {
    const { missing, ready, wanted } = missingFor({ kit, map }, [])
    const next = map.stops.slice(0, 3).map((stop) => stop.topic.id)
    expect(missing.map((entry) => entry.topic)).toEqual(next)
    expect(ready).toBe(0)
    expect(wanted).toBe(next.flatMap((topic) => [...needsOf(kit, topic).values()]).reduce((sum, count) => sum + count, 0))
  })

  it('counts what is there and stops asking once a stop is stocked', () => {
    const first = map.stops[0].topic.id
    const needs = needsOf(kit, first)
    const stock = [...needs].flatMap(([ask, count]) => pool.filter((exercise) => exercise.ask === ask).slice(0, count + 2))
    const { missing, ready } = missingFor({ kit, map }, stock)
    expect(missing.map((entry) => entry.topic)).not.toContain(first)
    // More than enough of one kind does not count for another.
    expect(ready).toBe([...needs.values()].reduce((sum, count) => sum + count, 0))
  })
})

describe('startFor', () => {
  const signals = (starts: string[]): GameSignals => ({ gameId: 'g', version: 1, analyzedAt: 1, at: 1, moves: 30, topics: {}, spots: [], starts })
  const MIDDLE = 'r2q1rk1/ppp1bppp/2npbn2/4p3/4P3/2NPBN2/PPP1BPPP/R2Q1RK1 w - - 4 9'
  const ENDINGS = ['8/5pk1/6p1/8/3R4/6P1/r4PK1/8 w - - 0 40', '8/8/4k3/8/3K4/4P3/8/8 w - - 0 50', '8/p4k2/8/8/8/5K2/P7/8 b - - 0 45']

  it("lets the bots play on from the user's own games", () => {
    const own = [signals([MIDDLE]), signals([MIDDLE, MIDDLE])]
    expect(startFor(chessModule, { kit, signals: own }, 'guard', () => 0.5)).toBe(MIDDLE)
  })

  it('starts endgame exercises in endgames', () => {
    const own = [signals([MIDDLE, MIDDLE, MIDDLE, ...ENDINGS])]
    for (const random of [0, 0.4, 0.9]) expect(ENDINGS).toContain(startFor(chessModule, { kit, signals: own }, 'endgame', () => random))
  })

  it('takes known openings while the user has no games', () => {
    expect(kit.starts()).toContain(startFor(chessModule, { kit, signals: [] }, 'guard', () => 0.3))
  })
})

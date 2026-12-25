import { describe, expect, it } from 'vitest'
import { PROFILE_GAMES, buildProfile, scoreOf, statFor } from './profile'
import type { GameSignals, Topic, TopicSignal } from './types'

const topic = (id: string, rest: Partial<Topic> = {}): Topic => ({
  id,
  icon: '★',
  title: id,
  weight: 1,
  measure: { kind: 'rate', per: 30, scale: 1.5, enough: 50 },
  figure: () => '',
  mission: '',
  slip: () => '',
  rule: 'genel kural',
  habits: { a: { label: 'A', rule: 'a kuralı' }, b: { label: 'B', rule: 'b kuralı' } },
  ...rest,
})

const signal = (chances: number, missed: number, cost = 0, habits: Record<string, number> = {}): TopicSignal => ({ chances, missed, cost, habits })

/** `at` falls from one game to the next: newest first, as the profile expects them. */
const game = (index: number, topics: Record<string, TopicSignal>, spots: GameSignals['spots'] = []): GameSignals => ({
  gameId: `g${index}`,
  version: 1,
  analyzedAt: 1,
  at: 1000 - index,
  moves: 30,
  topics,
  spots,
  starts: [],
})

describe('scoreOf', () => {
  it('says nothing until there is enough to go by', () => {
    expect(scoreOf({ kind: 'rate', per: 30, scale: 1.5, enough: 50 }, { chances: 49, missed: 9 })).toBeNull()
    expect(scoreOf({ kind: 'ratio', enough: 3 }, { chances: 2, missed: 0 })).toBeNull()
  })

  it('gives 100 when nothing goes wrong per move, and falls with every mistake', () => {
    const rate = { kind: 'rate', per: 30, scale: 1.5, enough: 50 } as const
    expect(scoreOf(rate, { chances: 300, missed: 0 })).toBe(100)
    const scores = [5, 10, 15, 30].map((missed) => scoreOf(rate, { chances: 300, missed })!)
    expect(scores).toEqual([...scores].sort((a, b) => b - a))
    // At `scale` mistakes per `per` moves the score is 37.
    expect(scoreOf(rate, { chances: 300, missed: 15 })).toBe(37)
  })

  it('takes the used share of the chances, stricter for skills that should not fail', () => {
    expect(scoreOf({ kind: 'ratio', enough: 3 }, { chances: 9, missed: 0 })).toBe(95)
    expect(scoreOf({ kind: 'ratio', enough: 3 }, { chances: 4, missed: 1 })).toBe(70)
    expect(scoreOf({ kind: 'ratio', enough: 3, strict: 1.6 }, { chances: 4, missed: 1 })).toBe(57)
    expect(scoreOf({ kind: 'ratio', enough: 3 }, { chances: 5, missed: 5 })).toBe(8)
  })
})

describe('buildProfile', () => {
  it('adds up the games: score, cost per game and the habits behind the mistakes', () => {
    const games = [game(0, { guard: signal(30, 2, 40, { a: 2 }) }), game(1, { guard: signal(30, 1, 20, { b: 1 }) }), game(2, {})]
    const profile = buildProfile([topic('guard')], games)
    const stat = statFor(profile, 'guard')!
    expect(profile.games).toBe(3)
    expect(profile.moves).toBe(90)
    expect(stat).toMatchObject({ chances: 60, missed: 3, perGame: 1, impact: 20, status: 'weak', trend: null })
    expect(stat.habits).toEqual([
      { id: 'a', count: 2 },
      { id: 'b', count: 1 },
    ])
  })

  it('looks at the latest games only, so it follows how the user plays now', () => {
    const now = Array.from({ length: PROFILE_GAMES }, (_, i) => game(i, { guard: signal(30, 0) }))
    const before = Array.from({ length: 10 }, (_, i) => game(PROFILE_GAMES + i, { guard: signal(30, 9) }))
    expect(statFor(buildProfile([topic('guard')], [...now, ...before]), 'guard')).toMatchObject({ score: 100, status: 'good', missed: 0 })
  })

  it('shows the mistakes of each topic with their game, latest first', () => {
    const spot = (id: string, ply: number) => ({ topic: id, ply, side: 'w' as const, habits: [], cost: 10, position: 'p', move: 'm' })
    const profile = buildProfile([topic('guard'), topic('fork')], [game(0, {}, [spot('guard', 4), spot('fork', 6)]), game(1, {}, [spot('guard', 8)])])
    expect(statFor(profile, 'guard')!.spots.map((entry) => [entry.gameId, entry.ply])).toEqual([
      ['g0', 4],
      ['g1', 8],
    ])
  })

  it('uses the test only for what the games do not show', () => {
    const test = { at: 1, topics: { guard: { right: 0, total: 2 }, fork: { right: 2, total: 2 } } }
    const profile = buildProfile([topic('guard'), topic('fork'), topic('mate')], [game(0, { guard: signal(60, 0) })], test)
    expect(statFor(profile, 'guard')).toMatchObject({ score: 100 })
    expect(statFor(profile, 'guard')!.fromTest).toBeUndefined()
    expect(statFor(profile, 'fork')).toMatchObject({ fromTest: true, status: 'good' })
    expect(statFor(profile, 'mate')).toMatchObject({ score: null, status: 'unknown' })
  })

  it('says whether a topic gets better once there are enough games', () => {
    const games = Array.from({ length: 12 }, (_, i) => game(i, { guard: signal(30, i < 6 ? 0 : 2) }))
    const profile = buildProfile([topic('guard')], games)
    expect(statFor(profile, 'guard')!.trend).toBeGreaterThan(50)
    expect(statFor(buildProfile([topic('guard')], games.slice(0, 11)), 'guard')!.trend).toBeNull()
  })
})

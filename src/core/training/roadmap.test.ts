import { describe, expect, it } from 'vitest'
import { stepLink } from './links'
import { buildProfile, statFor } from './profile'
import {
  EMPTY_STATE,
  SEEN_LIMIT,
  addSession,
  buildRoadMap,
  finishStops,
  gameResult,
  mergeTraining,
  nextStep,
  targetFor,
  type NextStep,
} from './roadmap'
import type { GameSignals, Topic, TopicSignal, TrainingSession, TrainingState } from './types'

const RATE = { kind: 'rate', per: 30, scale: 1.5, enough: 50 } as const
const RATIO = { kind: 'ratio', enough: 3 } as const

const topic = (id: string, weight: number, measure: Topic['measure'] = RATE): Topic => ({
  id,
  icon: '★',
  title: id,
  weight,
  measure,
  figure: () => '',
  mission: '',
  slip: () => '',
  rule: '',
  habits: {},
})

const GUARD = topic('guard', 1)
const TAKE = topic('take', 0.95, RATIO)
const FORK = topic('fork', 0.75)
const TOPICS = [GUARD, TAKE, FORK]

const signal = (chances: number, missed: number, cost = missed * 20): TopicSignal => ({ chances, missed, cost, habits: {} })
const game = (at: number, topics: Record<string, TopicSignal>, moves = 30): GameSignals => ({
  gameId: `g${at}`,
  version: 1,
  analyzedAt: 1,
  at,
  moves,
  topics,
  spots: [],
  starts: [],
})

const mapOf = (state: TrainingState, signals: GameSignals[]) => buildRoadMap(TOPICS, buildProfile(TOPICS, signals, state.test), state, signals)
const stepOf = (state: TrainingState, signals: GameSignals[], unfixed: { gameId: string; count: number } | null = null): NextStep =>
  nextStep({ map: mapOf(state, signals), state, signals, unfixed })

const session = (at: number, stage: 1 | 2, right = 8, total = 8): TrainingSession => ({ at, stage, right, total })

/** Two games in which pieces were left and forks missed; free pieces were always taken. */
const WEAK = [game(20, { guard: signal(30, 3), take: signal(4, 0), fork: signal(30, 1) }), game(10, { guard: signal(30, 3), take: signal(4, 0), fork: signal(30, 1) })]

describe('buildRoadMap', () => {
  it('puts what holds this user back most first, and what already goes well aside', () => {
    const map = mapOf(EMPTY_STATE, WEAK)
    expect(map.stops.map((stop) => [stop.topic.id, stop.state])).toEqual([
      ['guard', 'now'],
      ['fork', 'next'],
      ['take', 'good'],
    ])
    expect(map.current?.topic.id).toBe('guard')
  })

  it('gives another player another road', () => {
    const other = [game(20, { guard: signal(60, 0), take: signal(6, 5, 90), fork: signal(80, 0) })]
    expect(mapOf(EMPTY_STATE, other).stops.map((stop) => stop.topic.id)).toEqual(['take', 'guard', 'fork'])
    expect(mapOf(EMPTY_STATE, other).current?.topic.id).toBe('take')
  })

  it('keeps the stop being worked on first until it is done, even when the numbers change', () => {
    const state = addSession(EMPTY_STATE, FORK, statFor(buildProfile(TOPICS, WEAK), 'fork'), session(30, 1))
    expect(mapOf(state, WEAK).current?.topic.id).toBe('fork')
  })

  it('starts with the basics when nothing is known', () => {
    expect(mapOf(EMPTY_STATE, []).stops.map((stop) => stop.topic.id)).toEqual(['guard', 'take', 'fork'])
  })
})

describe('gameResult and targetFor', () => {
  it('asks for half of the mistakes made until now', () => {
    const stat = statFor(buildProfile(TOPICS, WEAK), 'guard')!
    expect(stat.perGame).toBe(3)
    expect(targetFor(GUARD, stat)).toBe(1)
    expect(targetFor(TAKE, statFor(buildProfile(TOPICS, WEAK), 'take')!)).toBe(0)
  })

  it('judges a game by the target; short games only when they went wrong', () => {
    expect(gameResult(GUARD, signal(30, 1), 30, 1)).toBe(true)
    expect(gameResult(GUARD, signal(30, 2), 30, 1)).toBe(false)
    expect(gameResult(GUARD, signal(5, 0), 5, 1)).toBeNull()
    expect(gameResult(GUARD, signal(5, 2), 5, 1)).toBe(false)
  })

  it('judges chances by the share used, and says nothing when none came up', () => {
    expect(gameResult(TAKE, signal(3, 1), 30)).toBe(true)
    expect(gameResult(TAKE, signal(2, 1), 30)).toBe(false)
    expect(gameResult(TAKE, signal(0, 0), 30)).toBeNull()
    expect(gameResult(TAKE, undefined, 30)).toBeNull()
  })
})

describe('nextStep', () => {
  it('begins with the test for a user without games, unless it was done', () => {
    expect(stepOf(EMPTY_STATE, [])).toEqual({ kind: 'test' })
    const tested = { ...EMPTY_STATE, test: { at: 5, topics: { guard: { right: 0, total: 2 }, take: { right: 2, total: 2 } } } }
    expect(stepOf(tested, [])).toMatchObject({ kind: 'lesson', topic: { id: 'guard' } })
  })

  it('goes on with the stop a user without games picked, instead of the test', () => {
    expect(stepOf({ ...EMPTY_STATE, current: 'fork' }, [])).toMatchObject({ kind: 'lesson', topic: { id: 'fork' } })
    const learned: TrainingState = { ...EMPTY_STATE, current: 'fork', topics: { fork: { sessions: [session(10, 1)], target: 0 } } }
    expect(stepOf(learned, [])).toMatchObject({ kind: 'mission', topic: { id: 'fork' } })
  })

  it('takes turns between work and play, and finishes a stop when all three parts are done', () => {
    const kinds: string[] = []
    let state: TrainingState = EMPTY_STATE
    let games = WEAK
    const see = (unfixed: { gameId: string; count: number } | null = null) => {
      const step = stepOf(state, games, unfixed)
      kinds.push(step.kind + ('topic' in step ? ` ${step.topic.id}` : ''))
    }
    const work = (at: number, stage: 1 | 2, right?: number) => {
      state = addSession(state, GUARD, statFor(buildProfile(TOPICS, games), 'guard'), session(at, stage, right))
    }
    const play = (at: number, missed: number) => {
      games = [game(at, { guard: signal(30, missed), take: signal(4, 0), fork: signal(30, 1) }), ...games]
    }

    see({ gameId: 'g20', count: 3 }) // the last game's mistakes first
    see()
    work(30, 1, 3) // under half right: once more, after a game in between
    see()
    work(35, 1)
    see()
    play(40, 0)
    see({ gameId: 'g40', count: 1 })
    see()
    work(50, 2)
    see()
    play(60, 4) // it went wrong: practice again
    see()
    work(70, 2)
    see()
    play(80, 1)
    const { state: after, finished } = finishStops(TOPICS, state, games, 90)
    state = after
    see()

    expect(finished.map((entry) => entry.id)).toEqual(['guard'])
    expect(state.topics.guard.doneAt).toBe(90)
    expect(mapOf(state, games).stops.at(-1)).toMatchObject({ topic: { id: 'guard' }, state: 'done', filled: 3 })
    expect(kinds).toEqual([
      'fix',
      'lesson guard',
      'lesson guard',
      'mission guard',
      'fix',
      'practice guard',
      'mission guard',
      'practice guard',
      'mission guard',
      'lesson fork',
    ])
  })

  it('counts only games played after the work began', () => {
    // Two clean games, but before the first lesson.
    const before = [game(20, { guard: signal(30, 0) }), game(10, { guard: signal(30, 0) })]
    let state = addSession(EMPTY_STATE, GUARD, undefined, session(30, 1))
    state = addSession(state, GUARD, undefined, session(31, 2))
    expect(finishStops(TOPICS, state, before, 90).finished).toEqual([])
    const after = [game(41, { guard: signal(30, 0) }), game(40, { guard: signal(30, 0) }), ...before]
    expect(finishStops(TOPICS, state, after, 90).finished).toEqual([GUARD])
  })

  it('just lets the user play when nothing on the map needs work', () => {
    const good = [game(20, { guard: signal(100, 0), take: signal(9, 0), fork: signal(100, 0) })]
    expect(stepOf(EMPTY_STATE, good)).toEqual({ kind: 'play' })
  })

  it('opens a finished stop again only when it has become a weakness since then', () => {
    const ended = (doneAt: number): TrainingState => ({ ...EMPTY_STATE, topics: { guard: { sessions: [session(1, 1), session(2, 2)], target: 1, doneAt } } })
    // The weak games were before the end: the stop stays done, whatever the profile says.
    expect(mapOf(ended(25), WEAK).stops.at(-1)).toMatchObject({ topic: { id: 'guard' }, state: 'done' })
    const done = ended(5)
    expect(mapOf(done, WEAK).current?.topic.id).toBe('guard')
    const again = addSession(done, GUARD, statFor(buildProfile(TOPICS, WEAK), 'guard'), session(30, 1))
    expect(again.topics.guard).toEqual({ sessions: [session(30, 1)], target: 1, since: 30 })
  })
})

describe('stepLink', () => {
  it('leads every step to its page', () => {
    const link = (step: NextStep) => stepLink({ slug: 'satranc' }, step)
    expect(link({ kind: 'fix', gameId: 'a/b', count: 3 })).toMatchObject({ href: '#/satranc/bulmaca/a%2Fb', action: 'Hatalarını düzelt (3)' })
    expect(link({ kind: 'test' }).href).toBe('#/satranc/calisma/test')
    expect(link({ kind: 'lesson', topic: GUARD })).toMatchObject({ href: '#/satranc/calisma/guard', action: 'Derse başla', title: 'guard' })
    expect(link({ kind: 'practice', topic: GUARD })).toMatchObject({ href: '#/satranc/calisma/guard', action: 'Pekiştir' })
    expect(link({ kind: 'mission', topic: GUARD }).href).toBe('#/satranc/oyna/guard')
    expect(link({ kind: 'play' }).href).toBe('#/satranc/oyna')
  })

  it('says when it goes on with a session left in the middle', () => {
    const action = (step: NextStep, half: string) => stepLink({ slug: 'satranc' }, step, half).action
    expect(action({ kind: 'test' }, 'test')).toBe('Teste devam et')
    expect(action({ kind: 'lesson', topic: GUARD }, 'guard')).toBe('Derse devam et')
    expect(action({ kind: 'practice', topic: GUARD }, 'guard')).toBe('Pekiştirmeye devam et')
    expect(action({ kind: 'lesson', topic: GUARD }, 'fork')).toBe('Derse başla')
  })
})

describe('mergeTraining', () => {
  const phone: TrainingState = { topics: { guard: { sessions: [session(10, 1)], target: 2 } }, current: 'guard', seen: ['a', 'b'] }

  it('keeps the sessions of both devices, each once', () => {
    const computer: TrainingState = { topics: { guard: { sessions: [session(10, 1), session(20, 2)], target: 2 }, fork: { sessions: [session(5, 1)], target: 0 } }, current: 'fork', seen: ['b', 'c'] }
    const merged = mergeTraining(phone, computer)
    expect(merged.topics.guard.sessions.map((entry) => entry.at)).toEqual([10, 20])
    expect(merged.topics.fork.sessions).toHaveLength(1)
    expect(merged.seen).toEqual(['b', 'c', 'a'])
    // The stop worked on last, on whichever device.
    expect(merged.current).toBe('fork')
    expect(mergeTraining(merged, phone).topics).toEqual(merged.topics)
  })

  it('keeps an ending known on one device only', () => {
    const computer: TrainingState = { topics: { guard: { sessions: [session(10, 1), session(20, 2)], target: 2, doneAt: 30 } }, seen: [] }
    const merged = mergeTraining(phone, computer)
    expect(merged.topics.guard.doneAt).toBe(30)
    expect(merged.current).toBeUndefined()
  })

  it('does not bring back what came before a stop was started over', () => {
    const old: TrainingState = { topics: { guard: { sessions: [session(10, 1), session(20, 2)], target: 2, doneAt: 30 } }, seen: [] }
    const again: TrainingState = { topics: { guard: { sessions: [session(50, 1)], target: 1, since: 40 } }, current: 'guard', seen: [] }
    for (const merged of [mergeTraining(again, old), mergeTraining(old, again)]) {
      expect(merged.topics.guard).toEqual({ sessions: [session(50, 1)], target: 1, since: 40 })
      expect(merged.current).toBe('guard')
    }
  })

  it('takes the later test and forgets the oldest exercises beyond the limit', () => {
    const a: TrainingState = { topics: {}, test: { at: 1, topics: {} }, seen: Array.from({ length: SEEN_LIMIT }, (_, i) => `a${i}`) }
    const b: TrainingState = { topics: {}, test: { at: 2, topics: { guard: { right: 1, total: 1 } } }, seen: ['b0'] }
    const merged = mergeTraining(a, b)
    expect(merged.test?.at).toBe(2)
    expect(merged.seen).toHaveLength(SEEN_LIMIT)
  })
})

import { describe, expect, it } from 'vitest'
import { chessTraining as kit } from '../../games/chess/training/kit'
import { analysedGame } from '../../games/chess/training/testGame'
import { buildProfile, statFor } from './profile'
import { EMPTY_STATE } from './roadmap'
import { TEST, buildSession, buildTest, canResume, focusOf, habitsOf, needsOf, type SavedSession, type SessionStep } from './session'
import type { Exercise, GameSignals, TopicStat, TrainingState } from './types'

/** The same "random" numbers every time. */
function dice(seed = 1): () => number {
  let state = seed
  return () => {
    state = (state * 48271) % 2147483647
    return state / 2147483647
  }
}

const pool = await kit.pool()
const topicOf = (id: string) => kit.topics.find((topic) => topic.id === id)!
const exercises = (steps: SessionStep[]): Exercise[] => steps.flatMap((step) => (step.kind === 'exercise' ? [step.exercise] : []))
const build = (id: string, stage: 1 | 2, rest: { stat?: TopicStat; state?: TrainingState; stock?: Exercise[] } = {}) =>
  buildSession({ kit, topic: topicOf(id), stage, stat: rest.stat, state: rest.state ?? EMPTY_STATE, stock: rest.stock ?? [], pool, random: dice() })

// White puts the knight where the other knight takes it: 3.Nxe5? Nxe5.
const BLUNDER = analysedGame(['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f3e5', 'c6e5'], {
  4: { classification: 'blunder', errorType: 'hung_piece', drop: 30, bestMove: 'f1c4' },
})
const signals: GameSignals[] = [{ gameId: 'oyun', version: 1, analyzedAt: 1, at: 1000, ...kit.signals(BLUNDER) }]
const guardStat = statFor(buildProfile(kit.topics, signals), 'guard')!

describe('canResume', () => {
  const DAY = 24 * 60 * 60 * 1000
  const saved: SavedSession = { topic: 'guard', stage: 1, steps: build('guard', 1).map((step) => ({ step })), index: 3, results: [], at: 10 * DAY }

  it('goes on with the same part of the same topic, for a few days', () => {
    expect(canResume(saved, 'guard', 1, 11 * DAY)).toBe(true)
    expect(canResume(saved, 'guard', 1, 14 * DAY)).toBe(false)
    expect(canResume(saved, 'guard', 2, 11 * DAY)).toBe(false)
    expect(canResume(saved, TEST, 1, 11 * DAY)).toBe(false)
    expect(canResume(undefined, 'guard', 1, 11 * DAY)).toBe(false)
  })

  it('needs something done and something left', () => {
    expect(canResume({ ...saved, index: 0 }, 'guard', 1, 11 * DAY)).toBe(false)
    expect(canResume({ ...saved, index: saved.steps.length }, 'guard', 1, 11 * DAY)).toBe(false)
  })
})

describe('buildSession', () => {
  it('has a full lesson and practice for every stop, without asking the same position twice', () => {
    for (const topic of kit.topics) {
      for (const stage of [1, 2] as const) {
        const steps = build(topic.id, stage)
        const asked = exercises(steps)
        expect(asked.length, `${topic.id} ${stage}`).toBeGreaterThanOrEqual(5)
        expect(new Set(asked.map((exercise) => exercise.position)).size).toBe(asked.length)
        expect(asked.every((exercise) => exercise.topic === topic.id)).toBe(true)
        // The first lesson teaches the rule with a position that shows it.
        const rule = steps.find((step) => step.kind === 'rule')
        expect(Boolean(rule)).toBe(stage === 1)
        if (rule?.kind === 'rule') expect(rule.rule).toMatchObject({ label: null, text: topic.rule, example: { topic: topic.id } })
      }
    }
  })

  it("is about the user's own mistake: seen first, then the rule against it, and played better at the end", () => {
    const steps = build('guard', 1, { stat: guardStat })
    expect(steps[0]).toMatchObject({ kind: 'exercise', exercise: { ask: 'own-guard-see', squares: ['e5'], own: { gameId: 'oyun', ply: 4 } } })
    expect(steps[1]).toMatchObject({ kind: 'rule', rule: { label: 'Taşı saldırılan kareye koymak' } })
    expect(steps.at(-1)).toMatchObject({ kind: 'exercise', exercise: { ask: 'own-do', best: 'f1c4', own: { ply: 4 } } })
  })

  it('picks positions with the habit behind most of the mistakes', () => {
    const count = (stat?: TopicStat) => exercises(build('guard', 1, { stat })).filter((exercise) => !exercise.own && exercise.habits?.includes('at')).length
    const knights: TopicStat = { ...guardStat, habits: [{ id: 'at', count: 5 }], spots: [] }
    expect(count(knights)).toBe(6)
    expect(count({ ...knights, habits: [{ id: 'uzak', count: 5 }] })).toBeLessThan(3)
  })

  it('turns to the next habit in the next session', () => {
    const stat: TopicStat = { ...guardStat, habits: [{ id: 'uzak', count: 5 }, { id: 'bilinmiyor', count: 4 }, { id: 'at', count: 2 }] }
    expect(habitsOf(topicOf('guard'), stat).map((entry) => entry.id)).toEqual(['uzak', 'at'])
    expect([0, 1, 2].map((done) => focusOf(topicOf('guard'), stat, done)?.id)).toEqual(['uzak', 'at', 'uzak'])
    expect(focusOf(topicOf('guard'), undefined, 0)).toBeNull()
  })

  it('takes exercises made for this user first, and leaves out those already done', () => {
    const mine = pool.filter((exercise) => exercise.ask === 'guard-see').slice(0, 3).map((exercise, i) => ({ ...exercise, id: `benim${i}`, position: `${exercise.position} ` }))
    const asked = exercises(build('guard', 1, { stock: mine }))
    expect(asked.filter((exercise) => exercise.ask === 'guard-see').map((exercise) => exercise.id.slice(0, 5))).toEqual(['benim', 'benim', 'benim'])

    const first = exercises(build('guard', 1))
    const again = exercises(build('guard', 1, { state: { ...EMPTY_STATE, seen: first.map((exercise) => exercise.id) } }))
    expect(again.filter((exercise) => first.some((other) => other.id === exercise.id))).toEqual([])
  })

  it('gets easier after a session that went badly and harder after a perfect one', () => {
    const after = (right: number) => {
      const state: TrainingState = { ...EMPTY_STATE, topics: { guard: { sessions: [{ at: 1, stage: 1, right, total: 8 }] } } }
      const asked = exercises(build('guard', 2, { state }))
      return asked.reduce((sum, exercise) => sum + exercise.level, 0) / asked.length
    }
    expect(after(2)).toBeLessThan(after(6))
    expect(after(8)).toBeGreaterThan(after(6))
  })
})

describe('buildTest', () => {
  it('asks one question per line of the plan, each about another position', () => {
    const steps = exercises(buildTest(kit, pool, [], dice()))
    expect(steps.map((exercise) => exercise.ask)).toEqual(kit.testPlan.map((item) => item.ask))
    expect(new Set(steps.map((exercise) => exercise.position)).size).toBe(steps.length)
  })
})

describe('needsOf', () => {
  it('counts what a stop uses besides the mistakes of the user', () => {
    const needs = needsOf(kit, 'guard')
    expect([...needs.keys()].sort()).toEqual(['guard-do', 'guard-see'])
    expect([...needs.values()].reduce((sum, count) => sum + count, 0)).toBeGreaterThanOrEqual(10)
    expect(needsOf(kit, 'yok').size).toBe(0)
  })
})

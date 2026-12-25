import type { Exercise, Habit, PlanItem, Topic, TopicStat, TrainingKit, TrainingState } from './types'

/**
 * A session made for one user: the kit's plan for the topic filled in with the user's own mistakes,
 * the rule against the habit behind most of them, and positions from the bots' games that show the
 * same habit, at a level that follows how the last session went.
 */

export type SessionStep = { kind: 'rule'; rule: SessionRule } | { kind: 'exercise'; exercise: Exercise }

/** A step of a session under way; `again`: a second go at an exercise that went wrong, which does not count. */
export interface RunningStep {
  step: SessionStep
  again?: boolean
}

/** The short test's name where a topic's id stands otherwise. */
export const TEST = 'test'

/** A session left in the middle, to go on with later. */
export interface SavedSession {
  /** The topic's id, or TEST. */
  topic: string
  stage: 1 | 2
  steps: RunningStep[]
  /** The step to go on with. */
  index: number
  /** Exercise -> solved on the first try, for the steps before it. */
  results: [string, boolean][]
  at: number
}

/** How long a left session waits; later a new one fits the user better. */
const RESUME_MS = 3 * 24 * 60 * 60 * 1000

/** Whether `saved` can be gone on with as this part of this topic. */
export function canResume(saved: SavedSession | undefined, topic: string, stage: 1 | 2, now: number): saved is SavedSession {
  return saved !== undefined && saved.topic === topic && saved.stage === stage && now - saved.at < RESUME_MS && saved.index > 0 && saved.index < saved.steps.length
}

export interface SessionRule {
  /** The habit it is against ("Uzaktan gelen fil, kale, vezir"); null for the topic's general rule. */
  label: string | null
  text: string
  /** A solved position that shows it. */
  example: Exercise | null
}

export interface SessionInput {
  kit: TrainingKit
  topic: Topic
  stage: 1 | 2
  stat: TopicStat | undefined
  state: TrainingState
  /** Exercises made for this user. */
  stock: Exercise[]
  /** Exercises shipped with the app, for what the stock lacks. */
  pool: Exercise[]
  random: () => number
}

/** The habits behind the user's mistakes that have a rule of their own, most frequent first. */
export function habitsOf(topic: Topic, stat: TopicStat | undefined): { id: string; habit: Habit; count: number }[] {
  return (stat?.habits ?? []).filter((entry) => topic.habits[entry.id]).map((entry) => ({ ...entry, habit: topic.habits[entry.id] }))
}

/** The habit a session is about: the most frequent one first, the next one in the following session. */
export function focusOf(topic: Topic, stat: TopicStat | undefined, sessionsDone: number): { id: string; habit: Habit } | null {
  const habits = habitsOf(topic, stat).slice(0, 3)
  return habits.length > 0 ? habits[sessionsDone % habits.length] : null
}

/** Picks exercises one after the other, never the same position twice in a session. */
class Picker {
  private readonly used = new Set<string>()
  private readonly positions = new Set<string>()
  private readonly seen: Set<string>

  constructor(
    private readonly stock: Exercise[],
    private readonly pool: Exercise[],
    seen: string[],
    private readonly focus: string | null,
    private readonly shift: number,
    private readonly random: () => number,
  ) {
    this.seen = new Set(seen)
  }

  take(exercise: Exercise): Exercise {
    this.used.add(exercise.id)
    this.positions.add(exercise.position)
    return exercise
  }

  next(asks: string[], level = 2): Exercise | null {
    const wanted = Math.max(1, Math.min(3, level + this.shift))
    // Those made for this user win over the shipped ones, also when they are one level off.
    const rate = (exercise: Exercise, own: boolean) =>
      (own ? 3 : 0) +
      (this.focus && exercise.habits?.includes(this.focus) ? 3 : 0) -
      Math.abs(exercise.level - wanted) * 2 -
      (this.seen.has(exercise.id) ? 20 : 0) +
      this.random()
    let best: Exercise | null = null
    let bestRate = -Infinity
    const look = (list: Exercise[], own: boolean) => {
      for (const exercise of list) {
        if (!asks.includes(exercise.ask) || this.used.has(exercise.id) || this.positions.has(exercise.position)) continue
        const value = rate(exercise, own)
        if (value > bestRate) {
          best = exercise
          bestRate = value
        }
      }
    }
    look(this.stock, true)
    look(this.pool, false)
    return best ? this.take(best) : null
  }
}

/** One step easier after a session that went badly, one harder after a very good one. */
function levelShift(state: TrainingState, topic: string): number {
  const sessions = state.topics[topic]?.sessions ?? []
  const last = sessions[sessions.length - 1]
  if (!last || last.total === 0) return 0
  const share = last.right / last.total
  return share < 0.5 ? -1 : share >= 0.95 ? 1 : 0
}

export function buildSession(input: SessionInput): SessionStep[] {
  const { kit, topic, stage, stat, state, stock, pool, random } = input
  const sessionsDone = state.topics[topic.id]?.sessions.length ?? 0
  const focus = focusOf(topic, stat, sessionsDone)
  const picker = new Picker(stock, pool, state.seen, focus?.id ?? null, levelShift(state, topic.id), random)

  // The user's own mistakes, those with this session's habit first, then ones not shown yet.
  const seen = new Set(state.seen)
  const own = (stat?.spots ?? [])
    .map((spot) => ({ spot, exercises: kit.fromSpot(spot) }))
    .filter((entry) => entry.exercises.length > 0)
    .sort((a, b) => {
      const rate = ({ spot, exercises }: typeof a) => (focus && spot.habits.includes(focus.id) ? 2 : 0) - (exercises.some((exercise) => seen.has(exercise.id)) ? 3 : 0)
      return rate(b) - rate(a) || b.spot.at - a.spot.at || b.spot.cost - a.spot.cost
    })
  const usedOwn = new Set<string>()
  /** The mistake the session opened with: played again at the end. */
  let opened: Exercise['own'] | null = null

  const takeOwn = (item: Extract<PlanItem, { kind: 'exercise' }>): Exercise | null => {
    const fits = (exercise: Exercise) => item.ask.includes(exercise.ask) && !usedOwn.has(exercise.id)
    const back = opened
      ? own.flatMap((entry) => entry.exercises).find((exercise) => fits(exercise) && exercise.own?.gameId === opened!.gameId && exercise.own.ply === opened!.ply)
      : undefined
    const found = back ?? own.flatMap((entry) => entry.exercises.filter(fits).slice(0, 1))[0]
    if (!found) return null
    usedOwn.add(found.id)
    return found
  }

  const steps: SessionStep[] = []
  for (const item of kit.plan(topic.id, stage)) {
    if (item.kind === 'rule') {
      const last = steps[steps.length - 1]
      const example = last?.kind === 'exercise' ? last.exercise : null
      steps.push({
        kind: 'rule',
        rule: { label: focus?.habit.label ?? null, text: focus?.habit.rule ?? topic.rule, example: example ?? exampleFor(input, focus?.id ?? null) },
      })
      continue
    }
    const exercise = item.own === 'only' ? takeOwn(item) : picker.next(item.ask, item.level)
    if (!exercise) continue
    if (item.own === 'only' && steps.length === 0) opened = exercise.own ?? null
    steps.push({ kind: 'exercise', exercise })
  }
  return steps
}

/** A position that shows the rule, when the session has no mistake of the user's to start from. */
function exampleFor({ kit, topic, stage, stock, pool }: SessionInput, habit: string | null): Exercise | null {
  const asks = kit
    .plan(topic.id, stage)
    .flatMap((item) => (item.kind === 'exercise' && item.own !== 'only' ? item.ask : []))
  const all = [...stock, ...pool].filter((exercise) => exercise.ask === asks[0])
  return all.find((exercise) => habit && exercise.habits?.includes(habit) && exercise.level === 1) ?? all.find((exercise) => exercise.level === 1) ?? all[0] ?? null
}

/** The short test for users without games: one exercise per line of the kit's test plan. */
export function buildTest(kit: TrainingKit, pool: Exercise[], seen: string[], random: () => number): SessionStep[] {
  const picker = new Picker([], pool, seen, null, 0, random)
  return kit.testPlan.flatMap((item): SessionStep[] => {
    const exercise = picker.next([item.ask], item.level)
    return exercise ? [{ kind: 'exercise', exercise }] : []
  })
}

/** How many exercises of each question a topic's sessions use: what has to be prepared for it. */
export function needsOf(kit: TrainingKit, topic: string): Map<string, number> {
  const needs = new Map<string, number>()
  for (const stage of [1, 2] as const) {
    for (const item of kit.plan(topic, stage)) {
      if (item.kind !== 'exercise' || item.own === 'only') continue
      for (const ask of item.ask) needs.set(ask, (needs.get(ask) ?? 0) + 1)
    }
  }
  return needs
}

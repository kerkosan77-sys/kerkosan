import { weakSince } from './profile'
import type { GameSignals, Profile, Topic, TopicProgress, TopicSignal, TopicStat, TrainingSession, TrainingState } from './types'

/**
 * The user's road map: the topics in the order that helps this user most, worked out from the
 * profile. A stop has three parts: the first lesson, practice, and showing it in real games; it is
 * done when all three are. The map is drawn again after every game and session, so it follows how
 * the user plays; the stop being worked on keeps its place until it is done or the user picks another.
 */

/** A session counts as passed when this share of it was solved on the first try. */
export const LESSON_PASS = 0.5
export const PRACTICE_PASS = 0.65
/** Real games in a row looked at, and how many of them must go well, for the third part of a stop. */
export const SHOWN_GAMES = 3
export const SHOWN_NEEDED = 2
/** Games shorter than this say nothing about a skill needed on every move. */
const MIN_MOVES = 12

export type StopState = 'now' | 'next' | 'later' | 'good' | 'done'

export interface StopParts {
  lesson: boolean
  practice: boolean
  /** Shown in real games. */
  games: boolean
}

export interface Stop {
  topic: Topic
  stat: TopicStat
  state: StopState
  parts: StopParts
  /** How many of the three parts are done. */
  filled: number
  /** Games since the stop was started that went well / that said something, of the last SHOWN_GAMES. */
  shown: { good: number; games: number }
}

export type NextStep =
  /** The mistakes of the latest game, not looked at yet. */
  | { kind: 'fix'; gameId: string; count: number }
  /** Nothing known about the user yet: a short test. */
  | { kind: 'test' }
  | { kind: 'lesson' | 'practice' | 'mission'; topic: Topic }
  /** Nothing on the map needs work: just play. */
  | { kind: 'play' }

export interface RoadMap {
  stops: Stop[]
  /** The stop being worked on (or the first one to begin with). */
  current: Stop | null
}

/** How much a topic holds this user back: how weak it is, how basic, and what it costs per game. */
export function priority(topic: Topic, stat: TopicStat): number {
  if (stat.score === null) return 0
  return topic.weight * ((100 - stat.score) / 100) * Math.sqrt(stat.impact + 1)
}

/** How often a topic may go wrong in one game for it to count as a success: half of what it does now. */
export function targetFor(topic: Topic, stat: TopicStat): number {
  return topic.measure.kind === 'rate' ? Math.min(3, Math.floor(stat.perGame / 2)) : 0
}

/** Whether a game showed the skill: null when it never came up. */
export function gameResult(topic: Topic, signal: TopicSignal | undefined, moves: number, target = 0): boolean | null {
  if (!signal || signal.chances === 0) return null
  if (topic.measure.kind === 'rate') {
    if (signal.missed > target) return false
    return moves >= MIN_MOVES ? true : null
  }
  return signal.missed / signal.chances <= 0.34
}

const passed = (sessions: TrainingSession[], stage: 1 | 2, pass: number) =>
  sessions.some((session) => session.stage >= stage && session.total > 0 && session.right / session.total >= pass)

/** The parts of a stop that are done. `signals` are the user's games, newest first. */
export function stopParts(topic: Topic, progress: TopicProgress | undefined, signals: GameSignals[]): { parts: StopParts; shown: Stop['shown'] } {
  const sessions = progress?.sessions ?? []
  const lesson = passed(sessions, 1, LESSON_PASS)
  const practice = passed(sessions, 2, PRACTICE_PASS)
  const start = sessions[0]?.at
  const results: boolean[] = []
  if (start !== undefined) {
    for (const game of signals) {
      if (game.at < start) break
      const result = gameResult(topic, game.topics[topic.id], game.moves, progress?.target)
      if (result !== null) results.push(result)
      if (results.length === SHOWN_GAMES) break
    }
  }
  const good = results.filter(Boolean).length
  return { parts: { lesson, practice, games: good >= SHOWN_NEEDED }, shown: { good, games: results.length } }
}

export function buildRoadMap(topics: Topic[], profile: Profile, state: TrainingState, signals: GameSignals[]): RoadMap {
  const stops = topics.map((topic, index) => {
    const stat = profile.topics.find((entry) => entry.id === topic.id)!
    const progress = state.topics[topic.id]
    const { parts, shown } = stopParts(topic, progress, signals)
    const filled = Number(parts.lesson) + Number(parts.practice) + Number(parts.games)
    // Finished, unless it has become a weakness again since then (the games before still count in the profile).
    const done = progress?.doneAt !== undefined && !weakSince(topic, signals, progress.doneAt)
    const good = !done && stat.status === 'good' && state.current !== topic.id
    return { topic, stat, parts, shown, filled, index, done, good, rank: priority(topic, stat), known: stat.score !== null }
  })
  const open = stops
    .filter((stop) => !stop.done && !stop.good)
    .sort((a, b) => {
      const chosen = Number(b.topic.id === state.current) - Number(a.topic.id === state.current)
      // Measured topics first, by how much they hold the user back; then the unmeasured ones, basics first.
      return chosen || Number(b.known) - Number(a.known) || b.rank - a.rank || a.index - b.index
    })
  const good = stops.filter((stop) => stop.good).sort((a, b) => a.index - b.index)
  const done = stops.filter((stop) => stop.done).sort((a, b) => a.index - b.index)
  const ordered: Stop[] = [
    ...open.map((stop, i) => ({ ...stop, state: (i === 0 ? 'now' : i === 1 ? 'next' : 'later') as StopState })),
    ...good.map((stop) => ({ ...stop, state: 'good' as const })),
    ...done.map((stop) => ({ ...stop, state: 'done' as const })),
  ].map(({ topic, stat, state: place, parts, shown, filled }) => ({ topic, stat, state: place, parts, shown, filled }))
  return { stops: ordered, current: ordered.find((stop) => stop.state === 'now') ?? null }
}

export interface NextStepInput {
  map: RoadMap
  state: TrainingState
  /** The user's games, newest first. */
  signals: GameSignals[]
  /** The latest game's mistakes nobody looked at yet. */
  unfixed: { gameId: string; count: number } | null
}

/**
 * The one thing to do now. Work and play take turns: a lesson, then a real game to try it in, then
 * the mistakes of that game, then practice, and so on until the stop is done.
 */
export function nextStep({ map, state, signals, unfixed }: NextStepInput): NextStep {
  if (unfixed && unfixed.count > 0) return { kind: 'fix', ...unfixed }
  // Someone who picked a stop goes on with it: the game after the lesson tells more than the test.
  const begun = state.current !== undefined || Object.values(state.topics).some((progress) => progress.sessions.length > 0)
  if (signals.length === 0 && !state.test && !begun) return { kind: 'test' }
  const stop = map.current
  if (!stop) return { kind: 'play' }
  return { kind: partOf(stop, state, signals), topic: stop.topic }
}

/** What comes next at a stop: its lesson, practice, or a real game. */
export function partOf(stop: Stop, state: TrainingState, signals: GameSignals[]): 'lesson' | 'practice' | 'mission' {
  if (!stop.parts.lesson) return 'lesson'
  const sessions = state.topics[stop.topic.id]?.sessions ?? []
  const lastSession = sessions[sessions.length - 1]?.at ?? 0
  const lastGame = signals[0]?.at ?? 0
  // Just worked on it: now try it in a game. Just played: back to work, unless only games are missing.
  if (lastSession > lastGame) return 'mission'
  if (!stop.parts.practice) return 'practice'
  const failed = gameResult(stop.topic, signals[0]?.topics[stop.topic.id], signals[0]?.moves ?? 0, state.topics[stop.topic.id]?.target) === false
  return failed ? 'practice' : 'mission'
}

/** Adds a finished session; the first one fixes the target the user's games are measured against. */
export function addSession(state: TrainingState, topic: Topic, stat: TopicStat | undefined, session: TrainingSession): TrainingState {
  const known = state.topics[topic.id]
  const progress: TopicProgress = {
    ...known,
    sessions: [...(known?.sessions ?? []), session],
    target: known?.target ?? (stat ? targetFor(topic, stat) : 0),
  }
  // Work on a finished stop (it became a weakness again) starts it over.
  if (progress.doneAt !== undefined) {
    progress.sessions = [session]
    progress.target = stat ? targetFor(topic, stat) : 0
    progress.since = session.at
    delete progress.doneAt
  }
  return { ...state, current: topic.id, topics: { ...state.topics, [topic.id]: progress } }
}

/** Marks the stops whose three parts are all done; returns the same state when nothing changed. */
export function finishStops(topics: Topic[], state: TrainingState, signals: GameSignals[], now: number): { state: TrainingState; finished: Topic[] } {
  const finished: Topic[] = []
  let next = state
  for (const topic of topics) {
    const progress = state.topics[topic.id]
    if (!progress || progress.doneAt !== undefined) continue
    const { parts } = stopParts(topic, progress, signals)
    if (!parts.lesson || !parts.practice || !parts.games) continue
    finished.push(topic)
    next = { ...next, topics: { ...next.topics, [topic.id]: { ...progress, doneAt: now } } }
    if (next.current === topic.id) {
      next = { ...next }
      delete next.current
    }
  }
  return { state: next, finished }
}

export const EMPTY_STATE: TrainingState = { topics: {}, seen: [] }

/** Two devices' training put together: every session of both, and the furthest progress. */
export function mergeTraining(here: TrainingState, there: TrainingState): TrainingState {
  const topics: Record<string, TopicProgress> = {}
  for (const id of new Set([...Object.keys(here.topics ?? {}), ...Object.keys(there.topics ?? {})])) {
    const a = here.topics?.[id]
    const b = there.topics?.[id]
    // Started over on one of them: the other's sessions and ending from before that do not count.
    const since = Math.max(a?.since ?? 0, b?.since ?? 0)
    const sessions = [...(a?.sessions ?? []), ...(b?.sessions ?? [])]
      .filter((session, i, all) => session.at >= since && all.findIndex((other) => other.at === session.at) === i)
      .sort((x, y) => x.at - y.at)
    const done = [a?.doneAt, b?.doneAt].filter((at): at is number => typeof at === 'number' && at >= since)
    // The target belongs to the first session, wherever that was.
    const first = [a, b].find((entry) => sessions.length > 0 && entry?.sessions.some((session) => session.at === sessions[0].at))
    const target = first?.target
    topics[id] = {
      sessions,
      ...(target !== undefined ? { target } : {}),
      ...(done.length > 0 ? { doneAt: Math.max(...done) } : {}),
      ...(since > 0 ? { since } : {}),
    }
  }
  const lastAt = (state: TrainingState) => Math.max(0, ...Object.values(state.topics ?? {}).map((t) => t.sessions[t.sessions.length - 1]?.at ?? 0))
  const newer = lastAt(there) > lastAt(here) ? there : here
  const test = [here.test, there.test].filter((entry): entry is NonNullable<typeof entry> => Boolean(entry)).sort((x, y) => y.at - x.at)[0]
  const current = newer.current && topics[newer.current]?.doneAt === undefined ? newer.current : undefined
  return {
    topics,
    ...(current ? { current } : {}),
    ...(test ? { test } : {}),
    seen: [...new Set([...(there.seen ?? []), ...(here.seen ?? [])])].slice(-SEEN_LIMIT),
  }
}

/** Exercises remembered as done; the oldest may come up again after that. */
export const SEEN_LIMIT = 600

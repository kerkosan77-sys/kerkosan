import type { GameEngine } from '../types'
import type { BotKit, Candidate, Exercise } from './types'

/**
 * Exercises are made by letting two computers play each other: every position they reach is looked
 * at for something worth asking, and what the engine confirms is kept. Used by the app (for the
 * topics the user is working on, from positions of their own games) and by the script that makes
 * the exercises shipped with it.
 */

export interface BotGameOptions {
  kit: BotKit
  engine: GameEngine
  /** Where the game starts. */
  start: string
  /** The two bots' levels. */
  levels: [number, number]
  /** The topics to look for; the game ends when none are left. */
  topics: () => Set<string>
  /** Keeps an exercise; false when it is not wanted (already there, or enough of its kind). */
  keep: (exercise: Exercise) => boolean
  random: () => number
  /** Waits until the work may go on (the user plays, the page is busy…); false stops the game. */
  ready: () => Promise<boolean>
  /** Every position of the game, for showing it. */
  onPosition?: (position: string, lastMove: string | null) => void
  /** The most moves one game may take. */
  maxPlies?: number
}

const MAX_PLIES = 160
/** Exercises of one kind taken from the same game, and how far apart: neighbouring positions ask the same thing. */
const PER_GAME = 3
const APART = 6

/** Plays one game between two bots and hands over the exercises found in it. Resolves with how many were kept. */
export async function playForExercises(options: BotGameOptions): Promise<number> {
  const { kit, engine, levels, random } = options
  let position = options.start
  let last: string | null = null
  let kept = 0
  /** Kind of question -> the plies at which one was taken. */
  const taken = new Map<string, number[]>()
  /** The same piece or the same answer is asked about once per game. */
  const asked = new Set<string>()

  const early = (candidate: Candidate, ply: number) => {
    const plies = taken.get(candidate.ask) ?? []
    return plies.length >= PER_GAME || plies.some((at) => ply - at < APART)
  }

  for (let ply = 0; ply < (options.maxPlies ?? MAX_PLIES); ply++) {
    if (!(await options.ready())) return kept
    const topics = options.topics()
    if (topics.size === 0) return kept
    options.onPosition?.(position, last)
    const step = await kit.bot(engine, position, levels[ply % 2], random)
    if (!step) return kept

    const candidates = kit
      .scan(position, last, step.lines, topics)
      .map((entry) => ({ ...entry, exercise: { ...(last ? { lastMove: last } : {}), ...entry.exercise } }))
    if (kit.provoke && (await options.ready())) candidates.push(...(await kit.provoke(position, engine, topics, random)))

    for (const candidate of candidates) {
      if (early(candidate, ply)) continue
      if (!(await options.ready())) return kept
      const exercise = await kit.verify(candidate, engine)
      if (!exercise) continue
      const key = `${exercise.ask}|${exercise.squares?.join() ?? exercise.best?.slice(-2) ?? ''}`
      if (asked.has(key) || !options.keep(exercise)) continue
      asked.add(key)
      taken.set(exercise.ask, [...(taken.get(exercise.ask) ?? []), ply])
      kept++
    }

    const next = kit.play(position, step.move)
    if (!next) return kept
    position = next
    last = step.move
  }
  return kept
}

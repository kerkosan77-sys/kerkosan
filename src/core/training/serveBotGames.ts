import { EngineCancelledError } from '../engine'
import type { EngineLine, GameEngine } from '../types'
import { playForExercises } from './botGame'
import type { BotKit, Exercise } from './types'

/** One bot game to play in the worker. */
export interface BotGameRequest {
  type: 'play'
  start: string
  levels: [number, number]
  topic: string
  /** How many exercises of each question are still wanted. */
  wanted: Record<string, number>
  /** Exercises the user already has or has done. */
  have: string[]
}

/** The page's answer to a search the worker asked for (null: stop this game). */
export interface SearchAnswer {
  type: 'lines'
  id: number
  lines: EngineLine[] | null
}

export type ToWorker = BotGameRequest | SearchAnswer

export type FromWorker =
  | { type: 'search'; id: number; position: string; options: { depth?: number; multiPV?: number; maxMs?: number } }
  | { type: 'position'; position: string; lastMove: string | null }
  | { type: 'exercise'; exercise: Exercise }
  | { type: 'end' }

/**
 * Plays bot games inside a worker, where looking through the positions cannot make the page stutter.
 * The searches themselves are asked for from the page: it owns the engine, and by answering later
 * it holds the game back while the user plays or a game is analysed.
 */
export function serveBotGames(kit: BotKit): void {
  const scope = self as unknown as {
    onmessage: ((event: MessageEvent<ToWorker>) => void) | null
    postMessage(message: FromWorker): void
  }
  const waiting = new Map<number, (lines: EngineLine[] | null) => void>()
  let nextId = 1

  const engine: GameEngine = {
    start: async () => undefined,
    newGame: async () => undefined,
    cancelAll: () => undefined,
    chooseMove: async () => null,
    analyze: (position, options) =>
      new Promise((resolve, reject) => {
        const id = nextId++
        waiting.set(id, (lines) => (lines ? resolve(lines) : reject(new EngineCancelledError())))
        scope.postMessage({ type: 'search', id, position, options })
      }),
  }

  async function play(request: BotGameRequest) {
    const have = new Set(request.have)
    const wanted = { ...request.wanted }
    const open = () => Object.values(wanted).some((count) => count > 0)
    await playForExercises({
      kit,
      engine,
      start: request.start,
      levels: request.levels,
      topics: () => (open() ? new Set([request.topic]) : new Set()),
      keep: (exercise) => {
        if (have.has(exercise.id) || !(wanted[exercise.ask] > 0)) return false
        wanted[exercise.ask]--
        have.add(exercise.id)
        scope.postMessage({ type: 'exercise', exercise })
        return true
      },
      random: Math.random,
      ready: async () => true,
      onPosition: (position, lastMove) => scope.postMessage({ type: 'position', position, lastMove }),
    })
  }

  scope.onmessage = (event) => {
    const message = event.data
    if (message.type === 'lines') {
      const answer = waiting.get(message.id)
      waiting.delete(message.id)
      answer?.(message.lines)
      return
    }
    // A game stopped by the page (a search answered with null) just ends; the page starts the next one.
    void play(message)
      .catch(() => undefined)
      .then(() => scope.postMessage({ type: 'end' }))
  }
}

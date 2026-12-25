import { addPuzzles, getGame, saveGame } from '../../db/db'
import { analysable } from '../analysable'
import { refreshSummary } from '../stats/homeCache'
import type { GameRecord } from '../../db/types'
import { buildPuzzles } from '../puzzles/fromAnalysis'
import { gamePoints } from '../stats/points'
import type { GameModule } from '../types'
import { analysisVersion, analyzeGame } from './analyzeGame'

/**
 * Game analysis that keeps running in the background, one game at a time: started when a game
 * ends (and for games never analysed), it saves the analysis and the new puzzles by itself, so
 * leaving the page loses nothing. Screens only watch its progress.
 */

export interface AnalysisJob {
  gameId: string
  /** 'unsupported': this game's moves are not analysed (see GameModule.canAnalyse); its result points still count. */
  status: 'waiting' | 'running' | 'done' | 'error' | 'unsupported'
  done: number
  total: number
  error?: string
  /** Puzzles this analysis added to the bank. */
  newPuzzles?: number
  /** Points the analysed game is worth. */
  points?: number
}

type Listener = (job: AnalysisJob) => void

const jobs = new Map<string, AnalysisJob>()
const listeners = new Map<string, Set<Listener>>()
const running = new Map<string, Promise<GameRecord | null>>()

interface Queued {
  game: GameModule
  gameId: string
  resolve: (record: GameRecord | null) => void
}

/** Games waiting for their turn, in order; one game is analysed at a time. */
const waitingGames: Queued[] = []
let working = false

/**
 * While a game is played, analyses wait between positions: on a phone the computer opponent and the
 * live coach already use the engines, and a third search made games stutter.
 */
let holds = 0
let waiting: (() => void)[] = []

/** Holds background analyses until the returned function is called (or every hold is released). */
export function holdAnalysis(): () => void {
  holds++
  let released = false
  return () => {
    if (released) return
    released = true
    holds--
    if (holds === 0) {
      for (const resume of waiting) resume()
      waiting = []
    }
  }
}

/** Whether games are being analysed, or analyses are held back because a game is being played. */
export const analysisBusy = () => holds > 0 || working

function whenFree(): Promise<void> {
  return holds === 0 ? Promise.resolve() : new Promise((resolve) => waiting.push(resolve))
}

const analysed = new Set<(game: GameModule) => void>()

/** Calls `listener` whenever a game's analysis has been saved. Returns the unsubscribe function. */
export function onAnalysed(listener: (game: GameModule) => void): () => void {
  analysed.add(listener)
  return () => {
    analysed.delete(listener)
  }
}

function update(job: AnalysisJob) {
  jobs.set(job.gameId, job)
  for (const listener of listeners.get(job.gameId) ?? []) listener(job)
}

/** The latest state of a game's analysis, if one was started in this session. */
export function analysisJob(gameId: string): AnalysisJob | null {
  return jobs.get(gameId) ?? null
}

/** Calls `listener` with every change of a game's analysis (and once now if there is one). Returns the unsubscribe function. */
export function watchAnalysis(gameId: string, listener: Listener): () => void {
  let set = listeners.get(gameId)
  if (!set) {
    set = new Set()
    listeners.set(gameId, set)
  }
  set.add(listener)
  const current = jobs.get(gameId)
  if (current) listener(current)
  return () => {
    set.delete(listener)
  }
}

/**
 * Queues a saved game for analysis. Resolves with the analysed game, or null if it could not be
 * analysed. Asking again while it is queued or running returns the same promise. `first` puts the
 * game at the front of the queue (the game the user just opened), even if it was already waiting.
 */
export function queueAnalysis(game: GameModule, gameId: string, options: { first?: boolean } = {}): Promise<GameRecord | null> {
  const existing = running.get(gameId)
  if (existing) {
    const index = waitingGames.findIndex((item) => item.gameId === gameId)
    if (options.first && index > 0) waitingGames.unshift(...waitingGames.splice(index, 1))
    return existing
  }
  update({ gameId, status: 'waiting', done: 0, total: 0 })
  const promise = new Promise<GameRecord | null>((resolve) => {
    const item = { game, gameId, resolve }
    if (options.first) waitingGames.unshift(item)
    else waitingGames.push(item)
  })
  running.set(gameId, promise)
  void promise.then(() => running.delete(gameId))
  void work()
  return promise
}

/** Analyses the waiting games one after the other. */
async function work() {
  if (working) return
  working = true
  try {
    while (waitingGames.length > 0) {
      const item = waitingGames.shift()!
      item.resolve(await run(item.game, item.gameId).catch(() => null))
    }
  } finally {
    working = false
  }
}

async function run(game: GameModule, gameId: string): Promise<GameRecord | null> {
  const found = await getGame(gameId)
  if (!found || found.gameType !== game.id) {
    update({ gameId, status: 'error', done: 0, total: 0, error: 'Oyun bulunamadı.' })
    return null
  }
  if (!analysable(game, found.record)) {
    update({ gameId, status: 'unsupported', done: 1, total: 1, newPuzzles: 0, points: gamePoints(found).total })
    void refreshSummary(game).catch(() => undefined)
    return null
  }
  if (found.analysis?.version === analysisVersion(game)) {
    update({ gameId, status: 'done', done: 1, total: 1, newPuzzles: 0 })
    return found
  }
  update({ gameId, status: 'running', done: 0, total: 0 })
  try {
    const engine = game.engine('analysis')
    await engine.start()
    const analysis = await analyzeGame(game, engine, found.record, found.userSide, {
      bothPlayers: found.twoPlayer,
      prepPlies: found.prepPlies,
      onProgress: (done, total) => update({ gameId, status: 'running', done, total }),
      pause: whenFree,
    })
    // The game may have changed meanwhile (Go: dead stones corrected after the end): start over.
    const latest = await getGame(gameId)
    if (!latest) return null
    if (latest.record !== found.record) return run(game, gameId)
    const updated: GameRecord = { ...latest, analysis }
    await saveGame(updated)
    // Two-player games make no puzzles: the puzzle bank is the user's own mistakes.
    const newPuzzles = updated.twoPlayer ? 0 : await addPuzzles(buildPuzzles(updated, Date.now(), game.phaseOf))
    // The home screen's summary is worked out now, once, instead of every time the home screen opens.
    await refreshSummary(game).catch(() => undefined)
    update({ gameId, status: 'done', done: 1, total: 1, newPuzzles, points: gamePoints(updated).total })
    for (const listener of analysed) listener(game)
    return updated
  } catch (error) {
    update({
      gameId,
      status: 'error',
      done: 0,
      total: 0,
      error: error instanceof Error ? error.message : 'Analiz sırasında bir sorun oluştu.',
    })
    return null
  }
}

/** Analyses, one after the other, every saved game that was never analysed (so their puzzles exist). */
export function analyseMissing(games: GameRecord[], moduleOf: (record: GameRecord) => GameModule | undefined): void {
  for (const record of games) {
    if (record.analysis) continue
    const module = moduleOf(record)
    if (module && analysable(module, record.record)) void queueAnalysis(module, record.id)
  }
}

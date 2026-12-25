import {
  listGames,
  listPuzzles,
  loadExerciseStock,
  loadGamesStamp,
  loadSavedSession,
  loadStoredSignals,
  loadTrainingState,
  saveExerciseStock,
  saveStoredSignals,
  saveTrainingState,
} from '../../db/db'
import type { PuzzleRecord } from '../../db/types'
import type { GameId, GameModule } from '../types'
import { buildProfile, statFor } from './profile'
import { EMPTY_STATE, SEEN_LIMIT, addSession, buildRoadMap, finishStops, nextStep, type NextStep, type RoadMap } from './roadmap'
import { canResume } from './session'
import type { Exercise, GameSignals, Profile, Topic, TrainingKit, TrainingSession, TrainingState } from './types'

/**
 * The user's training as the screens need it: the signals of the games (worked out once per game and
 * kept), the profile and the road map drawn from them, and what to do next.
 */

/** Games whose signals are kept: more than the profile looks at, so the road map can look back. */
const KEEP_GAMES = 40
/** Mistakes of one game to go over right after it: the worst ones, the rest come with the daily puzzles. */
export const FIX_PER_GAME = 5

export interface Training {
  gameId: GameId
  kit: TrainingKit
  state: TrainingState
  /** The analysed games, newest first. */
  signals: GameSignals[]
  profile: Profile
  map: RoadMap
  next: NextStep
  /** The topic of a session left in the middle (TEST for the test), when it can be gone on with. */
  half: string | null
  /** Stops finished and not announced yet (see finishedShown). */
  finished: Topic[]
  /** Exercises prepared for this user and not done yet. */
  stock: number
}

const memory = new Map<GameId, Training>()
/** Stops finished and not announced on a screen yet: whoever works it out first may not be a screen. */
const fresh = new Map<GameId, Topic[]>()

/** The finished stops were shown to the user. */
export const finishedShown = (gameId: GameId): void => {
  fresh.delete(gameId)
}

/** The training as it was last worked out in this visit, to show at once. */
export const cachedTraining = (gameId: GameId): Training | null => memory.get(gameId) ?? null

/** Lets the page breathe between two games' signals. */
const breathe = () => new Promise<void>((resolve) => setTimeout(resolve, 0))

const running = new Map<GameId, Promise<GameSignals[]>>()

/** The signals of the user's analysed games, newest first; new games are measured now. */
export async function loadSignals(game: GameModule, kit: TrainingKit): Promise<GameSignals[]> {
  // One already under way may have started before the latest game was saved: it is only waited for.
  await running.get(game.id)?.catch(() => undefined)
  let work = running.get(game.id)
  if (!work) {
    work = readSignals(game, kit).finally(() => running.delete(game.id))
    running.set(game.id, work)
  }
  return work
}

async function readSignals(game: GameModule, kit: TrainingKit): Promise<GameSignals[]> {
  const [stamp = '', stored] = await Promise.all([loadGamesStamp(game.id), loadStoredSignals(game.id)])
  const current = stored?.version === kit.version ? stored : undefined
  if (current?.stamp === stamp) return current.games
  const known = new Map(current?.games.map((signals) => [signals.gameId, signals]))
  const at = (record: { playedAt?: number; createdAt: number }) => record.playedAt ?? record.createdAt
  const records = (await listGames(game.id))
    .filter((record) => record.analysis && !record.twoPlayer)
    .sort((a, b) => at(b) - at(a))
    .slice(0, KEEP_GAMES)
  const games: GameSignals[] = []
  for (const record of records) {
    const analyzedAt = record.analysis!.analyzedAt
    const old = known.get(record.id)
    if (old?.analyzedAt === analyzedAt) {
      games.push(old)
      continue
    }
    games.push({ gameId: record.id, version: kit.version, analyzedAt, at: at(record), ...kit.signals(record) })
    await breathe()
  }
  await saveStoredSignals(game.id, { stamp, version: kit.version, games })
  return games
}

/** The mistakes of one game still to be gone over: the worst FIX_PER_GAME, without those already done. */
export function mistakesToFix(puzzles: PuzzleRecord[], gameId: string): PuzzleRecord[] {
  const mine = puzzles.filter((puzzle) => puzzle.gameId === gameId)
  const done = mine.filter((puzzle) => puzzle.lastReviewedAt !== undefined).length
  return mine
    .filter((puzzle) => puzzle.lastReviewedAt === undefined)
    .sort((a, b) => Number(b.classification === 'blunder') - Number(a.classification === 'blunder') || a.ply - b.ply)
    .slice(0, Math.max(0, FIX_PER_GAME - done))
    .sort((a, b) => a.ply - b.ply)
}

/** Which session of a topic comes next: the first lesson, or practice once that is done. */
export const stageOf = (map: RoadMap, topicId: string): 1 | 2 => (map.stops.find((stop) => stop.topic.id === topicId)?.parts.lesson ? 2 : 1)

/** Everything about the user's training in a game; null for games without it. */
export async function loadTraining(game: GameModule): Promise<Training | null> {
  const kit = game.training
  if (!kit) return null
  const [signals, saved, puzzles, stock, left] = await Promise.all([
    loadSignals(game, kit),
    loadTrainingState(game.id),
    listPuzzles(game.id),
    loadExerciseStock(game.id),
    loadSavedSession(game.id),
  ])
  let state: TrainingState = { ...EMPTY_STATE, ...saved }
  const { finished } = finishStops(kit.topics, state, signals, Date.now())
  if (finished.length > 0) {
    state = await changeState(game.id, (current) => finishStops(kit.topics, current, signals, Date.now()).state)
    const known = fresh.get(game.id) ?? []
    fresh.set(game.id, [...known, ...finished.filter((topic) => !known.includes(topic))])
  }
  const profile = buildProfile(kit.topics, signals, state.test)
  const map = buildRoadMap(kit.topics, profile, state, signals)
  // Only the latest game's mistakes: older ones come back with the daily puzzles.
  const latest = signals[0]
  const count = latest ? mistakesToFix(puzzles, latest.gameId).length : 0
  const next = nextStep({ map, state, signals, unfixed: latest && count > 0 ? { gameId: latest.gameId, count } : null })
  const half = left && canResume(left, left.topic, stageOf(map, left.topic), Date.now()) ? left.topic : null
  const training: Training = { gameId: game.id, kit, state, signals, profile, map, next, half, finished: fresh.get(game.id) ?? [], stock: stock.length }
  memory.set(game.id, training)
  return training
}

// ---------- changes ----------

/** Changes to the stock and the state go one after the other, so none is lost. */
let chain: Promise<unknown> = Promise.resolve()
const inTurn = <T>(work: () => Promise<T>): Promise<T> => {
  const next = chain.then(work, work)
  chain = next.catch(() => undefined)
  return next
}

export const changeStock = (gameId: GameId, change: (stock: Exercise[]) => Exercise[]): Promise<Exercise[]> =>
  inTurn(async () => {
    const stock = change(await loadExerciseStock(gameId))
    await saveExerciseStock(gameId, stock)
    return stock
  })

const changeState = (gameId: GameId, change: (state: TrainingState) => TrainingState): Promise<TrainingState> =>
  inTurn(async () => {
    const state = change({ ...EMPTY_STATE, ...(await loadTrainingState(gameId)) })
    await saveTrainingState(gameId, state)
    return state
  })

const remember = (seen: string[], done: string[]) => [...seen.filter((id) => !done.includes(id)), ...done].slice(-SEEN_LIMIT)

/** A finished session: its result counts for the stop, and its exercises are not used again soon. */
export async function saveSession(game: GameModule, topic: Topic, session: TrainingSession, exerciseIds: string[]): Promise<void> {
  const profile = memory.get(game.id)?.profile
  await changeState(game.id, (state) => {
    const next = addSession(state, topic, profile ? statFor(profile, topic.id) : undefined, session)
    return { ...next, seen: remember(state.seen, exerciseIds) }
  })
  await changeStock(game.id, (stock) => stock.filter((exercise) => !exerciseIds.includes(exercise.id)))
}

export async function saveTest(game: GameModule, topics: Record<string, { right: number; total: number }>, exerciseIds: string[]): Promise<void> {
  await changeState(game.id, (state) => ({ ...state, test: { at: Date.now(), topics }, seen: remember(state.seen, exerciseIds) }))
}

/** The user picks the stop to work on. */
export async function chooseStop(game: GameModule, topicId: string): Promise<void> {
  await changeState(game.id, (state) => {
    const progress = state.topics[topicId]
    if (progress?.doneAt === undefined) return { ...state, current: topicId }
    // A finished stop picked again starts over.
    return { ...state, current: topicId, topics: { ...state.topics, [topicId]: { sessions: [], since: Date.now() } } }
  })
}

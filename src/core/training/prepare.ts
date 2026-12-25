import { loadExerciseStock } from '../../db/db'
import { analysisBusy } from '../analysis/background'
import { loadProgress } from '../stats/homeCache'
import type { GameModule } from '../types'
import type { BotGameRequest, FromWorker, ToWorker } from './serveBotGames'
import { needsOf } from './session'
import { changeStock, loadTraining, type Training } from './store'
import type { Exercise } from './types'

/**
 * Prepares the exercises of the user's next lessons by itself: while the app is open and has nothing
 * else to do, two bots near the user's level play on from positions of the user's own games, and
 * what comes up for the next stops of the road map is kept. On phones only while the user is not
 * touching the screen (or has switched away and the browser still lets the page work); on computers
 * all the time, also in view (see watchPreparing). A game being played or analysed always goes first.
 */

export interface PrepareStatus {
  /** 'idle': not started, or nothing to do; 'waiting': held back for now; 'working': the bots play. */
  state: 'idle' | 'waiting' | 'working'
  /** Exercises ready for the next stops, and how many are wanted. */
  ready: number
  wanted: number
  /** The bots' game right now. */
  position: string | null
  lastMove: string | null
}

/** Stops of the road map to prepare for: the one being worked on and the ones after it. */
const STOPS_AHEAD = 3
/** The most exercises kept; the oldest go first. */
const STOCK_LIMIT = 90
/** Phones: how long the user must leave the screen alone before the bots go on. */
const IDLE_MS = 6000
const LOW_BATTERY = 0.2
/** Bot games in a row that brought nothing before giving up for this visit. */
const MAX_EMPTY_GAMES = 12

const EMPTY: PrepareStatus = { state: 'idle', ready: 0, wanted: 0, position: null, lastMove: null }

let status = EMPTY
const listeners = new Set<(status: PrepareStatus) => void>()
let run: { gameId: string; stop: () => void } | null = null

function update(patch: Partial<PrepareStatus>) {
  status = { ...status, ...patch }
  for (const listener of listeners) listener(status)
}

/** Calls `listener` with every change (and once now). Returns the unsubscribe function. */
export function watchPreparing(listener: (status: PrepareStatus) => void): () => void {
  listeners.add(listener)
  listener(status)
  return () => {
    listeners.delete(listener)
  }
}

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

// ---------- when the bots may play ----------

let lastTouch = 0
let watchingTouches = false

function watchTouches() {
  if (watchingTouches || typeof window === 'undefined') return
  watchingTouches = true
  const touched = () => {
    lastTouch = Date.now()
  }
  for (const type of ['pointerdown', 'pointermove', 'keydown', 'wheel']) window.addEventListener(type, touched, { passive: true })
}

export const isPhone = () => typeof window !== 'undefined' && Boolean(window.matchMedia?.('(pointer: coarse)').matches)

interface Battery {
  level: number
  charging: boolean
}

let battery: Battery | null = null

async function watchBattery() {
  const nav = navigator as Navigator & { getBattery?: () => Promise<Battery> }
  // The object keeps itself up to date.
  battery = (await nav.getBattery?.().catch(() => null)) ?? null
}

function mayWork(): boolean {
  if (analysisBusy()) return false
  if (battery && !battery.charging && battery.level < LOW_BATTERY) return false
  return !isPhone() || document.hidden || Date.now() - lastTouch >= IDLE_MS
}

// ---------- what is missing ----------

interface Missing {
  topic: string
  wanted: Record<string, number>
}

/** What the next stops of the road map still need, the stop being worked on first. */
export function missingFor(training: Pick<Training, 'kit' | 'map'>, stock: Exercise[]): { missing: Missing[]; ready: number; wanted: number } {
  const missing: Missing[] = []
  let ready = 0
  let wanted = 0
  const stops = training.map.stops.filter((stop) => stop.state === 'now' || stop.state === 'next' || stop.state === 'later')
  for (const stop of stops.slice(0, STOPS_AHEAD)) {
    const lacks: Record<string, number> = {}
    for (const [ask, count] of needsOf(training.kit, stop.topic.id)) {
      const have = Math.min(count, stock.filter((exercise) => exercise.ask === ask).length)
      ready += have
      wanted += count
      if (count > have) lacks[ask] = count - have
    }
    if (Object.keys(lacks).length > 0) missing.push({ topic: stop.topic.id, wanted: lacks })
  }
  return { missing, ready, wanted }
}

/** Where the bots start: a position of the user's own games, in the part of the game the topic is about. */
export function startFor(game: Pick<GameModule, 'phaseOf'>, training: Pick<Training, 'kit' | 'signals'>, topic: string, random: () => number): string {
  const phase = training.kit.topics.find((entry) => entry.id === topic)?.phase
  const own = training.signals.slice(0, 15).flatMap((signals) => signals.starts)
  const fits = phase ? own.filter((position) => game.phaseOf?.(position, 0) === phase) : own
  const all = fits.length >= 3 ? fits : [...fits, ...training.kit.starts()]
  return all[Math.floor(random() * all.length)]
}

// ---------- the work ----------

/** Starts preparing for a game (once per visit); does nothing for games without training or when it is already running. */
export function startPreparing(game: GameModule): void {
  if (!game.training?.createWorker || run?.gameId === game.id || typeof Worker === 'undefined') return
  run?.stop()
  watchTouches()
  void watchBattery()
  let stopped = false
  run = {
    gameId: game.id,
    stop: () => {
      stopped = true
    },
  }
  void work(game, () => stopped)
    .catch(() => undefined)
    .finally(() => {
      if (run?.gameId === game.id) run = null
      update({ state: 'idle', position: null, lastMove: null })
    })
}

/** Looks again at what is missing (after a session or a new game changed the road map). */
export async function refreshPreparing(game: GameModule): Promise<void> {
  if (!game.training?.createWorker) return
  await countReady(game)
  startPreparing(game)
}

async function countReady(game: GameModule): Promise<{ training: Training; missing: Missing[]; stock: Exercise[] } | null> {
  const training = await loadTraining(game)
  if (!training) return null
  const stock = await loadExerciseStock(game.id)
  const { missing, ready, wanted } = missingFor(training, stock)
  update({ ready, wanted })
  return { training, missing, stock }
}

async function work(game: GameModule, stopped: () => boolean): Promise<void> {
  const level = (await loadProgress(game)).summary.recommended
  const top = Math.max(...game.levels.map((entry) => entry.id))
  let empty = 0
  while (!stopped() && empty < MAX_EMPTY_GAMES) {
    const now = await countReady(game)
    if (!now || now.missing.length === 0) return
    const [{ topic, wanted }] = now.missing
    const request: BotGameRequest = {
      type: 'play',
      start: startFor(game, now.training, topic, Math.random),
      levels: [level, Math.min(top, level + 1)],
      topic,
      wanted,
      have: [...now.stock.map((exercise) => exercise.id), ...now.training.state.seen],
    }
    const kept = await playInWorker(game, request, stopped)
    empty = kept > 0 ? 0 : empty + 1
  }
}

/** One bot game: the worker plays and looks, the page searches for it when nothing else needs the engine. */
function playInWorker(game: GameModule, request: BotGameRequest, stopped: () => boolean): Promise<number> {
  const engine = game.engine('analysis')
  const worker = game.training!.createWorker!()
  let kept = 0
  return new Promise<number>((resolve) => {
    const send = (message: ToWorker) => worker.postMessage(message)
    const end = () => {
      worker.terminate()
      resolve(kept)
    }
    const search = async (message: Extract<FromWorker, { type: 'search' }>) => {
      while (!stopped() && !mayWork()) {
        if (status.state !== 'waiting') update({ state: 'waiting' })
        await wait(700)
      }
      if (stopped()) return send({ type: 'lines', id: message.id, lines: null })
      if (status.state !== 'working') update({ state: 'working' })
      const lines = await engine.analyze(message.position, message.options).catch(() => null)
      send({ type: 'lines', id: message.id, lines })
    }
    worker.onmessage = (event: MessageEvent<FromWorker>) => {
      const message = event.data
      if (message.type === 'search') void search(message)
      else if (message.type === 'position') update({ position: message.position, lastMove: message.lastMove })
      else if (message.type === 'exercise') {
        kept++
        update({ ready: Math.min(status.wanted, status.ready + 1) })
        void changeStock(game.id, (stock) => [...stock.filter((exercise) => exercise.id !== message.exercise.id), message.exercise].slice(-STOCK_LIMIT))
      } else end()
    }
    worker.onerror = (event) => {
      event.preventDefault()
      end()
    }
    send(request)
  })
}

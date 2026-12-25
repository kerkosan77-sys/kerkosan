// Makes the exercises shipped with the app, the way the app makes them itself (core/training/botGame):
// two bots play each other, the engine confirms what is found, and a deeper search checks it once more.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { Chess } from 'chess.js'
import { playForExercises } from '../../src/core/training/botGame'
import type { Exercise } from '../../src/core/training/types'
import type { GameEngine } from '../../src/core/types'
import { withTurn } from '../../src/games/chess/logic/hanging'
import { winPercent } from '../../src/games/chess/logic/winPercent'
import { chessTraining as kit } from '../../src/games/chess/training/kit'
import { encodeExercise } from '../../src/games/chess/training/poolFormat'
import { NodeStockfish } from '../train-bots/stockfish-node'

const ROOT = process.cwd()
const CACHE = join(ROOT, 'node_modules/.cache/make-exercises')
const ENGINE_CACHE = join(ROOT, 'node_modules/.cache/train-bots')

/** How many exercises of each question and level (1, 2, 3) are wanted. */
const WANTED: Record<string, [number, number, number]> = {
  'guard-see': [20, 24, 16],
  'guard-do': [20, 24, 16],
  'take-see': [18, 20, 12],
  'take-do': [18, 20, 12],
  mate1: [26, 26, 18],
  mate2: [0, 0, 40],
  'mateguard-see': [20, 20, 6],
  'mateguard-do': [16, 20, 10],
  'fork-see': [14, 16, 8],
  'fork-do': [16, 20, 10],
  'tactic-do': [0, 28, 16],
  'opening-do': [14, 16, 14],
  'convert-do': [14, 20, 12],
  'endgame-do': [0, 40, 0],
}
/** Every habit gets at least this many of these questions, whatever their level. */
const HABITS: Record<string, { ids: string[]; least: number }> = {
  'guard-see': { ids: ['uzak', 'at', 'piyon', 'yakin', 'ucuz'], least: 9 },
  'guard-do': { ids: ['uzak', 'at', 'piyon', 'yakin', 'ucuz'], least: 9 },
  'take-see': { ids: ['uzak', 'at', 'piyon', 'yakin'], least: 8 },
  'take-do': { ids: ['uzak', 'at', 'piyon', 'yakin'], least: 8 },
  mate1: { ids: ['arka', 'vezir', 'kale', 'at', 'fil', 'piyon'], least: 6 },
  'mateguard-see': { ids: ['arka', 'vezir', 'kale', 'at', 'fil'], least: 4 },
}

const askTopic = (ask: string) => (ask.startsWith('mate1') || ask === 'mate2' ? 'mate' : ask.split('-')[0])

function randomFrom(seed: number): () => number {
  let state = seed | 0
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const adapter = (stockfish: NodeStockfish): GameEngine => ({
  start: async () => undefined,
  newGame: async () => undefined,
  cancelAll: () => undefined,
  chooseMove: async () => null,
  analyze: async (position, options) => (await stockfish.search(position, options)).lines.map((line) => ({ score: line.score, pv: line.pv })),
})

async function collect(topics: string[], seconds: number, engines: number) {
  mkdirSync(CACHE, { recursive: true })
  const found = new Map<string, Exercise>()
  const asks = Object.keys(WANTED).filter((ask) => topics.includes(askTopic(ask)))
  const count = (ask: string, test: (exercise: Exercise) => boolean) => [...found.values()].filter((exercise) => exercise.ask === ask && test(exercise)).length
  const missingHabit = (ask: string, exercise: Exercise) =>
    (HABITS[ask]?.ids ?? []).some((habit) => exercise.habits?.includes(habit) && count(ask, (entry) => Boolean(entry.habits?.includes(habit))) < HABITS[ask].least)
  const full = (ask: string) =>
    WANTED[ask].every((number, i) => count(ask, (entry) => entry.level === i + 1) >= number) &&
    (HABITS[ask]?.ids ?? []).every((habit) => count(ask, (entry) => Boolean(entry.habits?.includes(habit))) >= HABITS[ask].least)
  const keep = (exercise: Exercise) => {
    if (found.has(exercise.id) || !WANTED[exercise.ask]) return false
    if (count(exercise.ask, (entry) => entry.level === exercise.level) >= WANTED[exercise.ask][exercise.level - 1] && !missingHabit(exercise.ask, exercise)) return false
    found.set(exercise.id, exercise)
    return true
  }
  const open = () => new Set(asks.filter((ask) => !full(ask)).map(askTopic))
  const until = Date.now() + seconds * 1000
  const seed = topics.join().length * 7 + topics.join().charCodeAt(0)
  const starts = kit.starts()
  await Promise.all(
    Array.from({ length: engines }, async (_, index) => {
      const stockfish = new NodeStockfish(ROOT, ENGINE_CACHE)
      const random = randomFrom(seed * 1000 + index * 7919)
      const running = async () => Date.now() < until && open().size > 0
      while (await running()) {
        // Each game looks for one topic, the engines spread over the ones still missing.
        const left = [...open()]
        const topic = left[Math.floor(random() * left.length)]
        const level = () => 2 + Math.floor(random() * 5)
        await playForExercises({
          kit,
          engine: adapter(stockfish),
          start: starts[Math.floor(random() * starts.length)],
          levels: [level(), level()],
          topics: () => (open().has(topic) ? new Set([topic]) : new Set()),
          keep,
          random,
          ready: running,
        })
      }
      stockfish.close()
    }),
  )
  writeFileSync(join(CACHE, `${topics.join('-')}.json`), JSON.stringify([...found.values()]))
  for (const ask of asks) {
    const levels = [1, 2, 3].map((level) => count(ask, (entry) => entry.level === level))
    console.log(`${ask.padEnd(14)} ${levels.join('/')} (istenen ${WANTED[ask].join('/')}) ${full(ask) ? '' : 'EKSIK'}`)
  }
}

/** A much deeper look at the answer: false when it no longer holds. */
async function holds(exercise: Exercise, stockfish: NodeStockfish): Promise<boolean> {
  const { ask, position } = exercise
  const other = exercise.side === 'w' ? 'b' : 'w'
  if (ask === 'mate1' || ask === 'mateguard-see') return true
  if (exercise.kind === 'tap') {
    const { lines } = await stockfish.search(ask === 'take-see' ? position : withTurn(position, other), { depth: 15, multiPV: 1 })
    const move = lines[0]?.pv[0] ?? ''
    return exercise.squares!.includes(ask === 'fork-see' ? move.slice(0, 2) : move.slice(2, 4))
  }
  const { lines } = await stockfish.search(position, { depth: 16, multiPV: 5 })
  if (ask === 'mate2') return lines.every((line) => (line.score.kind === 'mate' && line.score.value === 2) === exercise.good!.includes(line.pv[0]))
  const top = Math.max(...lines.map((line) => winPercent(line.score)))
  for (const move of exercise.good!) {
    const line = lines.find((entry) => entry.pv[0] === move)
    let win = line ? winPercent(line.score) : null
    if (win === null) {
      const board = new Chess(position)
      board.move({ from: move.slice(0, 2), to: move.slice(2, 4), promotion: move[4] })
      const reply = (await stockfish.search(board.fen(), { depth: 15 })).lines[0]
      win = reply ? 100 - winPercent(reply.score) : 50
    }
    if (top - win > 6) return false
  }
  return true
}

async function write(engines: number) {
  const files = existsSync(CACHE) ? readdirSync(CACHE).filter((file) => file.endsWith('.json')) : []
  const all = new Map<string, Exercise>()
  for (const file of files) for (const exercise of JSON.parse(readFileSync(join(CACHE, file), 'utf8')) as Exercise[]) all.set(exercise.id, exercise)
  const queue = [...all.values()]
  const kept: Exercise[] = []
  await Promise.all(
    Array.from({ length: engines }, async () => {
      const stockfish = new NodeStockfish(ROOT, ENGINE_CACHE)
      for (let exercise = queue.shift(); exercise; exercise = queue.shift()) if (await holds(exercise, stockfish)) kept.push(exercise)
      stockfish.close()
    }),
  )
  const order = Object.keys(WANTED)
  kept.sort((a, b) => order.indexOf(a.ask) - order.indexOf(b.ask) || a.level - b.level || (a.id < b.id ? -1 : 1))
  const date = new Date().toISOString().slice(0, 10)
  writeFileSync(
    join(ROOT, 'src/games/chess/training/pool.ts'),
    `// Made by scripts/make-exercises (do not edit by hand) on ${date}: ${kept.length} exercises from games of two bots.\n` +
      `// One per line, see poolFormat.ts.\nexport const POOL = \`\n${kept.map(encodeExercise).join('\n')}\n\`\n`,
  )
  console.log(`${all.size} bulmacadan ${kept.length} tanesi derin aramada da dogru; pool.ts yazildi`)
}

const [step, ...rest] = process.argv.slice(2)
if (step === 'collect') await collect(rest[0].split(','), Number(rest[1] ?? 60), Number(rest[2] ?? 4))
else if (step === 'write') await write(Number(rest[0] ?? 8))
else console.log('collect <konular> [saniye] [motor]  |  write [motor]')
process.exit(0)

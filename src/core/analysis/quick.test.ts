import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { chessModule } from '../../games/chess'
import { saveGame } from '../../db/db'
import type { GameRecord } from '../../db/types'
import type { EngineLine, EngineRole, GameEngine, GameModule, Score } from '../types'
import { gameAccuracy, moveAccuracy } from './accuracy'
import { analyzeGame } from './analyzeGame'
import { holdAnalysis, queueAnalysis } from './background'
import { cachedQuickAnalysis, quickAnalysis, quickEngineCount, quickSettings } from './quick'

const cp = (value: number): Score => ({ kind: 'cp', value })
const line = (pv: string[], score: Score): EngineLine => ({ score, pv })

// 1.Nf3 e5?? 2.Nxe5 — the user is black and leaves the pawn to the knight.
const TABLE: Record<string, EngineLine[]> = {
  'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w': [line(['e2e4'], cp(30)), line(['g1f3'], cp(25))],
  'rnbqkbnr/pppppppp/8/8/8/5N2/PPPPPPPP/RNBQKB1R b': [line(['d7d5'], cp(-20)), line(['g8f6'], cp(-25))],
  'rnbqkbnr/pppp1ppp/8/4p3/8/5N2/PPPPPPPP/RNBQKB1R w': [line(['f3e5'], cp(200))],
  'rnbqkbnr/pppp1ppp/8/4N3/8/8/PPPPPPPP/RNBQKB1R b': [line(['d8e7'], cp(-180))],
}
const RECORD = '1. Nf3 e5 2. Nxe5 *'

/** An engine that answers from the table after `delay` ms and remembers what it was asked. */
function tableEngine(name: string, log: { engine: string; position: string; multiPV?: number; maxMs?: number }[], delay = 5): GameEngine {
  return {
    start: async () => undefined,
    newGame: async () => undefined,
    chooseMove: async () => null,
    cancelAll: () => undefined,
    async analyze(position, options) {
      log.push({ engine: name, position, multiPV: options.multiPV, maxMs: options.maxMs })
      await new Promise((resolve) => setTimeout(resolve, delay))
      return TABLE[position.split(' ').slice(0, 2).join(' ')] ?? []
    },
  }
}

describe('analysis shared by several engines', () => {
  it('gives the same result as one engine, with every position searched once', async () => {
    const alone = await analyzeGame(chessModule as GameModule, tableEngine('a', []), RECORD, 'b')
    const log: { engine: string; position: string }[] = []
    const shared = await analyzeGame(chessModule as GameModule, tableEngine('a', log), RECORD, 'b', {
      helpers: [tableEngine('b', log), tableEngine('c', log)],
    })
    expect(shared.moves.map((m) => m.classification)).toEqual(alone.moves.map((m) => m.classification))
    expect(new Set(log.map((call) => call.position)).size).toBe(log.length)
    expect(new Set(log.map((call) => call.engine)).size).toBe(3)
  })

  it('searches fewer lines and passes the time limit in a quick analysis', async () => {
    const log: { engine: string; position: string; multiPV?: number; maxMs?: number }[] = []
    const quick = await analyzeGame(chessModule as GameModule, tableEngine('a', log), RECORD, 'b', { quick: true, depth: 8, maxMs: 200 })
    expect(quick.quick).toBe(true)
    expect(quick.depth).toBe(8)
    // Every position of the game; white (the opponent) to move: one line, black (the user): two.
    expect(log.map((call) => call.multiPV)).toEqual([1, 2, 1, 2])
    expect(log.every((call) => call.maxMs === 200)).toBe(true)
    expect(quick.moves[1].classification).toBe('mistake')
  })

  it('stops every engine when one fails', async () => {
    let calls = 0
    const broken: GameEngine = {
      ...tableEngine('x', []),
      analyze: async () => {
        calls++
        throw new Error('motor bozuldu')
      },
    }
    await expect(analyzeGame(chessModule as GameModule, broken, RECORD, 'b', { helpers: [tableEngine('b', [], 30)] })).rejects.toThrow('motor bozuldu')
    expect(calls).toBe(1)
  })
})

describe('quick analysis', () => {
  it('uses one engine per spare core, at most three', () => {
    expect(quickEngineCount(1)).toBe(1)
    expect(quickEngineCount(2)).toBe(1)
    expect(quickEngineCount(4)).toBe(3)
    expect(quickEngineCount(16)).toBe(3)
  })

  it('has its own settings per game, or half the analysis depth', () => {
    expect(quickSettings(chessModule)).toEqual({ depth: 10, maxMs: 250 })
    expect(quickSettings({ analysisDepth: 9 })).toEqual({ depth: 5, maxMs: 300 })
  })

  it('runs on the coach, play and analysis engines and is remembered', async () => {
    const log: { engine: string; position: string }[] = []
    const roles: EngineRole[] = []
    const module = {
      ...chessModule,
      engine: (role: EngineRole) => {
        roles.push(role)
        return tableEngine(role, log)
      },
    } as GameModule
    const record = { id: 'q1', record: RECORD, userSide: 'b' as const }

    const analysis = await quickAnalysis(module, record)
    expect(analysis.quick).toBe(true)
    expect(analysis.moves[1].classification).toBe('mistake')
    expect(roles.slice(0, 3)).toEqual(['coach', 'play', 'analysis'].slice(0, quickEngineCount()))
    expect(cachedQuickAnalysis(record)).toBe(analysis)
    // A changed game is analysed again.
    expect(cachedQuickAnalysis({ id: 'q1', record: '1. e4 *' })).toBeNull()
    const again = await quickAnalysis(module, record)
    expect(again).toBe(analysis)
  })

  it('makes the full analyses wait while it runs', async () => {
    const events: string[] = []
    const logging = (name: string): GameEngine => ({
      ...tableEngine(name, [], 25),
      analyze: async (position) => {
        events.push(name)
        await new Promise((resolve) => setTimeout(resolve, 25))
        return TABLE[position.split(' ').slice(0, 2).join(' ')] ?? []
      },
    })
    const quickModule = { ...chessModule, engine: () => logging('quick') } as GameModule
    const fullModule = { ...chessModule, engine: () => logging('full') } as GameModule
    await saveGame({ id: 'h1', gameType: 'chess', createdAt: 1, source: 'play', record: RECORD, userSide: 'b', names: { w: 'Bilgisayar', b: 'Sen' }, result: '*' })

    const quick = quickAnalysis(quickModule, { id: 'h2', record: RECORD, userSide: 'b' })
    const full = queueAnalysis(fullModule, 'h1')
    await quick
    await full
    expect(events.lastIndexOf('quick')).toBeLessThan(events.indexOf('full'))
  })
})

describe('background queue', () => {
  const base: Omit<GameRecord, 'id'> = {
    gameType: 'chess',
    createdAt: 1,
    source: 'play',
    record: RECORD,
    userSide: 'b',
    names: { w: 'Bilgisayar', b: 'Sen' },
    result: '*',
  }

  it('puts the game the user opened at the front of the queue', async () => {
    const order: string[] = []
    const engine: GameEngine = {
      ...tableEngine('a', []),
      analyze: async (position) => TABLE[position.split(' ').slice(0, 2).join(' ')] ?? [],
    }
    const module = { ...chessModule, engine: () => engine } as GameModule
    for (const id of ['g1', 'g2', 'g3']) await saveGame({ ...base, id })

    // Held, so nothing starts before all three are queued.
    const release = holdAnalysis()
    const jobs = ['g1', 'g2', 'g3'].map((id) => queueAnalysis(module, id).then(() => order.push(id)))
    const urgent = queueAnalysis(module, 'g3', { first: true })
    expect(urgent).toBe(queueAnalysis(module, 'g3'))
    release()
    await Promise.all(jobs)
    // g1 had already started; g3 jumped ahead of g2.
    expect(order).toEqual(['g1', 'g3', 'g2'])
  })
})

describe('accuracy', () => {
  it('scores moves by the winning chances they gave away', () => {
    expect(moveAccuracy(0)).toBe(100)
    expect(moveAccuracy(5)).toBeGreaterThan(80)
    expect(moveAccuracy(30)).toBeLessThan(30)
    expect(moveAccuracy(100)).toBe(0)
  })

  it('gives each player one number, pulled down by their bad moves', () => {
    const moves = [
      { isUserMove: true, drop: 0, winBefore: 50, winAfter: 50 },
      { isUserMove: false, drop: 1, winBefore: 50, winAfter: 51 },
      { isUserMove: true, drop: 0, winBefore: 51, winAfter: 51 },
      { isUserMove: false, drop: 40, winBefore: 51, winAfter: 91 },
      { isUserMove: true, drop: 0, winBefore: 91, winAfter: 91 },
    ]
    const accuracy = gameAccuracy(moves)
    expect(accuracy.user).toBeCloseTo(100, 0)
    expect(accuracy.opponent).toBeLessThan(60)
    expect(gameAccuracy([{ isUserMove: true, drop: undefined, winBefore: 50, winAfter: 50 }])).toEqual({ user: null, opponent: null })
  })
})

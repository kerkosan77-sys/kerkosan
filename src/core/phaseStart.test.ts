import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { EngineCancelledError } from './engine'
import { BALANCED, pickPrepMove, prepareStart } from './phaseStart'
import type { EngineLine, GameEngine, GameModule, Score } from './types'
import { chessModule, goodStartPosition, type ChessState } from '../games/chess'

const cp = (value: number): Score => ({ kind: 'cp', value })
const line = (move: string, score: Score): EngineLine => ({ score, pv: [move] })
const chess = chessModule as GameModule

/** Repeatable random numbers. */
function seeded(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/**
 * Engine stand-in: the computers' searches get the first legal moves, all level (or `score` for the
 * position); the balance check (multiPV 1 at the check depth) gets `check`.
 */
function fakeEngine(options: { score?: (fen: string) => number; check?: (fen: string) => number } = {}) {
  const calls = { moves: 0, checks: 0 }
  const engine: GameEngine = {
    start: async () => undefined,
    newGame: async () => undefined,
    chooseMove: async () => null,
    cancelAll: () => undefined,
    async analyze(fen, { depth, multiPV = 1 }) {
      if (depth === chessModule.phaseStart!.checkDepth) {
        calls.checks++
        return [line('0000', cp(options.check?.(fen) ?? 10))]
      }
      calls.moves++
      const score = options.score?.(fen) ?? 0
      return new Chess(fen)
        .moves({ verbose: true })
        .slice(0, multiPV)
        .map((move) => line(move.lan, cp(score)))
    },
  }
  return { engine, calls }
}

describe('pickPrepMove', () => {
  const lines = [line('e2e4', cp(30)), line('d2d4', cp(20)), line('g1f3', cp(0)), line('a2a3', cp(-40))]

  it('picks only moves close to the best one', () => {
    const picked = new Set<string | null>()
    for (let i = 0; i < 40; i++) picked.add(pickPrepMove(lines, () => i / 40))
    expect([...picked].sort()).toEqual(['d2d4', 'e2e4', 'g1f3'])
  })

  it('has nothing to pick without lines', () => {
    expect(pickPrepMove([])).toBeNull()
  })
})

describe('prepareStart', () => {
  it('plays to the middlegame and hands over with the user to move', async () => {
    const { engine } = fakeEngine()
    const prepared = await prepareStart(chess, engine, { phase: 'middlegame', turn: 'b', random: seeded(7) })
    const state = prepared.state as ChessState
    const fen = state.game.fen()
    expect(chess.phaseOf!(fen, prepared.plies)).toBe('middlegame')
    expect(state.game.turn()).toBe('b')
    expect(chess.history(state)).toHaveLength(prepared.plies)
    // The middlegame starts after move 10 at the latest, with up to six more moves for variety.
    expect(prepared.plies).toBeGreaterThanOrEqual(20)
    expect(prepared.plies).toBeLessThanOrEqual(28)
    expect(goodStartPosition(fen, 'middlegame')).toBe(true)
    // The state is an ordinary game: saved and read back, the same moves.
    const again = chess.stateFromRecord(chess.stateToRecord(state)) as ChessState
    expect(again.game.fen()).toBe(fen)
  })

  it('plays differently with other random numbers', async () => {
    const { engine } = fakeEngine()
    const a = await prepareStart(chess, engine, { phase: 'middlegame', random: seeded(1) })
    const b = await prepareStart(chess, engine, { phase: 'middlegame', random: seeded(2) })
    expect(chess.position(a.state)).not.toBe(chess.position(b.state))
  })

  it('goes back a few moves when one side gets clearly ahead', async () => {
    // The first time move 8 is reached, White seems far ahead.
    let tipped = false
    const { engine } = fakeEngine({
      score: (fen) => {
        if (!tipped && fen.endsWith(' 8')) {
          tipped = true
          return 600
        }
        return 0
      },
    })
    const shown: number[] = []
    const prepared = await prepareStart(chess, engine, { phase: 'middlegame', random: seeded(3), onMove: (_, plies) => shown.push(plies) })
    expect(tipped).toBe(true)
    const back = shown.findIndex((plies, i) => i > 0 && plies < shown[i - 1])
    expect(back).toBeGreaterThan(0)
    expect(shown[back - 1] - shown[back]).toBeGreaterThanOrEqual(5)
    expect(chess.phaseOf!(chess.position(prepared.state), prepared.plies)).toBe('middlegame')
  })

  it('tries again when the position is not balanced, and takes the most balanced one in the end', async () => {
    let tries = 0
    const { engine, calls } = fakeEngine({ check: () => [400, 300, 500, 350][tries++] })
    const prepared = await prepareStart(chess, engine, { phase: 'middlegame', random: seeded(4) })
    expect(calls.checks).toBe(4)
    expect(prepared.win).toBeCloseTo(chess.winPercent(cp(300)))
    expect(Math.abs(prepared.win - 50)).toBeGreaterThan(BALANCED)
  })

  it('stops at once when a balanced position is found', async () => {
    const { engine, calls } = fakeEngine({ check: () => -40 })
    const prepared = await prepareStart(chess, engine, { phase: 'middlegame', random: seeded(5) })
    expect(calls.checks).toBe(1)
    expect(Math.abs(prepared.win - 50)).toBeLessThanOrEqual(BALANCED)
  })

  it('can be cancelled', async () => {
    const controller = new AbortController()
    const { engine } = fakeEngine()
    const prepared = prepareStart(chess, engine, {
      phase: 'endgame',
      random: seeded(6),
      signal: controller.signal,
      onMove: (_, plies) => plies === 5 && controller.abort(),
    })
    await expect(prepared).rejects.toBeInstanceOf(EngineCancelledError)
  })

  it('refuses games that cannot start from a later part', async () => {
    const { engine } = fakeEngine()
    await expect(prepareStart({ ...chess, phaseStart: undefined }, engine, { phase: 'middlegame' })).rejects.toThrow('bölümden başlanamıyor')
  })
})

describe('goodStartPosition', () => {
  it('turns down checks, finished games and endgames without pawns', () => {
    expect(goodStartPosition('4k3/8/8/8/8/8/4q3/4K3 w - - 0 40', 'endgame')).toBe(false)
    expect(goodStartPosition('4k3/8/8/8/8/8/8/R3K2R w - - 0 40', 'endgame')).toBe(false)
    expect(goodStartPosition('4k3/pp6/8/8/8/8/6PP/R3K3 w - - 0 40', 'endgame')).toBe(true)
  })
})

import { EngineCancelledError } from '../engine'
import type { EngineLine, GameEngine, GameModule, Side } from '../types'
import { opposite } from '../types'
import { evaluateMove } from './evaluateMove'
import { summarize } from './summary'
import type { GameAnalysis, MoveAnalysis } from './types'

export { ALTERNATIVE_MARGIN } from './evaluateMove'

/** Bump when the analysis or explanations change for all games: older stored analyses are then redone automatically. */
export const ANALYSIS_VERSION = 8

/** Version stored with a game's analysis: the shared version plus the game's own revision. */
export function analysisVersion(game: Pick<GameModule, 'analysisRevision'>): number {
  return ANALYSIS_VERSION + 1000 * (game.analysisRevision ?? 0)
}
/** Lines searched where the user is to move (the extra ones become puzzle answers). */
const CANDIDATE_LINES = 3
/** Lines searched where the opponent is to move: two, to see when a move was the only good one. */
const OPPONENT_LINES = 2
/** The quick analysis searches fewer lines: two for the user (to spot an only move), one for the opponent. */
const QUICK_USER_LINES = 2
const QUICK_OPPONENT_LINES = 1

export interface AnalyzeOptions {
  depth?: number
  /** Stop each search after this many milliseconds (engines that can stop by the clock). */
  maxMs?: number
  /** A quick look (fewer lines per position); the result is marked as quick. */
  quick?: boolean
  /** More engines (each in its own worker) that search positions at the same time as the first. */
  helpers?: GameEngine[]
  onProgress?: (done: number, total: number) => void
  signal?: AbortSignal
  /** Awaited before each position: lets a game being played have the device's engines first. */
  pause?: () => Promise<void>
  /** Two people played each other: both players' moves are searched and explained like the user's. */
  bothPlayers?: boolean
  /**
   * Games started from a later part: the computers' moves at the start. Their positions get a
   * light search (for the graph) and the moves are judged for nobody (see MoveAnalysis.prep).
   */
  prepPlies?: number
}

/** A move the computers played before the game was handed over: only its place and scores are kept. */
function prepMove(move: MoveAnalysis): MoveAnalysis {
  const { ply, label, code, side, before, after, winBefore, winAfter, evalBefore, evalAfter } = move
  return { ply, label, code, side, before, after, isUserMove: false, prep: true, winBefore, winAfter, evalBefore, evalAfter }
}

/**
 * Games with compareAfterBest: the mover's winning chances after the engine's best move, from a
 * search of that position. Null when not needed (the played move was searched next to the best one).
 */
export async function searchAfterBest(
  game: GameModule,
  engine: GameEngine,
  position: string,
  played: string,
  mover: Side,
  lines: EngineLine[],
  depth: number,
  maxMs?: number,
): Promise<number | null> {
  const best = lines[0]?.pv[0]
  if (!best || lines.some((line) => line.pv[0] === played)) return null
  const next = game.playAt(position, best)
  if (!next) return null
  if (next.ended) return next.ended === 'win' ? 100 : next.ended === 'loss' ? 0 : 50
  const line = (await engine.analyze(next.position, { depth, multiPV: 1, maxMs }))[0]
  if (!line) return null
  const win = game.winPercent(line.score)
  return next.turn === mover ? win : 100 - win
}

/**
 * Evaluates every position of the game with the game's engine and classifies every move of both
 * players by how much winning chance it gave away, with a short explanation for each.
 */
export async function analyzeGame(
  game: GameModule,
  engine: GameEngine,
  record: string,
  userSide: Side,
  options: AnalyzeOptions = {},
): Promise<GameAnalysis> {
  const depth = options.depth ?? game.analysisDepth
  const { moves: history, terminal } = game.readGame(record)
  const n = history.length
  if (n === 0) throw new Error('Bu oyunda hiç hamle yok.')

  const positions = [...history.map((m) => m.before), history[n - 1].after]
  // In games with extra turns the same side may move again, so ask the record, not parity.
  const sideToMove = (i: number): Side => (i < n ? history[i].side : opposite(history[n - 1].side))

  const needed: number[] = []
  for (let i = 0; i <= n; i++) if (!terminal[i]) needed.push(i)

  const evals = new Map<number, EngineLine[]>()
  const afterBest = new Map<number, number>()
  const prepPlies = Math.max(0, Math.min(options.prepPlies ?? 0, n))
  const total = needed.length + (game.compareAfterBest ? n - prepPlies : 0)
  const { maxMs, quick } = options
  // The computers' positions at the start are searched like the quick analysis, with one line.
  const light = game.quickAnalysis ?? { depth: Math.max(3, Math.round(game.analysisDepth / 2)), maxMs: 300 }
  const prepSearch = { depth: Math.min(depth, light.depth), multiPV: 1, maxMs: light.maxMs ?? maxMs }
  let done = 0
  let next = 0
  let failed = false
  options.onProgress?.(0, total)

  // Every engine takes the next position not yet searched, so several engines share the work.
  const work = async (searcher: GameEngine) => {
    while (next < needed.length && !failed) {
      const i = needed[next++]
      await options.pause?.()
      if (options.signal?.aborted || failed) throw new EngineCancelledError()
      const forUser = options.bothPlayers || sideToMove(i) === userSide
      const multiPV = quick ? (forUser ? QUICK_USER_LINES : QUICK_OPPONENT_LINES) : forUser ? CANDIDATE_LINES : OPPONENT_LINES
      const prep = i < prepPlies
      const lines = await searcher.analyze(positions[i], prep ? prepSearch : { depth, multiPV, maxMs })
      if (options.signal?.aborted) throw new EngineCancelledError()
      evals.set(i, lines)
      options.onProgress?.(++done, total)
      if (game.compareAfterBest && i < n && !prep) {
        const win = await searchAfterBest(game, searcher, positions[i], history[i].code, history[i].side, lines, depth, maxMs)
        if (options.signal?.aborted) throw new EngineCancelledError()
        if (win !== null) afterBest.set(i, win)
        options.onProgress?.(++done, total)
      }
    }
  }
  await Promise.all(
    [engine, ...(options.helpers ?? [])].map((searcher) =>
      work(searcher).catch((error: unknown) => {
        failed = true
        throw error
      }),
    ),
  )

  const moves = history.map((move, i) => {
    const analysis = evaluateMove({
      game,
      ply: i,
      move,
      userSide,
      lines: evals.get(i) ?? [],
      afterBestWin: afterBest.get(i) ?? null,
      ended: terminal[i + 1] ?? null,
      replyLines: evals.get(i + 1) ?? null,
      sideAfter: sideToMove(i + 1),
      nextCode: history[i + 1]?.code ?? null,
      bothPlayers: options.bothPlayers,
    })
    return i < prepPlies ? prepMove(analysis) : analysis
  })

  return {
    version: analysisVersion(game),
    depth,
    ...(quick ? { quick: true } : {}),
    analyzedAt: Date.now(),
    moves,
    summary: summarize(
      moves,
      game.errorTypes.map((t) => t.id),
    ),
  }
}

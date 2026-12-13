import type { GameRecord } from '../../db/types'
import type { EngineRole, GameModule } from '../types'
import { analyzeGame } from './analyzeGame'
import { holdAnalysis } from './background'
import type { GameAnalysis } from './types'

/**
 * The quick analysis shown as soon as a game is opened: a shallower search shared by several
 * engines at once (each in its own worker, so on its own processor core), while the full analysis
 * waits. It is kept in memory only; the full analysis replaces it when it is done and is the one
 * that is saved, gives the puzzles and counts for the player summary.
 */

/** The engines used, in this order: the one doing full analyses comes last, as it may be busy. */
const ROLES: EngineRole[] = ['coach', 'play', 'analysis']

/** One engine per spare processor core, at most three. */
export function quickEngineCount(cores = typeof navigator === 'undefined' ? 2 : navigator.hardwareConcurrency || 2): number {
  return Math.max(1, Math.min(ROLES.length, cores - 1))
}

export function quickSettings(game: Pick<GameModule, 'quickAnalysis' | 'analysisDepth'>): { depth: number; maxMs?: number } {
  return game.quickAnalysis ?? { depth: Math.max(3, Math.round(game.analysisDepth / 2)), maxMs: 300 }
}

const cache = new Map<string, { record: string; analysis: GameAnalysis }>()

/** A quick analysis made earlier in this visit, if the game has not changed since. */
export function cachedQuickAnalysis(record: Pick<GameRecord, 'id' | 'record'>): GameAnalysis | null {
  const found = cache.get(record.id)
  return found && found.record === record.record ? found.analysis : null
}

export async function quickAnalysis(
  game: GameModule,
  record: Pick<GameRecord, 'id' | 'record' | 'userSide' | 'twoPlayer' | 'prepPlies'>,
  options: { onProgress?: (done: number, total: number) => void; signal?: AbortSignal } = {},
): Promise<GameAnalysis> {
  const cached = cachedQuickAnalysis(record)
  if (cached) return cached
  // The full analyses wait meanwhile: this one is what the user is looking at.
  const release = holdAnalysis()
  try {
    const engines = ROLES.slice(0, quickEngineCount()).map((role) => game.engine(role))
    await Promise.all(engines.map((engine) => engine.start()))
    const { depth, maxMs } = quickSettings(game)
    const analysis = await analyzeGame(game, engines[0], record.record, record.userSide, {
      depth,
      maxMs,
      quick: true,
      bothPlayers: record.twoPlayer,
      prepPlies: record.prepPlies,
      helpers: engines.slice(1),
      onProgress: options.onProgress,
      signal: options.signal,
    })
    cache.set(record.id, { record: record.record, analysis })
    return analysis
  } finally {
    release()
  }
}

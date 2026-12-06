import type { MoveAnalysis } from './types'

/**
 * Accuracy, the one number most chess sites give for a game, worked out the way Lichess does: every
 * move gets 0-100 from the winning chances it gave away, and a player's accuracy is the average of
 * two means of those numbers. One is weighted by how much the position was swinging at the time,
 * the other (harmonic) is pulled down hard by a few very bad moves.
 */

/** A move's accuracy from the winning-chance points it lost (the mover's view). */
export function moveAccuracy(drop: number): number {
  const raw = 103.1668100711649 * Math.exp(-0.04354415386753951 * Math.max(0, drop)) - 3.166924740191411
  // +1: the analysis is not perfect, so even a small loss may not be a real one.
  return Math.max(0, Math.min(100, raw + 1))
}

function standardDeviation(values: number[]): number {
  const mean = values.reduce((sum, v) => sum + v, 0) / values.length
  return Math.sqrt(values.reduce((sum, v) => sum + (v - mean) ** 2, 0) / values.length)
}

export interface GameAccuracy {
  user: number | null
  opponent: number | null
}

/** Both players' accuracy in an analysed game (null for a player with no judged move). */
export function gameAccuracy(moves: Pick<MoveAnalysis, 'isUserMove' | 'drop' | 'winBefore' | 'winAfter'>[]): GameAccuracy {
  // The user's winning chances position after position: the swings say how sharp each moment was.
  const series: number[] = [moves[0]?.winBefore ?? 50]
  for (const move of moves) series.push(move.winAfter ?? series[series.length - 1])
  const size = Math.max(2, Math.min(8, Math.floor(moves.length / 10)))
  const windows: number[][] = []
  for (let i = 0; i < Math.min(size, series.length) - 2; i++) windows.push(series.slice(0, size))
  for (let i = 0; i + size <= series.length; i++) windows.push(series.slice(i, i + size))

  const of = (user: boolean): number | null => {
    let weighted = 0
    let weights = 0
    let inverse = 0
    let count = 0
    moves.forEach((move, i) => {
      if (move.isUserMove !== user || move.drop === undefined) return
      const accuracy = moveAccuracy(move.drop)
      const weight = Math.max(0.5, Math.min(12, standardDeviation(windows[i] ?? [series[i], series[i + 1]])))
      weighted += accuracy * weight
      weights += weight
      inverse += 1 / Math.max(1, accuracy)
      count++
    })
    if (count === 0) return null
    return (weighted / weights + count / inverse) / 2
  }
  return { user: of(true), opponent: of(false) }
}

/** "%82,7" */
export function accuracyText(value: number): string {
  return `%${value.toLocaleString('tr-TR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}`
}

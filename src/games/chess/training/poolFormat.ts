import type { Exercise } from '../../../core/training/types'
import { exerciseFrom, type Ask } from './exercises'

/**
 * The exercises shipped with the app, one per line:
 * question | position | last move | level | habits | squares | arrows | best move | other right moves
 */

const list = (text: string | undefined) => (text ? text.split(',') : undefined)

export function encodeExercise(exercise: Exercise): string {
  const others = exercise.good?.filter((move) => move !== exercise.best)
  return [
    exercise.ask,
    exercise.position,
    exercise.lastMove ?? '',
    exercise.level,
    exercise.habits?.join() ?? '',
    exercise.squares?.join() ?? '',
    exercise.arrows?.join() ?? '',
    exercise.best ?? '',
    others?.join() ?? '',
  ].join('|')
}

export function decodeExercises(text: string): Exercise[] {
  return text
    .trim()
    .split('\n')
    .filter(Boolean)
    .map((line) => {
      const [ask, position, lastMove, level, habits, squares, arrows, best, others] = line.split('|')
      return exerciseFrom(ask as Ask, position, {
        level: Number(level),
        ...(lastMove ? { lastMove } : {}),
        ...(habits ? { habits: list(habits) } : {}),
        ...(squares ? { squares: list(squares) } : {}),
        ...(arrows ? { arrows: list(arrows) } : {}),
        ...(best ? { best, good: [best, ...(list(others) ?? [])] } : {}),
      })
    })
}

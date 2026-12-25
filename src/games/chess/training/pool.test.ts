import { Chess, type Square } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { ASKS } from './exercises'
import { chessTraining as kit } from './kit'
import { POOL } from './pool'
import { decodeExercises, encodeExercise } from './poolFormat'
import { isFork, matesInOne } from './signals'

const exercises = decodeExercises(POOL)
const by = (ask: string) => exercises.filter((exercise) => exercise.ask === ask)

/** The exercises shipped with the app: every one must be a legal position with a question that has its answer. */
describe('the shipped exercises', () => {
  it('are many for every question, at the levels the lessons ask for', () => {
    expect(exercises.length).toBeGreaterThan(600)
    for (const ask of ASKS) expect(by(ask).length, ask).toBeGreaterThanOrEqual(30)
    const topics = new Set(kit.topics.map((topic) => topic.id))
    expect(exercises.every((exercise) => topics.has(exercise.topic) && [1, 2, 3].includes(exercise.level))).toBe(true)
  })

  it('are all different, and stay the same when written and read again', () => {
    expect(new Set(exercises.map((exercise) => exercise.id)).size).toBe(exercises.length)
    expect(decodeExercises(exercises.map(encodeExercise).join('\n'))).toEqual(exercises)
  })

  it('are positions of a game that goes on, with the move that led there', () => {
    for (const { id, position, side, lastMove } of exercises) {
      const board = new Chess(position)
      expect(board.isGameOver(), id).toBe(false)
      expect(board.turn(), id).toBe(side)
      if (!lastMove) continue
      const moved = board.get(lastMove.slice(2, 4) as Square)
      expect(moved && moved.color !== side, id).toBe(true)
      expect(board.get(lastMove.slice(0, 2) as Square), id).toBeUndefined()
    }
  })

  it('ask for moves that can be played', () => {
    for (const { id, position, best, good = [], kind } of exercises) {
      if (kind !== 'move') continue
      const legal = new Set(new Chess(position).moves({ verbose: true }).map((move) => move.lan))
      expect(best && good.includes(best), id).toBe(true)
      expect(good.every((move) => legal.has(move)), id).toBe(true)
    }
  })

  it('mean what they ask: mates mate, forks fork', () => {
    for (const { id, position, good = [], side } of by('mate1')) {
      const mates = matesInOne(position, side).map((mate) => mate.uci)
      expect(good.length > 0 && good.every((move) => mates.includes(move)), id).toBe(true)
    }
    for (const { id, position, good = [] } of by('fork-do')) expect(good.every((move) => isFork(position, move)), id).toBe(true)
  })

  it('explain the right square of every question that is answered by a touch', () => {
    for (const exercise of exercises.filter((entry) => entry.kind === 'tap')) {
      const cell = new Chess(exercise.position).get(exercise.squares![0] as Square)
      expect(cell && (cell.color === exercise.side) === (exercise.ask === 'guard-see'), exercise.id).toBe(true)
      const text = kit.tapText(exercise, exercise.squares![0])
      expect(text, exercise.id).toMatch(/^Doğru! .{10,}/)
      expect(kit.solutionMarks(exercise).length, exercise.id).toBeGreaterThan(0)
    }
  })

  it('never name the same piece twice in a sentence', () => {
    for (const exercise of by('fork-see')) expect(kit.tapText(exercise, exercise.squares![0]), exercise.id).not.toMatch(/(\S+) ve \1(\s|$)/)
  })
})

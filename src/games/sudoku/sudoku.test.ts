import { describe, expect, it } from 'vitest'
import {
  PEERS,
  SUDOKU_LEVELS,
  UNITS,
  conflicts,
  findSingle,
  findSudokuHint,
  generatePuzzle,
  solvableWithSingles,
  solve,
  sudokuLevelById,
} from './logic'

function seeded(seed: number) {
  let state = seed
  return () => {
    state = (state * 1103515245 + 12345) % 2147483648
    return state / 2147483648
  }
}

const parse = (text: string) => [...text.replace(/\s/g, '')].map((ch) => (ch === '.' ? 0 : Number(ch)))

// A well-known easy puzzle and its solution.
const PUZZLE = parse(`
  53..7....
  6..195...
  .98....6.
  8...6...3
  4..8.3..1
  7...2...6
  .6....28.
  ...419..5
  ....8..79`)
const SOLUTION = parse(`
  534678912
  672195348
  198342567
  859761423
  426853791
  713924856
  961537284
  287419635
  345286179`)

const isValidSolution = (grid: number[]) =>
  [...UNITS.row, ...UNITS.col, ...UNITS.box].every((unit) => new Set(unit.map((cell) => grid[cell])).size === 9 && !unit.some((c) => grid[c] === 0))

describe('rules', () => {
  it('every square sees 20 others', () => {
    expect(PEERS.every((peers) => peers.length === 20)).toBe(true)
    expect(PEERS[0]).toContain(8)
    expect(PEERS[0]).toContain(72)
    expect(PEERS[0]).toContain(20)
    expect(PEERS[0]).not.toContain(30)
  })

  it('finds rule breaks', () => {
    const grid = PUZZLE.slice()
    grid[2] = 5
    expect([...conflicts(grid)].sort((a, b) => a - b)).toEqual([0, 2])
    expect(conflicts(PUZZLE).size).toBe(0)
  })
})

describe('solve', () => {
  it('solves a known puzzle and sees it has one solution', () => {
    const { count, solution } = solve(PUZZLE, 2)
    expect(count).toBe(1)
    expect(solution).toEqual(SOLUTION)
  })

  it('sees more than one solution in an empty grid, none in a broken one', () => {
    expect(solve(new Array(81).fill(0), 2).count).toBe(2)
    const broken = PUZZLE.slice()
    broken[2] = 5
    expect(solve(broken, 2).count).toBe(0)
  })
})

describe('steps and hints', () => {
  it('solves the known puzzle with single steps alone', () => {
    expect(solvableWithSingles(PUZZLE)).toBe(true)
  })

  it('every single step it finds is right', () => {
    const grid = PUZZLE.slice()
    for (;;) {
      const step = findSingle(grid)
      if (!step) break
      expect(step.digit).toBe(SOLUTION[step.cell])
      grid[step.cell] = step.digit
    }
    expect(grid).toEqual(SOLUTION)
  })

  it('points out a wrong number first, with the clash when there is one', () => {
    const values = PUZZLE.slice()
    values[2] = 5
    const hint = findSudokuHint(values, SOLUTION)!
    expect(hint.cell).toBe(2)
    expect(hint.digit).toBeNull()
    expect(hint.clues).toEqual([0])
    expect(hint.text).toContain('aynı satırda başka bir 5 daha var')

    const quiet = PUZZLE.slice()
    quiet[2] = 1 // breaks no rule yet, but the answer is 4
    const second = findSudokuHint(quiet, SOLUTION)!
    expect(second.cell).toBe(2)
    expect(second.text).toContain('çözüme uymuyor')
  })

  it('explains the next step with the number that goes there', () => {
    const hint = findSudokuHint(PUZZLE, SOLUTION)!
    expect(hint.digit).toBe(SOLUTION[hint.cell])
    expect(hint.text).toMatch(/yalnızca/)
    expect(hint.area).toContain(hint.cell)
    // The squares named as reasons hold the number (hidden single) or are filled (naked single).
    for (const clue of hint.clues) expect(PUZZLE[clue]).not.toBe(0)
  })

  it('has nothing to say about a solved grid', () => {
    expect(findSudokuHint(SOLUTION, SOLUTION)).toBeNull()
  })
})

describe('generatePuzzle', () => {
  it.each(SUDOKU_LEVELS.map((level) => [level.name, level.id]))('%s: one solution, solvable step by step', (_name, id) => {
    const level = sudokuLevelById(id)
    const random = seeded(100 + id)
    const { puzzle, solution } = generatePuzzle(level, random)
    expect(isValidSolution(solution)).toBe(true)
    puzzle.forEach((value, cell) => value !== 0 && expect(value).toBe(solution[cell]))
    expect(solve(puzzle, 2).count).toBe(1)
    expect(solvableWithSingles(puzzle)).toBe(true)
    const clues = puzzle.filter(Boolean).length
    if (level.id < 4) expect(Math.abs(clues - level.clues)).toBeLessThanOrEqual(1)
    else expect(clues).toBeLessThan(sudokuLevelById(3).clues)
    // Mirrored through the centre.
    puzzle.forEach((value, cell) => expect(value === 0).toBe(puzzle[80 - cell] === 0))
  })

  it('makes a different puzzle each time', () => {
    const a = generatePuzzle(sudokuLevelById(2), seeded(1)).puzzle
    const b = generatePuzzle(sudokuLevelById(2), seeded(2)).puzzle
    expect(a).not.toEqual(b)
  })
})

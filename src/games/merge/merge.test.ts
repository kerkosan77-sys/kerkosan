import { describe, expect, it } from 'vitest'
import { findMergeHint } from './coach'
import {
  DIRECTIONS,
  boardFromGrid,
  canMove,
  gridOf,
  linesOf,
  maxTile,
  move,
  newMergeBoard,
  slide,
  slideGrid,
  type Direction,
} from './logic'

/** A predictable random source. */
function seeded(seed: number) {
  let state = seed
  return () => {
    state = (state * 1103515245 + 12345) % 2147483648
    return state / 2147483648
  }
}

const slid = (grid: number[], direction: Direction) => {
  const result = slide(boardFromGrid(grid), direction)
  return result ? gridOf(result.board) : null
}

describe('slide', () => {
  it('slides tiles to the edge and merges equal neighbours once', () => {
    // prettier-ignore
    const grid = [
      2, 2, 0, 0,
      2, 2, 2, 0,
      4, 0, 4, 8,
      2, 2, 2, 2,
    ]
    // prettier-ignore
    expect(slid(grid, 'left')).toEqual([
      4, 0, 0, 0,
      4, 2, 0, 0,
      8, 8, 0, 0,
      4, 4, 0, 0,
    ])
    // prettier-ignore
    expect(slid(grid, 'right')).toEqual([
      0, 0, 0, 4,
      0, 0, 2, 4,
      0, 0, 8, 8,
      0, 0, 4, 4,
    ])
  })

  it('merges a new tile only once per move (4 4 8 → 8 8, not 16)', () => {
    expect(slid([4, 4, 8, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], 'left')!.slice(0, 4)).toEqual([8, 8, 0, 0])
  })

  it('works up and down the columns', () => {
    // prettier-ignore
    const grid = [
      2, 0, 0, 0,
      2, 0, 0, 0,
      0, 4, 0, 0,
      4, 4, 0, 0,
    ]
    const up = slid(grid, 'up')!
    expect([up[0], up[4], up[8]]).toEqual([4, 4, 0])
    expect([up[1], up[5]]).toEqual([8, 0])
    const down = slid(grid, 'down')!
    expect([down[8], down[12], down[13]]).toEqual([4, 4, 8])
  })

  it('adds merged values to the score and says nothing moved when nothing can', () => {
    const board = boardFromGrid([2, 2, 4, 4, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], 10)
    const result = slide(board, 'left')!
    expect(result.gained).toBe(12)
    expect(result.board.score).toBe(22)
    expect(result.merged).toHaveLength(2)
    expect(result.ghosts).toHaveLength(4)
    expect(slide(boardFromGrid([2, 4, 8, 16, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), 'left')).toBeNull()
  })

  it('keeps tile ids while sliding (for the animation)', () => {
    const board = boardFromGrid([0, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0])
    const id = board.tiles[0].id
    const result = slide(board, 'left')!
    expect(result.board.tiles).toEqual([{ id, value: 2, cell: 0 }])
  })

  it('agrees with the quick grid version on random boards', () => {
    const random = seeded(7)
    for (let n = 0; n < 300; n++) {
      const size = 3 + (n % 3)
      const grid = Array.from({ length: size * size }, () => (random() < 0.35 ? 0 : 2 ** (1 + Math.floor(random() * 4))))
      for (const direction of DIRECTIONS) {
        const a = slide(boardFromGrid(grid), direction)
        const b = slideGrid(grid, size, direction)
        expect(a === null).toBe(b === null)
        if (a && b) {
          expect(gridOf(a.board)).toEqual(b.grid)
          expect(a.gained).toBe(b.gained)
        }
      }
    }
  })
})

describe('moves and the end of the game', () => {
  it('starts with two tiles and adds one after each move', () => {
    const random = seeded(3)
    const board = newMergeBoard(4, random)
    expect(board.tiles).toHaveLength(2)
    const direction = DIRECTIONS.find((d) => slide(board, d))!
    const result = move(board, direction, random)!
    expect(result.board.tiles.length).toBe(gridOf(slide(board, direction)!.board).filter(Boolean).length + 1)
    expect(result.spawned).not.toBeNull()
    expect([2, 4]).toContain(result.board.tiles.find((t) => t.id === result.spawned)!.value)
  })

  it('ends when no slide changes the board', () => {
    // prettier-ignore
    const stuck = boardFromGrid([
      2, 4, 2, 4,
      4, 2, 4, 2,
      2, 4, 2, 4,
      4, 2, 4, 2,
    ])
    expect(canMove(stuck)).toBe(false)
    // prettier-ignore
    const oneMerge = boardFromGrid([
      2, 4, 2, 4,
      4, 2, 4, 2,
      2, 4, 2, 4,
      4, 2, 4, 4,
    ])
    expect(canMove(oneMerge)).toBe(true)
  })

  it('lines start at the edge the tiles slide to', () => {
    expect(linesOf(3, 'left')[0]).toEqual([0, 1, 2])
    expect(linesOf(3, 'right')[0]).toEqual([2, 1, 0])
    expect(linesOf(3, 'up')[1]).toEqual([1, 4, 7])
    expect(linesOf(3, 'down')[1]).toEqual([7, 4, 1])
  })
})

describe('the coach', () => {
  it('suggests the only move when just one works', () => {
    // prettier-ignore
    const board = boardFromGrid([
      2, 4, 2, 4,
      4, 2, 4, 2,
      2, 4, 2, 4,
      4, 2, 8, 8,
    ])
    const hint = findMergeHint(board)!
    expect(['left', 'right']).toContain(hint.direction)
    expect(hint.text).toMatch(/1 birleşme yapar \(\+16 puan\)/)
  })

  it('keeps the biggest tile in its corner', () => {
    // prettier-ignore
    const board = boardFromGrid([
      256, 64, 16, 4,
      2, 8, 0, 0,
      0, 0, 0, 0,
      0, 0, 0, 0,
    ])
    const hint = findMergeHint(board)!
    // Never "down": that would pull the 256 out of its corner.
    expect(hint.direction).not.toBe('down')
    expect(slideGrid(gridOf(board), 4, hint.direction)!.grid[0]).toBe(256)
    expect(hint.text).toContain('köşede kalır')
  })

  it('says nothing when the game is over', () => {
    expect(findMergeHint(boardFromGrid([2, 4, 2, 4, 2, 4, 2, 4, 2]))).toBeNull()
  })

  it('plays a whole game by itself and builds big tiles', () => {
    const random = seeded(11)
    let board = newMergeBoard(4, random)
    for (let turn = 0; turn < 400 && canMove(board); turn++) {
      const hint = findMergeHint(board)!
      board = move(board, hint.direction, random)!.board
    }
    expect(maxTile(board)).toBeGreaterThanOrEqual(256)
  })
})

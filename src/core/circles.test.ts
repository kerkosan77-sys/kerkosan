import { describe, expect, it } from 'vitest'
import { CIRCLE_COLORS, NO_CIRCLES, circleColor, cycleCircle, gridCellAt } from './circles'

describe('cycleCircle', () => {
  it('draws a circle in the first color on the first right-click', () => {
    expect(cycleCircle(NO_CIRCLES, '3')).toEqual({ '3': 0 })
  })

  it('goes through every color in turn, then removes the circle', () => {
    let circles = NO_CIRCLES
    const seen: (number | undefined)[] = []
    for (let k = 0; k <= CIRCLE_COLORS.length; k++) {
      circles = cycleCircle(circles, 'e4')
      seen.push(circles.e4)
    }
    expect(seen).toEqual([0, 1, 2, 3, 4, undefined])
    expect('e4' in circles).toBe(false)
    // The next right-click starts again with the first color.
    expect(cycleCircle(circles, 'e4')).toEqual({ e4: 0 })
  })

  it('leaves the other circles alone and does not change the old object', () => {
    const before = { a1: 2, h8: 0 }
    const after = cycleCircle(before, 'h8')
    expect(after).toEqual({ a1: 2, h8: 1 })
    expect(before).toEqual({ a1: 2, h8: 0 })
  })

  it('has five different colors starting green, red, blue', () => {
    expect(new Set(CIRCLE_COLORS).size).toBe(5)
    expect(circleColor(0)).toBe('#2ea043')
    expect(circleColor(1)).toBe('#e5483b')
    expect(circleColor(2)).toBe('#2f81f7')
    expect(circleColor(5)).toBe(circleColor(0))
  })
})

describe('gridCellAt', () => {
  const grid = { left: 24, top: 6, cell: 50, columns: 8, rows: 8 }

  it('finds the cell under a point', () => {
    expect(gridCellAt(24, 6, grid)).toEqual({ col: 0, row: 0 })
    expect(gridCellAt(24 + 50 * 3 + 10, 6 + 50 * 5 + 49, grid)).toEqual({ col: 3, row: 5 })
    expect(gridCellAt(24 + 400 - 0.5, 6 + 400 - 0.5, grid)).toEqual({ col: 7, row: 7 })
  })

  it('gives null off the grid (the frame and the coordinates)', () => {
    expect(gridCellAt(10, 100, grid)).toBeNull()
    expect(gridCellAt(100, 2, grid)).toBeNull()
    expect(gridCellAt(24 + 400, 100, grid)).toBeNull()
    expect(gridCellAt(100, 6 + 400 + 3, grid)).toBeNull()
    expect(gridCellAt(Number.NaN, 100, grid)).toBeNull()
  })

  it('works for Go points (a cell centred on each line crossing)', () => {
    // 9×9 Go: lines at 34 + 40k; a click within half a cell of a crossing picks it.
    const go = { left: 34 - 20, top: 34 - 20, cell: 40, columns: 9, rows: 9 }
    expect(gridCellAt(34, 34, go)).toEqual({ col: 0, row: 0 })
    expect(gridCellAt(34 + 40 * 4 + 15, 34 + 40 * 2 - 15, go)).toEqual({ col: 4, row: 2 })
    expect(gridCellAt(5, 34, go)).toBeNull()
  })
})

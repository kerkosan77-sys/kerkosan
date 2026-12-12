import { useCallback, useState, type MouseEvent, type PointerEvent } from 'react'
import { NO_CIRCLES, cycleCircle, type Circles } from '../core/circles'

/**
 * The circles drawn on one board with right-clicks (see core/circles). `rightClick(cell)` draws or
 * changes the circle on a cell, `rightClick(null)` (off the cells) wipes them; any left press on the
 * board wipes them too.
 */
export function useBoardCircles() {
  const [circles, setCircles] = useState<Circles>(NO_CIRCLES)
  const clear = useCallback(() => setCircles((current) => (Object.keys(current).length === 0 ? current : NO_CIRCLES)), [])
  const rightClick = useCallback(
    (cell: string | null) => setCircles((current) => (cell === null ? NO_CIRCLES : cycleCircle(current, cell))),
    [],
  )
  const onPointerDown = useCallback(
    (event: PointerEvent<Element>) => {
      if (event.button === 0) clear()
    },
    [clear],
  )
  return { circles, rightClick, clear, onPointerDown }
}

/** A right-click on the board: no browser menu, and the cell under the pointer (or null) is passed on. */
export function contextMenuHandler(cellAt: (event: MouseEvent<Element>) => string | null, rightClick: (cell: string | null) => void) {
  return (event: MouseEvent<Element>) => {
    event.preventDefault()
    rightClick(cellAt(event))
  }
}

/** The point under the pointer in the SVG's own coordinates (its viewBox), or null. */
export function svgPointAt(svg: SVGSVGElement | null, event: { clientX: number; clientY: number }): { x: number; y: number } | null {
  const matrix = svg?.getScreenCTM()
  if (!svg || !matrix) return null
  const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse())
  return { x: point.x, y: point.y }
}

import { describe, expect, it } from 'vitest'
import { continuationsOf, findOpening, isBookMove, numberedLabel, openingLabels, openingPositions, parentOf } from '../core/openings'
import type { GameModule } from '../core/types'
import { chessModule } from './chess'
import { CHESS_OPENING_ROWS } from './chess/openings'
import { goModule } from './go'
import { GO_OPENING_ROWS, sgfPoint } from './go/openings'
import { reversiModule } from './reversi'
import { REVERSI_OPENING_ROWS, parseLine } from './reversi/openings'

const chess = chessModule as GameModule
const reversi = reversiModule as GameModule
const go = goModule as GameModule

/** Plays a line from the game's usual start and returns the positions. */
function play(game: GameModule, moves: string[], start = game.position(game.newState())): string[] {
  const positions = [start]
  for (const move of moves) {
    const next = game.playAt(positions[positions.length - 1], move)
    if (!next) throw new Error(`Oynanamadı: ${move}`)
    positions.push(next.position)
  }
  return positions
}

describe.each([
  ['chess', chess, CHESS_OPENING_ROWS.length],
  ['reversi', reversi, REVERSI_OPENING_ROWS.length],
  ['go', go, GO_OPENING_ROWS.length],
])('%s openings', (_name, game, rows) => {
  const set = game.openings!
  const list = set.list()

  it('plays every line to the end', () => {
    expect(list.length).toBe(rows)
    for (const opening of list) {
      expect(openingPositions(game, opening), opening.id).toHaveLength(opening.moves.length + 1)
    }
  })

  it('has unique ids, known groups and labels for every move', () => {
    expect(new Set(list.map((o) => o.id)).size).toBe(list.length)
    const groups = new Set(set.groups.map((g) => g.id))
    for (const opening of list) {
      expect(groups.has(opening.group), opening.id).toBe(true)
      expect(openingLabels(game, opening)).toHaveLength(opening.moves.length)
      expect(opening.idea.length).toBeGreaterThan(10)
    }
  })

  it('names each line by its own last position', () => {
    for (const opening of list) {
      const positions = openingPositions(game, opening)
      const found = findOpening(game, positions)
      // Two lines may end on the same position; the first listed one gives the name.
      expect(found, opening.id).not.toBeNull()
      expect(found!.ply).toBe(opening.moves.length)
    }
  })
})

describe('chess book', () => {
  const italian = chess.openings!.list().find((o) => o.id === 'italyan')!

  it('writes the moves as in a score sheet', () => {
    const text = openingLabels(chess, italian).map((label, i) => numberedLabel(chess, label, i))
    expect(text.join(' ')).toBe('1.e4 e5 2.♘f3 ♘c6 3.♗c4')
  })

  it('counts moves along the lines as book, and leaves it once the game goes elsewhere', () => {
    const positions = play(chess, ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'h7h6'])
    expect(isBookMove(chess, positions[1])).toBe(true)
    expect(isBookMove(chess, positions[5])).toBe(true)
    expect(isBookMove(chess, positions[6])).toBe(false)
    expect(findOpening(chess, positions)?.opening.id).toBe('italyan')
  })

  it('finds a line reached in another move order', () => {
    // 1.♘f3 ♘c6 2.e4 e5 reaches the position of 1.e4 e5 2.♘f3 ♘c6.
    const positions = play(chess, ['g1f3', 'b8c6', 'e2e4', 'e7e5'])
    expect(isBookMove(chess, positions[3])).toBe(false)
    expect(isBookMove(chess, positions[4])).toBe(true)
  })

  it('does not count traps as book', () => {
    const positions = play(chess, ['e2e4', 'e7e5', 'f1c4', 'b8c6', 'd1h5', 'g8f6'])
    expect(isBookMove(chess, positions[6])).toBe(false)
    expect(findOpening(chess, play(chess, ['f2f3', 'e7e5', 'g2g4', 'd8h4']))?.opening.id).toBe('aptal-mati')
  })

  it('knows which lines go on from which', () => {
    const sicilian = chess.openings!.list().find((o) => o.id === 'sicilya')!
    const najdorf = chess.openings!.list().find((o) => o.id === 'najdorf')!
    expect(parentOf(chess, najdorf)?.id).toBe('sicilya-acik')
    const next = continuationsOf(chess, sicilian).map((o) => o.id)
    expect(next).toContain('sicilya-acik')
    expect(next).not.toContain('najdorf')
  })

  it('has no book in the other games', () => {
    const positions = play(reversi, ['f5', 'd6'])
    expect(isBookMove(reversi, positions[1])).toBe(false)
  })
})

describe('reversi openings', () => {
  it('reads lines written with capitals for Black', () => {
    expect(parseLine('F5d6C3')).toEqual(['f5', 'd6', 'c3'])
  })

  it('names a game that starts on another of the four first moves', () => {
    // The Tiger turned around the board: f5 d6 c3 d3 c4 -> e6 f4 c3 c4 d3.
    expect(findOpening(reversi, play(reversi, ['e6', 'f4', 'c3', 'c4', 'd3']))?.opening.id).toBe('kaplan')
    expect(findOpening(reversi, play(reversi, ['d3', 'c5', 'f6', 'f5', 'e6']))?.opening.id).toBe('kaplan')
  })

  it('names the diagonal openings written with d6 as the fourth move', () => {
    // f5 f6 e6 d6 c5 is the Cow, listed as f5 f6 e6 f4 e3.
    expect(findOpening(reversi, play(reversi, ['f5', 'f6', 'e6', 'd6', 'c5']))?.opening.id).toBe('inek')
  })
})

describe('go openings', () => {
  it('turns SGF points into board points', () => {
    expect(sgfPoint('pd', 19)).toBe('Q16')
    expect(sgfPoint('jj', 19)).toBe('K10')
    expect(sgfPoint('ee', 9)).toBe('E5')
  })

  it('names a fuseki played in another corner', () => {
    const start = go.openings!.list().find((o) => o.id === 'sanrensei')!.start!
    // Sanrensei on the left side instead of the right.
    expect(findOpening(go, play(go, ['D16', 'Q4', 'D4', 'Q16', 'D10'], start))?.opening.id).toBe('sanrensei')
  })
})

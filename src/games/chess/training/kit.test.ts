import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import type { Judged } from '../../../core/puzzles/checkAnswer'
import type { EngineLine, GameEngine, PlayedMove } from '../../../core/types'
import { exerciseFrom, exerciseId, isDeveloping, possibleForks, scanPosition, verifyExercise, type Ask } from './exercises'
import { chessTraining as kit } from './kit'
import { analysedGame } from './testGame'

const line = (move: string, cp: number, ...rest: string[]): EngineLine => ({ score: { kind: 'cp', value: cp }, pv: [move, ...rest] })
const mate = (move: string, value: number): EngineLine => ({ score: { kind: 'mate', value }, pv: [move] })

/** An engine that knows only what the test tells it. */
const engine = (answers: (position: string) => EngineLine[]): GameEngine => ({
  start: async () => undefined,
  newGame: async () => undefined,
  cancelAll: () => undefined,
  chooseMove: async () => null,
  analyze: async (position, { multiPV = 1 }) => answers(position).slice(0, multiPV),
})

/** Judges by a table of winning chances (from the learner's side), by the move just played. */
const evaluator = (wins: Record<string, number>, otherwise = 50) => async (played: PlayedMove): Promise<Judged> => ({ win: wins[played.label] ?? otherwise, line: null })

const ALL = new Set(kit.topics.map((topic) => topic.id))
const SCHOLAR = 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4'
// Black's knight on e4 is guarded by nothing and attacked by the bishop on b1.
const FREE_KNIGHT = '6k1/5ppp/8/8/4n3/8/5PPP/1B4K1 w - - 0 30'

describe('scanPosition', () => {
  const asks = (fen: string, lines: EngineLine[] = [], topics = ALL, last: string | null = null) => scanPosition(fen, last, lines, topics).map((entry) => entry.ask)

  it('asks for a mate and nothing else when there is one', () => {
    const [found, ...others] = scanPosition(SCHOLAR, null, [], ALL)
    expect(found).toMatchObject({ topic: 'mate', ask: 'mate1', exercise: { best: 'h5f7', habits: ['vezir'], side: 'w' } })
    expect(others).toEqual([])
  })

  it('sees a free piece from both sides', () => {
    expect(asks(FREE_KNIGHT)).toEqual(['take-see', 'take-do'])
    const black = scanPosition(FREE_KNIGHT.replace(' w ', ' b '), null, [], ALL)
    expect(black.map((entry) => entry.ask)).toEqual(['guard-see', 'guard-do'])
    expect(black[0].exercise).toMatchObject({ squares: ['e4'], arrows: ['b1e4'], habits: ['uzak'] })
  })

  it('does not call taking back a piece just lost a present', () => {
    expect(asks(FREE_KNIGHT, [], ALL, 'f6e4')).toEqual([])
    expect(asks(FREE_KNIGHT.replace('- - 0', '- - 3'), [], ALL, 'f6e4')).toEqual(['take-see', 'take-do'])
  })

  it('looks only for what is wanted', () => {
    expect(asks(FREE_KNIGHT, [], new Set(['guard']))).toEqual([])
    expect(asks(SCHOLAR, [], new Set(['take']))).toEqual([])
  })

  it("sees the opponent's mate coming", () => {
    // Black to move: Qxf7 mate is threatened.
    const found = scanPosition('r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 3 3', null, [], new Set(['mateguard']))
    expect(found.map((entry) => entry.ask)).toEqual(['mateguard-see', 'mateguard-do'])
    expect(found[0].exercise).toMatchObject({ squares: ['h5'], arrows: ['h5f7'] })
  })

  it('finds the only square a knight could fork from', () => {
    expect(possibleForks(new Chess('4k3/8/8/3n4/8/8/8/R3K3 b - - 0 1'), 'b')).toEqual([])
    expect(possibleForks(new Chess('4k3/8/8/8/3n4/8/8/R3K3 b - - 0 1'), 'b')).toEqual(['d4c2'])
  })
})

describe('verifyExercise', () => {
  const check = (ask: Ask, fen: string, lines: EngineLine[] | ((position: string) => EngineLine[]), rest = {}) =>
    verifyExercise({ topic: '', ask, exercise: exerciseFrom(ask, fen, rest) }, engine(typeof lines === 'function' ? lines : () => lines))

  it('keeps a free piece only when taking it is best, and accepts every move that takes it', async () => {
    const good = await check('take-do', FREE_KNIGHT, [line('b1e4', 320, 'g7g6', 'g2g3'), line('g2g3', -20)])
    expect(good).toMatchObject({ best: 'b1e4', good: ['b1e4'] })
    expect(await check('take-do', FREE_KNIGHT, [line('g2g3', 400), line('b1e4', 100)])).toBeNull()
  })

  it('keeps a danger only when the opponent would really take that piece', async () => {
    const fen = FREE_KNIGHT.replace(' w ', ' b ')
    const rest = { squares: ['e4'] }
    expect(await check('guard-see', fen, [line('b1e4', 320), line('g2g3', -20)], rest)).toMatchObject({ squares: ['e4'] })
    expect(await check('guard-see', fen, [line('g2g4', 320), line('b1e4', 300)], rest)).toBeNull()
  })

  it('accepts only answers that leave no other piece to be taken', async () => {
    const fen = FREE_KNIGHT.replace(' w ', ' b ')
    const good = await check('guard-do', fen, [line('e4f6', 10), line('e4d6', 5), line('g7g6', 0)])
    // Pushing the pawn is as good by the numbers, but the knight stays attacked.
    expect(good).toMatchObject({ best: 'e4f6', good: ['e4f6', 'e4d6'] })
  })

  it('drops a tactic when another move is about as good', async () => {
    const fen = 'r3k2r/ppp2ppp/8/3Nn3/8/8/PPP2PPP/R3K2R w KQkq - 0 12'
    const fork = (second: number) => [line('d5c7', 500, 'e8d8', 'c7a8'), line('a1d1', second)]
    expect(await check('fork-do', fen, fork(20))).toMatchObject({ best: 'd5c7', good: ['d5c7'] })
    expect(await check('fork-do', fen, fork(450))).toBeNull()
  })

  it('wants exactly two moves to the mate', async () => {
    const fen = '6k1/5ppp/8/8/8/8/8/RR4K1 w - - 0 1'
    expect(await check('mate2', fen, [mate('a1a8', 2), line('b1b7', 900)])).toMatchObject({ best: 'a1a8', good: ['a1a8'] })
    expect(await check('mate2', fen, [mate('a1a8', 3)])).toBeNull()
  })
})

describe("exercises from the user's own mistakes", () => {
  const spotsOf = (moves: string[], ply: number, errorType: string, bestMove: string, rest = {}) =>
    kit
      .signals(analysedGame(moves, { [ply]: { classification: 'blunder', errorType, drop: 40, bestMove }, [ply + 1]: { bestMove: moves[ply + 1] } }, rest))
      .spots.map((spot) => kit.fromSpot({ ...spot, gameId: 'oyun' }))

  it('asks which piece was left, then for the better move', () => {
    const [found] = spotsOf(['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f3e5', 'c6e5'], 4, 'hung_piece', 'f1c4')
    expect(found).toMatchObject([
      { id: 'own:oyun:4:see', ask: 'own-guard-see', kind: 'tap', squares: ['e5'], arrows: ['c6e5'], lastMove: 'f3e5' },
      { id: 'own:oyun:4:do', ask: 'own-do', kind: 'move', best: 'f1c4', own: { played: 'f3e5' } },
    ])
    expect(kit.tapText(found[0], 'e5')).toBe('Doğru! Rakibin atı atına vuruyor ve onu koruyan yok.')
  })

  it('shows the mate that was let in and the one that was missed', () => {
    const moves = ['e2e4', 'e7e5', 'f1c4', 'b8c6', 'd1h5', 'g8f6', 'h5f7']
    const [letIn] = spotsOf(moves, 5, 'allowed_mate', 'g7g6', { userSide: 'b' })
    expect(letIn[0]).toMatchObject({ ask: 'own-mateguard-see', squares: ['h5'], arrows: ['h5f7'] })
    const missed = kit.signals(analysedGame([...moves.slice(0, 6), 'h5e5'], { 6: { evalBefore: { kind: 'mate', value: 1 }, evalAfter: { kind: 'cp', value: 100 }, bestMove: 'h5f7' } })).spots
    expect(kit.fromSpot({ ...missed[0], gameId: 'oyun' })).toMatchObject([{ ask: 'own-mate', best: 'h5f7' }])
  })

  it('has a question text for everything it can ask', () => {
    for (const topic of kit.topics) {
      for (const stage of [1, 2] as const) {
        for (const item of kit.plan(topic.id, stage)) {
          if (item.kind === 'exercise') for (const ask of item.ask) expect(kit.question({ ask } as never), ask).not.toBe('En iyi hamleyi bul.')
        }
      }
    }
  })
})

describe('tapText', () => {
  const guard = exerciseFrom('guard-see', FREE_KNIGHT.replace(' w ', ' b '), { squares: ['e4'], arrows: ['b1e4'] })

  it('says why a square is not the answer', () => {
    expect(kit.tapText(guard, 'e4')).toBe('Doğru! Rakibin fili atına vuruyor ve onu koruyan yok.')
    expect(kit.tapText(guard, 'a5')).toContain('Orada taş yok')
    expect(kit.tapText(guard, 'b1')).toContain('rakibin taşı')
    expect(kit.tapText(guard, 'h7')).toContain('kimse vurmuyor')
  })
})

describe('judge', () => {
  it('explains why a check is no mate', async () => {
    const exercise = exerciseFrom('mate1', SCHOLAR, { best: 'h5f7', good: ['h5f7'] })
    expect(await kit.judge(exercise, 'h5f7', evaluator({}))).toMatchObject({ correct: true, isBest: true })
    const quiet = await kit.judge(exercise, 'g1f3', evaluator({}))
    expect(quiet).toMatchObject({ correct: false })
    expect(quiet.text).toContain('şah çekmiyor')
  })

  it('sends a good move back to look again when it is not what was asked', async () => {
    const exercise = exerciseFrom('take-do', FREE_KNIGHT, { best: 'b1e4', good: ['b1e4'] })
    const other = await kit.judge(exercise, 'g2g3', evaluator({}, 90))
    expect(other).toMatchObject({ correct: false, retry: true })
    expect(other.text).toContain('bedava taş')
  })

  it('warns about the piece left behind', async () => {
    const exercise = exerciseFrom('guard-do', FREE_KNIGHT.replace(' w ', ' b '), { best: 'e4f6', good: ['e4f6'] })
    const left = await kit.judge(exercise, 'g7g6', evaluator({}))
    expect(left).toMatchObject({ correct: false })
    expect(left.text).toMatch(/olmadı/)
    // Another square for the knight, about as good: right too.
    expect(await kit.judge(exercise, 'e4c5', evaluator({}))).toMatchObject({ correct: true, isBest: false })
  })

  it('refuses moves that cannot be played', async () => {
    expect(await kit.judge(exerciseFrom('mate1', SCHOLAR, { best: 'h5f7' }), 'a1a8', evaluator({}))).toEqual({ correct: false, label: null })
  })
})

describe('small helpers', () => {
  it('gives the same board the same id, whatever its move counters', () => {
    expect(exerciseId('mate1', SCHOLAR)).toBe(exerciseId('mate1', SCHOLAR.replace('4 4', '9 30')))
    expect(exerciseId('mate1', SCHOLAR)).not.toBe(exerciseId('mate2', SCHOLAR))
  })

  it('knows a developing move', () => {
    const start = new Chess().fen()
    expect(isDeveloping(start, 'g1f3')).toBe(true)
    expect(isDeveloping(start, 'e2e4')).toBe(false)
    expect(isDeveloping('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1', 'e1g1')).toBe(true)
  })

  it('lets a bot move and ends the game when it is over', async () => {
    const bot = await kit.bot(engine(() => [line('e2e4', 30), line('d2d4', 20)]), new Chess().fen(), 8, () => 0.5)
    expect(bot?.move).toMatch(/^[a-h][1-8][a-h][1-8]$/)
    expect(kit.play(SCHOLAR, 'h5f7')).toBeNull()
    expect(kit.play(new Chess().fen(), 'e2e4')).toContain(' b ')
  })
})

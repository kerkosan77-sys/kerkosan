import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import {
  addPuzzles,
  clearSavedSession,
  exportBackup,
  getDB,
  importBackup,
  listPuzzles,
  loadExerciseStock,
  loadTrainingState,
  readBackup,
  saveExerciseStock,
  saveGame,
  saveSavedSession,
  saveTrainingState,
} from '../../db/db'
import type { PuzzleRecord } from '../../db/types'
import { chessModule } from '../../games/chess'
import { mangalaModule } from '../../games/mangala'
import { ITALIAN, analysedGame } from '../../games/chess/training/testGame'
import type { MoveAnalysis } from '../analysis/types'
import { aheadPly, replayPly, replayStart } from './replay'
import { TEST, type SavedSession } from './session'
import { FIX_PER_GAME, cachedTraining, changeStock, chooseStop, finishedShown, loadSignals, loadTraining, mistakesToFix, saveSession, saveTest } from './store'
import type { Exercise } from './types'

const kit = chessModule.training!
const guard = kit.topics.find((topic) => topic.id === 'guard')!

const puzzle = (gameId: string, ply: number, rest: Partial<PuzzleRecord> = {}): PuzzleRecord =>
  ({ id: `${gameId}:${ply}`, gameType: 'chess', gameId, ply, classification: 'mistake', createdAt: 1, box: 1, dueAt: 0, ...rest }) as PuzzleRecord

/** A game played at `at`, in which White left `hung` pieces. */
const played = (id: string, at: number, hung = 0) =>
  analysedGame(
    ITALIAN,
    Object.fromEntries(Array.from({ length: hung }, (_, i) => [i * 2 + 6, { classification: 'blunder', errorType: 'hung_piece', drop: 25 } satisfies Partial<MoveAnalysis>])),
    { id, createdAt: at },
  )

beforeEach(async () => {
  const db = await getDB()
  await Promise.all((['games', 'puzzles', 'attempts', 'kv'] as const).map((store) => db.clear(store)))
  finishedShown('chess')
})

describe('mistakesToFix', () => {
  it('takes the worst few of a game, in the order they were played', () => {
    const all = [4, 6, 8, 10, 12, 14, 16].map((ply) => puzzle('g', ply, ply >= 14 ? { classification: 'blunder' } : {}))
    expect(mistakesToFix([...all, puzzle('other', 2)], 'g').map((entry) => entry.ply)).toEqual([4, 6, 8, 14, 16])
  })

  it('counts those already looked at', () => {
    const all = [4, 6, 8, 10, 12, 14, 16].map((ply, i) => puzzle('g', ply, i < 3 ? { lastReviewedAt: 5 } : {}))
    expect(mistakesToFix(all, 'g')).toHaveLength(FIX_PER_GAME - 3)
    expect(mistakesToFix(all.map((entry) => ({ ...entry, lastReviewedAt: 5 })), 'g')).toEqual([])
  })
})

describe('a session left in the middle', () => {
  const left = (topic: string, rest: Partial<SavedSession> = {}): SavedSession => ({
    topic,
    stage: 1,
    steps: Array.from({ length: 4 }, () => ({ step: { kind: 'rule', rule: { label: null, text: '', example: null } } })),
    index: 2,
    results: [['x', true]],
    at: Date.now(),
    ...rest,
  })
  const half = async () => (await loadTraining(chessModule))!.half

  it('is known until it is finished', async () => {
    expect(await half()).toBeNull()
    await saveSavedSession('chess', left(TEST))
    expect(await half()).toBe(TEST)
    await clearSavedSession('chess')
    expect(await half()).toBeNull()
  })

  it('does not come back once that part of the stop is done', async () => {
    await saveSavedSession('chess', left('guard'))
    expect(await half()).toBe('guard')
    await saveSession(chessModule, guard, { at: Date.now(), stage: 1, right: 7, total: 8 }, [])
    expect(await half()).toBeNull()
    await saveSavedSession('chess', left('guard', { stage: 2 }))
    expect(await half()).toBe('guard')
  })

  it('stays on this device', async () => {
    await saveSavedSession('chess', left('guard'))
    expect((await exportBackup()).kv.map((row) => row.key)).not.toContain('session:chess')
  })
})

describe('loadTraining', () => {
  it('is only for games with a training kit', async () => {
    expect(await loadTraining(mangalaModule)).toBeNull()
  })

  it('measures the analysed games once, and those played against the computer only', async () => {
    await saveGame(played('a', 100, 2))
    await saveGame({ ...played('b', 200), twoPlayer: true })
    await saveGame({ ...played('c', 300), analysis: undefined })
    const signals = await loadSignals(chessModule, kit)
    expect(signals.map((entry) => entry.gameId)).toEqual(['a'])
    await saveGame(played('d', 400))
    const later = await loadSignals(chessModule, kit)
    expect(later.map((entry) => entry.gameId)).toEqual(['d', 'a'])
    // The first game's signals were kept, not worked out again.
    expect(later[1]).toEqual(signals[0])
  })

  it('goes from the mistakes of the game to the lesson, the game and the next stop', async () => {
    const kinds: string[] = []
    const see = async () => {
      const training = (await loadTraining(chessModule))!
      kinds.push(training.next.kind)
      return training
    }
    await see()
    await saveGame(played('a', 100, 3))
    await saveGame(played('b', 200, 3))
    await saveGame(played('c', 300, 3))
    await saveGame(played('d', 400, 3))
    await addPuzzles([puzzle('d', 6)])
    expect((await see()).map.current?.topic.id).toBe('guard')
    await (await getDB()).put('puzzles', { ...(await listPuzzles('chess'))[0], lastReviewedAt: 5 })
    await see()
    await saveSession(chessModule, guard, { at: 500, stage: 1, right: 8, total: 8 }, ['x', 'y'])
    await see()
    await saveGame(played('e', 600))
    await see()
    await saveSession(chessModule, guard, { at: 700, stage: 2, right: 7, total: 8 }, ['z'])
    await saveGame(played('f', 800))
    const training = await see()
    expect(kinds).toEqual(['test', 'fix', 'lesson', 'mission', 'practice', training.next.kind])
    expect(training.finished.map((topic) => topic.id)).toEqual(['guard'])
    expect(training.map.stops.find((stop) => stop.topic.id === 'guard')?.state).toBe('done')
    expect(training.state.seen).toEqual(['x', 'y', 'z'])
    // Said once on a screen, then no more.
    expect((await loadTraining(chessModule))!.finished).toHaveLength(1)
    finishedShown('chess')
    expect((await loadTraining(chessModule))!.finished).toEqual([])
    expect(cachedTraining('chess')?.finished).toEqual([])
  })

  it('lets the user choose a stop, and start a finished one over', async () => {
    await saveTrainingState('chess', { topics: { guard: { sessions: [{ at: 1, stage: 1, right: 1, total: 1 }], target: 1, doneAt: 5 } }, seen: [] })
    await chooseStop(chessModule, 'fork')
    expect(await loadTrainingState('chess')).toMatchObject({ current: 'fork', topics: { guard: { doneAt: 5 } } })
    await chooseStop(chessModule, 'guard')
    const state = (await loadTrainingState('chess'))!
    expect(state.current).toBe('guard')
    expect(state.topics.guard).toEqual({ sessions: [], since: expect.any(Number) })
    expect((await loadTraining(chessModule))!.map.current?.topic.id).toBe('guard')
  })

  it('keeps the test, and does not ask for it twice', async () => {
    await saveTest(chessModule, { guard: { right: 2, total: 2 }, take: { right: 0, total: 2 } }, ['t1'])
    const training = (await loadTraining(chessModule))!
    expect(training.next).toMatchObject({ kind: 'lesson', topic: { id: 'take' } })
    expect(training.state.seen).toEqual(['t1'])
  })
})

describe('the stock of exercises', () => {
  it('loses what was used and no change made at the same time', async () => {
    const exercise = (id: string) => ({ id }) as Exercise
    await saveExerciseStock('chess', [exercise('a'), exercise('b')])
    await Promise.all([
      changeStock('chess', (stock) => [...stock, exercise('c')]),
      saveSession(chessModule, guard, { at: 1, stage: 1, right: 1, total: 1 }, ['a']),
      changeStock('chess', (stock) => [...stock, exercise('d')]),
    ])
    expect((await loadExerciseStock('chess')).map((entry) => entry.id)).toEqual(['b', 'c', 'd'])
  })
})

describe('backups', () => {
  it('carry the road map and put two devices together, but not what is worked out on each device', async () => {
    await saveGame(played('a', 100, 2))
    await loadSignals(chessModule, kit)
    await saveExerciseStock('chess', [{ id: 'a' } as Exercise])
    await saveSession(chessModule, guard, { at: 500, stage: 1, right: 8, total: 8 }, ['x'])
    const file = JSON.stringify(await exportBackup())
    expect(file).toContain('training:chess')
    expect(file).not.toContain('signals:chess')
    expect(file).not.toContain('exercises:chess')

    await saveTrainingState('chess', { topics: { guard: { sessions: [{ at: 900, stage: 2, right: 8, total: 8 }], target: 0 } }, seen: ['y'] })
    await importBackup(readBackup(file))
    const state = (await loadTrainingState('chess'))!
    expect(state.topics.guard.sessions.map((session) => session.at)).toEqual([500, 900])
    expect(state.seen.sort()).toEqual(['x', 'y'])
  })
})

describe('going on from a won game', () => {
  const winning = { winBefore: 95, winAfter: 95, evalBefore: { kind: 'cp', value: 600 } } satisfies Partial<MoveAnalysis>
  const notes = (from: number, to: number, last: Partial<MoveAnalysis> = {}) =>
    Object.fromEntries(Array.from({ length: to - from + 1 }, (_, i) => [from + i, { ...winning, ...(from + i === to ? last : {}) }]))
  const movesOf = (map: Record<number, Partial<MoveAnalysis>>) => analysedGame(ITALIAN, map).analysis!.moves

  it('starts a few moves before the win slipped, but not before it was there', () => {
    expect(replayPly(movesOf(notes(10, 28)), 28)).toBe(16)
    expect(replayPly(movesOf(notes(22, 28)), 28)).toBe(22)
    expect(replayPly(movesOf({}), 28)).toBeNull()
  })

  it('never starts right in front of a mate', () => {
    const mate = { evalBefore: { kind: 'mate', value: 1 } } satisfies Partial<MoveAnalysis>
    expect(replayPly(movesOf(notes(28, 28, mate)), 28)).toBeNull()
    expect(replayPly(movesOf(notes(24, 28, mate)), 28)).toBe(24)
  })

  it('finds where the user was ahead for more than a moment', () => {
    expect(aheadPly(movesOf(notes(20, 26)))).toBe(20)
    expect(aheadPly(movesOf(notes(20, 20)))).toBeNull()
    // The opening is no place to go on from.
    expect(aheadPly(movesOf(notes(4, 12)))).toBeNull()
  })

  it("gives the game up to there: a lost chance first, or else a game in which the user was ahead", async () => {
    const convert = kit.topics.find((topic) => topic.id === 'convert')!
    await loadTraining(chessModule)
    expect(await replayStart(chessModule, convert, () => 0)).toBeNull()

    await saveGame(analysedGame(ITALIAN, notes(20, 29), { id: 'won', createdAt: 100, result: '1-0' }))
    await loadTraining(chessModule)
    const ahead = (await replayStart(chessModule, convert, () => 0))!
    expect(ahead).toMatchObject({ side: 'w', prep: { plies: 20 } })
    const state = chessModule.stateFromRecord(ahead.record)
    expect(chessModule.history(state).map((move) => move.code)).toEqual(ITALIAN.slice(0, 20))

    await saveGame(analysedGame(ITALIAN, notes(24, 28), { id: 'lost', createdAt: 200, result: '0-1' }))
    await loadTraining(chessModule)
    expect((await replayStart(chessModule, convert, () => 0))!.prep.plies).toBe(24)
  })
})

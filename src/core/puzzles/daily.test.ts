import { describe, expect, it } from 'vitest'
import { DAILY_SET_SIZE, dayKey, mixedOrder, todaysPuzzles } from './daily'

const day = (d: number, hour = 12) => new Date(2026, 11, d, hour).getTime()
const puzzle = (id: number, gameId: string, dueAt: number, lastReviewedAt?: number) => ({ id: String(id), gameId, dueAt, createdAt: 1, box: 1, lastReviewedAt })

describe('daily puzzles', () => {
  const bank = Array.from({ length: 30 }, (_, i) => puzzle(i, `g${i % 4}`, day(20)))

  it('keeps the order all day and changes it the next day', () => {
    expect(dayKey(day(6, 23))).toBe('2026-12-06')
    const morning = mixedOrder(bank, dayKey(day(6, 8))).map((p) => p.id)
    expect(mixedOrder(bank, dayKey(day(6, 22))).map((p) => p.id)).toEqual(morning)
    expect(mixedOrder(bank, dayKey(day(7))).map((p) => p.id)).not.toEqual(morning)
    expect([...morning].sort()).toEqual(bank.map((p) => p.id).sort())
  })

  it('never puts two puzzles of the same game side by side when it can avoid it', () => {
    const order = mixedOrder([...bank.slice(0, 6), puzzle(90, 'a', 0), puzzle(91, 'a', 0), puzzle(92, 'a', 0)], 'x')
    for (let i = 1; i < order.length; i++) expect(order[i].gameId).not.toBe(order[i - 1].gameId)
  })

  it('gives all due puzzles plus others up to ten, leaving out ones solved today', () => {
    const due = [puzzle(100, 'a', day(1)), puzzle(101, 'b', day(2))]
    const today = todaysPuzzles([...due, ...bank], day(6), 'chess')
    expect(today).toHaveLength(DAILY_SET_SIZE)
    expect(today.map((p) => p.id)).toEqual(expect.arrayContaining(['100', '101']))
    const solved = bank.map((p) => ({ ...p, lastReviewedAt: day(6, 9) }))
    expect(todaysPuzzles(solved, day(6), 'chess')).toEqual([])
    expect(todaysPuzzles(solved, day(7), 'chess')).toHaveLength(DAILY_SET_SIZE)
  })
})

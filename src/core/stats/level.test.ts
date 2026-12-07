import { describe, expect, it } from 'vitest'
import { botLevel, levelFromGames, nextLevelText, type LevelGame } from './level'

const games = (level: number, outcomes: string): LevelGame[] =>
  [...outcomes].map((c) => ({ level, outcome: c === 'W' ? 'win' : c === 'L' ? 'loss' : 'draw' }))
const names = ['', 'Çok kolay', 'Kolay', 'Kolay+', 'Orta', 'Orta+', 'Zor', 'Çok zor', 'Usta']
const nameOf = (level: number) => names[level]

describe('level from wins against the bots', () => {
  it('starts with no level', () => {
    const state = botLevel([], 8)
    expect(state).toMatchObject({ level: 0, previous: 0, lossStreak: 0 })
    expect(state.next).toEqual({ level: 1, wins: 0, played: 0, winsNeeded: 3 })
    expect(nextLevelText(state, nameOf)).toBe('Çok kolay botuyla henüz oynamadın; Çok kolay düzeyi için 3 galibiyet daha.')
  })

  it('goes up after beating a bot in 3 of the last 5 games against it', () => {
    expect(botLevel(games(2, 'WW'), 8).level).toBe(0)
    const up = botLevel(games(2, 'WLW'), 8)
    expect(up.level).toBe(0)
    const done = botLevel(games(2, 'WLWLW'), 8)
    expect(done).toMatchObject({ level: 2, previous: 0 })
    // Only the last five count.
    expect(botLevel(games(3, 'WWLLLLW'), 8).level).toBe(0)
  })

  it('can skip levels by beating a stronger bot', () => {
    expect(botLevel([...games(1, 'WWW'), ...games(4, 'WWW')], 8)).toMatchObject({ level: 4, previous: 1 })
  })

  it('a middling record at a level is not enough (the user barely beats Orta: stays below it)', () => {
    const state = botLevel([...games(3, 'WWW'), ...games(4, 'LWLLWL')], 8)
    expect(state.level).toBe(3)
    expect(state.next).toMatchObject({ level: 4, wins: 2, played: 5 })
    expect(nextLevelText(state, nameOf)).toBe('Orta botunu son 5 oyunda 2 kez yendin; Orta düzeyi için 2 galibiyet daha (yalnızca son 5 oyun sayılır).')
  })

  it('goes down after 3 losses in a row against bots at or below the level', () => {
    const base = games(3, 'WWW')
    expect(botLevel([...base, ...games(3, 'LL')], 8)).toMatchObject({ level: 3, lossStreak: 2 })
    expect(botLevel([...base, ...games(3, 'LL'), ...games(2, 'L')], 8)).toMatchObject({ level: 2, previous: 3, lossStreak: 0 })
    // Losing to stronger bots does not count, and a draw or a win ends the streak.
    expect(botLevel([...base, ...games(6, 'LLLL')], 8).level).toBe(3)
    expect(botLevel([...base, ...games(3, 'LLDL')], 8)).toMatchObject({ level: 3, lossStreak: 1 })
  })

  it('needs a win to go back up after a drop', () => {
    const history = [...games(3, 'WWW'), ...games(2, 'LLL')]
    expect(botLevel(history, 8).level).toBe(2)
    // Three of the last five against level 3 are wins, but the game just played was lost.
    expect(botLevel([...history, ...games(3, 'L')], 8).level).toBe(2)
    expect(botLevel([...history, ...games(3, 'W')], 8).level).toBe(3)
  })

  it('counts the wins still needed when an old win drops out of the last five', () => {
    const state = botLevel(games(1, 'WLLLW'), 8)
    expect(state.next).toMatchObject({ level: 1, wins: 2, winsNeeded: 2 })
  })

  it('reads saved games, newest first, and only games against the computer', () => {
    const records = [
      { source: 'play' as const, level: 2, result: '1-0', userSide: 'w' as const },
      { source: 'pgn' as const, level: undefined, result: '1-0', userSide: 'w' as const },
      { source: 'play' as const, level: 2, result: '0-1', userSide: 'b' as const },
      { source: 'play' as const, level: 2, result: '1-0', userSide: 'w' as const },
    ]
    expect(levelFromGames(records, 8)).toMatchObject({ level: 2, previous: 0 })
    expect(nextLevelText(botLevel(games(8, 'WWW'), 8), nameOf)).toBe('En üst düzeydesin.')
  })
})

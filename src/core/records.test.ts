import { describe, expect, it } from 'vitest'
import { duoResultText, matchTitle, modeSummary, playerName } from './records'

describe('two-player records', () => {
  const names = { w: 'Ali', b: 'Ayşe' }

  it('says who won by name', () => {
    expect(duoResultText('1-0', names)).toBe('Ali kazandı')
    expect(duoResultText('0-1', names)).toBe('Ayşe kazandı')
    expect(duoResultText('1/2-1/2', names)).toBe('Berabere')
    expect(duoResultText('*', names)).toBe('Sonuç yok')
  })

  it('titles a game by both names, and a game against the computer by the opponent', () => {
    expect(matchTitle({ names, userSide: 'w', twoPlayer: true })).toBe('Ali – Ayşe')
    expect(matchTitle({ names: { w: 'Bilgisayar', b: 'Sen' }, userSide: 'b' })).toBe('vs. Bilgisayar')
  })

  it("uses the side's own name when a player leaves the name empty", () => {
    const labels = { w: 'Beyaz', b: 'Siyah' }
    expect(playerName({ w: '  Ali ', b: '' }, 'w', labels)).toBe('Ali')
    expect(playerName({ w: 'Ali', b: '   ' }, 'b', labels)).toBe('Siyah')
    expect(playerName(undefined, 'b', labels)).toBe('Siyah')
  })

  it('tells in the summary that two people played', () => {
    expect(modeSummary({ twoPlayer: true, mode: 'learn' })).toBe('İki kişi aynı cihazda oynandı · Öğrenme modu.')
  })
})

import { describe, expect, it } from 'vitest'
import { duoResultText, opponentName, playerName } from './records'

describe('two-player records', () => {
  const names = { w: 'Ali', b: 'Ayşe' }

  it('says who won by name', () => {
    expect(duoResultText('1-0', names)).toBe('Ali kazandı')
    expect(duoResultText('0-1', names)).toBe('Ayşe kazandı')
    expect(duoResultText('1/2-1/2', names)).toBe('Berabere')
    expect(duoResultText('*', names)).toBe('Sonuç yok')
  })

  it('names the opponent, a computer one by its level', () => {
    expect(opponentName({ names: { w: 'magnus', b: 'Sen' }, userSide: 'b' })).toBe('magnus')
    expect(opponentName({ names: { w: 'Sen', b: 'Stockfish (Çok kolay)' }, userSide: 'w' })).toBe('Çok kolay bot')
    expect(opponentName({ names: { w: 'Bilgisayar (Orta+)', b: 'Sen' }, userSide: 'b' })).toBe('Orta+ bot')
  })

  it("uses the side's own name when a player leaves the name empty", () => {
    const labels = { w: 'Beyaz', b: 'Siyah' }
    expect(playerName({ w: '  Ali ', b: '' }, 'w', labels)).toBe('Ali')
    expect(playerName({ w: 'Ali', b: '   ' }, 'b', labels)).toBe('Siyah')
    expect(playerName(undefined, 'b', labels)).toBe('Siyah')
  })
})

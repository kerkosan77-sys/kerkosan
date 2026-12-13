import { describe, expect, it } from 'vitest'
import { Chess } from 'chess.js'
import { explainTry } from './explainTry'
import { preventionText } from './explainSolution'
import { chessModule } from '../../games/chess'

// After 1.e4 e5 2.Nf3 Nc6 3.Bc4 Nd4: the user (white) played 4.Nxe5? here; 4.Nxd4 was right.
const position = (() => {
  const chess = new Chess()
  for (const move of ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nd4']) chess.move(move)
  return chess.fen()
})()
const puzzle = { position, bestMove: 'f3d4', bestLabel: '♘xd4', userSide: 'w' as const }
const after = (move: string) => chessModule.playAt(position, move)!.position

describe('why a puzzle try was not accepted', () => {
  it('names the game move and a near miss without giving the answer away', () => {
    expect(explainTry(chessModule, puzzle, 'f3e5', '♘xe5', { original: true })).toBe(
      '♘xe5 oyunda oynadığın hamleydi; hata buydu. Başka bir hamle dene.',
    )
    expect(explainTry(chessModule, puzzle, 'd2d3', 'd3', { near: true })).toBe('d3 fena değil ama daha iyisi var. Biraz daha düşün.')
  })

  it("explains a try the way the analysis explains a mistake: here the opponent's reply wins a piece", () => {
    const text = explainTry(chessModule, puzzle, 'c4f7', '♗xf7+', {
      after: after('c4f7'),
      line: { score: { kind: 'cp', value: 250 }, pv: ['e8f7', 'f3d4', 'e5d4'] },
      win: 22,
      bestWin: 58,
      bestLine: { score: { kind: 'cp', value: -40 }, pv: ['e5d4'] },
    })
    expect(text.startsWith('♗xf7+ olmadı.')).toBe(true)
    expect(text).toContain('♔xf7')
    expect(text).not.toContain('Daha iyisi')
    expect(text).not.toContain('♘xd4')
  })

  it('says what the opponent replies when nothing else is known', () => {
    expect(explainTry(chessModule, puzzle, 'a2a3', 'a3', undefined)).toBe('a3 olmadı.')
  })
})

describe('what the right move stops', () => {
  it("names the opponent's reply to the game move and what it does", () => {
    expect(preventionText('♘xd4', '♕g5', 'Piyonu almakla tehdit ediyor.')).toBe(
      'Oyundaki hamlenden sonra rakip ♕g5 oynayabiliyordu: piyonu almakla tehdit ediyor. ♘xd4 buna izin vermiyor.',
    )
    expect(preventionText('♘xd4', '♕g5', null)).toBe('Oyundaki hamlenden sonra rakip ♕g5 oynayabiliyordu. ♘xd4 buna izin vermiyor.')
    expect(preventionText('♘xd4', '♗xh2+', 'Fili feda ediyor: piyonu alıyor ve şah çekiyor.')).toBe(
      'Oyundaki hamlenden sonra rakip ♗xh2+ oynayabiliyordu. Fili feda ediyor: piyonu alıyor ve şah çekiyor. ♘xd4 buna izin vermiyor.',
    )
  })
})

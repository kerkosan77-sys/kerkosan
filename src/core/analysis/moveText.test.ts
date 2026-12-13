import { describe, expect, it } from 'vitest'
import { classifyMove, type MoveClassInput } from '../classify'
import { factsSentence, generalErrorText, goodMoveText, opponentErrorText, percentTo, withBetterFacts } from './moveText'

const base: MoveClassInput = { drop: 0, isTopMove: true, winBest: 55, winAfter: 55, secondGap: 3 }

describe('classifyMove', () => {
  it('sorts moves into Chess.com-like classes', () => {
    expect(classifyMove(base)).toBe('best')
    expect(classifyMove({ ...base, isTopMove: false, drop: 0.3 })).toBe('best')
    expect(classifyMove({ ...base, isTopMove: false, drop: 1.5 })).toBe('excellent')
    expect(classifyMove({ ...base, isTopMove: false, drop: 3 })).toBe('good')
    expect(classifyMove({ ...base, isTopMove: false, drop: 7 })).toBe('inaccuracy')
    expect(classifyMove({ ...base, isTopMove: false, drop: 12 })).toBe('mistake')
    expect(classifyMove({ ...base, isTopMove: false, drop: 25 })).toBe('blunder')
  })

  it('finds only moves, sacrifices and forced moves', () => {
    expect(classifyMove({ ...base, secondGap: 20 })).toBe('great')
    // Taking a piece back is the natural move, not a great find; nor is holding a lost game.
    expect(classifyMove({ ...base, secondGap: 20, obvious: true })).toBe('best')
    expect(classifyMove({ ...base, secondGap: 20, winAfter: 10, winBest: 10 })).toBe('best')
    expect(classifyMove({ ...base, sacrifice: true })).toBe('brilliant')
    // A sacrifice in a game already won, or one that does not work, is not brilliant.
    expect(classifyMove({ ...base, sacrifice: true, winBest: 97, winAfter: 97 })).toBe('best')
    expect(classifyMove({ ...base, sacrifice: true, isTopMove: false, drop: 15 })).toBe('mistake')
    expect(classifyMove({ ...base, forced: true, secondGap: null })).toBe('forced')
  })

  it('calls known opening moves book moves, unless they lose too much', () => {
    expect(classifyMove({ ...base, book: true })).toBe('book')
    expect(classifyMove({ ...base, book: true, isTopMove: false, drop: 3 })).toBe('book')
    expect(classifyMove({ ...base, book: true, isTopMove: false, drop: 25 })).toBe('blunder')
  })
})

describe('move texts', () => {
  it('joins facts into one short sentence', () => {
    expect(factsSentence(['Atı alıyor', 'Şah çekiyor', 'Merkezi tutuyor'])).toBe('Atı alıyor ve şah çekiyor.')
    expect(factsSentence([])).toBeNull()
    expect(factsSentence(['Mat! Oyunu bitiriyor.'])).toBe('Mat! Oyunu bitiriyor.')
    expect(factsSentence(['2 taş alıyor', 'Atari yapıyor: karşıdaki taş alınabilir'])).toBe('2 taş alıyor. Atari yapıyor: karşıdaki taş alınabilir.')
  })

  it('names the better move only when it matters', () => {
    expect(goodMoveText('best', 'Atı alıyor.', null)).toBe('En iyi hamle. Atı alıyor.')
    expect(goodMoveText('excellent', null, '♘f3')).toBe('Çok iyi hamle. En iyisi ♘f3 idi.')
    expect(goodMoveText('good', 'Merkezi tutuyor.', 'e4')).toBe('İyi hamle. Merkezi tutuyor. Daha iyisi e4 idi.')
    expect(goodMoveText('forced', 'Şah çekiyor.', null)).toBe('Başka yasal hamle yoktu. Şah çekiyor.')
  })

  it("explains the opponent's error from the user's side", () => {
    expect(opponentErrorText('mistake', { label: '♘xe5', facts: 'Piyonu alıyor.', found: false }, null)).toBe(
      'Rakip hata yaptı. Şimdi en iyi cevap ♘xe5: piyonu alıyor.',
    )
    expect(opponentErrorText('inaccuracy', { label: 'd4', facts: null, found: true }, null)).toBe(
      'Rakibin küçük bir yanlışlığı. Şimdi en iyi cevap d4. Sen de bunu buldun!',
    )
    expect(opponentErrorText('mistake', { label: 'H4', facts: 'Atari yapıyor: karşıdaki taş alınabilir.', found: false }, null)).toBe(
      'Rakip hata yaptı. Şimdi en iyi cevap H4. Atari yapıyor: karşıdaki taş alınabilir.',
    )
    expect(opponentErrorText('blunder', null, '3. kuyu')).toBe('Rakip büyük bir hata yaptı. Daha iyisi 3. kuyu idi.')
  })
})

describe('errors without a clearer cause', () => {
  it('says what the move cost and how the game goes on', () => {
    expect(generalErrorText({ winBefore: 54.4, winAfter: 43.2, replyLabels: ['♕h4', '♘f5', '♕g5'] })).toBe(
      'Bu hamleyle oyun rakibin lehine döndü. Rakip şimdi ♕h4 oynayabilir. Beklenen devam: ♕h4 ♘f5 ♕g5.',
    )
    expect(generalErrorText({ winBefore: 72, winAfter: 48, replyLabels: ['d5'] })).toBe('Öndeydin; bu hamleyle üstünlüğün gitti. Rakip şimdi d5 oynayabilir.')
    expect(generalErrorText({ winBefore: 40, winAfter: 30 })).toBe('Zaten zor olan durumun bu hamleyle daha da zorlaştı.')
    expect(generalErrorText({ winBefore: 80, winAfter: 70 })).toBe('Bu hamle kazanma şansını düşürdü.')
  })

  it('says what the reply does', () => {
    expect(generalErrorText({ winBefore: 54, winAfter: 40, replyLabels: ['♘g5'], replyFacts: 'Piyonu almakla tehdit ediyor.' })).toBe(
      'Bu hamleyle oyun rakibin lehine döndü. Rakip şimdi ♘g5 oynayabilir: piyonu almakla tehdit ediyor.',
    )
    expect(generalErrorText({ winBefore: 54, winAfter: 40, replyLabels: ['♗xh7+'], replyFacts: 'Fili feda ediyor: piyonu alıyor ve şah çekiyor.' })).toBe(
      'Bu hamleyle oyun rakibin lehine döndü. Rakip şimdi ♗xh7+ oynayabilir. Fili feda ediyor: piyonu alıyor ve şah çekiyor.',
    )
  })

  it('adds what the better move does', () => {
    expect(withBetterFacts('Bu hamle kazanma şansını düşürdü. Daha iyisi şuydu: ♘f3.', '♘f3', 'Atı oyuna sokuyor.')).toBe(
      'Bu hamle kazanma şansını düşürdü. Daha iyisi ♘f3 idi: atı oyuna sokuyor.',
    )
    expect(withBetterFacts('Taşın kaldı. Daha iyisi D4 idi.', 'D4', 'Atari yapıyor')).toBe('Taşın kaldı. Daha iyisi D4 idi: atari yapıyor.')
    // Nothing to add, or facts that would make two sentences of it.
    expect(withBetterFacts('Daha iyisi şuydu: ♘f3.', '♘f3', null)).toBe('Daha iyisi şuydu: ♘f3.')
    expect(withBetterFacts('Daha iyisi şuydu: ♘f3.', '♘f3', 'Mat! Oyunu bitiriyor.')).toBe('Daha iyisi şuydu: ♘f3.')
  })

  it('knows when the same player moves again', () => {
    expect(generalErrorText({ winBefore: 60, winAfter: 58, replyLabels: ['4. kuyu', '2. kuyu'], replyByMover: true })).toBe(
      'Bu hamle kazanma şansını düşürdü. Bilgisayarın beklediği devam: 4. kuyu 2. kuyu (ilk hamle yine senin).',
    )
  })

  it('writes the ending of a percentage read aloud', () => {
    expect([0, 3, 6, 9, 10, 20, 30, 40, 43, 50, 60, 70, 80, 90, 100].map(percentTo)).toEqual([
      "%0'a", "%3'e", "%6'ya", "%9'a", "%10'a", "%20'ye", "%30'a", "%40'a", "%43'e", "%50'ye", "%60'a", "%70'e", "%80'e", "%90'a", "%100'e",
    ])
  })
})

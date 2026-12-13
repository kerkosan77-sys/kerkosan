import type { Classification } from '../classify'

/** Short sentences for moves that are not the user's errors (those get the game's own explanation). */

const lowerFirst = (text: string) => text.charAt(0).toLocaleLowerCase('tr-TR') + text.slice(1)
const join = (...parts: (string | null | undefined)[]) => parts.filter(Boolean).join(' ')

const VERDICT: Partial<Record<Classification, string>> = {
  brilliant: 'Parlak! Taş veriyor ama doğru devam bu.',
  great: 'Harika! Tek iyi hamle buydu.',
  best: 'En iyi hamle.',
  excellent: 'Çok iyi hamle.',
  good: 'İyi hamle.',
  book: 'Kitap hamlesi: bilinen bir açılış hamlesi.',
  forced: 'Başka yasal hamle yoktu.',
}

/**
 * "En iyi hamle. Atı alıyor." / "İyi hamle. Merkezi tutuyor. Daha iyisi ♘f3 idi."
 * `facts` says what the move does; `betterLabel` is the engine's choice when it was not played.
 */
export function goodMoveText(classification: Classification, facts: string | null, betterLabel: string | null): string {
  // A sacrifice the move's own words already name ("Fili feda ediyor: …") needs no second mention.
  const verdict = classification === 'brilliant' && facts && /feda/.test(facts) ? 'Parlak!' : (VERDICT[classification] ?? '')
  let better: string | null = null
  if (betterLabel && classification === 'excellent') better = `En iyisi ${betterLabel} idi.`
  if (betterLabel && classification === 'good') better = `Daha iyisi ${betterLabel} idi.`
  return join(verdict, facts, better)
}

/** "Kitap hamlesi: İtalyan Oyunu. Fili oyuna sokuyor." — with the opening's name when the move reaches the end of a known line. */
export function bookMoveText(openingName: string | null, facts: string | null): string {
  return join(openingName ? `Kitap hamlesi: ${openingName}.` : VERDICT.book, facts)
}

const OPPONENT_ERROR: Partial<Record<Classification, string>> = {
  inaccuracy: 'Rakibin küçük bir yanlışlığı.',
  mistake: 'Rakip hata yaptı.',
  blunder: 'Rakip büyük bir hata yaptı.',
}

export interface BestReply {
  label: string
  /** What the reply does ("Atı alıyor."), if anything notable. */
  facts: string | null
  /** The user did play it. */
  found: boolean
}

/**
 * "Rakip hata yaptı. Şimdi en iyi cevap ♘xe5: atı alıyor. Sen de bunu buldun!"
 * Without a reply of the user's (the opponent moves again), the better move is named instead.
 */
export function opponentErrorText(classification: Classification, reply: BestReply | null, betterLabel: string | null): string {
  const verdict = OPPONENT_ERROR[classification] ?? ''
  if (!reply) return join(verdict, betterLabel ? `Daha iyisi ${betterLabel} idi.` : null)
  // Facts that have their own colon read better as a sentence of their own.
  const what = !reply.facts ? '.' : /[:;]/.test(reply.facts) ? `. ${reply.facts}` : `: ${lowerFirst(reply.facts)}`
  return join(verdict, `Şimdi en iyi cevap ${reply.label}${what}`, reply.found ? 'Sen de bunu buldun!' : null)
}

/**
 * During a game: the opponent went wrong, but the coach does not give away the answer.
 * "Rakip hata yaptı. Senin için bir fırsat doğdu: bulabilir misin?"
 */
export function liveOpponentErrorText(classification: Classification, userReplies: boolean): string {
  const verdict = OPPONENT_ERROR[classification] ?? ''
  if (!userReplies) return verdict
  return join(verdict, classification === 'inaccuracy' ? 'Durumun biraz iyileşti.' : 'Senin için bir fırsat doğdu: bulabilir misin?')
}

/** "%43'e", "%40'a", "%6'ya": a percentage read aloud with the dative ending. */
export function percentTo(n: number): string {
  const ones = n % 10
  const tens = Math.floor(n / 10) % 10
  let ending: string
  if (n === 100) ending = 'e'
  else if (n === 0) ending = 'a'
  else if (ones === 0) ending = ['a', 'a', 'ye', 'a', 'a', 'ye', 'a', 'e', 'e', 'a'][tens]
  else ending = ['', 'e', 'ye', 'e', 'e', 'e', 'ya', 'ye', 'e', 'a'][ones]
  return `%${n}'${ending}`
}

/**
 * An error with no clearer cause (no piece lost, no mate, no double attack found): what it meant and
 * how the game goes on, move by move, instead of a vague "pozisyonun zayıfladı". The numbers are shown
 * next to the explanation, so the words say what they mean.
 * "Bu hamleyle oyun rakibin lehine döndü. Rakip şimdi ♕h4 oynayabilir; bilgisayarın beklediği devam: ♕h4 ♘f5 ♕g5."
 */
export function generalErrorText(input: {
  winBefore: number
  winAfter: number
  replyLabels?: string[]
  replyByMover?: boolean
  /** What the opponent's expected reply does ("Fili almakla tehdit ediyor."), if anything notable. */
  replyFacts?: string | null
}): string {
  let cost: string
  if (input.winBefore >= 60 && input.winAfter < 55) cost = 'Öndeydin; bu hamleyle üstünlüğün gitti.'
  else if (input.winBefore >= 45 && input.winAfter < 45) cost = 'Bu hamleyle oyun rakibin lehine döndü.'
  else if (input.winBefore < 45) cost = 'Zaten zor olan durumun bu hamleyle daha da zorlaştı.'
  else cost = 'Bu hamle kazanma şansını düşürdü.'
  const line = input.replyLabels ?? []
  if (line.length === 0) return cost
  if (input.replyByMover) return `${cost} Bilgisayarın beklediği devam: ${line.join(' ')} (ilk hamle yine senin).`
  const facts = input.replyFacts?.trim() || null
  // What the reply does, said with it; facts with their own colon read better as a sentence of their own.
  const reply = !facts
    ? `Rakip şimdi ${line[0]} oynayabilir.`
    : /[:;!]/.test(facts)
      ? `Rakip şimdi ${line[0]} oynayabilir. ${sentence(facts)}`
      : `Rakip şimdi ${line[0]} oynayabilir: ${lowerFirst(sentence(facts))}`
  const rest = line.length > 1 ? ` Beklenen devam: ${line.join(' ')}.` : ''
  return `${cost} ${reply}${rest}`
}

/**
 * Adds what the better move does to an explanation's "Daha iyisi …" sentence: "Daha iyisi şuydu: ♘f3."
 * becomes "Daha iyisi ♘f3 idi: atı almakla tehdit ediyor." Facts with a full stop inside are left out
 * (the sentence must stay one sentence, see core/puzzles/explainSolution).
 */
export function withBetterFacts(text: string, label: string | undefined, facts: string | null | undefined): string {
  const what = facts?.trim().replace(/\.$/, '')
  if (!label || !what || /[.!?]/.test(what)) return text
  const plain = lowerFirst(what)
  for (const pattern of [`Daha iyisi şuydu: ${label}.`, `Daha iyisi ${label} idi.`]) {
    if (text.includes(pattern)) return text.replace(pattern, `Daha iyisi ${label} idi: ${plain}.`)
  }
  return text
}

const upperFirst = (text: string) => text.charAt(0).toLocaleUpperCase('tr-TR') + text.slice(1)
const sentence = (text: string) => (/[.!?]$/.test(text) ? text : `${text}.`)

/**
 * ["Atı alıyor", "şah çekiyor"] -> "Atı alıyor ve şah çekiyor." (at most two facts). Facts with their own
 * punctuation ("Atari yapıyor: …") stay separate sentences.
 */
export function factsSentence(facts: string[]): string | null {
  const used = facts.filter(Boolean).slice(0, 2)
  if (used.length === 0) return null
  if (used.length === 2 && used.some((fact) => /[,;:!]/.test(fact))) return used.map((fact) => sentence(upperFirst(fact))).join(' ')
  return sentence(used.map((fact, i) => (i === 0 ? upperFirst(fact) : lowerFirst(fact))).join(' ve '))
}

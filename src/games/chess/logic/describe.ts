import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js'
import type { GamePhase, MoveFacts } from '../../../core/types'
import { factsSentence } from '../../../core/analysis/moveText'
import { findHangingPieces, staticExchange, withTurn } from './hanging'
import { forkTargets, playUci } from './motifs'
import { PIECE_VALUE, PIECE_WORDS, formatSan, joinTurkish } from './pieces'

const opposite = (color: Color): Color => (color === 'w' ? 'b' : 'w')
const CENTRE = new Set(['d4', 'e4', 'd5', 'e5'])

const upperFirst = (text: string) => text.charAt(0).toLocaleUpperCase('tr-TR') + text.slice(1)
const lowerFirst = (text: string) => text.charAt(0).toLocaleLowerCase('tr-TR') + text.slice(1)

/** "da" or "de" after a word, by its last vowel: "piyona da", "vezire de". */
function alsoAfter(word: string): string {
  const vowel = [...word.toLocaleLowerCase('tr-TR')].reverse().find((c) => 'aıoueiöü'.includes(c))
  return vowel && 'aıou'.includes(vowel) ? 'da' : 'de'
}

/** A mate in one the mover would have if it were their turn again after the move ("♕h7#"), or null. */
function mateThreat(fenAfter: string, mover: Color): string | null {
  let board: Chess
  try {
    board = new Chess(withTurn(fenAfter, mover))
  } catch {
    return null
  }
  const mate = board.moves().find((san) => san.endsWith('#'))
  return mate ? formatSan(mate) : null
}

/**
 * The most valuable piece of `enemy` the move puts in danger: one the mover could win next if the
 * other side did nothing about it (also by a discovered attack), which was safe before the move.
 */
function newThreat(fenBefore: string, fenAfter: string, enemy: Color): { type: PieceSymbol } | null {
  const before = new Set(findHangingPieces(fenBefore, enemy, 1).map((piece) => piece.square))
  return findHangingPieces(fenAfter, enemy, 1).find((piece) => !before.has(piece.square)) ?? null
}

/**
 * What a chess move does, in words true for either player: captures, checks, castling,
 * promotion, double attacks, what it threatens (a mate, winning a piece), saving a piece under
 * attack, development and the centre. A sacrifice is named first ("Fili feda ediyor: …").
 */
export function describeChessMove(fen: string, uci: string): MoveFacts | null {
  let before: Chess
  try {
    before = new Chess(fen)
  } catch {
    return null
  }
  const legal = before.moves()
  const forced = legal.length === 1
  const played = playUci(fen, uci)
  if (!played) return null
  const { move } = played
  const after = new Chess(played.fen)
  const mover = move.color

  if (after.isCheckmate()) return { text: 'Mat! Oyunu bitiriyor.', forced }

  const facts: string[] = []
  const captured = move.captured as PieceSymbol | undefined
  if (captured) facts.push(move.flags.includes('e') ? 'Geçerken alarak piyonu alıyor' : `${PIECE_WORDS[captured].acc} alıyor`)
  if (move.promotion) facts.push(`Piyon ${PIECE_WORDS[move.promotion as PieceSymbol].base} oluyor`)
  if (move.flags.includes('k') || move.flags.includes('q')) facts.push('Rok yapıyor, şah güvenliğe giriyor')

  const check = after.inCheck()
  const targets = forkTargets(played.fen, move.to).filter((t) => t.type !== 'k')
  if (check && targets.length > 0) {
    const target = PIECE_WORDS[targets[0].type].dat
    facts.push(`Şah çekiyor ve ${target} ${alsoAfter(target)} saldırıyor (çatal)`)
  } else if (check) {
    // A check that also opens a line to a piece (a discovered attack) wins it after the king moves.
    const threat = newThreat(fen, played.fen, opposite(mover))
    facts.push(threat && threat.type !== 'k' && PIECE_VALUE[threat.type] >= 3 ? `Şah çekiyor ve ${PIECE_WORDS[threat.type].acc} almakla tehdit ediyor` : 'Şah çekiyor')
  } else if (targets.length >= 2) {
    facts.push(`Aynı anda ${joinTurkish(targets.slice(0, 2).map((t) => PIECE_WORDS[t.type].dat))} saldırıyor (çatal)`)
  } else {
    // What the move threatens: a mate (one the mover did not already have), or winning a piece.
    const mate = legal.some((san) => san.endsWith('#')) ? null : mateThreat(played.fen, mover)
    const threat = mate ? null : newThreat(fen, played.fen, opposite(mover))
    if (mate) facts.push(`${mate} ile mat tehdit ediyor`)
    else if (threat) facts.push(`${PIECE_WORDS[threat.type].acc} almakla tehdit ediyor`)
    else if (targets.length === 1 && !captured) facts.push(`${PIECE_WORDS[targets[0].type].dat} saldırıyor`)
  }

  // A piece that could have been won before the move and no longer can.
  const hangingBefore = findHangingPieces(fen, mover, 1)
  if (hangingBefore.length > 0) {
    const stillHanging = new Set(findHangingPieces(played.fen, mover, 1).map((p) => p.square))
    const movedAway = hangingBefore.find((p) => p.square === move.from && !stillHanging.has(move.to))
    const covered = hangingBefore.find((p) => p.square !== move.from && !stillHanging.has(p.square))
    if (movedAway) facts.push(`Tehlikedeki ${PIECE_WORDS[movedAway.type].acc} kurtarıyor`)
    else if (covered) facts.push(`Tehlikedeki ${PIECE_WORDS[covered.type].acc} koruyor`)
  }

  const moveNumber = Number(fen.split(' ')[5] ?? 1)
  if (facts.length === 0 && moveNumber <= 12) {
    const homeRank = mover === 'w' ? '1' : '8'
    if ((move.piece === 'n' || move.piece === 'b') && move.from[1] === homeRank) {
      facts.push(`${PIECE_WORDS[move.piece].acc} oyuna sokuyor`)
    } else if (move.piece === 'p' && CENTRE.has(move.to)) {
      facts.push('Merkezi tutuyor')
    }
  }

  const offered = move.promotion ? null : offeredPiece(fen, played.fen, move.to, mover, captured)
  const sacrifice = Boolean(offered && offered.amount >= 2)
  // Natural moves: taking a piece worth at least as much as the taker (often taking back), the king
  // taking a piece, or getting out of check.
  const obvious =
    before.inCheck() || (!!captured && (move.piece === 'k' || PIECE_VALUE[captured] >= PIECE_VALUE[move.piece]))

  const rest = factsSentence(facts)
  if (sacrifice && !obvious && offered) {
    const given = `${upperFirst(PIECE_WORDS[offered.type].acc)} feda ediyor`
    return { text: rest ? `${given}: ${lowerFirst(rest)}` : `${given}.`, forced, sacrifice, obvious }
  }
  return { text: rest, forced, sacrifice, obvious }
}

/**
 * Material the move puts where the other side can win it (in pawns, after what the move took): the
 * moved piece itself, or another piece the move leaves to be taken (it stopped guarding it, opened a
 * line to it or let a pin through). A good move that does this is a sacrifice ("Parlak").
 */
export function offeredMaterial(fenBefore: string, fenAfter: string, to: Square, mover: Color, captured?: PieceSymbol): number {
  return offeredPiece(fenBefore, fenAfter, to, mover, captured).amount
}

/** The same, with the piece given: the moved piece, or the one left to be taken. */
export function offeredPiece(
  fenBefore: string,
  fenAfter: string,
  to: Square,
  mover: Color,
  captured?: PieceSymbol,
): { amount: number; type: PieceSymbol } {
  const enemy = opposite(mover)
  const taken = captured ? PIECE_VALUE[captured] : 0
  const offered = staticExchange(fenAfter, to, enemy) - taken
  const moved = (new Chess(fenAfter).get(to)?.type ?? 'p') as PieceSymbol
  if (offered >= 2) return { amount: offered, type: moved }
  const before = new Set(findHangingPieces(fenBefore, mover, 2).map((piece) => piece.square))
  const left = findHangingPieces(fenAfter, mover, 2).find((piece) => piece.square !== to && !before.has(piece.square))
  if (left && left.loss - taken > offered) return { amount: left.loss - taken, type: left.type }
  return { amount: offered, type: moved }
}

/** Opening while most pieces are still on and it is early; endgame once six pieces or fewer (pawns and kings aside) are left. */
export function chessPhase(fen: string): GamePhase {
  const [board, , , , , fullmove] = fen.split(' ')
  const pieces = (board.match(/[nbrqNBRQ]/g) ?? []).length
  if (pieces <= 6) return 'endgame'
  if (Number(fullmove ?? 1) <= 10 && pieces >= 12) return 'opening'
  return 'middlegame'
}

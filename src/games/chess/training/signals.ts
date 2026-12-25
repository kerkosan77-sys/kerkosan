import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js'
import type { MoveAnalysis } from '../../../core/analysis/types'
import { THRESHOLDS } from '../../../core/classify'
import { outcomeFor } from '../../../core/records'
import type { GameSignals, Spot, TopicSignal } from '../../../core/training/types'
import type { GameRecord } from '../../../db/types'
import { chessPhase } from '../logic/describe'
import { detectLeftHanging, staticExchange, withTurn } from '../logic/hanging'
import { forkTargets, playUci } from '../logic/motifs'
import { PIECE_VALUE } from '../logic/pieces'

/**
 * What one analysed chess game says about each training topic: how often the skill was needed, how
 * often it went wrong, what that cost and by which habit. Most of it is read from the stored
 * analysis; the board is looked at only where something happened, so a game takes a few hundredths
 * of a second.
 */

/** Bump when the measuring below changes: stored signals are then worked out again. */
export const CHESS_SIGNALS_VERSION = 1

/** The user's own moves in which the opening is judged. */
const OPENING_MOVES = 10
/** Winning chances from which a game counts as won, for "Öndeyken kazan". */
const WINNING = 85
/** The most mistakes kept per game (the costliest ones). */
const MAX_SPOTS = 10

const opposite = (color: Color): Color => (color === 'w' ? 'b' : 'w')

const PIECE_HABIT: Record<PieceSymbol, string> = { p: 'piyon', n: 'at', b: 'fil', r: 'kale', q: 'vezir', k: 'sah' }

const distance = (a: string, b: string) => Math.max(Math.abs(a.charCodeAt(0) - b.charCodeAt(0)), Math.abs(Number(a[1]) - Number(b[1])))

/** A piece hitting from far along a line, a knight's jump, a pawn's diagonal, or something close by. */
export function attackHabit(piece: PieceSymbol, from: string, to: string): string {
  if (piece === 'n') return 'at'
  if (piece === 'p') return 'piyon'
  return piece !== 'k' && distance(from, to) >= 3 ? 'uzak' : 'yakin'
}

/** Why a move left a piece to be taken: what the move did, and what takes the piece. */
export function guardHabits(before: string, move: string): string[] {
  const left = detectLeftHanging(before, { from: move.slice(0, 2), to: move.slice(2, 4), promotion: move[4] }, 1)
  const after = playUci(before, move)
  if (!left || !after) return []
  const habits = [left.isMovedPiece ? 'koydu' : left.wasHangingBefore ? 'gormedi' : left.removedDefender ? 'acti' : 'acildi']
  const board = new Chess(after.fen)
  const enemy = board.turn()
  const attacker = board
    .attackers(left.piece.square, enemy)
    .map((from) => ({ from, piece: board.get(from)!.type }))
    .sort((a, b) => PIECE_VALUE[a.piece] - PIECE_VALUE[b.piece])[0]
  if (attacker) {
    habits.push(attackHabit(attacker.piece, attacker.from, left.piece.square))
    if (left.piece.defended && PIECE_VALUE[attacker.piece] < PIECE_VALUE[left.piece.type]) habits.push('ucuz')
  }
  return habits
}

/** The moves that mate at once, for `by` to move. */
export function matesInOne(fen: string, by: Color): { from: string; to: string; piece: PieceSymbol; uci: string }[] {
  let board: Chess
  try {
    board = new Chess(withTurn(fen, by))
  } catch {
    return []
  }
  // Plain names first: the detailed list is much slower, and there is almost never a mate.
  const names = board.moves().filter((san) => san.endsWith('#'))
  if (names.length === 0) return []
  return names.map((san) => {
    const move = board.move(san)
    board.undo()
    return { from: move.from, to: move.to, piece: move.piece, uci: move.lan }
  })
}

/** Whether `side` is in check in `fen` (whoever is to move). */
function inCheck(fen: string, side: Color): boolean {
  try {
    return new Chess(withTurn(fen, side)).inCheck()
  } catch {
    return false
  }
}

function kingSquare(fen: string, side: Color): string | null {
  try {
    return new Chess(fen).findPiece({ type: 'k', color: side })[0] ?? null
  } catch {
    return null
  }
}

/** How a mate comes about: along the king's back rank, or by the piece that gives it. */
export function mateHabit(fen: string, mate: { to: string; piece: PieceSymbol }, mated: Color): string {
  const king = kingSquare(fen, mated)
  const home = mated === 'w' ? '1' : '8'
  if (king && king[1] === home && mate.to[1] === home && (mate.piece === 'r' || mate.piece === 'q') && distance(king, mate.to) >= 1) return 'arka'
  return PIECE_HABIT[mate.piece]
}

/** A move that attacks two or more real targets at once without giving the attacker away. */
export function isFork(fen: string, uci: string): boolean {
  const played = playUci(fen, uci)
  if (!played) return false
  if (forkTargets(played.fen, played.move.to).length < 2) return false
  return staticExchange(played.fen, played.move.to, opposite(played.move.color)) <= 0
}

const HOME_MINORS: Record<Color, string[]> = { w: ['b1', 'g1', 'c1', 'f1'], b: ['b8', 'g8', 'c8', 'f8'] }

/** Pieces brought out, castling and the usual opening habits in the user's first moves; null when the game ended before. */
function openingSignal(own: MoveAnalysis[], user: Color): { points: number; habits: string[] } | null {
  const first = own.slice(0, OPENING_MOVES)
  if (first.length < OPENING_MOVES) return null
  const home = new Set(HOME_MINORS[user])
  const out = new Set<string>()
  /** Where each minor piece is now -> how often it has moved. */
  const minors = new Map<string, number>(HOME_MINORS[user].map((square) => [square, 0]))
  let castled = false
  let queenMoves = 0
  let earlyQueen = false
  let pawnMoves = 0
  let sameTwice = false
  first.forEach((move, i) => {
    const from = move.code.slice(0, 2)
    const to = move.code.slice(2, 4)
    const piece = new Chess(move.before).get(from as Square)?.type
    if (move.label.startsWith('O-O')) castled = true
    if (piece === 'q') {
      queenMoves++
      if (i < 5) earlyQueen = true
    }
    if (piece === 'p') pawnMoves++
    if ((piece === 'n' || piece === 'b') && minors.has(from)) {
      if (home.has(from) && minors.get(from) === 0) out.add(from)
      const moved = minors.get(from)! + 1
      minors.delete(from)
      minors.set(to, moved)
      if (moved >= 3) sameTwice = true
    }
  })
  const habits: string[] = []
  // Castling a move or two later still counts as castling in time.
  if (!castled && !own.slice(0, OPENING_MOVES + 2).some((move) => move.label.startsWith('O-O'))) habits.push('rok')
  if (earlyQueen && queenMoves >= 2) habits.push('vezir')
  if (sameTwice) habits.push('ayni')
  if (pawnMoves >= 6) habits.push('piyon')
  return { points: out.size + (habits.includes('rok') ? 0 : 1), habits }
}

/** Positions of a game the bots may play on from: a few of its opening and middlegame, and its endgame. */
const START_PLIES = [6, 10, 14, 18, 24, 30]

function startsOf(moves: MoveAnalysis[]): string[] {
  const starts = START_PLIES.flatMap((ply) => moves[ply]?.before ?? [])
  const ending = moves.find((move) => chessPhase(move.before) === 'endgame')
  return ending ? [...starts, ending.before] : starts
}

export function chessSignals(record: GameRecord): Pick<GameSignals, 'moves' | 'topics' | 'spots' | 'starts'> {
  const user = record.userSide
  const enemy = opposite(user)
  const sign = user === 'w' ? 1 : -1
  const moves = record.analysis?.moves ?? []
  const own = moves.filter((move) => move.isUserMove && !move.prep && move.classification)

  const topics: Record<string, TopicSignal> = {}
  const spots: Spot[] = []
  const signal = (id: string): TopicSignal => (topics[id] ??= { chances: 0, missed: 0, cost: 0, habits: {} })

  const missed = (topic: string, move: MoveAnalysis, cost: number, habits: string[]) => {
    const entry = signal(topic)
    entry.missed++
    entry.cost += cost
    for (const habit of habits) entry.habits[habit] = (entry.habits[habit] ?? 0) + 1
    const reply = moves[move.ply + 1]?.bestMove
    spots.push({
      topic,
      ply: move.ply,
      side: user,
      habits,
      cost: Math.round(cost),
      position: move.before,
      move: move.code,
      ...(move.bestMove ? { best: move.bestMove } : {}),
      ...(reply ? { reply } : {}),
    })
  }

  // Skills every move needs.
  for (const id of ['guard', 'fork', 'tactic']) signal(id).chances = own.length
  // A move taken back after the coach's warning would have left a piece: without the coach it had happened.
  signal('guard').missed += record.coachStats?.takebacks ?? 0

  for (const move of own) {
    const drop = move.drop ?? 0
    const error = move.classification === 'mistake' || move.classification === 'blunder'
    const type = error ? move.errorType : undefined

    if (type === 'hung_piece') missed('guard', move, drop, guardHabits(move.before, move.code))

    // Free pieces on offer: taken, or left (taking back a piece just lost is no free piece).
    if (type === 'missed_capture' && move.bestMove) {
      signal('take').chances++
      const taker = playUci(move.before, move.bestMove)?.move
      missed('take', move, drop, taker ? [attackHabit(taker.piece, taker.from, taker.to)] : [])
    } else if (!error && move.label.includes('x')) {
      const to = move.code.slice(2, 4)
      const previous = moves[move.ply - 1]
      const takesBack = previous?.label.includes('x') && previous.code.slice(2, 4) === to
      if (!takesBack && staticExchange(move.before, to as Square, user) >= 2) signal('take').chances++
    }

    // Mates in one or two that were there.
    const before = move.evalBefore
    const after = move.evalAfter
    const mateIn = before?.kind === 'mate' ? sign * before.value : 0
    if (mateIn === 1 || mateIn === 2) {
      signal('mate').chances++
      const found = after && sign * after.value > 0 && (after.kind === 'over' || (mateIn === 2 && after.kind === 'mate'))
      if (!found) {
        const mate = mateIn === 1 ? matesInOne(move.before, user)[0] : undefined
        // Missing a mate in a game that stays won costs little by the numbers, but it is the skill itself.
        missed('mate', move, Math.max(drop, 10), mate ? [mateHabit(move.before, mate, enemy)] : [])
      }
    } else if (type === 'missed_mate') {
      signal('mate').chances++
      missed('mate', move, drop, [])
    }

    // The opponent's mates: let in, or seen in time.
    if (type === 'allowed_mate') {
      signal('mateguard').chances++
      const mate = matesInOne(move.after, enemy)[0]
      missed('mateguard', move, drop, mate ? [mateHabit(move.after, mate, user)] : [])
    } else if (!inCheck(move.before, user) && matesInOne(move.before, enemy).length > 0) {
      signal('mateguard').chances++
    }

    if (type === 'allowed_fork') {
      const reply = moves[move.ply + 1]?.bestMove
      const piece = reply ? playUci(move.after, reply)?.move.piece : undefined
      missed('fork', move, drop, ['yedi', ...(piece ? [PIECE_HABIT[piece]] : [])])
    } else if (type === 'missed_tactic' && move.bestMove && isFork(move.before, move.bestMove)) {
      const piece = playUci(move.before, move.bestMove)?.move.piece
      missed('fork', move, drop, ['kacti', ...(piece ? [PIECE_HABIT[piece]] : [])])
    } else if (type === 'missed_tactic') {
      missed('tactic', move, drop, ['kacti'])
    } else if (type === 'allowed_tactic') {
      missed('tactic', move, drop, ['yedi'])
    }

    // Pieces left, free pieces and mates belong to their own topics, also in the endgame.
    if (chessPhase(move.before) === 'endgame') {
      signal('endgame').chances++
      if (type === 'other' || type === 'allowed_tactic' || type === 'missed_tactic') missed('endgame', move, drop, [])
    }
  }

  // The opening: how much came out in the first moves (games started from a later part have none).
  const opening = record.prepPlies ? null : openingSignal(own, user)
  if (opening) {
    const entry = signal('opening')
    entry.chances = 5
    entry.missed = Math.max(0, 5 - opening.points)
    entry.cost = entry.missed * 3
    for (const habit of opening.habits) entry.habits[habit] = 1
    for (const move of own.slice(0, OPENING_MOVES)) {
      const error = move.classification === 'mistake' || move.classification === 'blunder'
      // Pieces left and mates belong to their own topics.
      if (!error || (move.errorType !== 'other' && move.errorType !== 'allowed_tactic')) continue
      entry.cost += move.drop ?? 0
      spots.push({
        topic: 'opening',
        ply: move.ply,
        side: user,
        habits: [],
        cost: Math.round(move.drop ?? 0),
        position: move.before,
        move: move.code,
        ...(move.bestMove ? { best: move.bestMove } : {}),
      })
    }
  }

  // Games that were won at some point: were they won in the end?
  const outcome = outcomeFor(record.result, user)
  if (outcome !== 'unknown') {
    const winning = (move: MoveAnalysis) => (move.winBefore ?? 0) >= WINNING
    // Won for more than a moment: still so on the user's next move.
    const won = own.findIndex((move, i) => move.ply >= 16 && winning(move) && (own[i + 1]?.winBefore ?? move.winAfter ?? 0) >= WINNING - 15)
    if (won >= 0) {
      signal('convert').chances++
      if (outcome !== 'win') {
        // The last move with the win still there let it slip; a good one (the user resigned, say) gives no exercise.
        const slip = own.slice(won).filter(winning).at(-1)!
        const wrong = (slip.drop ?? 0) >= THRESHOLDS.inaccuracy
        missed('convert', wrong ? slip : { ...slip, bestMove: undefined }, outcome === 'loss' ? 60 : 35, [])
      }
    }
  }

  spots.sort((a, b) => b.cost - a.cost)
  return { moves: own.length, topics, spots: spots.slice(0, MAX_SPOTS), starts: startsOf(moves) }
}

import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js'
import { ALTERNATIVE_MARGIN } from '../../../core/analysis/evaluateMove'
import { THRESHOLDS } from '../../../core/classify'
import { scoreToCp } from '../../../core/humanize'
import type { Candidate, Exercise } from '../../../core/training/types'
import type { EngineLine, GameEngine } from '../../../core/types'
import { chessPhase } from '../logic/describe'
import { detectLeftHanging, findHangingPieces, staticExchange, withTurn, type HangingPiece } from '../logic/hanging'
import { forkTargets, lineMaterial, playUci } from '../logic/motifs'
import { PIECE_VALUE } from '../logic/pieces'
import { winPercent } from '../logic/winPercent'
import { attackHabit, isFork, mateHabit, matesInOne } from './signals'

/**
 * Exercises found in the games two computers play against each other. `scanPosition` looks at every
 * position they reach, without the engine, for something worth asking (a piece in danger, a free
 * piece, a mate, a fork…); `verifyExercise` then has the engine check that the question is clear
 * and fair: there is a right answer, it matters, and every move about as good counts as right too.
 */

/** The learner's questions. "-see": touch a square; "-do": play a move. */
export const ASKS = [
  'guard-see',
  'guard-do',
  'take-see',
  'take-do',
  'mate1',
  'mate2',
  'mateguard-see',
  'mateguard-do',
  'fork-see',
  'fork-do',
  'tactic-do',
  'opening-do',
  'convert-do',
  'endgame-do',
] as const
export type Ask = (typeof ASKS)[number]

const TOPIC_OF: Record<Ask, string> = {
  'guard-see': 'guard',
  'guard-do': 'guard',
  'take-see': 'take',
  'take-do': 'take',
  mate1: 'mate',
  mate2: 'mate',
  'mateguard-see': 'mateguard',
  'mateguard-do': 'mateguard',
  'fork-see': 'fork',
  'fork-do': 'fork',
  'tactic-do': 'tactic',
  'opening-do': 'opening',
  'convert-do': 'convert',
  'endgame-do': 'endgame',
}

/** A piece (or more) in pawns: what an exercise has to be about. */
const PIECE = 2
/** The right answer must be better than the others by this much: in winning chances, or in pawns when the game is as good as decided. */
const CLEAR = { win: THRESHOLDS.mistake, cp: 200 }
/** Beyond this lead (in centipawns) a game is decided: nothing hangs on one good move any more. */
const DECIDED = 900
/** How deep the engine checks an exercise, and the longest it takes over one (phones). */
const CHECK = { depth: 12, maxMs: 900 }
/** A short look first at the rare kinds, most of which turn out unclear: it saves the long one. */
const GLANCE = { depth: 8, gap: 80 }

const opposite = (color: Color): Color => (color === 'w' ? 'b' : 'w')
const clampLevel = (level: number) => Math.max(1, Math.min(3, level))
const distance = (a: string, b: string) => Math.max(Math.abs(a.charCodeAt(0) - b.charCodeAt(0)), Math.abs(Number(a[1]) - Number(b[1])))

/** A short id from a text (the same text always gives the same id). */
export function shortHash(text: string): string {
  let a = 0xdeadbeef
  let b = 0x41c6ce57
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i)
    a = Math.imul(a ^ code, 2654435761)
    b = Math.imul(b ^ code, 1597334677)
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909)
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909)
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36)
}

/** The position without its move counters: the same board is the same exercise. */
const boardKey = (fen: string) => fen.split(' ').slice(0, 4).join(' ')

export const exerciseId = (ask: string, fen: string) => `${ask}:${shortHash(boardKey(fen))}`

/** An exercise about a position, for the side to move. */
export function exerciseFrom(ask: Ask, fen: string, rest: Partial<Exercise>): Exercise {
  const side = fen.split(' ')[1] as Color
  return {
    id: exerciseId(ask, fen),
    topic: TOPIC_OF[ask],
    ask,
    kind: ask.endsWith('-see') ? 'tap' : 'move',
    position: fen,
    side,
    level: 1,
    ...rest,
  }
}

const candidate = (ask: Ask, fen: string, rest: Partial<Exercise>): Candidate => ({ topic: TOPIC_OF[ask], ask, exercise: exerciseFrom(ask, fen, rest) })

interface Attacker {
  square: Square
  piece: PieceSymbol
}

const attackersOn = (board: Chess, square: Square, by: Color): Attacker[] =>
  board
    .attackers(square, by)
    .map((from) => ({ square: from, piece: board.get(from)!.type }))
    .sort((a, b) => PIECE_VALUE[a.piece] - PIECE_VALUE[b.piece])

/** Pieces of `color` that are attacked but safe: they make "which one is in danger?" worth thinking about. */
function decoys(board: Chess, color: Color, hanging: HangingPiece[]): number {
  const enemy = opposite(color)
  const inDanger = new Set(hanging.map((piece) => piece.square))
  let count = 0
  for (const cell of board.board().flat()) {
    if (cell && cell.color === color && cell.type !== 'k' && cell.type !== 'p' && !inDanger.has(cell.square) && board.isAttacked(cell.square, enemy)) count++
  }
  return count
}

const pieceCount = (fen: string) => (fen.split(' ')[0].match(/[a-z]/gi) ?? []).length

function hangingLevel(board: Chess, color: Color, piece: HangingPiece, attacker: Attacker | undefined, hanging: HangingPiece[], men: number): number {
  const others = decoys(board, color, hanging)
  const hard = piece.defended || (attacker !== undefined && attacker.piece !== 'n' && distance(attacker.square, piece.square) >= 4)
  return clampLevel(1 + Number(others >= 1) + Number(hard) - Number(men <= 14))
}

function hangingHabits(piece: HangingPiece, attacker: Attacker | undefined): string[] {
  if (!attacker) return []
  const habits = [attackHabit(attacker.piece, attacker.square, piece.square)]
  if (piece.defended && PIECE_VALUE[attacker.piece] < PIECE_VALUE[piece.type]) habits.push('ucuz')
  return habits
}

const KNIGHT_STEPS = [
  [1, 2],
  [2, 1],
  [2, -1],
  [1, -2],
  [-1, -2],
  [-2, -1],
  [-2, 1],
  [-1, 2],
] as const

const squareAt = (file: number, rank: number): Square | null =>
  file >= 0 && file < 8 && rank >= 1 && rank <= 8 ? (`${String.fromCharCode(97 + file)}${rank}` as Square) : null

/**
 * Knight jumps and pawn steps of `by` that would hit two big pieces at once, by geometry alone (the
 * exact check, isFork, is far slower and is done only for these).
 */
export function possibleForks(board: Chess, by: Color): string[] {
  const found: string[] = []
  const worth = (square: Square | null, least: number) => {
    const cell = square && board.get(square)
    return cell && cell.color !== by && (cell.type === 'k' || PIECE_VALUE[cell.type] >= least) ? 1 : 0
  }
  for (const cell of board.board().flat()) {
    if (!cell || cell.color !== by || (cell.type !== 'n' && cell.type !== 'p')) continue
    const file = cell.square.charCodeAt(0) - 97
    const rank = Number(cell.square[1])
    if (cell.type === 'n') {
      for (const [df, dr] of KNIGHT_STEPS) {
        const to = squareAt(file + df, rank + dr)
        if (!to || board.get(to)?.color === by) continue
        const hits = KNIGHT_STEPS.reduce((sum, [f, r]) => sum + worth(squareAt(file + df + f, rank + dr + r), 5), 0)
        if (hits >= 2) found.push(`${cell.square}${to}`)
      }
    } else {
      const step = by === 'w' ? 1 : -1
      const to = squareAt(file, rank + step)
      if (!to || to[1] === '8' || to[1] === '1' || board.get(to)) continue
      const hits = worth(squareAt(file - 1, rank + 2 * step), 3) + worth(squareAt(file + 1, rank + 2 * step), 3)
      if (hits >= 2) found.push(`${cell.square}${to}`)
    }
  }
  return found
}

const isLegal = (board: Chess, uci: string) =>
  board.moves({ square: uci.slice(0, 2) as Square, verbose: true }).some((move) => move.lan === uci)

/** A knight, bishop or castling move that brings a piece out. */
export function isDeveloping(fen: string, uci: string): boolean {
  const board = new Chess(fen)
  const from = uci.slice(0, 2)
  const piece = board.get(from as Square)
  if (!piece) return false
  const home = piece.color === 'w' ? '1' : '8'
  if (piece.type === 'k') return Math.abs(from.charCodeAt(0) - uci.charCodeAt(2)) === 2
  if (from[1] !== home || uci[3] === home) return false
  if (piece.type === 'n') return from[0] === 'b' || from[0] === 'g'
  return piece.type === 'b' && (from[0] === 'c' || from[0] === 'f')
}

/**
 * What could be asked in a position, for the side to move. `lines` is what the search behind the
 * computer's move saw (a few plies deep); it points to forks and tactics without searching again.
 */
export function scanPosition(fen: string, lastMove: string | null, lines: EngineLine[], topics: Set<string>): Candidate[] {
  const board = new Chess(fen)
  if (board.isGameOver()) return []
  const me = board.turn()
  const enemy = opposite(me)
  const check = board.inCheck()
  const men = pieceCount(fen)
  const found: Candidate[] = []

  const mates = matesInOne(fen, me)
  if (mates.length > 0) {
    if (topics.has('mate')) {
      const checks = board.moves().filter((san) => san.endsWith('+')).length
      const piece = mates[0].piece
      const level = clampLevel(1 + Number(checks >= 3) + Number(piece === 'n' || piece === 'b' || piece === 'p') - Number(men <= 10))
      found.push(
        candidate('mate1', fen, {
          level,
          habits: [mateHabit(fen, mates[0], enemy)],
          best: mates[0].uci,
          good: mates.map((mate) => mate.uci),
        }),
      )
    }
    // With a mate on the board every other question would be beside the point.
    return found
  }
  const top = lines[0]
  if (topics.has('mate') && top?.score.kind === 'mate' && (top.score.value === 2 || top.score.value === 3)) {
    found.push(candidate('mate2', fen, { level: 3 }))
    return found
  }
  if (check) return found

  const mine = findHangingPieces(fen, me, 1)
  const theirs = findHangingPieces(fen, enemy, 1)
  const freePieces = theirs.filter((piece) => piece.loss >= PIECE)

  if (topics.has('guard') && mine.length === 1 && mine[0].loss >= PIECE) {
    const piece = mine[0]
    const attackers = attackersOn(board, piece.square, enemy)
    const level = hangingLevel(board, me, piece, attackers[0], mine, men)
    const habits = hangingHabits(piece, attackers[0])
    const arrows = attackers.map((from) => `${from.square}${piece.square}`)
    found.push(candidate('guard-see', fen, { level, habits, squares: [piece.square], arrows }))
    if (freePieces.length === 0) found.push(candidate('guard-do', fen, { level, habits }))
  }

  if (topics.has('take') && freePieces.length === 1 && theirs.length === 1) {
    const piece = freePieces[0]
    // Taking back a piece just lost is no question.
    const takesBack = lastMove?.slice(2, 4) === piece.square && lastMoveCaptured(fen)
    if (!takesBack) {
      const attackers = attackersOn(board, piece.square, me)
      const level = hangingLevel(board, enemy, piece, attackers[0], theirs, men)
      const habits = hangingHabits(piece, attackers[0])
      const arrows = attackers.map((from) => `${from.square}${piece.square}`)
      found.push(candidate('take-see', fen, { level, habits, squares: [piece.square], arrows }))
      found.push(candidate('take-do', fen, { level, habits }))
    }
  }

  const threats = topics.has('mateguard') || topics.has('convert') ? matesInOne(fen, enemy) : []
  // Well ahead, and the opponent has something nasty in mind: that is how won games slip away.
  if (topics.has('convert') && freePieces.length === 0 && materialLead(board, me) >= 4 && (threats.length > 0 || (mine.length === 1 && mine[0].loss >= PIECE))) {
    found.push(candidate('convert-do', fen, { level: clampLevel(1 + Number(men >= 18) + Number(threats.length > 0)) }))
  }
  if (topics.has('mateguard')) {
    const from = new Set(threats.map((mate) => mate.from))
    if (threats.length > 0 && from.size === 1) {
      const mate = threats[0]
      const level = clampLevel(1 + Number(distance(mate.from, mate.to) >= 4) + Number(men >= 24))
      const habits = [mateHabit(fen, mate, me)]
      found.push(candidate('mateguard-see', fen, { level, habits, squares: [mate.from], arrows: [...new Set(threats.map((t) => `${t.from}${t.to}`))] }))
      found.push(candidate('mateguard-do', fen, { level, habits }))
    }
  }

  if (topics.has('fork') && mine.length === 0) {
    const flipped = new Chess(withTurn(fen, enemy))
    const forks = possibleForks(flipped, enemy).filter((move) => isLegal(flipped, move) && isFork(flipped.fen(), move))
    if (forks.length === 1) {
      const move = forks[0]
      const piece = flipped.get(move.slice(0, 2) as Square)!.type
      found.push(
        candidate('fork-see', fen, {
          level: clampLevel(1 + Number(piece === 'p') + Number(men >= 26)),
          habits: ['yedi', piece === 'n' ? 'at' : 'piyon'],
          squares: [move.slice(0, 2)],
          arrows: [move, ...forkArrows(flipped.fen(), move)],
        }),
      )
    }
  }

  const gap = lines.length > 1 ? cpOf(lines[0]) - cpOf(lines[1]) : 0
  if (top?.pv[0] && freePieces.length === 0 && Math.abs(cpOf(top)) <= DECIDED) {
    const move = top.pv[0]
    const forks = topics.has('fork') && !staticCapture(fen, move, me) && isFork(fen, move)
    if (forks) {
      found.push(forkCandidate(fen, move))
    } else if (topics.has('tactic') && gap >= 120 && chessPhase(fen) !== 'endgame' && lineMaterial(fen, top.pv, me) >= 1) {
      found.push(candidate('tactic-do', fen, { level: 2, habits: ['kacti'] }))
    } else if (topics.has('endgame') && gap >= 80 && chessPhase(fen) === 'endgame') {
      found.push(candidate('endgame-do', fen, { level: 2 }))
    }
  }

  const number = Number(fen.split(' ')[5] ?? 1)
  if (topics.has('opening') && number >= 3 && number <= 9 && mine.length === 0 && theirs.length === 0) {
    const developing = board.moves({ verbose: true }).filter((move) => isDeveloping(fen, move.lan))
    // Worth asking when some of the pieces would come out on a bad square.
    const careless = developing.filter((move) => detectLeftHanging(fen, move.lan, PIECE) !== null)
    if (developing.length >= 3 && careless.length >= 1) found.push(candidate('opening-do', fen, { level: clampLevel(careless.length) }))
  }
  return found
}

/** How far `side` is ahead in material, in pawns. */
function materialLead(board: Chess, side: Color): number {
  let lead = 0
  for (const cell of board.board().flat()) {
    if (cell && cell.type !== 'k') lead += (cell.color === side ? 1 : -1) * PIECE_VALUE[cell.type]
  }
  return lead
}

const HABIT_OF: Record<PieceSymbol, string> = { p: 'piyon', n: 'at', b: 'fil', r: 'kale', q: 'vezir', k: 'sah' }

/** The move takes something it wins outright (that is "Bedava taşı al", not a fork or a tactic). */
function staticCapture(fen: string, uci: string, me: Color): boolean {
  return staticExchange(fen, uci.slice(2, 4) as Square, me) >= PIECE
}

/** Whether the last move took a piece: the counter of quiet moves is zero (or a pawn moved, and a pawn is no free piece). */
const lastMoveCaptured = (fen: string) => fen.split(' ')[4] === '0'

/** The search for mistakes a player could make: every move, not deeply. */
const WIDE = { depth: 7, multiPV: 24, maxMs: 700 }
/** A mistake worth punishing: it costs this much (in centipawns) without giving the game away at once. */
const MISTAKE = { least: 150, most: 900 }
/** Questions taken from one position at most, so they come from many different ones. */
const PER_POSITION = 2

/** Squares around the king of `side` that `by` attacks: a quick sign that a mate may be near. */
function kingZoneHits(board: Chess, side: Color, by: Color): number {
  const king = board.findPiece({ type: 'k', color: side })[0]
  if (!king) return 0
  const file = king.charCodeAt(0) - 97
  const rank = Number(king[1])
  let hits = 0
  for (let df = -1; df <= 1; df++) {
    for (let dr = -1; dr <= 1; dr++) {
      const square = df === 0 && dr === 0 ? null : squareAt(file + df, rank + dr)
      if (square && board.isAttacked(square, by)) hits++
    }
  }
  return hits
}

/**
 * Forks, tactics and mate threats are rare in the bots' own games. So one of the bots also makes the
 * mistakes a player makes: of all its moves, those that let the other side fork, win something by a
 * tactic or mate become questions for the other side, and so do its moves that create a threat the
 * other side has to see.
 */
export async function provokeMistakes(fen: string, engine: GameEngine, topics: Set<string>, random: () => number): Promise<Candidate[]> {
  const board = new Chess(fen)
  if (board.isGameOver()) return []
  const mover = board.turn()
  const learner = opposite(mover)
  const found: Candidate[] = []

  if (topics.has('fork') || topics.has('tactic') || topics.has('mate')) {
    const lines = await engine.analyze(fen, WIDE)
    const top = lines[0]
    for (const line of lines.slice(1)) {
      const [move, reply] = line.pv
      if (!top || !move || !reply) continue
      if (line.score.kind === 'mate') {
        if (!topics.has('mate') || (line.score.value !== -1 && line.score.value !== -2)) continue
        const after = playUci(fen, move)?.fen
        if (after) {
          const mating: EngineLine = { score: { kind: 'mate', value: -line.score.value }, pv: line.pv.slice(1) }
          found.push(...withLast(scanPosition(after, move, [mating], new Set(['mate'])), move))
        }
        continue
      }
      const lost = cpOf(top) - cpOf(line)
      // `line` is the mover's: what is bad for them is good for the learner.
      if (lost < MISTAKE.least || lost > MISTAKE.most || cpOf(line) > 100 || cpOf(line) < -DECIDED) continue
      const after = playUci(fen, move)?.fen
      // A piece simply left to be taken belongs to other questions.
      if (!after || new Chess(after).inCheck() || detectLeftHanging(fen, move, PIECE) || staticCapture(after, reply, learner)) continue
      if (lineMaterial(after, line.pv.slice(1), learner) < PIECE) continue
      if (isFork(after, reply)) {
        if (topics.has('fork')) found.push(...withLast([forkCandidate(after, reply)], move))
      } else if (topics.has('tactic') && chessPhase(after) !== 'endgame') {
        found.push(...withLast([candidate('tactic-do', after, { level: 2, habits: ['kacti'] })], move))
      }
    }
  }

  if (topics.has('fork') || topics.has('mateguard')) {
    for (const move of board.moves({ verbose: true })) {
      if (move.captured || move.san.includes('+')) continue
      const next = new Chess(move.after)
      const threat = (topics.has('fork') && possibleForks(next, mover).length === 1) || (topics.has('mateguard') && kingZoneHits(next, learner, mover) >= 3)
      if (!threat || detectLeftHanging(fen, move.lan, PIECE)) continue
      const only = new Set(['fork', 'mateguard'].filter((topic) => topics.has(topic)))
      found.push(...withLast(scanPosition(move.after, move.lan, [], only), move.lan))
      // Looking through every move costs time on phones: a few finds are enough.
      if (found.length >= PER_POSITION * 3) break
    }
  }

  const picked: Candidate[] = []
  while (picked.length < PER_POSITION && found.length > 0) picked.push(...found.splice(Math.floor(random() * found.length), 1))
  return picked
}

const withLast = (candidates: Candidate[], lastMove: string): Candidate[] =>
  candidates.map((entry) => ({ ...entry, exercise: { ...entry.exercise, lastMove } }))

/** "İki taşa birden saldır": the fork `move` in `fen`, to be checked. */
function forkCandidate(fen: string, move: string): Candidate {
  const targets = forkTargets(playUci(fen, move)!.fen, move.slice(2, 4) as Square)
  const piece = new Chess(fen).get(move.slice(0, 2) as Square)!.type
  const level = clampLevel(1 + Number(!targets.some((entry) => entry.type === 'k')) + Number(piece !== 'n'))
  return candidate('fork-do', fen, { level, habits: ['kacti', HABIT_OF[piece]] })
}

/** From the forking square to each piece it hits. */
export function forkArrows(fen: string, move: string): string[] {
  const played = playUci(fen, move)
  if (!played) return []
  return forkTargets(played.fen, played.move.to).map((target) => `${played.move.to}${target.square}`)
}

const winOf = (line: EngineLine) => winPercent(line.score)
const cpOf = (line: EngineLine) => scoreToCp(line.score)
/** The best line beats another by enough for it to be the right answer. */
const clearlyBetter = (best: EngineLine, other: EngineLine | undefined) =>
  !other || winOf(best) - winOf(other) >= CLEAR.win || cpOf(best) - cpOf(other) >= CLEAR.cp
const target = (move: string) => move.slice(2, 4)

/** The engine's moves within `margin` points of the best one, as the answers known to be right. */
function answers(lines: EngineLine[], margin: number, keep: (move: string) => boolean = () => true): string[] {
  const best = Math.max(...lines.map(winOf))
  return lines.filter((line) => line.pv[0] && best - winOf(line) <= margin && keep(line.pv[0])).map((line) => line.pv[0])
}

/** Checks a candidate with the engine and fills in its answers; null when the question would not be clear or fair. */
export async function verifyExercise(found: Candidate, engine: GameEngine): Promise<Exercise | null> {
  const { exercise } = found
  const fen = exercise.position
  const me = exercise.side as Color
  const enemy = opposite(me)
  const search = (position: string, multiPV: number, depth = CHECK.depth) => engine.analyze(position, { depth, multiPV, maxMs: CHECK.maxMs })
  /** One good move stands out, and the learner is not simply getting mated. */
  const promising = async () => {
    const [best, second] = await search(fen, 2, GLANCE.depth)
    return best !== undefined && best.score.kind !== 'mate' && (!second || cpOf(best) - cpOf(second) >= GLANCE.gap)
  }

  switch (exercise.ask as Ask) {
    case 'mate1':
      return exercise

    case 'mate2': {
      const lines = await search(fen, 4)
      const mating = lines.filter((line) => line.score.kind === 'mate' && line.score.value === 2)
      if (lines[0]?.score.kind !== 'mate' || lines[0].score.value !== 2 || mating.length > 2) return null
      return { ...exercise, best: lines[0].pv[0], good: answers(mating, 0) }
    }

    case 'guard-see': {
      // Were it the opponent's turn, taking that piece would be the best move there is.
      const [best, second] = await search(withTurn(fen, enemy), 2)
      if (!best || best.score.kind === 'mate' || target(best.pv[0]) !== exercise.squares![0]) return null
      const others = second && target(second.pv[0]) !== exercise.squares![0] ? winOf(second) : 0
      return winOf(best) - others >= THRESHOLDS.inaccuracy ? exercise : null
    }

    case 'guard-do': {
      const lines = await search(fen, 6)
      const best = lines[0]
      if (!best || winOf(best) < 10 || best.score.kind === 'mate') return null
      const safe = (move: string) => detectLeftHanging(fen, move, PIECE) === null
      if (!safe(best.pv[0])) return null
      return { ...exercise, best: best.pv[0], good: answers(lines, ALTERNATIVE_MARGIN, safe) }
    }

    case 'take-see':
    case 'take-do': {
      const square = findHangingPieces(fen, enemy, PIECE)[0]?.square
      const lines = await search(fen, 5)
      const best = lines[0]
      // Taking it must be the best move there is, and really win something.
      if (!square || !best || target(best.pv[0]) !== square || best.score.kind === 'mate' || winOf(best) < 10) return null
      if (lineMaterial(fen, best.pv, me) < PIECE) return null
      if (exercise.kind === 'tap') return exercise
      return { ...exercise, best: best.pv[0], good: answers(lines, ALTERNATIVE_MARGIN, (move) => target(move) === square) }
    }

    case 'mateguard-see':
      return exercise

    case 'mateguard-do': {
      if ((await search(fen, 1, GLANCE.depth))[0]?.score.kind !== 'cp') return null
      const lines = await search(fen, 6)
      const best = lines[0]
      if (!best || winOf(best) < 5 || best.score.kind === 'mate') return null
      return { ...exercise, best: best.pv[0], good: answers(lines, ALTERNATIVE_MARGIN) }
    }

    case 'fork-see': {
      const move = exercise.arrows![0]
      const flipped = withTurn(fen, enemy)
      const [best] = await search(flipped, 1)
      if (!best || best.score.kind === 'mate' || best.pv[0] !== move) return null
      return lineMaterial(flipped, best.pv, enemy) >= PIECE ? exercise : null
    }

    case 'fork-do': {
      if (!isFork(fen, (await search(fen, 1, GLANCE.depth))[0]?.pv[0] ?? '')) return null
      const lines = await search(fen, 4)
      const best = lines[0]
      if (!best || best.score.kind === 'mate' || !isFork(fen, best.pv[0]) || winOf(best) < 25) return null
      if (!clearlyBetter(best, lines.find((line) => !isFork(fen, line.pv[0])))) return null
      if (lineMaterial(fen, best.pv, me) < PIECE) return null
      return { ...exercise, best: best.pv[0], good: answers(lines, ALTERNATIVE_MARGIN, (move) => isFork(fen, move)) }
    }

    case 'tactic-do': {
      if (!(await promising())) return null
      const lines = await search(fen, 3, CHECK.depth + 1)
      const [best, second] = lines
      if (!best || !second || best.score.kind === 'mate' || winOf(best) < 35) return null
      if (!clearlyBetter(best, second) || staticCapture(fen, best.pv[0], me)) return null
      if (lineMaterial(fen, best.pv, me) < PIECE) return null
      const takes = new Chess(fen).get(target(best.pv[0]) as Square) !== undefined
      return { ...exercise, level: takes ? 2 : 3, best: best.pv[0], good: answers(lines, ALTERNATIVE_MARGIN) }
    }

    case 'opening-do': {
      const lines = await search(fen, 14, 10)
      const best = lines[0]
      if (!best || winOf(best) < 35) return null
      const out = answers(lines, THRESHOLDS.inaccuracy, (move) => isDeveloping(fen, move))
      return out.length > 0 ? { ...exercise, best: out[0], good: out } : null
    }

    case 'convert-do': {
      const lines = await search(fen, 6)
      const best = lines[0]
      if (!best || winOf(best) < 80 || best.score.kind === 'mate') return null
      const safe = (move: string) => detectLeftHanging(fen, move, PIECE) === null
      if (!safe(best.pv[0])) return null
      return { ...exercise, best: best.pv[0], good: answers(lines, ALTERNATIVE_MARGIN, safe) }
    }

    case 'endgame-do': {
      if (!(await promising())) return null
      const lines = await search(fen, 3, CHECK.depth + 2)
      const [best, second] = lines
      if (!best || !second || winOf(best) < 25 || !clearlyBetter(best, second)) return null
      if (staticCapture(fen, best.pv[0], me)) return null
      return { ...exercise, best: best.pv[0], good: answers(lines, ALTERNATIVE_MARGIN) }
    }
  }
}

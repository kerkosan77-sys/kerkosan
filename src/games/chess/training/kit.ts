import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js'
import { ALTERNATIVE_MARGIN } from '../../../core/analysis/evaluateMove'
import { THRESHOLDS } from '../../../core/classify'
import { checkAnswer, type Evaluator, type Verdict } from '../../../core/puzzles/checkAnswer'
import type { Exercise, PlanItem, Spot, TrainingKit } from '../../../core/training/types'
import type { BoardMark } from '../../../core/types'
import { CHESS_OPENINGS } from '../openings'
import { hangingWarningText } from '../logic/coach'
import { detectLeftHanging } from '../logic/hanging'
import { playUci } from '../logic/motifs'
import { PIECE_VALUE, PIECE_WORDS, joinTurkish } from '../logic/pieces'
import { playChessAt } from '../logic/playAt'
import { chessBots } from './bots'
import { forkArrows, isDeveloping, possibleForks } from './exercises'
import { decodeExercises } from './poolFormat'
import { CHESS_SIGNALS_VERSION, chessSignals, isFork, matesInOne } from './signals'
import { CHESS_TOPICS } from './topics'

const opposite = (color: Color): Color => (color === 'w' ? 'b' : 'w')
const upperFirst = (text: string) => text.charAt(0).toLocaleUpperCase('tr-TR') + text.slice(1)

/** What each kind of exercise asks. "own-" ones come from the user's own games. */
const QUESTIONS: Record<string, string> = {
  'guard-see': 'Hangi taşın tehlikede? Ona dokun.',
  'guard-do': 'Bir taşın tehlikede. Onu kurtar.',
  'take-see': 'Rakibin hangi taşı bedava? Ona dokun.',
  'take-do': 'Bedava taşı al.',
  mate1: 'Tek hamlede mat et.',
  mate2: 'İki hamlede mat var. İlk hamleyi oyna.',
  'mateguard-see': 'Rakip mat etmek istiyor. Hangi taşıyla? Ona dokun.',
  'mateguard-do': 'Mat tehdidini durdur.',
  'fork-see': 'Rakibin hangi taşı çatal yapabilir? Ona dokun.',
  'fork-do': 'İki taşa birden saldır.',
  'tactic-do': 'Taş kazandıran hamleyi bul.',
  'opening-do': 'Yeni bir taş çıkar ya da rok yap.',
  'convert-do': 'Öndesin. Rakibin tehdidini durdur.',
  'endgame-do': 'Oyun sonu: doğru hamleyi bul.',
  'own-guard-see': 'Bu hamleyi sen oynadın. Hangi taşın tehlikede kaldı? Ona dokun.',
  'own-take-see': 'Senin oyunun: rakibin hangi taşı bedavaydı? Ona dokun.',
  'own-mateguard-see': 'Bu hamleyi sen oynadın. Rakip hangi taşıyla mat eder? Ona dokun.',
  'own-fork-see': 'Bu hamleyi sen oynadın. Rakibin hangi taşı çatal yapar? Ona dokun.',
  'own-mate': 'Senin oyunun: burada mat vardı. Bul.',
  'own-do': 'Senin oyunun: bu sefer daha iyisini oyna.',
}

interface Attacker {
  square: Square
  piece: PieceSymbol
}

const attackersOn = (board: Chess, square: Square, by: Color): Attacker[] =>
  board
    .attackers(square, by)
    .map((from) => ({ square: from, piece: board.get(from)!.type }))
    .sort((a, b) => PIECE_VALUE[a.piece] - PIECE_VALUE[b.piece])

/** Why the learner's piece on `square` is in danger. */
function dangerText(board: Chess, square: Square, me: Color): string {
  const piece = board.get(square)!.type
  const attacker = attackersOn(board, square, opposite(me))[0]
  if (!attacker) return 'Doğru!'
  const line = `Doğru! Rakibin ${PIECE_WORDS[attacker.piece].theirs} ${PIECE_WORDS[piece].yoursDat} vuruyor`
  if (board.attackers(square, me).length === 0) return `${line} ve onu koruyan yok.`
  return PIECE_VALUE[attacker.piece] < PIECE_VALUE[piece] ? `${line}: ucuz taşını verip pahalı taşını alır.` : `${line} ve yeterince koruyan yok.`
}

function seeGuard(exercise: Exercise, square: string): string {
  const board = new Chess(exercise.position)
  const me = exercise.side as Color
  if (exercise.squares?.includes(square)) return dangerText(board, square as Square, me)
  const cell = board.get(square as Square)
  if (!cell) return 'Orada taş yok. Taşlarından birine dokun.'
  if (cell.color !== me) return 'O rakibin taşı. Kendi taşına dokun.'
  if (cell.type === 'k') return 'Şahın güvende. Öteki taşlarına bak.'
  return board.isAttacked(square as Square, opposite(me))
    ? `${upperFirst(PIECE_WORDS[cell.type].yours)} saldırı altında ama korunuyor. Başka taşlarına bak.`
    : `${upperFirst(PIECE_WORDS[cell.type].yoursDat)} kimse vurmuyor. Başka taşlarına bak.`
}

function seeTake(exercise: Exercise, square: string): string {
  const board = new Chess(exercise.position)
  const me = exercise.side as Color
  const cell = board.get(square as Square)
  if (!cell) return 'Orada taş yok. Rakibin taşlarına bak.'
  if (cell.color === me) return 'O senin taşın. Rakibin taşına dokun.'
  const words = PIECE_WORDS[cell.type]
  const attacker = attackersOn(board, square as Square, me)[0]
  if (exercise.squares?.includes(square)) {
    if (!attacker) return 'Doğru!'
    const guarded = board.attackers(square as Square, opposite(me)).length > 0
    const taker = PIECE_WORDS[attacker.piece].yoursWith
    return guarded ? `Doğru! ${upperFirst(taker)} ${words.acc} alırsan kazançlı çıkarsın.` : `Doğru! Rakibin ${words.theirs} korumasız: ${taker} alabilirsin.`
  }
  if (cell.type === 'k') return 'Şah alınmaz. Öteki taşlara bak.'
  if (!attacker) return `Bu ${words.dat} vuran taşın yok. Başka birine bak.`
  return `Bu ${words.base} korunuyor: alırsan taşını kaybedersin.`
}

function seeMate(exercise: Exercise, square: string): string {
  const board = new Chess(exercise.position)
  const cell = board.get(square as Square)
  const arrow = exercise.arrows?.find((move) => move.slice(0, 2) === square)
  if (cell && arrow) return `Doğru! Rakibin ${PIECE_WORDS[cell.type].theirs} ${arrow.slice(2, 4)} karesine gelirse mat.`
  if (!cell || cell.color === exercise.side) return 'Rakibin taşlarına bak: hangisi şahına ulaşabiliyor?'
  return 'O taş tek hamlede mat edemez. Şahına bakan taşları ara.'
}

function seeFork(exercise: Exercise, square: string): string {
  const board = new Chess(exercise.position)
  const cell = board.get(square as Square)
  const [move, ...hits] = exercise.arrows ?? []
  if (cell && move?.slice(0, 2) === square) {
    const targets = hits.map((arrow) => board.get(arrow.slice(2, 4) as Square)?.type).filter((type): type is PieceSymbol => Boolean(type))
    const words = joinTurkish(targets.slice(0, 2).map((type) => PIECE_WORDS[type].yoursDat))
    return `Doğru! Rakibin ${PIECE_WORDS[cell.type].theirs} ${move.slice(2, 4)} karesinden ${words} birden vurur.`
  }
  if (!cell || cell.color === exercise.side) return 'Rakibin atlarına ve piyonlarına bak.'
  return 'O taş iki taşına birden vuramaz. Atlara ve piyonlara bak.'
}

/** Why a checking (or quiet) move is not mate. */
function notMate(fen: string, move: string, label: string): string {
  const after = playUci(fen, move)
  if (!after) return `${label} mat değil.`
  const board = new Chess(after.fen)
  if (!board.inCheck()) return `${label} şah çekmiyor. Şah çeken hamlelere bak.`
  const answers = board.moves({ verbose: true })
  const king = answers.find((answer) => answer.piece === 'k' && !answer.captured)
  if (king) return `${label} şah çekiyor ama şah ${king.to} karesine kaçar.`
  const taker = answers.find((answer) => answer.captured && answer.to === move.slice(2, 4))
  if (taker) return `${label} şah çekiyor ama rakip ${PIECE_WORDS[taker.piece].theirs} ile taşını alır.`.replace('şahı ile', 'şahıyla')
  return `${label} şah çekiyor ama rakip araya taş koyar.`
}

type KitVerdict = Verdict & { text?: string; retry?: boolean }

async function judge(exercise: Exercise, move: string, evaluate: Evaluator): Promise<KitVerdict> {
  const fen = exercise.position
  const played = playChessAt(fen, move)
  if (!played) return { correct: false, label: null }
  const { label } = played
  const best = exercise.best ?? ''
  const wrong = (text: string, retry = false): KitVerdict => ({ correct: false, label, text, ...(retry ? { retry } : {}) })
  const right = (equal = true): KitVerdict => ({ correct: true, isBest: move === best, label, equal })
  /** How much the move gives away against the best one. */
  const drop = async () => {
    const mine = await evaluate(played, exercise.side)
    const top = playChessAt(fen, best)
    return (top ? (await evaluate(top, exercise.side)).win : 100) - mine.win
  }
  const puzzle = {
    position: fen,
    userSide: exercise.side,
    playedMove: exercise.own?.played ?? '',
    bestMove: best,
    candidates: (exercise.good ?? []).map((code) => ({ move: code, label: '', win: 0 })),
  }
  const usual = () => checkAnswer({ playAt: playChessAt }, puzzle, move, evaluate)

  if (played.ended === 'win') return right()
  if (exercise.ask === 'mate1') return wrong(notMate(fen, move, label))
  if (exercise.good?.includes(move)) return right()
  const enemy = opposite(exercise.side as Color)

  switch (exercise.ask) {
    case 'mate2': {
      const { line, win } = await evaluate(played, exercise.side)
      if (line?.score.kind === 'mate' && line.score.value === -1) return right()
      if (win >= 97) return wrong('Bu da kazanıyor ama iki hamlede mat değil. Şahın kaçışını kesen hamleyi ara.', true)
      return usual()
    }
    case 'guard-do':
    case 'convert-do':
    case 'mateguard-do': {
      const mate = matesInOne(played.position, enemy)[0]
      if (mate) return wrong(`${label} olmadı: rakip ${playChessAt(played.position, mate.uci)?.label ?? ''} ile mat eder.`)
      const left = detectLeftHanging(fen, move, 2)
      if (left) return wrong(`${label} olmadı. ${hangingWarningText(left)}`)
      const lost = await drop()
      return lost < THRESHOLDS.mistake ? right(lost <= ALTERNATIVE_MARGIN) : usual()
    }
    case 'take-do': {
      // Not the free piece: a good move is only sent back to look again.
      const taken = best.slice(2, 4) === move.slice(2, 4)
      if (!taken && (await drop()) <= THRESHOLDS.inaccuracy) return wrong('Bu da iyi ama bedava taş hâlâ duruyor. Onu al.', true)
      return usual()
    }
    case 'fork-do': {
      if ((await drop()) > THRESHOLDS.inaccuracy) return usual()
      return isFork(fen, move) ? right() : wrong('İyi hamle ama çatal değil. İki taşa birden vuran hamleyi ara.', true)
    }
    case 'opening-do': {
      if ((await drop()) > THRESHOLDS.inaccuracy) return usual()
      return isDeveloping(fen, move) ? right() : wrong('Fena değil ama yeni taş çıkarmıyor. Atlarına ve fillerine bak.', true)
    }
    default:
      return usual()
  }
}

function solutionMarks(exercise: Exercise): BoardMark[] {
  const arrows = exercise.arrows ?? []
  const own = exercise.ask.includes('take')
  if (exercise.kind === 'tap') {
    return [
      ...arrows.map((move): BoardMark => ({ kind: own ? 'best' : 'threat', move })),
      ...(exercise.squares ?? []).map((square): BoardMark => ({ kind: own ? 'hint' : 'danger', square })),
    ]
  }
  if (!exercise.best) return []
  const fork = exercise.ask === 'fork-do' ? forkArrows(exercise.position, exercise.best) : []
  return [{ kind: 'best', move: exercise.best }, ...fork.map((move): BoardMark => ({ kind: 'best', move }))]
}

/** The exercises one of the user's own mistakes gives: seeing what was wrong, then playing it better. */
function fromSpot(spot: Spot & { gameId: string }): Exercise[] {
  const own = { gameId: spot.gameId, ply: spot.ply, played: spot.move }
  const base = { topic: spot.topic, side: spot.side, level: 2, habits: spot.habits, own }
  const me = spot.side as Color
  const enemy = opposite(me)
  const after = playUci(spot.position, spot.move)?.fen
  const found: Exercise[] = []
  const see = (ask: string, position: string, rest: Partial<Exercise>) =>
    found.push({ ...base, id: `own:${spot.gameId}:${spot.ply}:see`, ask, kind: 'tap', position, ...rest })

  if (spot.topic === 'guard' && after) {
    const left = detectLeftHanging(spot.position, spot.move, 1)
    if (left) {
      const board = new Chess(after)
      const arrows = attackersOn(board, left.piece.square, enemy).map((from) => `${from.square}${left.piece.square}`)
      see('own-guard-see', after, { squares: [left.piece.square], arrows, lastMove: spot.move })
    }
  } else if (spot.topic === 'take' && spot.best) {
    const square = spot.best.slice(2, 4)
    if (new Chess(spot.position).get(square as Square)) see('own-take-see', spot.position, { squares: [square], arrows: [spot.best] })
  } else if (spot.topic === 'mateguard' && after) {
    const mates = matesInOne(after, enemy)
    const from = [...new Set(mates.map((mate) => mate.from as string))]
    if (from.length > 0) see('own-mateguard-see', after, { squares: from, arrows: [...new Set(mates.map((mate) => mate.uci.slice(0, 4)))], lastMove: spot.move })
  } else if (spot.topic === 'fork' && spot.habits.includes('yedi') && after && spot.reply) {
    // Only knights and pawns: "which piece can fork?" has one clear answer then.
    const forks = possibleForks(new Chess(after), enemy)
    if (forks.includes(spot.reply)) {
      see('own-fork-see', after, { squares: [spot.reply.slice(0, 2)], arrows: [spot.reply, ...forkArrows(after, spot.reply)], lastMove: spot.move })
    }
  }

  if (spot.best) {
    const mate = spot.topic === 'mate' && matesInOne(spot.position, me).length > 0
    found.push({
      ...base,
      id: `own:${spot.gameId}:${spot.ply}:do`,
      ask: mate ? 'own-mate' : 'own-do',
      kind: 'move',
      position: spot.position,
      best: spot.best,
      good: [spot.best],
    })
  }
  return found
}

const own = (ask: string[]): PlanItem => ({ kind: 'exercise', ask, own: 'only' })
const some = (ask: string, ...levels: number[]): PlanItem[] => levels.map((level) => ({ kind: 'exercise', ask: [ask], level }))
const RULE: PlanItem = { kind: 'rule' }
const REPLAY = own(['own-do', 'own-mate'])

/**
 * The parts of a session. The first lesson: the user's own mistake as a question, the rule against
 * it, seeing it, doing it, and then the user's own position once more. Practice is harder and mixed.
 */
const PLANS: Record<string, [PlanItem[], PlanItem[]]> = {
  guard: [
    [own(['own-guard-see']), RULE, ...some('guard-see', 1, 2, 2), ...some('guard-do', 1, 2, 2), REPLAY],
    [...some('guard-see', 2, 3), ...some('guard-do', 2, 3), REPLAY, ...some('guard-do', 3, 3), REPLAY],
  ],
  take: [
    [own(['own-take-see']), RULE, ...some('take-see', 1, 2, 2), ...some('take-do', 1, 2, 2), REPLAY],
    [...some('take-see', 2, 3), ...some('take-do', 2, 3), REPLAY, ...some('take-do', 3, 3), REPLAY],
  ],
  mate: [
    [REPLAY, RULE, ...some('mate1', 1, 1, 2, 2, 2, 3), REPLAY],
    [...some('mate1', 2, 3), ...some('mate2', 3, 3), REPLAY, ...some('mate1', 3), ...some('mate2', 3), REPLAY],
  ],
  mateguard: [
    [own(['own-mateguard-see']), RULE, ...some('mateguard-see', 1, 2, 2), ...some('mateguard-do', 1, 2, 2), REPLAY],
    [...some('mateguard-see', 2, 3), ...some('mateguard-do', 2, 3), REPLAY, ...some('mateguard-do', 3, 3), REPLAY],
  ],
  fork: [
    [own(['own-fork-see']), RULE, ...some('fork-do', 1, 2, 2), ...some('fork-see', 1, 2, 2), REPLAY],
    [...some('fork-do', 2, 3), ...some('fork-see', 2, 3), REPLAY, ...some('fork-do', 3, 3), REPLAY],
  ],
  tactic: [
    [REPLAY, RULE, ...some('tactic-do', 2, 2, 2, 3, 3), REPLAY],
    [...some('tactic-do', 2, 3), REPLAY, ...some('tactic-do', 3, 3, 3), REPLAY],
  ],
  opening: [
    [REPLAY, RULE, ...some('opening-do', 1, 1, 2, 2, 2), REPLAY],
    [...some('opening-do', 2, 2), REPLAY, ...some('opening-do', 3, 3, 3), REPLAY],
  ],
  convert: [
    [REPLAY, RULE, ...some('convert-do', 1, 1, 2, 2, 3), REPLAY],
    [...some('convert-do', 2, 2), REPLAY, ...some('convert-do', 3, 3, 3), REPLAY],
  ],
  endgame: [
    [REPLAY, RULE, ...some('endgame-do', 2, 2, 2, 2, 2), REPLAY],
    [...some('endgame-do', 2, 2), REPLAY, ...some('endgame-do', 2, 2, 2), REPLAY],
  ],
}

let openingPositions: string[] | null = null

/** Positions a few moves into the well-known openings. */
function starts(): string[] {
  if (openingPositions) return openingPositions
  const found = new Set<string>()
  for (const opening of CHESS_OPENINGS.list()) {
    if (opening.trap) continue
    const board = new Chess()
    for (const move of opening.moves) board.move({ from: move.slice(0, 2), to: move.slice(2, 4), promotion: move[4] })
    found.add(board.fen())
  }
  return (openingPositions = [...found])
}

export const chessTraining: TrainingKit = {
  ...chessBots,
  version: CHESS_SIGNALS_VERSION,
  topics: CHESS_TOPICS,
  signals: chessSignals,
  fromSpot,
  question: (exercise) => QUESTIONS[exercise.ask] ?? 'En iyi hamleyi bul.',
  tapText(exercise, square) {
    if (exercise.ask.endsWith('guard-see') && !exercise.ask.includes('mate')) return seeGuard(exercise, square)
    if (exercise.ask.endsWith('take-see')) return seeTake(exercise, square)
    if (exercise.ask.endsWith('mateguard-see')) return seeMate(exercise, square)
    return seeFork(exercise, square)
  },
  judge,
  solutionMarks,
  plan: (topic, stage) => PLANS[topic]?.[stage - 1] ?? [],
  testPlan: [
    { topic: 'take', ask: 'take-do', level: 1 },
    { topic: 'guard', ask: 'guard-see', level: 1 },
    { topic: 'mate', ask: 'mate1', level: 1 },
    { topic: 'guard', ask: 'guard-do', level: 2 },
    { topic: 'mateguard', ask: 'mateguard-see', level: 1 },
    { topic: 'take', ask: 'take-see', level: 2 },
    { topic: 'opening', ask: 'opening-do', level: 2 },
    { topic: 'mate', ask: 'mate1', level: 2 },
    { topic: 'fork', ask: 'fork-do', level: 1 },
    { topic: 'mateguard', ask: 'mateguard-do', level: 2 },
  ],
  starts,
  // Loaded only when a session is put together (part of the offline package like every other file).
  pool: async () => decodeExercises((await import('./pool')).POOL),
}

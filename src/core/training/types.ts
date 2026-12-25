import type { GameRecord } from '../../db/types'
import type { Evaluator, Verdict } from '../puzzles/checkAnswer'
import type { BoardMark, EngineLine, GameEngine, GamePhase, Side } from '../types'

/**
 * Personal training: the user's own games are measured topic by topic (what goes wrong, how often,
 * by which habit, what it costs), a road map is drawn from that, and every stop on it gets lessons
 * of its own, made of the user's mistakes and of positions two computers reach while playing each
 * other. What is particular to a game (its topics, how they are measured, how exercises are found)
 * comes from its TrainingKit; the rest (profile, road map, sessions, preparing) is shared.
 */

/**
 * How a topic's score (0-100) is worked out from the games:
 * - rate: how often it goes wrong per `per` moves; at `scale` times the score is 37, at none 100.
 * - ratio: how many of the chances were used; `strict` above 1 for skills that should hardly ever
 *   fail (at 1.6, using three quarters of them gives 63).
 * `enough`: the moves (rate) or chances (ratio) needed before the score says anything.
 */
export type Measure = { kind: 'rate'; per: number; scale: number; enough: number } | { kind: 'ratio'; enough: number; strict?: number }

export interface Habit {
  /** What happens ("Uzaktan gelen taş"). */
  label: string
  /** The one-sentence rule against it, for the lesson. */
  rule: string
}

/** One skill: measured in the user's games, worked on at one stop of the road map. */
export interface Topic {
  id: string
  icon: string
  /** "Taşını koru" */
  title: string
  /** How fundamental the skill is (0-1): basics come before fine points. */
  weight: number
  measure: Measure
  /** The figure shown for it ("oyun başına 1,8 taş", "5 / 9 fırsat"). */
  figure(stat: TopicStat): string
  /** What it asks for in a real game ("Taş bırakma!"). */
  mission: string
  /** What went wrong when a mission game failed ("2 taş bıraktın"). */
  slip(count: number): string
  /** The lesson that teaches its basics (see Lesson.id), if there is one. */
  lesson?: string
  /** The part of the game it is about: a mission game starts there. */
  phase?: GamePhase
  /** A mission game goes on from a place where the user let it slip (when their games have one). */
  replay?: boolean
  /** The rule taught when no habit stands out. */
  rule: string
  /** The habits the analysis can tell apart. */
  habits: Record<string, Habit>
}

/** What one game says about one topic. */
export interface TopicSignal {
  /** Times the skill was needed: chances that came up (ratio) or the user's moves (rate). */
  chances: number
  /** Times it went wrong. */
  missed: number
  /** Winning chances lost over it, added up (a piece left in an even game is about 25). */
  cost: number
  /** How often each habit was behind it. */
  habits: Record<string, number>
}

/** One place in the user's games where a topic went wrong: shown again in that topic's lessons. */
export interface Spot {
  topic: string
  ply: number
  /** The user's side in that game. */
  side: Side
  habits: string[]
  cost: number
  /** The position before the user's move, and the move. */
  position: string
  move: string
  /** The move that should have been played. */
  best?: string
  /** The opponent's best answer to the user's move. */
  reply?: string
}

/** One analysed game, measured topic by topic. Worked out once and kept (see store.ts). */
export interface GameSignals {
  gameId: string
  /** The kit's version and the analysis it was worked out from: a newer one is measured again. */
  version: number
  analyzedAt: number
  /** When the game was played. */
  at: number
  /** The user's judged moves. */
  moves: number
  topics: Record<string, TopicSignal>
  spots: Spot[]
  /** Some positions of the game: the bots play on from them when they make exercises for this user. */
  starts: string[]
}

export type TopicStatus = 'good' | 'mid' | 'weak' | 'unknown'

/** One topic over the user's latest games. */
export interface TopicStat {
  id: string
  /** 0-100, or null while there is too little to tell. */
  score: number | null
  status: TopicStatus
  chances: number
  missed: number
  /** Times it went wrong per game. */
  perGame: number
  /** Winning chances it costs per game. */
  impact: number
  /** The habits behind the mistakes, most frequent first. */
  habits: { id: string; count: number }[]
  /** Where it went wrong, latest game first. */
  spots: (Spot & { gameId: string; at: number })[]
  /** How the score changed from the earlier games to the latest ones (null: too few games). */
  trend: number | null
  /** The score comes from the test, not from games. */
  fromTest?: boolean
}

export interface Profile {
  /** Games measured. */
  games: number
  moves: number
  topics: TopicStat[]
}

/**
 * One exercise. `tap`: the learner touches a square ("Hangi taşın tehlikede?"); `move`: plays a
 * move. The question's text comes from the kit (`ask` names it).
 */
export interface Exercise {
  /** Stable: the same position with the same question is the same exercise. */
  id: string
  topic: string
  ask: string
  kind: 'tap' | 'move'
  position: string
  /** The learner's side (at the bottom). */
  side: Side
  /** The move that led here, highlighted on the board. */
  lastMove?: string
  /** 1 easy, 2 medium, 3 hard. */
  level: number
  habits?: string[]
  /** tap: the squares that are right. */
  squares?: string[]
  /** tap: moves shown as arrows once it is solved (what attacks the piece). */
  arrows?: string[]
  /** move: the best move, and every move known to be right. */
  best?: string
  good?: string[]
  /** From one of the user's own games: which one, and the move played there. */
  own?: { gameId: string; ply: number; played: string }
}

export interface TrainingSession {
  at: number
  /** 1: the first lesson, 2: practice. */
  stage: 1 | 2
  /** Exercises solved on the first try, and how many there were. */
  right: number
  total: number
}

export interface TopicProgress {
  /** Finished sessions, oldest first. */
  sessions: TrainingSession[]
  /** How many times it may go wrong in a game for the game to count as a success (set at the start). */
  target?: number
  /** When all three parts of the stop were done. */
  doneAt?: number
  /** When the finished stop was started over: what another device knows from before then is void. */
  since?: number
}

/** The user's training, kept on the device and in backups. */
export interface TrainingState {
  topics: Record<string, TopicProgress>
  /** The stop the user is working on. */
  current?: string
  /** The short test for users without enough games. */
  test?: { at: number; topics: Record<string, { right: number; total: number }> }
  /** Exercises already done, oldest first (the newest ones only). */
  seen: string[]
}

/** One part of a session's plan. */
export type PlanItem =
  | { kind: 'rule' }
  /** An exercise with one of these questions; `own`: from the user's own games when there is one. */
  | { kind: 'exercise'; ask: string[]; own?: 'only' | 'first'; level?: number }

/** What the kit found in a position the two computers reached: to be checked with the engine. */
export interface Candidate {
  topic: string
  ask: string
  exercise: Exercise
}

export interface BotMove {
  move: string
  /** What the search behind the move saw, best first. */
  lines: EngineLine[]
}

/** What two computers need to play each other and find exercises. */
export interface BotKit {
  /** One move of a computer playing at `level`, with what its search saw. */
  bot(engine: GameEngine, position: string, level: number, random: () => number): Promise<BotMove | null>
  /** The position after a move; null when the game is over with it. */
  play(position: string, move: string): string | null
  /** Exercises that may be hidden in a position (a quick look without the engine). */
  scan(position: string, lastMove: string | null, lines: EngineLine[], topics: Set<string>): Candidate[]
  /** Mistakes one of the computers could make here that give the other side something to find (rare topics). */
  provoke?(position: string, engine: GameEngine, topics: Set<string>, random: () => number): Promise<Candidate[]>
  /** Checks one with the engine: a clear and fair question gets its answers, anything else null. */
  verify(candidate: Candidate, engine: GameEngine): Promise<Exercise | null>
}

/** Everything training needs from a game. */
export interface TrainingKit extends BotKit {
  /** Bump when `signals` changes: the stored ones are worked out again. */
  version: number
  topics: Topic[]
  /** Measures one analysed game. */
  signals(record: GameRecord): Pick<GameSignals, 'moves' | 'topics' | 'spots' | 'starts'>
  /** The exercises a mistake of the user's gives: seeing it, then doing it right. */
  fromSpot(spot: Spot & { gameId: string }): Exercise[]
  /** "Hangi taşın tehlikede? Ona dokun." */
  question(exercise: Exercise): string
  /** Said after a tap: why it is right, or what the tapped square is instead. */
  tapText(exercise: Exercise, square: string): string
  /** Judges a move of a `move` exercise; the engine's evaluator is there for moves not known. */
  judge(exercise: Exercise, move: string, evaluate: Evaluator): Promise<Verdict & { text?: string; retry?: boolean }>
  /** Marks on the board once an exercise is solved or its solution shown. */
  solutionMarks(exercise: Exercise): BoardMark[]
  /** The parts of a topic's session: the first lesson (1) or practice (2). */
  plan(topic: string, stage: 1 | 2): PlanItem[]
  /** One exercise question per topic, for the test. */
  testPlan: { topic: string; ask: string; level: number }[]

  /** Positions the two computers may start from when the user has no games yet. */
  starts(): string[]
  /** Exercises shipped with the app (made the same way beforehand), so the first lesson needs no wait. */
  pool(): Promise<Exercise[]>
  /** The worker the bots play in while exercises are prepared (see serveBotGames), so the page stays smooth. */
  createWorker?(): Worker
}

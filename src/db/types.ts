import type { CandidateMove, GameAnalysis } from '../core/analysis/types'
import type { GamePhase, GameId, Side, SideChoice, SoloGameId } from '../core/types'

export type GameSource = 'play' | 'pgn' | 'chesscom' | 'sgf'

/** learn = coach reminders, warnings and take-backs on; play = no help, like a real game. */
export type PlayMode = 'learn' | 'play'

/** How much the coach helped during a game (learning mode). */
export interface CoachStats {
  /** Warnings shown before a risky move. */
  warnings: number
  /** Times the user took the risky move back after a warning. */
  takebacks: number
}

export interface GameRecord {
  id: string
  gameType: GameId
  createdAt: number
  /** When the game was played, if known (e.g. Chess.com end time). */
  playedAt?: number
  source: GameSource
  /** The game in the module's own text format (PGN for chess). */
  record: string
  userSide: Side
  names: Record<Side, string>
  /** "1-0", "0-1", "1/2-1/2" or "*" */
  result: string
  /** Computer level when the game was played in the app. */
  level?: number
  /** Online game URL, used to avoid importing the same game twice. */
  externalUrl?: string
  /** Mode the game was played in (games played in the app). Imported games have none. */
  mode?: PlayMode
  coachStats?: CoachStats
  /**
   * Two people played each other on this device: both sides are players, `names` holds their names
   * and userSide is 'w'. Both players' moves are explained; the game earns no points, sets no bot
   * level and makes no puzzles.
   */
  twoPlayer?: boolean
  /**
   * The game started from a later part (startPhase): its first prepPlies moves were played by two
   * computers. The analysis shows them greyed and counts none of them.
   */
  prepPlies?: number
  startPhase?: GamePhase
  analysis?: GameAnalysis
}

export interface PuzzleRecord {
  /** `${gameId}:${ply}` so re-analysing a game never duplicates puzzles. */
  id: string
  gameType: GameId
  gameId: string
  ply: number
  /** Position where the user went wrong (user to move). */
  position: string
  /** The opponent's move that led to this position (highlighted on the board). */
  prevMove?: string
  userSide: Side
  playedMove: string
  playedLabel: string
  bestMove: string
  bestLabel: string
  /** Moves accepted as correct: the best move plus near-equal alternatives. */
  candidates: CandidateMove[]
  explanation: string
  errorType: string
  classification: 'mistake' | 'blunder'
  /** Opening, middlegame or endgame (missing in puzzles saved before this was added). */
  phase?: GamePhase
  createdAt: number
  /** Leitner box 1-5. */
  box: number
  /** Timestamp (ms) when the puzzle is due again. */
  dueAt: number
  lastReviewedAt?: number
}

/** correct = solved on the first try, hint = solved after the hint, failed = solution shown. */
export type AttemptResult = 'correct' | 'hint' | 'failed'

export interface AttemptRecord {
  id?: number
  gameType: GameId
  puzzleId: string
  at: number
  result: AttemptResult
}

/** Settings kept separately for each game. */
export interface GameSettings {
  level: number
  sideChoice: SideChoice
  /** Last chosen mode; the play screen asks again before every game with this preselected. */
  mode: PlayMode
  /** Learning mode: reminder questions before each move. */
  coachMode: boolean
  /** Learning mode: the "you are about to give something away" warning with take-back. */
  dangerWarning: boolean
  /** Learning mode: each move classified and explained as it is played, and the advantage bar. */
  liveAnalysis: boolean
  /** Board size for games that offer several (Go); missing means the game's first size. */
  boardSize?: number
  /** Against the computer, or two people on this device. Missing means the computer. */
  opponent?: Opponent
  /** Two-player games: the players' names last used (empty means the side's own name). */
  playerNames?: Record<Side, string>
  /** The part of the game to start from (games with phaseStart); missing means the start. */
  startPhase?: GamePhase
}

export type Opponent = 'computer' | 'friend'

export interface AppSettings {
  /** The selected home-screen tab: a game against the computer, or one played alone. */
  lastGame: GameId | SoloGameId
  chesscomUsername: string
}

export const DEFAULT_APP_SETTINGS: AppSettings = { lastGame: 'chess', chesscomUsername: '' }

export function defaultGameSettings(defaultLevel: number): GameSettings {
  return { level: defaultLevel, sideChoice: 'w', mode: 'learn', coachMode: true, dangerWarning: true, liveAnalysis: true }
}

/** A game in progress, saved after every move so a page refresh does not lose it. */
export interface SavedPlay {
  record: string
  userSide: Side
  level: number
  startedAt: number
  /** Missing in games saved before modes existed: those had the coach on, so they count as learning. */
  mode?: PlayMode
  coachStats?: CoachStats
  /** Two people on this device, and their names. */
  twoPlayer?: boolean
  names?: Record<Side, string>
  /** Started from a later part: the computers' moves at the start (see GameRecord.prepPlies). */
  prepPlies?: number
  startPhase?: GamePhase
}

/** Mayın Tarlası results on one level. */
export interface MineLevelStats {
  played: number
  won: number
  /** Fastest win in seconds without hints, or null. */
  best: number | null
  /** Wins in a row. */
  streak: number
}

export interface MineStats {
  /** The level played last. */
  level: number
  levels: Record<string, MineLevelStats>
}

/** Sayı Birleştir results on one level. */
export interface MergeLevelStats {
  /** Games that ended (no move left) or were left for a new one after at least one move. */
  played: number
  /** Games in which the level's target tile was built. */
  reached: number
  /** Best score without hints or take-backs, or null. */
  best: number | null
  /** The biggest tile ever built on this level. */
  bestTile: number
}

export interface MergeStats {
  /** The level played last. */
  level: number
  levels: Record<string, MergeLevelStats>
}

/** Sudoku results on one level. */
export interface SudokuLevelStats {
  solved: number
  /** Fastest solve in seconds without hints, or null. */
  best: number | null
  /** Solved without a wrong number and without hints. */
  perfect: number
}

export interface SudokuStats {
  /** The level played last. */
  level: number
  levels: Record<string, SudokuLevelStats>
  /** A wrong number turns red at once (missing means on). */
  showMistakes?: boolean
}

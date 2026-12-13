import { classifyMove, isErrorClass } from '../classify'
import { endedEval, evalFor } from '../evalScore'
import { findOpening, isBookMove } from '../openings'
import type { EngineLine, GameModule, MoverResult, MoveRecord, Side } from '../types'
import { bookMoveText, goodMoveText, liveOpponentErrorText, opponentErrorText, withBetterFacts, type BestReply } from './moveText'
import type { CandidateMove, MoveAnalysis } from './types'

/** A candidate counts as "as good as the best move" within this many winning-chance points. */
export const ALTERNATIVE_MARGIN = 3

export interface EvaluateMoveInput {
  game: GameModule
  ply: number
  move: MoveRecord
  userSide: Side
  /** Engine lines in the position before the move (the mover to play). */
  lines: EngineLine[]
  /** Games with compareAfterBest: the mover's winning chances after the best move, when searched. */
  afterBestWin?: number | null
  /** How the game ended right after the move, for the mover (null if it goes on). */
  ended?: MoverResult | null
  /** Engine lines in the position after the move, and who is to play there. */
  replyLines?: EngineLine[] | null
  sideAfter: Side
  /** The move actually played next, if any. */
  nextCode?: string | null
  /** During a game: never name the move the user should play now. */
  live?: boolean
  /**
   * Both sides are players (two people on one device): every move's errors are explained the way
   * the user's are (what went wrong, the better move). isUserMove and the winning chances still
   * follow userSide, so the two players stay apart in summaries.
   */
  bothPlayers?: boolean
}

/**
 * Classifies one move by how much winning chance it gave away and writes its short explanation.
 * Shared by the full game analysis and the live coach.
 */
export function evaluateMove(input: EvaluateMoveInput): MoveAnalysis {
  const { game, move, userSide, lines } = input
  const mover = move.side
  const analysis: MoveAnalysis = {
    ply: input.ply,
    label: move.label,
    code: move.code,
    side: mover,
    before: move.before,
    after: move.after,
    isUserMove: mover === userSide,
  }
  const best = lines[0]
  if (!best || !best.pv[0]) return analysis

  // The mover is to play before the move, so these numbers are from the mover's point of view.
  const rootWin = game.winPercent(best.score)
  const winBest = input.afterBestWin ?? rootWin
  let winAfter = winBest
  let reply: EngineLine | null = null
  const ended = input.ended ?? null
  if (ended === 'win') {
    winAfter = 100
  } else if (ended === 'loss') {
    winAfter = 0
  } else if (ended === 'draw') {
    winAfter = 50
  } else {
    const replyLine = input.replyLines?.[0]
    if (replyLine) {
      reply = replyLine
      const win = game.winPercent(replyLine.score)
      winAfter = input.sideAfter === mover ? win : 100 - win
    }
  }

  // Prefer numbers from the same search when the played move was one of the candidates.
  let drop: number
  const isTopMove = best.pv[0] === move.code
  const sameSearch = lines.find((line) => line.pv[0] === move.code)
  if (isTopMove) {
    drop = 0
  } else if (sameSearch && !ended) {
    winAfter = game.winPercent(sameSearch.score)
    drop = Math.max(0, winBest - winAfter)
  } else {
    drop = Math.max(0, winBest - winAfter)
  }

  const facts = game.describeMove?.(move.before, move.code) ?? null
  const second = lines[1]
  const classification = classifyMove({
    drop,
    isTopMove,
    winBest,
    winAfter,
    secondGap: second ? rootWin - game.winPercent(second.score) : null,
    forced: facts?.forced,
    sacrifice: facts?.sacrifice,
    obvious: facts?.obvious,
    book: isBookMove(game, move.after),
  })

  const forUser = (win: number) => (mover === userSide ? win : 100 - win)
  analysis.winBefore = round1(forUser(winBest))
  analysis.winAfter = round1(forUser(winAfter))
  analysis.drop = round1(drop)
  // The same numbers as engine scores, from the same searches as the winning chances.
  analysis.evalBefore = evalFor(best.score, mover)
  if (ended) analysis.evalAfter = endedEval(mover, ended)
  else if (!isTopMove && sameSearch) analysis.evalAfter = evalFor(sameSearch.score, mover)
  else if (reply) analysis.evalAfter = evalFor(reply.score, input.sideAfter)
  else analysis.evalAfter = analysis.evalBefore
  analysis.bestMove = best.pv[0]
  analysis.bestLabel = game.moveLabel(move.before, best.pv[0])
  analysis.classification = classification
  const betterLabel = isTopMove ? null : analysis.bestLabel
  // Explained as the player's own move (always for the user; for both players in a two-player game).
  const own = analysis.isUserMove || Boolean(input.bothPlayers)

  if (own && isErrorClass(classification)) {
    const replyLabels = reply ? lineLabels(game, move.after, reply.pv, 3) : undefined
    const explanation = game.explain({
      before: move.before,
      move: move.code,
      userSide: mover,
      best: { pv: best.pv, score: best.score },
      reply,
      winBefore: winBest,
      winAfter,
      endedInDraw: ended === 'draw',
      replyLabels,
      replyByMover: input.sideAfter === mover,
      replyFacts: reply?.pv[0] ? (game.describeMove?.(move.after, reply.pv[0])?.text ?? null) : null,
    })
    // The better move named at the end gets what it does, so the player sees why it was better.
    const betterFacts = isTopMove ? null : (game.describeMove?.(move.before, best.pv[0])?.text ?? null)
    analysis.explanation = withBetterFacts(explanation.text, analysis.bestLabel, betterFacts)
    analysis.errorType = explanation.type
  } else if (isErrorClass(classification)) {
    // The opponent's error: what the user could do about it.
    const replyMove = reply?.pv[0]
    const userReplies = Boolean(replyMove) && input.sideAfter === userSide
    if (input.live) {
      analysis.explanation = liveOpponentErrorText(classification, userReplies)
    } else {
      let bestReply: BestReply | null = null
      if (replyMove && userReplies) {
        analysis.replyMove = replyMove
        bestReply = {
          label: game.moveLabel(move.after, replyMove),
          facts: game.describeMove?.(move.after, replyMove)?.text ?? null,
          found: input.nextCode === replyMove,
        }
      }
      analysis.explanation = opponentErrorText(classification, bestReply, betterLabel)
    }
  } else if (classification === 'book') {
    analysis.explanation = bookMoveText(findOpening(game, [move.before, move.after])?.opening.name ?? null, facts?.text ?? null)
  } else {
    analysis.explanation = goodMoveText(classification, facts?.text ?? null, betterLabel)
  }

  if (own && (classification === 'mistake' || classification === 'blunder')) {
    analysis.candidates = lines
      .filter((line) => line.pv[0])
      .map(
        (line): CandidateMove => ({
          move: line.pv[0],
          label: game.moveLabel(move.before, line.pv[0]),
          win: round1(game.winPercent(line.score)),
        }),
      )
      .filter((candidate) => rootWin - candidate.win <= ALTERNATIVE_MARGIN && candidate.move !== move.code)
  }
  return analysis
}

/** Winning chances (0-100) for `side` from lines searched with `toMove` to play. */
export function winForSide(game: Pick<GameModule, 'winPercent'>, lines: EngineLine[], toMove: Side, side: Side): number | null {
  const best = lines[0]
  if (!best) return null
  const win = game.winPercent(best.score)
  return toMove === side ? win : 100 - win
}

/** The first moves of an engine line as the labels the user sees ("♕h4", "4. kuyu"). */
export function lineLabels(game: Pick<GameModule, 'playAt'>, position: string, pv: string[], count: number): string[] {
  const labels: string[] = []
  let at = position
  for (const code of pv.slice(0, count)) {
    // Simple stand-in games in tests may not have playAt.
    const played = game.playAt?.(at, code)
    if (!played) break
    labels.push(played.label)
    at = played.position
    if (played.ended) break
  }
  return labels
}

function round1(value: number): number {
  return Math.round(value * 10) / 10
}

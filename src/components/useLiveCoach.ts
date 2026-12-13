import { useEffect, useRef, useState } from 'react'
import { searchAfterBest } from '../core/analysis/analyzeGame'
import { evaluateMove, winForSide } from '../core/analysis/evaluateMove'
import type { MoveAnalysis } from '../core/analysis/types'
import { evalFor, type Eval } from '../core/evalScore'
import type { EngineLine, GameModule, MoveRecord, Side } from '../core/types'

/** Recent moves the coach keeps evaluated (enough for the user's move and the computer's replies). */
const RECENT = 6

/**
 * The longest the coach's engine looks at one position. A computer reaches the full depth well
 * before this; a phone stops a little short of it in busy positions instead of keeping a second
 * engine running at full power for seconds after every move (next to the computer's own), which
 * heats the phone and slows everything else on it.
 */
const LIVE_MAX_MS = 800

export interface LiveCoach {
  /** The user's winning chances in the current position, or null until the engine has looked. */
  win: number | null
  /** The engine's score for the current position, from the first player's point of view (null until known). */
  eval: Eval | null
  /** Evaluations of recent moves, by ply (only those already worked out). */
  moves: Map<number, MoveAnalysis>
}

interface Options {
  game: GameModule
  enabled: boolean
  /** Changes when a new game starts, so nothing carries over. */
  gameKey: number
  history: MoveRecord[]
  position: string
  turn: Side
  /** The side the bar is shown for (the user; in two-player games the player at the bottom). */
  userSide: Side
  /** Two people on one device: each move is judged and explained for the player who made it. */
  bothPlayers?: boolean
  /** The players' first move: the computers played the ones before (games started from a later part). */
  startPly?: number
}

/**
 * The learning-mode coach's engine work during a game: every position is searched once (with the
 * "coach" engine, so it never slows the computer's moves) and recent moves are classified the
 * same way as in the analysis, without ever naming the move the user should play now.
 */
export function useLiveCoach({ game, enabled, gameKey, history, position, turn, userSide, bothPlayers = false, startPly = 0 }: Options): LiveCoach {
  const linesRef = useRef(new Map<string, EngineLine[]>())
  const afterBestRef = useRef(new Map<string, number | null>())
  /**
   * Finished move evaluations by everything they depend on. Each one writes explanations (costly on
   * a phone), and the moves are looked at again every time the engine finishes a position.
   */
  const evaluatedRef = useRef(new Map<string, MoveAnalysis>())
  const [coach, setCoach] = useState<LiveCoach>({ win: null, eval: null, moves: new Map() })

  // A new game starts with nothing known.
  useEffect(() => {
    linesRef.current = new Map()
    afterBestRef.current = new Map()
    evaluatedRef.current = new Map()
    setCoach({ win: null, eval: null, moves: new Map() })
  }, [gameKey, game])

  useEffect(() => {
    if (!enabled) return
    let alive = true
    const engine = game.engine('coach')
    const depth = Math.max(4, game.analysisDepth - 2)
    const n = history.length
    const from = Math.max(0, startPly, n - RECENT)
    const recent = history.slice(from)
    const lines = linesRef.current
    const afterBest = afterBestRef.current
    const evaluated = evaluatedRef.current

    const recompute = () => {
      if (!alive) return
      const moves = new Map<number, MoveAnalysis>()
      for (let i = from; i < n; i++) {
        const move = history[i]
        const before = lines.get(move.before)
        if (!before) continue
        const ended = game.playAt(move.before, move.code)?.ended ?? null
        const after = lines.get(move.after)
        if (!ended && !after) continue
        const key = `${move.before}|${move.code}`
        if (game.compareAfterBest && !afterBest.has(key)) continue
        const sideAfter = i + 1 < n ? history[i + 1].side : turn
        const nextCode = history[i + 1]?.code ?? null
        // Two players: the latest move is told to the player now to move, so it never names the
        // reply they should find; once answered, it is explained in full to the player who made it.
        const judgedFor = bothPlayers ? (i === n - 1 && turn !== move.side ? turn : move.side) : userSide
        const known = `${i}|${key}|${sideAfter}|${nextCode}|${after ? 1 : 0}|${afterBest.get(key) ?? '-'}|${judgedFor}`
        const done = evaluated.get(known)
        if (done) {
          moves.set(i, done)
          continue
        }
        const analysis = evaluateMove({
          game,
          ply: i,
          move,
          userSide: judgedFor,
          lines: before,
          afterBestWin: afterBest.get(key) ?? null,
          ended,
          replyLines: after ?? null,
          sideAfter,
          nextCode,
          live: true,
        })
        evaluated.set(known, analysis)
        moves.set(i, analysis)
      }
      const current = lines.get(position)
      const top = current?.[0]
      setCoach((previous) => ({
        win: current ? winForSide(game, current, turn, userSide) : previous.win,
        eval: top ? evalFor(top.score, turn) : current ? null : previous.eval,
        moves,
      }))
    }

    ;(async () => {
      recompute()
      // The current position first (for the bar), then anything recent still missing.
      const targets = [position, ...recent.map((m) => m.before), ...recent.map((m) => m.after)]
      for (const target of new Set(targets)) {
        if (!alive) return
        if (lines.has(target)) continue
        try {
          const found = await engine.analyze(target, { depth, multiPV: 2, maxMs: LIVE_MAX_MS })
          lines.set(target, found)
        } catch {
          return
        }
        recompute()
      }
      if (game.compareAfterBest) {
        for (const move of recent) {
          const key = `${move.before}|${move.code}`
          const before = lines.get(move.before)
          if (!alive || afterBest.has(key) || !before) continue
          try {
            afterBest.set(key, await searchAfterBest(game, engine, move.before, move.code, move.side, before, depth))
          } catch {
            return
          }
          recompute()
        }
      }
    })()
    return () => {
      alive = false
    }
    // history is read through its length and the position: both change with every move.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, game, gameKey, history.length, position, turn, userSide, bothPlayers, startPly])

  return coach
}

import { Chess } from 'chess.js'
import { depthFor, pickHumanMove } from '../../../core/humanize'
import type { BotKit } from '../../../core/training/types'
import type { GameEngine } from '../../../core/types'
import { getLevel } from '../engine/levels'
import { playChessAt } from '../logic/playAt'
import { provokeMistakes, scanPosition, verifyExercise } from './exercises'

/** The least a bot's search looks at, so the scan sees a little more than the bot does. */
const LOOK = { depth: 6, multiPV: 4 }

async function bot(engine: GameEngine, position: string, levelId: number, random: () => number) {
  const board = new Chess(position)
  if (board.isGameOver()) return null
  const legal = board.moves({ verbose: true }).map((move) => move.lan)
  const level = getLevel(levelId)
  const humanize = level.humanize ?? { multiPV: 1, temperature: 1, randomMoveChance: 0 }
  const lines = await engine.analyze(position, { depth: Math.max(LOOK.depth, depthFor(level, random)), multiPV: Math.max(LOOK.multiPV, humanize.multiPV) })
  const move = pickHumanMove(lines, legal, humanize, random) ?? legal[0]
  return { move, lines }
}

/** What the two bots need to play each other and find exercises: all the worker loads. */
export const chessBots: BotKit = {
  bot,
  play(position, move) {
    const played = playChessAt(position, move)
    return played && !played.ended ? played.position : null
  },
  scan: scanPosition,
  provoke: provokeMistakes,
  verify: verifyExercise,
}

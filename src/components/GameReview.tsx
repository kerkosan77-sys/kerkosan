import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import Captures from './Captures'
import ClassIcon, { CLASS_GLYPHS } from './ClassIcon'
import EvalBar from './EvalBar'
import EvalChange from './EvalChange'
import EvalGraph from './EvalGraph'
import MoveList, { type MoveItem } from './MoveList'
import TopBar from './TopBar'
import { useEngineLines, type EngineView } from './useEngineLines'
import { analysable } from '../core/analysable'
import { accuracyText, gameAccuracy, type GameAccuracy } from '../core/analysis/accuracy'
import { analysisVersion } from '../core/analysis/analyzeGame'
import { queueAnalysis, watchAnalysis, type AnalysisJob } from '../core/analysis/background'
import { evaluateMove } from '../core/analysis/evaluateMove'
import { cachedQuickAnalysis, quickAnalysis } from '../core/analysis/quick'
import { sortedErrorTypes } from '../core/analysis/summary'
import type { GameAnalysis, MoveAnalysis } from '../core/analysis/types'
import { CLASSIFICATION_INFO, isErrorClass, type Classification } from '../core/classify'
import { endedEval, evalBarText, evalFor, evalText, evalWin, evalWords, type Eval } from '../core/evalScore'
import { findOpening } from '../core/openings'
import { OUTCOME_LABELS, dotColor, duoResultText, opponentName, outcomeFor } from '../core/records'
import { moveSound } from '../core/sound'
import { gamePoints, signed } from '../core/stats/points'
import { opposite, type BoardMark, type EngineLine, type GameModule, type GamePhase, type MoverResult, type Side } from '../core/types'
import { getGame } from '../db/db'
import type { GameRecord } from '../db/types'

/**
 * The user's own inaccuracies, mistakes and blunders (both players' in two-player games): shown
 * from the position before, with arrows.
 */
const isFlagged = (move: MoveAnalysis | null, duo: boolean): move is MoveAnalysis =>
  !!move && (duo || move.isUserMove) && !!move.bestMove && isErrorClass(move.classification)
const isError = (move: MoveAnalysis, duo: boolean) =>
  (duo || move.isUserMove) && (move.classification === 'mistake' || move.classification === 'blunder')

/** The summary's rows: good moves, then errors. Rare classes are listed only when they happened. */
const SUMMARY_GROUPS: Classification[][] = [
  ['brilliant', 'great', 'best', 'excellent', 'good', 'book', 'forced'],
  ['inaccuracy', 'mistake', 'blunder'],
]
// Parlak and Harika are always listed, like on Chess.com: a row to aim for even at 0.
const ALWAYS_LISTED = new Set<Classification>(['brilliant', 'great', 'best', 'excellent', 'good', 'inaccuracy', 'mistake', 'blunder'])

const PHASE_ORDER: GamePhase[] = ['opening', 'middlegame', 'endgame']

/** A move the user tried on the analysis board. */
interface TriedMove {
  code: string
  label: string
  side: Side
  before: string
  after: string
  /** Side to move after it. */
  turn: Side
  /** Set when the move ends the game: the result for the side that made it. */
  ended: MoverResult | null
}

/** The user's own line, from a position of the game. */
interface Variation {
  base: { position: string; lastMove: string | null; turn: Side; index: number }
  moves: TriedMove[]
  /** How many of the moves the board shows (0 = the game position it started from). */
  at: number
}

type ReviewTab = 'move' | 'engine' | 'graph' | 'list' | 'summary'

const TAB_LABELS: Record<ReviewTab, string> = {
  move: 'Hamle',
  engine: 'Motor',
  graph: 'Grafik',
  list: 'Liste',
  summary: 'Özet',
}

/** Wide screens show the board and a panel side by side; narrower ones the panel under the board, in tabs. */
const WIDE_QUERY = '(min-width: 900px)'

function useWideLayout(): boolean {
  const [wide, setWide] = useState(() => typeof window !== 'undefined' && Boolean(window.matchMedia?.(WIDE_QUERY).matches))
  useEffect(() => {
    const query = window.matchMedia?.(WIDE_QUERY)
    if (!query) return
    const update = () => setWide(query.matches)
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])
  return wide
}

const ENGINE_KEY = 'akil-oyunlari-motor'

/** Whether the engine's lines are shown (remembered; on unless switched off). */
function engineSetting(): boolean {
  try {
    return localStorage.getItem(ENGINE_KEY) !== '0'
  } catch {
    return true
  }
}

interface GameReviewProps {
  game: GameModule
  gameId: string
  initialPly?: number
}

/**
 * The analysis of one game. A quick analysis appears within seconds (several engines share it)
 * while the full one runs in the background and replaces it when done. First a summary over the
 * board: the user's accuracy and how many moves of each class; then move by move, with a bar under
 * the board saying what each move did and a graph of the whole game to jump around in.
 */
export default function GameReview({ game: module, gameId, initialPly }: GameReviewProps) {
  const Board = module.Board
  const [record, setRecord] = useState<GameRecord | null | undefined>(undefined)
  const [job, setJob] = useState<AnalysisJob | null>(null)
  const [quick, setQuick] = useState<GameAnalysis | null>(null)
  const [quickProgress, setQuickProgress] = useState<{ done: number; total: number } | null>(null)
  const [ply, setPly] = useState(initialPly ?? -1)
  const [showAfter, setShowAfter] = useState(false)
  /** The part shown in the panel; 'summary' also lays the accuracy summary over the board. */
  const [tab, setTab] = useState<ReviewTab>(initialPly === undefined ? 'summary' : 'move')
  const summaryOpen = tab === 'summary'
  /** Moving on (to a move, or on the board) closes the summary. */
  const leaveSummary = () => setTab((shown) => (shown === 'summary' ? 'move' : shown))
  const wide = useWideLayout()
  /** The full analysis replaced the quick one while the user was looking. */
  const [upgraded, setUpgraded] = useState(false)
  /** Moves the user tries on the board, away from the game. */
  const [variation, setVariation] = useState<Variation | null>(null)
  const [engineOn, setEngineOn] = useState(engineSetting)

  useEffect(() => {
    let alive = true
    let unwatch: (() => void) | null = null
    let timer = 0
    const controller = new AbortController()

    ;(async () => {
      const found = await getGame(gameId)
      if (!alive) return
      if (!found || found.gameType !== module.id) {
        setRecord(null)
        return
      }
      setRecord(found)
      if (found.analysis?.version === analysisVersion(module) || !analysable(module, found.record)) return

      // The full analysis goes first in the background queue; it saves itself (and its puzzles)
      // even if this page is left. Meanwhile the quick analysis is what the user sees.
      unwatch = watchAnalysis(gameId, (latest) => alive && setJob(latest))
      const full = queueAnalysis(module, gameId, { first: true })
      let showedQuick = false
      const cached = cachedQuickAnalysis(found)
      if (cached) {
        showedQuick = true
        setQuick(cached)
      } else {
        setQuickProgress({ done: 0, total: 0 })
        quickAnalysis(module, found, {
          signal: controller.signal,
          onProgress: (done, total) => alive && setQuickProgress({ done, total }),
        })
          .then((analysis) => {
            if (!alive) return
            showedQuick = true
            setQuick(analysis)
            setQuickProgress(null)
          })
          // The full analysis still comes.
          .catch(() => alive && setQuickProgress(null))
      }
      const updated = await full
      if (!alive || !updated) return
      setRecord(updated)
      if (showedQuick) {
        setUpgraded(true)
        timer = window.setTimeout(() => setUpgraded(false), 6000)
      }
    })()

    return () => {
      alive = false
      controller.abort()
      clearTimeout(timer)
      unwatch?.()
    }
  }, [gameId, module])

  /** Two people played each other on this device: both are players, called by their names. */
  const duo = Boolean(record?.twoPlayer)
  const names = record?.names ?? module.sideLabels
  const full = record?.analysis?.version === analysisVersion(module) ? record.analysis : null
  const analysis = full ?? quick
  const moves = analysis?.moves ?? []
  const moveCount = moves.length
  /** Games started from a later part: the computers' moves at the start. */
  const prepPlies = Math.min(record?.prepPlies ?? 0, moveCount)
  // The known opening the game went into (for games with a list of openings).
  const opening = useMemo(
    () => (module.openings && moves.length > 0 ? (findOpening(module, [moves[0].before, ...moves.map((m) => m.after)])?.opening ?? null) : null),
    [module, moves],
  )

  // Before any analysis the board still shows the game's first position.
  const firstPosition = useMemo(() => {
    if (!record) return null
    try {
      return module.readGame(record.record).moves[0]?.before ?? module.position(module.newState())
    } catch {
      return module.position(module.newState())
    }
  }, [module, record])

  const accuracy = useMemo(() => (analysis ? gameAccuracy(analysis.moves) : null), [analysis])

  // The graph: the user's chances position by position, and where the later parts of the game begin.
  const graph = useMemo(() => {
    if (!analysis || analysis.moves.length === 0) return null
    const list = analysis.moves
    const values = [list[0].winBefore ?? 50]
    for (const move of list) values.push(move.winAfter ?? values[values.length - 1])
    const phases: number[] = []
    let reached = 0
    for (let i = 0; i <= list.length; i++) {
      const position = i < list.length ? list[i].before : list[list.length - 1].after
      const phase = module.phaseOf?.(position, i)
      const order = phase ? PHASE_ORDER.indexOf(phase) : 0
      if (order > reached) {
        reached = order
        phases.push(i)
      }
    }
    const marks = list
      .filter((move) => (duo || move.isUserMove) && isErrorClass(move.classification))
      .map((move) => ({
        index: move.ply + 1,
        className: move.classification!,
        title: `${module.moveTitle(move.ply, move.side, move.label)}: ${CLASSIFICATION_INFO[move.classification!].label}`,
      }))
    return { values, phases, marks }
  }, [analysis, module, duo])

  // The game position on the board, with its arrows.
  const current = ply >= 0 && ply < moveCount ? moves[ply] : null
  const flagged = isFlagged(current, duo)
  const showBefore = flagged && !showAfter
  let gamePosition = moves[0]?.before ?? firstPosition ?? ''
  let gameLastMove: string | null = null
  let gameMarks: BoardMark[] = []
  if (current) {
    if (showBefore) {
      gamePosition = current.before
      gameLastMove = ply > 0 ? moves[ply - 1].code : null
      gameMarks = [
        { kind: 'played', move: current.code },
        { kind: 'best', move: current.bestMove },
      ]
    } else {
      gamePosition = current.after
      gameLastMove = current.code
      // After the opponent's error: the user's best reply.
      if (!current.isUserMove && isErrorClass(current.classification) && current.replyMove) {
        gameMarks = [{ kind: 'best', move: current.replyMove }]
      }
    }
  }
  // The game position counted from the first one (0); the graph marks it.
  const index = current ? (showBefore ? ply : ply + 1) : 0
  const last = moves[moveCount - 1]
  const gameTurn: Side =
    index < moveCount ? moves[index].side : last ? (module.playAt(last.before, last.code)?.turn ?? opposite(last.side)) : 'w'

  // The board shows the user's own moves when there are any.
  const tried = variation && variation.at > 0 ? variation.moves[variation.at - 1] : null
  const boardPosition = variation ? (tried?.after ?? variation.base.position) : gamePosition
  const boardLastMove = variation ? (tried?.code ?? variation.base.lastMove) : gameLastMove
  const boardTurn: Side = variation ? (tried?.turn ?? variation.base.turn) : gameTurn
  const boardEnded = Boolean(tried?.ended)

  // The positions around the user's own moves, so each of them can be judged.
  const triedPositions = useMemo(() => {
    if (!variation) return []
    const shown = variation.moves[variation.at - 1]
    const list = shown ? [shown.before] : []
    for (const move of variation.moves) list.push(...(move.ended ? [move.before] : [move.before, move.after]))
    return [...new Set(list)]
  }, [variation])
  // The engine looks at the board while it is on, and at the user's own moves even when it is off
  // (its lines stay hidden then, but the moves are still judged).
  const searching = Boolean(analysis) && quickProgress === null && !summaryOpen && (engineOn || Boolean(variation))
  const engineState = useEngineLines(module, boardEnded ? null : boardPosition, searching, triedPositions)
  const engine = engineOn ? engineState.view : null
  const engineBest = engine?.lines[0]?.pv[0]

  // The user's own moves judged like the game's: class, explanation and score.
  const triedCache = useRef(new Map<string, MoveAnalysis>())
  const userSide = record?.userSide ?? 'w'
  const triedEvals = useMemo(() => {
    if (!variation) return []
    return variation.moves.map((move, i) => {
      const before = engineState.known.get(move.before)
      const after = move.ended ? null : engineState.known.get(move.after)
      if (!before || (!move.ended && !after)) return null
      const next = variation.moves[i + 1]?.code ?? null
      // Two players: each tried move is judged for the side that makes it.
      const side = duo ? move.side : userSide
      const key = [side, move.before, move.code, before.depth, after?.depth ?? '-', next ?? '-'].join('|')
      const cached = triedCache.current.get(key)
      if (cached) return cached
      const judged = evaluateMove({
        game: module,
        ply: variation.base.index + i,
        move: { code: move.code, label: move.label, side: move.side, before: move.before, after: move.after },
        userSide: side,
        lines: before.lines,
        ended: move.ended,
        replyLines: after?.lines ?? null,
        sideAfter: move.turn,
        nextCode: next,
      })
      triedCache.current.set(key, judged)
      return judged
    })
    // known grows in place; revision says when.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [variation, engineState.revision, module, userSide, duo])

  // The bar next to the board: the analysis for the game's positions, the engine for the user's own.
  let barScore: Eval | null = null
  let barWin: number | null = null
  if (tried) {
    if (tried.ended) barScore = endedEval(tried.side, tried.ended)
    else {
      const top = engineState.known.get(tried.after)?.lines[0]
      if (top) barScore = evalFor(top.score, tried.turn)
    }
    if (barScore) barWin = evalWin(module, barScore, userSide)
  } else if (moves.length > 0) {
    const previous = index > 0 ? moves[index - 1] : null
    barScore = (previous ? previous.evalAfter : moves[0].evalBefore) ?? null
    barWin = (previous ? previous.winAfter : moves[0].winBefore) ?? null
  }
  const pointBar = module.pointScores && barScore ? barScore : null
  const boardMarks: BoardMark[] = variation ? [] : gameMarks
  if (engineBest && boardMarks.length === 0) boardMarks.push({ kind: 'best', move: engineBest })

  function go(target: number) {
    setPly(Math.max(-1, Math.min(moveCount - 1, target)))
    setShowAfter(false)
    leaveSummary()
    setVariation(null)
  }

  /** A move made on the board: the game's own next move steps forward, any other starts the user's line. */
  function playOnBoard(code: string): boolean {
    const result = module.playAt(boardPosition, code)
    if (!result) return false
    moveSound(module.id, result.label, module.stonesPlaced?.(boardPosition, code) ?? 1)
    if (!variation && moves[index]?.code === code) {
      setPly(index)
      setShowAfter(true)
      leaveSummary()
      return true
    }
    const step: TriedMove = { code, label: result.label, side: boardTurn, before: boardPosition, after: result.position, turn: result.turn, ended: result.ended }
    setVariation((previous) => {
      const base = previous?.base ?? { position: boardPosition, lastMove: boardLastMove, turn: boardTurn, index }
      const kept = previous ? previous.moves.slice(0, previous.at) : []
      return { base, moves: [...kept, step], at: kept.length + 1 }
    })
    leaveSummary()
    return true
  }

  function back() {
    if (!variation) return go(ply - 1)
    if (variation.at > 0) setVariation({ ...variation, at: variation.at - 1 })
    else setVariation(null)
  }

  function forward() {
    if (!variation) return go(ply + 1)
    if (variation.at < variation.moves.length) setVariation({ ...variation, at: variation.at + 1 })
  }

  function toggleEngine() {
    const on = !engineOn
    setEngineOn(on)
    try {
      localStorage.setItem(ENGINE_KEY, on ? '1' : '0')
    } catch {
      // storage blocked: the choice lasts for this visit
    }
  }

  function nextError() {
    const next = moves.find((m) => m.ply > ply && isError(m, duo)) ?? moves.find((m) => isError(m, duo))
    if (next) go(next.ply)
  }

  /** From a summary row: the next of the user's moves of that class (of that player's, in two-player games). */
  function nextOfClass(classification: Classification, side?: Side) {
    const list = moves.filter((m) => (side ? m.side === side : m.isUserMove) && m.classification === classification)
    const next = list.find((m) => m.ply > ply) ?? list[0]
    if (next) go(next.ply)
  }

  useEffect(() => {
    if (!analysis) return
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      if (target && ['INPUT', 'TEXTAREA'].includes(target.tagName)) return
      if (event.key === 'ArrowLeft') back()
      else if (event.key === 'ArrowRight') forward()
      else return
      event.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const topBar = (title: string, aside?: ReactNode) => (
    <TopBar title={title} backTo={`${module.slug}/analiz`} backLabel="Oyunlar" aside={aside} />
  )

  if (record === undefined) {
    return (
      <div className="page fit-page">
        {topBar(`${module.name} · Analiz`)}
        <p className="center">Yükleniyor…</p>
      </div>
    )
  }

  if (record === null) {
    return (
      <div className="page fit-page">
        {topBar(`${module.name} · Analiz`)}
        <section className="card center-card">
          <h2>Oyun bulunamadı</h2>
        </section>
      </div>
    )
  }

  if (!analysis && !analysable(module, record.record)) {
    const points = gamePoints(record).total
    return (
      <div className="page fit-page">
        {topBar(`${module.name} · Analiz`)}
        <section className="card center-card">
          <h2>
            {record.names.w} – {record.names.b}
          </h2>
          <p>{module.noAnalysisNote ?? 'Bu oyunun hamleleri analiz edilmiyor.'}</p>
          <p>
            <strong>{duo ? duoResultText(record.result, names) : `${OUTCOME_LABELS[outcomeFor(record.result, record.userSide)]} · ${signed(points)} puan`}</strong>
          </p>
          <a className="btn" href={`#/${module.slug}/analiz`}>
            Oyunlara dön
          </a>
        </section>
      </div>
    )
  }

  const items: MoveItem[] = moves.map((move) => ({
    label: move.label,
    side: dotColor(module, move.side),
    muted: move.prep,
    badge: move.classification
      ? { text: CLASS_GLYPHS[move.classification], className: `class-icon ci-${move.classification}`, title: CLASSIFICATION_INFO[move.classification].label }
      : undefined,
  }))

  const outcome = outcomeFor(record.result, record.userSide)
  const opponentSide = record.userSide === 'w' ? 'b' : 'w'
  // Taken pieces count the moves that led to the board, the user's own ones included.
  const captures = module.captures?.(
    boardPosition,
    variation ? [...moves.slice(0, variation.base.index), ...variation.moves.slice(0, variation.at)] : moves.slice(0, index),
  )
  const hasErrors = moves.some((m) => isError(m, duo))
  // Tall boards carry the summary over them; wide ones (Mangala) have it below.
  const overBoard = !module.wideBoard
  const canPlay = Boolean(analysis) && !summaryOpen && !boardEnded

  const summary = (
    <Summary
      analysis={analysis}
      accuracy={accuracy}
      players={duo ? { names, colors: { w: dotColor(module, 'w'), b: dotColor(module, 'b') } } : null}
      progress={quickProgress ?? (job && job.status === 'running' ? { done: job.done, total: job.total } : null)}
      error={!analysis && job?.status === 'error' ? (job.error ?? 'Analiz sırasında bir sorun oluştu.') : null}
      onRow={nextOfClass}
      opening={opening ? { name: opening.name, href: `#/${module.slug}/acilislar/${opening.id}` } : null}
    />
  )

  const barArea =
    analysis && !summaryOpen ? (
      variation ? (
        <TryBar
          module={module}
          names={duo ? names : null}
          variation={variation}
          evals={triedEvals}
          onPick={(at) => setVariation({ ...variation, at })}
          onLeave={() => setVariation(null)}
        />
      ) : (
        <MoveBar
          module={module}
          names={duo ? names : null}
          move={current}
          handOver={ply === prepPlies - 1}
          showBefore={showBefore}
          onToggle={() => setShowAfter((value) => !value)}
        />
      )
    ) : null
  const engineArea =
    analysis && !summaryOpen ? (
      <EngineLines
        module={module}
        view={engine}
        on={engineOn}
        waiting={quickProgress !== null}
        ended={boardEnded}
        position={boardPosition}
        turn={boardTurn}
        userSide={record.userSide}
        names={duo ? names : null}
        canPass={canPlay && Boolean(module.pass)}
        onToggle={toggleEngine}
        onPlay={playOnBoard}
      />
    ) : null
  const graphArea = graph ? (
    <EvalGraph values={graph.values} current={index} marks={graph.marks} phases={graph.phases} prep={prepPlies} onSelect={(i) => go(i - 1)} />
  ) : null
  const listArea = analysis ? <MoveList layout={module.moveListLayout} moves={items} current={variation ? -1 : ply} onSelect={go} /> : null
  const detailsArea = analysis ? <Details module={module} analysis={analysis} record={record} /> : null
  const tabs = (list: ReviewTab[], shown: ReviewTab) => (
    <div className="review-tabs" role="tablist" aria-label="Analiz bölümleri">
      {list.map((id) => (
        <button key={id} type="button" role="tab" aria-selected={shown === id} className={shown === id ? 'on' : ''} onClick={() => setTab(id)}>
          {wide && id === 'list' ? 'Hamleler' : TAB_LABELS[id]}
        </button>
      ))}
    </div>
  )
  const nav = analysis ? (
    <nav className="review-nav" aria-label="Hamleler arasında gezin">
      <button type="button" className="review-icon-btn" onClick={() => go(-1)} disabled={ply < 0 && !summaryOpen && !variation} aria-label="Başa dön">
        ⏮
      </button>
      <button type="button" className="review-icon-btn" onClick={back} disabled={ply < 0 && !variation} aria-label="Önceki hamle">
        ◀
      </button>
      <button
        type="button"
        className="review-icon-btn"
        onClick={forward}
        disabled={variation ? variation.at >= variation.moves.length : ply >= moveCount - 1}
        aria-label="Sonraki hamle"
      >
        ▶
      </button>
      <button type="button" className="review-icon-btn" onClick={() => go(moveCount - 1)} disabled={ply >= moveCount - 1 && !variation} aria-label="Sona git">
        ⏭
      </button>
      {summaryOpen ? (
        <button type="button" className="review-main-btn" onClick={() => go(ply < 0 ? Math.max(0, prepPlies - 1) : ply)}>
          İncele
        </button>
      ) : variation ? (
        <button type="button" className="review-main-btn" onClick={() => setVariation(null)}>
          Oyuna dön
        </button>
      ) : (
        <button type="button" className="review-main-btn" onClick={nextError} disabled={!hasErrors}>
          Sonraki hata
        </button>
      )}
    </nav>
  ) : null

  return (
    <div className={`page review-page ${wide ? 'wide-layout' : 'narrow-layout'}${module.wideBoard ? ' wideboard' : ''}`}>
      {/* Two players' names are beside the board, so the title says how their game ended. */}
      {duo
        ? topBar(duoResultText(record.result, names))
        : topBar(opponentName(record), <span className={`result-chip ${outcome}`}>{OUTCOME_LABELS[outcome]}</span>)}
      <AnalysisStatus analysis={analysis} job={job} upgraded={upgraded} />
      <div className="review-body">
        <div className="review-board-col">
          <div className="player-tag review-tag">
            <span className="player-dot" data-color={dotColor(module, opponentSide)} />
            {record.names[opponentSide]}
            <Captures info={captures?.[opponentSide]} you={false} />
          </div>
          <div className="board-with-bar review-board-row">
            <EvalBar
              win={barWin}
              userColor={dotColor(module, record.userSide)}
              label={pointBar ? evalBarText(pointBar) : null}
              title={pointBar ? evalWords(pointBar, module.sideLabels) : null}
            />
            <div className={`review-board${variation ? ' trying' : ''}`}>
              <Board
                id="review-board"
                position={boardPosition}
                perspective={record.userSide}
                interactive={canPlay}
                onMove={playOnBoard}
                lastMove={boardLastMove}
                marks={boardMarks}
              />
              {overBoard && (summaryOpen || !analysis) && <div className="review-overlay">{summary}</div>}
            </div>
          </div>
          <div className="player-tag review-tag">
            <span className="player-dot" data-color={dotColor(module, record.userSide)} />
            {duo || record.names[record.userSide] === 'Sen' ? record.names[record.userSide] : `${record.names[record.userSide]} (sen)`}
            <Captures info={captures?.[record.userSide]} you={!duo} />
          </div>
        </div>

        {wide ? (
          // Computer: everything at once on the right. On top the graph, the buttons and the moves (or the
          // details) in two tabs; below them the explanation of the move and the engine.
          <div className="review-panel">
            {graphArea}
            {nav}
            {analysis && tabs(['list', 'summary'], summaryOpen ? 'summary' : 'list')}
            {analysis && (
              <div className="review-tab-body">
                {summaryOpen ? (
                  <>
                    {!overBoard && summary}
                    {detailsArea}
                  </>
                ) : (
                  listArea
                )}
              </div>
            )}
            {!overBoard && !analysis && summary}
            {barArea}
            {engineArea}
          </div>
        ) : (
          // Phone: one part at a time under the board, the buttons always at the bottom.
          <div className="review-panel">
            {analysis ? (
              <>
                {tabs(['move', 'engine', 'graph', 'list', 'summary'], tab)}
                <div className="review-tab-body">
                  {tab === 'move' && barArea}
                  {tab === 'engine' && engineArea}
                  {tab === 'graph' && graphArea}
                  {tab === 'list' && listArea}
                  {tab === 'summary' && (
                    <>
                      {!overBoard && summary}
                      {detailsArea}
                    </>
                  )}
                </div>
                {nav}
              </>
            ) : (
              !overBoard && summary
            )}
          </div>
        )}
      </div>
    </div>
  )
}

/** A move with whose it is: "Sen · 12. Vxf7"; in two-player games with the player's name. */
function ownedTitle(module: GameModule, names: Record<Side, string> | null, move: MoveAnalysis): string {
  const owner = names ? names[move.side] : move.isUserMove ? 'Sen' : 'Rakip'
  return `${owner} · ${module.moveTitle(move.ply, move.side, move.label)}`
}

/**
 * The moves the user tried on the board, each judged like the game's moves (class, explanation and
 * score); tapping one shows the board after it.
 */
function TryBar({
  module,
  names,
  variation,
  evals,
  onPick,
  onLeave,
}: {
  module: GameModule
  /** Two-player games: the players' names. */
  names: Record<Side, string> | null
  variation: Variation
  /** The judgement of each tried move, null while the engine is still looking. */
  evals: (MoveAnalysis | null)[]
  onPick: (at: number) => void
  onLeave: () => void
}) {
  const last = variation.moves[variation.moves.length - 1]
  const shown = variation.at > 0 ? variation.moves[variation.at - 1] : null
  const judged = variation.at > 0 ? evals[variation.at - 1] : null
  const info = judged?.classification ? CLASSIFICATION_INFO[judged.classification] : null
  return (
    <section className="review-bar trying" aria-live="polite">
      <strong className="rb-title">Kendi denemen</strong>
      <div className="try-moves">
        <button type="button" className={`try-move start${variation.at === 0 ? ' on' : ''}`} onClick={() => onPick(0)}>
          Başlangıç
        </button>
        {variation.moves.map((move, i) => {
          const c = evals[i]?.classification
          return (
            <button key={i} type="button" className={`try-move${variation.at === i + 1 ? ' on' : ''}`} onClick={() => onPick(i + 1)}>
              <span className="player-dot small-dot" data-color={dotColor(module, move.side)} />
              {move.label}
              {c && (
                <span className={`class-icon small ci-${c}`} title={CLASSIFICATION_INFO[c].label} aria-label={CLASSIFICATION_INFO[c].label}>
                  {CLASS_GLYPHS[c]}
                </span>
              )}
            </button>
          )
        })}
      </div>
      {shown && judged && info && judged.classification ? (
        <div className={`try-eval ${info.className}`}>
          <div className="rb-head">
            <ClassIcon classification={judged.classification} />
            <strong className="rb-title">{ownedTitle(module, names, judged)}</strong>
            <span className={`rb-class c-${judged.classification}`}>{info.label}</span>
          </div>
          {judged.explanation && <p className="rb-text">{judged.explanation}</p>}
          <p className="rb-win">
            <EvalChange game={module} move={judged} change={isErrorClass(judged.classification)} player={names?.[judged.side]} />
          </p>
        </div>
      ) : (
        shown && <p className="rb-text try-wait">Değerlendiriliyor…</p>
      )}
      {last.ended && variation.at === variation.moves.length && (
        <p className="rb-text">{last.ended === 'win' ? 'Bu hamle oyunu kazandırıyor.' : last.ended === 'loss' ? 'Bu hamleyle oyun kaybediliyor.' : 'Bu hamleyle oyun berabere bitiyor.'}</p>
      )}
      <button type="button" className="rb-toggle" onClick={onLeave}>
        ← Oyuna dön
      </button>
    </section>
  )
}

/**
 * The engine's best moves for the board: the user's winning chances after each line and its first
 * moves. Tapping a line plays its first move on the board.
 */
function EngineLines({
  module,
  view,
  on,
  waiting,
  ended,
  position,
  turn,
  userSide,
  names,
  canPass,
  onToggle,
  onPlay,
}: {
  module: GameModule
  view: EngineView | null
  on: boolean
  waiting: boolean
  ended: boolean
  position: string
  turn: Side
  userSide: Side
  /** Two-player games: the players' names; the chances are then the player to move's. */
  names: Record<Side, string> | null
  canPass: boolean
  onToggle: () => void
  onPlay: (code: string) => boolean
}) {
  const lines = useMemo(
    () => (view ? view.lines.filter((line) => line.pv[0]).map((line) => describeLine(module, position, line, turn, names ? turn : userSide, names)) : []),
    [module, position, turn, userSide, names, view],
  )
  // Said only when there are no lines to show.
  let status = ''
  if (on && lines.length === 0) status = ended ? 'Oyun bitti' : waiting || !view || view.thinking ? 'Düşünüyor…' : 'Hamle yok'

  return (
    <section className="engine-panel" aria-label="Motorun önerileri">
      <div className="ep-head">
        <strong>Motor</strong>
        {status && <span className="ep-status">{status}</span>}
        {on && !ended && (
          <span className={`ep-turn${!names && turn === userSide ? ' mine' : ''}`}>
            {names ? `Sıra: ${names[turn]}` : turn === userSide ? 'Sıra sende' : 'Sıra rakipte'}
          </span>
        )}
        <button type="button" className={`ep-switch${on ? ' on' : ''}`} onClick={onToggle} aria-pressed={on}>
          {on ? 'Açık' : 'Kapalı'}
        </button>
      </div>
      {on &&
        lines.map((line, i) => (
          <button key={i} type="button" className="ep-line" onClick={() => onPlay(line.first)} title="İlk hamleyi tahtada oyna">
            <span className={`ep-win ${line.tone}`}>{line.win}</span>
            <span className="ep-moves">
              <strong>{line.labels[0]}</strong> {line.labels.slice(1).join(' ')}
              {line.mate && <em className="ep-mate"> · {line.mate}</em>}
            </span>
          </button>
        ))}
      {on && canPass && module.pass && (
        <button type="button" className="rb-toggle" onClick={() => onPlay(module.pass!.move)}>
          Pas geç
        </button>
      )}
    </section>
  )
}

/**
 * One engine line in words: its first moves, the user's chances after it, and a mate if there is one.
 * Two-player games pass the players' names (and the player to move as userSide).
 */
function describeLine(module: GameModule, position: string, line: EngineLine, turn: Side, userSide: Side, names: Record<Side, string> | null = null) {
  const labels: string[] = []
  let at = position
  for (const code of line.pv.slice(0, 6)) {
    const played = module.playAt(at, code)
    if (!played) break
    labels.push(played.label)
    at = played.position
    if (played.ended) break
  }
  const win = module.winPercent(line.score)
  const userWin = turn === userSide ? win : 100 - win
  // Chess shows the engine's points (+0.35, M3), like Chess.com; other games the user's chances.
  const score = module.pointScores ? evalText(evalFor(line.score, turn)) : `%${Math.round(userWin)}`
  let mate: string | null = null
  if (line.score.kind === 'mate' && module.id === 'chess') {
    const moves = Math.abs(line.score.value)
    if (names) mate = `${names[line.score.value > 0 ? turn : opposite(turn)]} ${moves} hamlede mat ediyor`
    else mate = (line.score.value > 0) === (turn === userSide) ? `${moves} hamlede mat ediyorsun` : `${moves} hamlede mat oluyorsun`
  }
  return {
    first: line.pv[0],
    labels: labels.length > 0 ? labels : [line.pv[0]],
    win: score,
    tone: userWin >= 60 ? 'good' : userWin <= 40 ? 'bad' : 'even',
    mate,
  }
}

/** The line under the title while the quick analysis is shown, and when the full one has replaced it. */
function AnalysisStatus({ analysis, job, upgraded }: { analysis: GameAnalysis | null; job: AnalysisJob | null; upgraded: boolean }) {
  if (upgraded && analysis && !analysis.quick) {
    return (
      <p className="review-status done" role="status">
        ✓ Ayrıntılı analiz bitti
      </p>
    )
  }
  if (!analysis?.quick) return null
  const pct = job && job.status === 'running' && job.total > 0 ? Math.round((job.done / job.total) * 100) : null
  let text = 'Ayrıntılı analiz sırada'
  if (job?.status === 'error') text = 'Ayrıntılı analiz yapılamadı'
  else if (pct !== null) text = `Ayrıntılı analiz: %${pct}`
  return (
    <p className="review-status" role="status">
      {text}
      {pct !== null && (
        <span className="review-status-bar" aria-hidden="true">
          <span style={{ width: `${pct}%` }} />
        </span>
      )}
    </p>
  )
}

/** Over the board: the user's accuracy and moves by class (each row jumps to such a move). */
function Summary({
  analysis,
  accuracy,
  players,
  progress,
  error,
  onRow,
  opening,
}: {
  analysis: GameAnalysis | null
  accuracy: GameAccuracy | null
  /** Two-player games: both players side by side, like Chess.com's game review. */
  players: { names: Record<Side, string>; colors: Record<Side, 'w' | 'b'> } | null
  progress: { done: number; total: number } | null
  error: string | null
  onRow: (classification: Classification, side?: Side) => void
  /** The known opening of the game, with a link to it in the openings. */
  opening: { name: string; href: string } | null
}) {
  if (!analysis) {
    const pct = progress && progress.total > 0 ? Math.round((progress.done / progress.total) * 100) : 0
    return (
      <section className="review-summary loading" aria-busy={!error}>
        {error ? (
          <p className="error-box">{error}</p>
        ) : (
          <>
            <div className="rs-accuracy">
              <strong>%{pct}</strong>
              <span>Analiz ediliyor…</span>
            </div>
            <div className="progress-bar" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
              <div style={{ width: `${pct}%` }} />
            </div>
          </>
        )}
      </section>
    )
  }

  const counts = analysis.summary.counts
  const openingLink = opening && (
    <a className="rs-opening" href={opening.href}>
      <span className="class-icon ci-book small" aria-hidden="true" />
      <strong>{opening.name}</strong>
    </a>
  )

  if (players) {
    // The first player's moves are the "user's" in the stored analysis, the second's the "opponent's".
    const of: Record<Side, Record<Classification, number>> = { w: counts, b: analysis.summary.opponentCounts ?? counts }
    const value = { w: accuracy?.user, b: accuracy?.opponent }
    const sides: Side[] = ['w', 'b']
    const countButton = (c: Classification, side: Side) => (
      <button
        type="button"
        className="rs-row rs-duo-count"
        onClick={() => onRow(c, side)}
        disabled={(of[side][c] ?? 0) === 0}
        aria-label={`${players.names[side]}: ${of[side][c] ?? 0} ${CLASSIFICATION_INFO[c].label}`}
      >
        <span className={`rs-count c-${c}`}>{of[side][c] ?? 0}</span>
      </button>
    )
    return (
      <section className="review-summary duo" aria-label="Oyun özeti">
        <div className="rs-duo-head">
          {sides.map((side) => (
            <span key={side} className="rs-player-name">
              <span className="player-dot" data-color={players.colors[side]} /> {players.names[side]}
            </span>
          ))}
        </div>
        <div className="rs-duo-accuracy">
          <strong>{value.w != null ? accuracyText(value.w) : '–'}</strong>
          <span>Doğruluk</span>
          <strong>{value.b != null ? accuracyText(value.b) : '–'}</strong>
        </div>
        {openingLink}
        {SUMMARY_GROUPS.map((group, i) => (
          <ul key={i} className="rs-group">
            {group
              .filter((c) => ALWAYS_LISTED.has(c) || (of.w[c] ?? 0) + (of.b[c] ?? 0) > 0)
              .map((c) => (
                <li key={c} className="rs-duo-row">
                  {countButton(c, 'w')}
                  <span className="rs-duo-label">
                    <ClassIcon classification={c} />
                    <span className="rs-label">{CLASSIFICATION_INFO[c].label}</span>
                  </span>
                  {countButton(c, 'b')}
                </li>
              ))}
          </ul>
        ))}
      </section>
    )
  }

  return (
    <section className="review-summary" aria-label="Oyun özeti">
      <div className="rs-accuracy">
        <strong>{accuracy?.user != null ? accuracyText(accuracy.user) : '–'}</strong>
        <span>Doğruluk{accuracy?.opponent != null && ` · rakip ${accuracyText(accuracy.opponent)}`}</span>
      </div>
      {openingLink}
      {SUMMARY_GROUPS.map((group, i) => (
        <ul key={i} className="rs-group">
          {group
            .filter((c) => ALWAYS_LISTED.has(c) || (counts[c] ?? 0) > 0)
            .map((c) => (
              <li key={c}>
                <button type="button" className="rs-row" onClick={() => onRow(c)} disabled={(counts[c] ?? 0) === 0}>
                  <ClassIcon classification={c} />
                  <span className={`rs-count c-${c}`}>{counts[c] ?? 0}</span>
                  <span className="rs-label">{CLASSIFICATION_INFO[c].label}</span>
                </button>
              </li>
            ))}
        </ul>
      ))}
    </section>
  )
}

/** Under the board: the move on the board, its class and what it did. */
function MoveBar({
  module,
  names,
  move,
  handOver,
  showBefore,
  onToggle,
}: {
  module: GameModule
  /** Two-player games: the players' names. */
  names: Record<Side, string> | null
  move: MoveAnalysis | null
  /** The computers' last move before the game was handed over. */
  handOver: boolean
  showBefore: boolean
  onToggle: () => void
}) {
  if (!move) {
    return (
      <section className="review-bar start">
        <strong className="rb-title">Oyunun başı</strong>
      </section>
    )
  }

  if (move.prep) {
    return (
      <section className="review-bar prep">
        <strong className="rb-title">Bilgisayar · {module.moveTitle(move.ply, move.side, move.label)}</strong>
        {handOver && <p className="rb-text">Oyun burada {names ? 'size' : 'sana'} geçti.</p>}
        <p className="rb-win">
          <EvalChange game={module} move={move} change={false} />
        </p>
      </section>
    )
  }
  const title = ownedTitle(module, names, move)
  if (!move.classification) {
    return (
      <section className="review-bar">
        <strong className="rb-title">{title}</strong>
        <p className="rb-text">Bu hamle değerlendirilemedi.</p>
      </section>
    )
  }

  const info = CLASSIFICATION_INFO[move.classification]
  const error = isErrorClass(move.classification)
  const userError = error && (Boolean(names) || move.isUserMove) && Boolean(move.bestMove)
  const reply = error && !move.isUserMove && move.replyMove ? module.playAt(move.after, move.replyMove)?.label : undefined

  return (
    <section className={`review-bar ${info.className}`} aria-live="polite">
      <div className="rb-head">
        <ClassIcon classification={move.classification} />
        <strong className="rb-title">{title}</strong>
        <span className={`rb-class c-${move.classification}`}>{info.label}</span>
      </div>
      {move.explanation && <p className="rb-text">{move.explanation}</p>}
      <p className="rb-win">
        <EvalChange game={module} move={move} change={error} player={names?.[move.side]} />
      </p>
      {userError && (
        <div className="rb-actions">
          <span className="rb-better">
            <span className="legend-dot best" /> Daha iyisi: <strong>{move.bestLabel}</strong>
          </span>
          <button type="button" className="rb-toggle" onClick={onToggle}>
            {showBefore ? 'Hamleden sonrasını göster' : 'Hamleden öncesini göster'}
          </button>
        </div>
      )}
      {reply && (
        <p className="rb-better">
          <span className="legend-dot best" /> En iyi cevap: <strong>{reply}</strong>
        </p>
      )}
    </section>
  )
}

/** Below the moves: the game's points and the user's errors by type (each player's, in two-player games). */
function Details({ module, analysis, record }: { module: GameModule; analysis: GameAnalysis; record: GameRecord }) {
  if (!record.twoPlayer) {
    return (
      <section className="review-details">
        <h2>⭐ {signed(gamePoints({ ...record, analysis }).total)} puan</h2>
        <h3>Hataların</h3>
        <ErrorTypes module={module} kinds={analysis.summary.errorTypes} />
      </section>
    )
  }
  const sides: Side[] = ['w', 'b']
  return (
    <section className="review-details">
      <h2>Hatalar</h2>
      {sides.map((side) => {
        const kinds: Record<string, number> = {}
        for (const move of analysis.moves) {
          const error = move.classification === 'mistake' || move.classification === 'blunder'
          if (move.side === side && error && move.errorType) kinds[move.errorType] = (kinds[move.errorType] ?? 0) + 1
        }
        return (
          <Fragment key={side}>
            <h3>
              <span className="player-dot" data-color={dotColor(module, side)} /> {record.names[side]}
            </h3>
            <ErrorTypes module={module} kinds={kinds} />
          </Fragment>
        )
      })}
    </section>
  )
}

/** Mistakes and blunders by type, the most frequent first. */
function ErrorTypes({ module, kinds }: { module: GameModule; kinds: Record<string, number> }) {
  const ids = module.errorTypes.map((t) => t.id)
  const types = sortedErrorTypes(kinds, ids)
  if (types.length === 0) return <p>Hiç hata yok</p>
  return (
    <ul className="error-type-list">
      {types.map(([type, count]) => (
        <li key={type}>
          {module.errorTypes.find((t) => t.id === type)?.label ?? type} <strong>{count}</strong>
        </li>
      ))}
    </ul>
  )
}

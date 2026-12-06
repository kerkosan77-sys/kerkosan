import { useEffect, useMemo, useState, type ReactNode } from 'react'
import Captures from './Captures'
import ClassIcon, { CLASS_GLYPHS } from './ClassIcon'
import EvalGraph from './EvalGraph'
import MoveList, { type MoveItem } from './MoveList'
import TopBar from './TopBar'
import { analysable } from '../core/analysable'
import { accuracyText, gameAccuracy, type GameAccuracy } from '../core/analysis/accuracy'
import { analysisVersion } from '../core/analysis/analyzeGame'
import { queueAnalysis, watchAnalysis, type AnalysisJob } from '../core/analysis/background'
import { cachedQuickAnalysis, quickAnalysis } from '../core/analysis/quick'
import { sortedErrorTypes } from '../core/analysis/summary'
import type { GameAnalysis, MoveAnalysis } from '../core/analysis/types'
import { CLASSIFICATION_INFO, isErrorClass, type Classification } from '../core/classify'
import { MODE_LABELS, OUTCOME_LABELS, dotColor, formatDate, modeSummary, opponentName, outcomeFor } from '../core/records'
import { gamePoints, signed } from '../core/stats/points'
import { PHASE_LABELS, type BoardMark, type GameModule, type GamePhase } from '../core/types'
import { getGame } from '../db/db'
import type { GameRecord, GameSource } from '../db/types'

/** The user's own inaccuracies, mistakes and blunders: shown from the position before, with arrows. */
const isFlagged = (move: MoveAnalysis | null): move is MoveAnalysis =>
  !!move && move.isUserMove && !!move.bestMove && isErrorClass(move.classification)
const isError = (move: MoveAnalysis) =>
  move.isUserMove && (move.classification === 'mistake' || move.classification === 'blunder')

const percent = (value: number | undefined) => `%${Math.round(value ?? 0)}`

/** The summary's rows: good moves, then errors. Rare classes are listed only when they happened. */
const SUMMARY_GROUPS: Classification[][] = [
  ['brilliant', 'great', 'best', 'excellent', 'good', 'forced'],
  ['inaccuracy', 'mistake', 'blunder'],
]
const ALWAYS_LISTED = new Set<Classification>(['best', 'excellent', 'good', 'inaccuracy', 'mistake', 'blunder'])

const PHASE_ORDER: GamePhase[] = ['opening', 'middlegame', 'endgame']

const SOURCE_LABELS: Record<GameSource, string> = { play: '', pgn: 'PGN', chesscom: 'Chess.com', sgf: 'SGF' }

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
  const [summaryOpen, setSummaryOpen] = useState(initialPly === undefined)
  /** The full analysis replaced the quick one while the user was looking. */
  const [upgraded, setUpgraded] = useState(false)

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

  const full = record?.analysis?.version === analysisVersion(module) ? record.analysis : null
  const analysis = full ?? quick
  const moves = analysis?.moves ?? []
  const moveCount = moves.length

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

  // The graph: the user's chances position by position, and where each part of the game begins.
  const graph = useMemo(() => {
    if (!analysis || analysis.moves.length === 0) return null
    const list = analysis.moves
    const values = [list[0].winBefore ?? 50]
    for (const move of list) values.push(move.winAfter ?? values[values.length - 1])
    const phases: { index: number; label: string }[] = []
    let reached = -1
    for (let i = 0; i <= list.length; i++) {
      const position = i < list.length ? list[i].before : list[list.length - 1].after
      const phase = module.phaseOf?.(position, i)
      const order = phase ? PHASE_ORDER.indexOf(phase) : 0
      if (order > reached) {
        reached = order
        phases.push({ index: i, label: PHASE_LABELS[phase ?? 'opening'] })
      }
    }
    const marks = list
      .filter((move) => move.isUserMove && isErrorClass(move.classification))
      .map((move) => ({
        index: move.ply + 1,
        className: move.classification!,
        title: `${module.moveTitle(move.ply, move.side, move.label)}: ${CLASSIFICATION_INFO[move.classification!].label}`,
      }))
    return { values, phases, marks }
  }, [analysis, module])

  function go(target: number) {
    setPly(Math.max(-1, Math.min(moveCount - 1, target)))
    setShowAfter(false)
    setSummaryOpen(false)
  }

  function nextError() {
    const next = moves.find((m) => m.ply > ply && isError(m)) ?? moves.find(isError)
    if (next) go(next.ply)
  }

  /** From a summary row: the next of the user's moves of that class. */
  function nextOfClass(classification: Classification) {
    const list = moves.filter((m) => m.isUserMove && m.classification === classification)
    const next = list.find((m) => m.ply > ply) ?? list[0]
    if (next) go(next.ply)
  }

  useEffect(() => {
    if (!analysis) return
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      if (target && ['INPUT', 'TEXTAREA'].includes(target.tagName)) return
      if (event.key === 'ArrowLeft') go(ply - 1)
      else if (event.key === 'ArrowRight') go(ply + 1)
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
      <div className="page">
        {topBar(`${module.name} · Analiz`)}
        <p className="muted center">Yükleniyor…</p>
      </div>
    )
  }

  if (record === null) {
    return (
      <div className="page">
        {topBar(`${module.name} · Analiz`)}
        <section className="card">
          <h2>Oyun bulunamadı</h2>
          <p className="muted">Bu oyun kayıtlı değil. Oyunlar listesine dönüp başka bir oyun seçebilirsin.</p>
        </section>
      </div>
    )
  }

  if (!analysis && !analysable(module, record.record)) {
    const points = gamePoints(record).total
    return (
      <div className="page">
        {topBar(`${module.name} · Analiz`)}
        <section className="card analysis-progress">
          <h2>
            {record.names.w} – {record.names.b}
          </h2>
          <p>{module.noAnalysisNote ?? 'Bu oyunun hamleleri analiz edilmiyor.'}</p>
          <p className="muted small">
            Sonuç: {OUTCOME_LABELS[outcomeFor(record.result, record.userSide)]} · {signed(points)} puan
          </p>
          <a className="btn" href={`#/${module.slug}/analiz`}>
            Oyunlara dön
          </a>
        </section>
      </div>
    )
  }

  const current = ply >= 0 && ply < moveCount ? moves[ply] : null
  const flagged = isFlagged(current)
  const showBefore = flagged && !showAfter

  let position = moves[0]?.before ?? firstPosition ?? ''
  let lastMove: string | null = null
  let marks: BoardMark[] = []
  if (current) {
    if (showBefore) {
      position = current.before
      lastMove = ply > 0 ? moves[ply - 1].code : null
      marks = [
        { kind: 'played', move: current.code },
        { kind: 'best', move: current.bestMove },
      ]
    } else {
      position = current.after
      lastMove = current.code
      // After the opponent's error: the user's best reply.
      if (!current.isUserMove && isErrorClass(current.classification) && current.replyMove) {
        marks = [{ kind: 'best', move: current.replyMove }]
      }
    }
  }
  // The position on the board, counted from the first one (0); the graph marks it.
  const index = current ? (showBefore ? ply : ply + 1) : 0

  const items: MoveItem[] = moves.map((move) => ({
    label: move.label,
    side: dotColor(module, move.side),
    badge: move.classification
      ? { text: CLASS_GLYPHS[move.classification], className: `class-icon ci-${move.classification}`, title: CLASSIFICATION_INFO[move.classification].label }
      : undefined,
  }))

  const outcome = outcomeFor(record.result, record.userSide)
  const opponentSide = record.userSide === 'w' ? 'b' : 'w'
  const captures = module.captures?.(position, moves.slice(0, index))
  const hasErrors = moves.some(isError)
  const source = SOURCE_LABELS[record.source]
  const meta = [formatDate(record.playedAt ?? record.createdAt), source || (record.mode ? MODE_LABELS[record.mode] : '')]
    .filter(Boolean)
    .join(' · ')
  // Tall boards carry the summary over them; wide ones (Mangala) have it below.
  const overBoard = !module.wideBoard

  const summary = (
    <Summary
      analysis={analysis}
      accuracy={accuracy}
      progress={quickProgress ?? (job && job.status === 'running' ? { done: job.done, total: job.total } : null)}
      error={!analysis && job?.status === 'error' ? (job.error ?? 'Analiz sırasında bir sorun oluştu.') : null}
      onRow={nextOfClass}
    />
  )

  return (
    <div className="page review-page">
      {topBar(`vs. ${opponentName(record)}`, <span className={`result-chip ${outcome}`}>{OUTCOME_LABELS[outcome]}</span>)}
      <AnalysisStatus analysis={analysis} job={job} upgraded={upgraded} />
      <div className={`review-layout${module.wideBoard ? ' wide' : ''}`}>
        <div className="review-main">
          <div className="player-tag review-tag">
            <span className="player-dot" data-color={dotColor(module, opponentSide)} />
            {record.names[opponentSide]}
            <Captures info={captures?.[opponentSide]} you={false} />
            <span className="review-meta">{meta}</span>
          </div>
          <div className="review-board">
            <Board id="review-board" position={position} perspective={record.userSide} interactive={false} lastMove={lastMove} marks={marks} />
            {overBoard && (summaryOpen || !analysis) && <div className="review-overlay">{summary}</div>}
          </div>
          <div className="player-tag review-tag">
            <span className="player-dot" data-color={dotColor(module, record.userSide)} />
            {record.names[record.userSide] === 'Sen' ? 'Sen' : `${record.names[record.userSide]} (sen)`}
            <Captures info={captures?.[record.userSide]} you />
          </div>
          {!overBoard && (summaryOpen || !analysis) && summary}
          {analysis && !summaryOpen && (
            <MoveBar module={module} move={current} showBefore={showBefore} onToggle={() => setShowAfter((value) => !value)} />
          )}
          {graph && <EvalGraph values={graph.values} current={index} marks={graph.marks} phases={graph.phases} onSelect={(i) => go(i - 1)} />}
          {analysis && (
            <nav className="review-nav" aria-label="Hamleler arasında gezin">
              <button type="button" className="review-icon-btn" onClick={() => go(-1)} disabled={ply < 0 && !summaryOpen} aria-label="Başa dön">
                ⏮
              </button>
              <button type="button" className="review-icon-btn" onClick={() => go(ply - 1)} disabled={ply < 0} aria-label="Önceki hamle">
                ◀
              </button>
              <button type="button" className="review-icon-btn" onClick={() => go(ply + 1)} disabled={ply >= moveCount - 1} aria-label="Sonraki hamle">
                ▶
              </button>
              <button type="button" className="review-icon-btn" onClick={() => go(moveCount - 1)} disabled={ply >= moveCount - 1} aria-label="Sona git">
                ⏭
              </button>
              <button
                type="button"
                className={`review-icon-btn summary-toggle${summaryOpen ? ' on' : ''}`}
                onClick={() => setSummaryOpen((open) => !open)}
                aria-pressed={summaryOpen}
              >
                Özet
              </button>
              {summaryOpen ? (
                <button type="button" className="review-main-btn" onClick={() => go(ply < 0 ? 0 : ply)}>
                  Hamle hamle incele
                </button>
              ) : (
                <button type="button" className="review-main-btn" onClick={nextError} disabled={!hasErrors}>
                  Sonraki hata
                </button>
              )}
            </nav>
          )}
        </div>

        {analysis && (
          <aside className="review-side">
            <MoveList layout={module.moveListLayout} moves={items} current={ply} onSelect={go} />
            <Details module={module} analysis={analysis} record={record} modeLine={modeSummary(record)} />
          </aside>
        )}
      </div>
    </div>
  )
}

/** The line under the title while the quick analysis is shown, and when the full one has replaced it. */
function AnalysisStatus({ analysis, job, upgraded }: { analysis: GameAnalysis | null; job: AnalysisJob | null; upgraded: boolean }) {
  if (upgraded && analysis && !analysis.quick) {
    return (
      <p className="review-status done" role="status">
        ✓ Ayrıntılı analiz bitti, sonuçlar güncellendi.
      </p>
    )
  }
  if (!analysis?.quick) return null
  const pct = job && job.status === 'running' && job.total > 0 ? Math.round((job.done / job.total) * 100) : null
  let text = 'Ayrıntılı analiz sırada.'
  if (job?.status === 'error') text = 'Ayrıntılı analiz yapılamadı; hızlı analiz gösteriliyor.'
  else if (pct !== null) text = `Ayrıntılı analiz sürüyor: %${pct}`
  return (
    <p className="review-status" role="status">
      <span className="review-status-tag">⚡ Hızlı analiz</span> {text}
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
  progress,
  error,
  onRow,
}: {
  analysis: GameAnalysis | null
  accuracy: GameAccuracy | null
  progress: { done: number; total: number } | null
  error: string | null
  onRow: (classification: Classification) => void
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
            <p className="rs-note">Hızlı analiz birkaç saniye sürer. Ayrıntılı analiz arka planda devam eder; sayfadan çıksan da kaydedilir.</p>
          </>
        )}
      </section>
    )
  }

  const counts = analysis.summary.counts
  return (
    <section className="review-summary" aria-label="Oyun özeti">
      <div className="rs-accuracy">
        <strong>{accuracy?.user != null ? accuracyText(accuracy.user) : '–'}</strong>
        <span>Doğruluğun{accuracy?.opponent != null && ` · rakibin ${accuracyText(accuracy.opponent)}`}</span>
      </div>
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
  move,
  showBefore,
  onToggle,
}: {
  module: GameModule
  move: MoveAnalysis | null
  showBefore: boolean
  onToggle: () => void
}) {
  if (!move) {
    return (
      <section className="review-bar start">
        <p className="rb-text">Oyunun başı. ▶ ile hamle hamle ilerle ya da grafikte bir yere dokun.</p>
      </section>
    )
  }

  const title = module.moveTitle(move.ply, move.side, move.label)
  const owner = move.isUserMove ? 'Senin hamlen' : 'Rakibin hamlesi'
  if (!move.classification) {
    return (
      <section className="review-bar">
        <div className="rb-head">
          <strong className="rb-title">{title}</strong>
        </div>
        <p className="rb-text">{owner}. Bu hamle değerlendirilemedi.</p>
      </section>
    )
  }

  const info = CLASSIFICATION_INFO[move.classification]
  const error = isErrorClass(move.classification)
  const userError = error && move.isUserMove && Boolean(move.bestMove)

  return (
    <section className={`review-bar ${info.className}`} aria-live="polite">
      <div className="rb-head">
        <ClassIcon classification={move.classification} />
        <strong className="rb-title">{title}</strong>
        <span className={`rb-class c-${move.classification}`}>{info.label}</span>
        <span className="rb-owner">{owner}</span>
      </div>
      {move.explanation && <p className="rb-text">{move.explanation}</p>}
      <p className="rb-win">
        Kazanma şansın:{' '}
        {error ? (
          <>
            {percent(move.winBefore)} → <strong>{percent(move.winAfter)}</strong>
          </>
        ) : (
          percent(move.winAfter)
        )}
      </p>
      {userError && showBefore && (
        <p className="arrow-legend small">
          <span className="legend-dot played" /> senin hamlen <span className="legend-dot best" /> daha iyisi: {move.bestLabel}
        </p>
      )}
      {userError && (
        <button type="button" className="rb-toggle" onClick={onToggle}>
          {showBefore ? 'Hamlenden sonraki pozisyonu göster' : 'Hamlenden önceki pozisyonu göster'}
        </button>
      )}
      {error && !move.isUserMove && move.replyMove && (
        <p className="arrow-legend small">
          <span className="legend-dot best first" /> yeşil işaret: senin en iyi cevabın
        </p>
      )}
    </section>
  )
}

/** Below the moves: points, the error types of the game and the puzzles it gave. */
function Details({ module, analysis, record, modeLine }: { module: GameModule; analysis: GameAnalysis; record: GameRecord; modeLine: string | null }) {
  const points = gamePoints({ ...record, analysis })
  const { counts, errorTypes, topErrorType, opponentCounts: opponent } = analysis.summary
  const errors = counts.mistake + counts.blunder
  const labelOf = (id: string) => module.errorTypes.find((t) => t.id === id)?.label ?? id
  const types = sortedErrorTypes(
    errorTypes,
    module.errorTypes.map((t) => t.id),
  )

  return (
    <section className="review-details">
      <h2>Oyun özeti</h2>
      {modeLine && <p className="muted small">{modeLine}</p>}
      <p>
        ⭐ Bu oyunun puanı{analysis.quick ? ' (yaklaşık)' : ''}: <strong>{signed(points.total)}</strong>{' '}
        <span className="muted small">
          (hamleler {signed(points.moves)}
          {points.result !== 0 && `, sonuç ${signed(points.result)}`})
        </span>
      </p>
      {opponent && (
        <p className="muted small">
          Rakibin: {opponent.inaccuracy} yanlışlık, {opponent.mistake} hata, {opponent.blunder} büyük hata.
        </p>
      )}
      {errors === 0 ? (
        <p>Bu oyunda hata ya da büyük hata yapmadın. Harika!</p>
      ) : (
        <>
          {topErrorType && (
            <p>
              En sık yaptığın hata türü: <strong>{labelOf(topErrorType)}</strong> ({errorTypes[topErrorType]} kez)
            </p>
          )}
          {types.length > 1 && (
            <ul className="error-type-list">
              {types.map(([type, count]) => (
                <li key={type}>
                  {labelOf(type)}: {count}
                </li>
              ))}
            </ul>
          )}
          <p className="muted small">
            {analysis.quick
              ? 'Hatalarından bulmacalar, ayrıntılı analiz bitince bulmaca bankana eklenir.'
              : `Bu oyundaki ${errors} hata ve büyük hata bulmaca bankana eklendi. Bulmaca bölümünde tekrar çözebilirsin.`}
          </p>
        </>
      )}
    </section>
  )
}

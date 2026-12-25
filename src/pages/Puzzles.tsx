import { useEffect, useMemo, useRef, useState } from 'react'
import NextStep, { FinishedStops } from '../components/NextStep'
import TopBar from '../components/TopBar'
import { useTraining } from '../components/useTraining'
import { EngineCancelledError } from '../core/engine'
import { checkAnswer, engineEvaluator } from '../core/puzzles/checkAnswer'
import { lineLabels } from '../core/analysis/evaluateMove'
import { quickSettings } from '../core/analysis/quick'
import { QUIET_RIGHT_MOVE, explainSolution, pointChangeText, preventionText, winChangeText } from '../core/puzzles/explainSolution'
import { explainTry } from '../core/puzzles/explainTry'
import { moveSound, sounds } from '../core/sound'
import { dayKey, mixedOrder, todaysPuzzles } from '../core/puzzles/daily'
import { boxCounts, duePuzzles, schedule } from '../core/puzzles/leitner'
import { mistakesToFix } from '../core/training/store'
import { PHASE_LABELS, type BoardMark, type GameModule, type GamePhase } from '../core/types'
import { autoSave } from '../core/cloud'
import { addAttempt, getGame, listPuzzles, savePuzzle } from '../db/db'
import type { AttemptResult, GameRecord, PuzzleRecord } from '../db/types'

type Phase = 'loading' | 'empty' | 'menu' | 'solving' | 'finished'
type Section = GamePhase | 'all'

const SECTIONS: { id: GamePhase; icon: string }[] = [
  { id: 'opening', icon: '🌱' },
  { id: 'middlegame', icon: '⚔️' },
  { id: 'endgame', icon: '🏁' },
]

/** "#/<oyun>/bulmaca": the puzzles made from the user's games; "/bulmaca/<oyunun kimliği>": one game's mistakes to fix. */
export default function Puzzles({ game, gameId }: { game: GameModule; gameId?: string }) {
  const [phase, setPhase] = useState<Phase>('loading')
  const [all, setAll] = useState<PuzzleRecord[]>([])
  const [queue, setQueue] = useState<PuzzleRecord[]>([])
  const [section, setSection] = useState<Section>('all')
  const [index, setIndex] = useState(0)
  const [results, setResults] = useState<AttemptResult[]>([])

  useEffect(() => {
    const engine = game.engine('coach')
    engine.start().catch(() => undefined)
    let alive = true
    listPuzzles(game.id).then((puzzles) => {
      if (!alive) return
      setAll(puzzles)
      if (gameId) {
        const list = mistakesToFix(puzzles, gameId)
        setQueue(list)
        setPhase(list.length > 0 ? 'solving' : 'finished')
      } else setPhase(puzzles.length === 0 ? 'empty' : 'menu')
    })
    return () => {
      alive = false
      engine.cancelAll()
    }
  }, [game, gameId])

  /** Puzzles saved before phases existed get theirs from the position. */
  const phaseOf = (puzzle: PuzzleRecord): GamePhase => puzzle.phase ?? game.phaseOf?.(puzzle.position, puzzle.ply) ?? 'middlegame'

  function begin(which: Section) {
    const now = Date.now()
    let list: PuzzleRecord[]
    if (which === 'all') {
      list = todaysPuzzles(all, now, game.id)
    } else {
      const pool = all.filter((p) => phaseOf(p) === which)
      const due = duePuzzles(pool, now)
      // Nothing due in this part: practise it anyway. Either way in today's mixed order.
      list = mixedOrder(due.length > 0 ? due : pool, `${dayKey(now)}|${game.id}|${which}`)
    }
    if (list.length === 0) return
    setSection(which)
    setQueue(list)
    setIndex(0)
    setResults([])
    setPhase('solving')
  }

  function handleReviewed(updated: PuzzleRecord, result: AttemptResult) {
    setResults((list) => [...list, result])
    setAll((list) => list.map((p) => (p.id === updated.id ? updated : p)))
  }

  function next() {
    if (index + 1 >= queue.length) setPhase('finished')
    else setIndex(index + 1)
  }

  let content
  if (phase === 'loading') {
    content = <p className="center">Yükleniyor…</p>
  } else if (phase === 'empty') {
    content = <EmptyBank game={game} />
  } else if (phase === 'menu') {
    content = <SectionMenu game={game} puzzles={all} phaseOf={phaseOf} onStart={begin} />
  } else if (phase === 'finished' && gameId) {
    content = <FixedScreen game={game} results={results} />
  } else if (phase === 'finished') {
    content = <FinishedScreen game={game} section={section} results={results} onBack={() => setPhase('menu')} />
  } else {
    const puzzle = queue[index]
    return (
      <div className="page">
        {gameId ? (
          <TopBar title={`Hatanı düzelt ${index + 1} / ${queue.length}`} />
        ) : (
          <TopBar title={`Bulmaca ${index + 1} / ${queue.length}`} onBack={() => setPhase('menu')} backLabel="Bölümler" />
        )}
        <PuzzleSolver
          key={puzzle.id}
          game={game}
          puzzle={puzzle}
          isLast={index + 1 >= queue.length}
          onReviewed={handleReviewed}
          onNext={next}
        />
      </div>
    )
  }

  return (
    <div className="page fit-page">
      <TopBar title={gameId ? 'Hatanı düzelt' : `${game.name} · Bulmaca`} />
      {content}
    </div>
  )
}

/**
 * Today's puzzles (due ones, topped up with others picked for today, all mixed), then the three
 * sections (opening, middlegame, endgame) with how many puzzles each has and how many are due.
 */
function SectionMenu({
  game,
  puzzles,
  phaseOf,
  onStart,
}: {
  game: GameModule
  puzzles: PuzzleRecord[]
  phaseOf: (puzzle: PuzzleRecord) => GamePhase
  onStart: (section: Section) => void
}) {
  const now = Date.now()
  const today = todaysPuzzles(puzzles, now, game.id).length
  return (
    <div className="narrow fit-body">
      <section className="card">
        {today > 0 ? (
          <>
            <h2>Bugün {today} bulmaca seni bekliyor</h2>
            <button type="button" className="btn primary big" onClick={() => onStart('all')}>
              Başla
            </button>
          </>
        ) : (
          <h2>Bugünlük bulmacaların bitti</h2>
        )}
      </section>

      <div className="section-cards scroll-list">
        {SECTIONS.map(({ id, icon }) => {
          const pool = puzzles.filter((p) => phaseOf(p) === id)
          const due = duePuzzles(pool, now).length
          return (
            <button key={id} type="button" className="section-card" disabled={pool.length === 0} onClick={() => onStart(id)}>
              <span className="section-icon" aria-hidden="true">
                {icon}
              </span>
              <strong className="section-text">{PHASE_LABELS[id]}</strong>
              {due > 0 && <span className="count-badge">{due}</span>}
            </button>
          )
        })}
      </div>

      <BoxOverview puzzles={puzzles} />
    </div>
  )
}

// ---------------------------------------------------------------------------

type Status = 'ready' | 'checking' | 'wrong' | 'solved' | 'failed'

interface SolverProps {
  game: GameModule
  puzzle: PuzzleRecord
  isLast: boolean
  onReviewed: (updated: PuzzleRecord, result: AttemptResult) => void
  onNext: () => void
}

function PuzzleSolver({ game, puzzle, isLast, onReviewed, onNext }: SolverProps) {
  const Board = game.Board
  const startMove = puzzle.prevMove ?? null
  const [source, setSource] = useState<GameRecord | null>(null)
  const [status, setStatus] = useState<Status>('ready')
  /** Wrong tries so far; the hint comes after the third. */
  const [wrongs, setWrongs] = useState(0)
  const [position, setPosition] = useState(puzzle.position)
  const [lastMove, setLastMove] = useState<string | null>(startMove)
  const [answerLabel, setAnswerLabel] = useState<string | null>(null)
  const [wrongMove, setWrongMove] = useState<string | null>(null)
  const [isBest, setIsBest] = useState(true)
  /** The accepted answer is as good as the best move (not just a good one). */
  const [equal, setEqual] = useState(true)
  /** Why the last try was not accepted; stays until the next move. */
  const [wrongText, setWrongText] = useState<string | null>(null)
  // One evaluator per puzzle: the best move's position is searched once, not again with every try.
  const evaluate = useMemo(() => engineEvaluator(game, game.engine('coach'), game.analysisDepth), [game, puzzle.id])
  const [error, setError] = useState<string | null>(null)
  const alive = useRef(true)
  const timer = useRef<number | undefined>(undefined)

  useEffect(() => {
    alive.current = true
    getGame(puzzle.gameId).then((found) => alive.current && setSource(found ?? null))
    return () => {
      alive.current = false
      window.clearTimeout(timer.current)
    }
  }, [puzzle.gameId])

  async function finish(result: AttemptResult) {
    const now = Date.now()
    const next = schedule(puzzle, result === 'correct' ? 'correct' : 'wrong', now)
    const updated: PuzzleRecord = { ...puzzle, ...next, lastReviewedAt: now }
    await savePuzzle(updated)
    await addAttempt({ gameType: game.id, puzzleId: puzzle.id, at: now, result })
    // Saved to Google Drive a moment later (a run of puzzles goes together).
    void autoSave()
    onReviewed(updated, result)
  }

  function resetBoard() {
    setPosition(puzzle.position)
    setLastMove(startMove)
  }

  function revealSolution(wrong: string | null) {
    window.clearTimeout(timer.current)
    setWrongMove(wrong)
    resetBoard()
    setStatus('failed')
    void finish('failed')
  }

  async function judge(move: string, wrongsSoFar: number) {
    try {
      const verdict = await checkAnswer(game, puzzle, move, evaluate)
      if (!alive.current) return
      setAnswerLabel(verdict.label)
      if (verdict.correct) {
        sounds.good()
        setIsBest(verdict.isBest)
        setEqual(verdict.equal)
        setWrongText(null)
        setStatus('solved')
        await finish(wrongsSoFar === 0 ? 'correct' : 'hint')
      } else {
        // As many tries as needed; the board goes back after a moment.
        sounds.bad()
        setWrongMove(move)
        setWrongText(verdict.label ? explainTry(game, puzzle, move, verdict.label, verdict.why) : null)
        setStatus('wrong')
        timer.current = window.setTimeout(() => {
          resetBoard()
          setWrongs(wrongsSoFar + 1)
          setStatus('ready')
        }, 900)
      }
    } catch (e) {
      if (!alive.current || e instanceof EngineCancelledError) return
      setError('Hamle kontrol edilemedi. Tekrar dene.')
      resetBoard()
      setStatus('ready')
    }
  }

  function handleMove(move: string): boolean {
    if (status !== 'ready') return false
    const played = game.playAt(puzzle.position, move)
    if (!played) return false
    setError(null)
    setWrongText(null)
    setPosition(played.position)
    setLastMove(move)
    moveSound(game.id, played.label, game.stonesPlaced?.(puzzle.position, move))
    setStatus('checking')
    void judge(move, wrongs)
    return true
  }

  const hint = game.puzzleHint(puzzle)
  const HINT_AFTER = 3
  const showHint = wrongs >= HINT_AFTER && (status === 'ready' || status === 'checking')
  const done = status === 'solved' || status === 'failed'

  let marks: BoardMark[] = []
  if (status === 'failed') {
    marks = [{ kind: 'best', move: puzzle.bestMove }]
    if (wrongMove) marks.unshift({ kind: 'played', move: wrongMove })
  } else if (showHint) {
    marks = hint.marks
  }

  const others = puzzle.candidates.filter((c) => c.move !== puzzle.bestMove)

  return (
    <div className={game.wideBoard ? 'game-layout wide' : 'game-layout'}>
      <div className="board-column">
        <Board
          id="puzzle-board"
          position={position}
          perspective={puzzle.userSide}
          interactive={status === 'ready'}
          onMove={handleMove}
          lastMove={lastMove}
          marks={marks}
        />
      </div>

      <aside className="side-panel">
        <section className={`puzzle-card panel-scroll ${status}`}>
          {!done && (
            <>
              <h2>{game.sideLabels[puzzle.userSide]} oynar: en iyi hamleyi bul</h2>
              {status === 'checking' && <p>Kontrol ediliyor…</p>}
              {(status === 'wrong' || status === 'ready') && wrongText && <p className="feedback wrong">{wrongText}</p>}
              {status === 'wrong' && answerLabel && !wrongText && <p className="feedback wrong">{answerLabel} olmadı.</p>}
              {showHint && <p className="feedback hint">{hint.text}</p>}
              {error && <p className="error-box">{error}</p>}
            </>
          )}

          {status === 'solved' && answerLabel && (
            <>
              <h2 className="feedback-title correct">Doğru! ✓</h2>
              <p>
                <strong>{answerLabel}</strong>{' '}
                {isBest
                  ? 'en iyi hamleydi.'
                  : equal
                    ? `de en iyisi kadar iyi. Motorun önerisi: ${puzzle.bestLabel}.`
                    : `iyi bir hamle, aynı işi görüyor. Motorun önerisi ${puzzle.bestLabel} biraz daha iyiydi.`}
              </p>
            </>
          )}

          {status === 'failed' && <h2 className="feedback-title failed">Çözüm: {puzzle.bestLabel}</h2>}

          {done && (
            <>
              <SolutionExplanation game={game} puzzle={puzzle} source={source} />
              {others.length > 0 && <p>Diğer iyi hamleler: {others.map((c) => c.label).join(', ')}</p>}
            </>
          )}
        </section>

        <div className="button-row">
          {done ? (
            <>
              <button type="button" className="btn primary" onClick={onNext}>
                {isLast ? 'Bitir' : 'Sonraki bulmaca'}
              </button>
              <a className="btn" href={`#/${game.slug}/analiz/${puzzle.gameId}/${puzzle.ply}`}>
                Oyunda gör
              </a>
            </>
          ) : (
            <button type="button" className="btn" disabled={status === 'checking' || status === 'wrong'} onClick={() => revealSolution(null)}>
              Çözümü göster
            </button>
          )}
        </div>
      </aside>
    </div>
  )
}

// ---------------------------------------------------------------------------

/** How many puzzles are in each repetition box (a puzzle moves up a box when it is solved). */
function BoxOverview({ puzzles }: { puzzles: PuzzleRecord[] }) {
  return (
    <div className="box-overview">
      {boxCounts(puzzles).map((count, i) => (
        <div key={i} className="box-cell">
          <strong>{count}</strong>
          <span>Kutu {i + 1}</span>
        </div>
      ))}
    </div>
  )
}

function PlayLinks({ game }: { game: GameModule }) {
  return (
    <div className="button-row">
      <a className="btn primary" href={`#/${game.slug}/oyna`}>
        Oyun oyna
      </a>
      <a className="btn" href={`#/${game.slug}/analiz`}>
        Oyun analiz et
      </a>
    </div>
  )
}

function EmptyBank({ game }: { game: GameModule }) {
  return (
    <section className="card center-card">
      <div className="big-icon" aria-hidden="true">
        🧩
      </div>
      <h2>Henüz bulmacan yok</h2>
      <PlayLinks game={game} />
    </section>
  )
}

function FinishedScreen({ game, section, results, onBack }: { game: GameModule; section: Section; results: AttemptResult[]; onBack: () => void }) {
  const firstTry = results.filter((r) => r === 'correct').length
  return (
    <section className="card center-card">
      <div className="big-icon" aria-hidden="true">
        🎉
      </div>
      <h2>{section === 'all' ? 'Günün bulmacaları bitti!' : `${PHASE_LABELS[section]} bulmacaları bitti!`}</h2>
      <p>
        İlk denemede: <strong>{firstTry}</strong> / {results.length}
      </p>
      <div className="button-row">
        <button type="button" className="btn primary" onClick={onBack}>
          Bölümlere dön
        </button>
        <a className="btn" href={`#/${game.slug}/oyna`}>
          Oyun oyna
        </a>
      </div>
    </section>
  )
}

/** After the mistakes of a game: how it went, and what comes next. */
function FixedScreen({ game, results }: { game: GameModule; results: AttemptResult[] }) {
  // Read again: what was known before still has these mistakes as the next step.
  const [training, fresh] = useTraining(game)
  const firstTry = results.filter((r) => r === 'correct').length
  return (
    <section className="card center-card">
      <div className="big-icon" aria-hidden="true">
        🔧
      </div>
      <h2>{results.length > 0 ? 'Hatalarının üstünden geçtin' : 'Düzeltilecek hata kalmadı'}</h2>
      {results.length > 0 && (
        <p>
          İlk denemede: <strong>{firstTry}</strong> / {results.length}
        </p>
      )}
      {game.training ? (
        training &&
        fresh && (
          <>
            <FinishedStops training={training} />
            <NextStep game={game} training={training} parts />
          </>
        )
      ) : (
        <div className="button-row">
          <a className="btn primary" href={`#/${game.slug}/oyna`}>
            Yeni oyun
          </a>
          <a className="btn" href={`#/${game.slug}/bulmaca`}>
            Bulmacalar
          </a>
        </div>
      )}
    </section>
  )
}

/** After a puzzle: why the game's move was bad, what the right move does, and how much it kept. */
function SolutionExplanation({ game, puzzle, source }: { game: GameModule; puzzle: PuzzleRecord; source: GameRecord | null }) {
  const facts = game.describeMove?.(puzzle.position, puzzle.bestMove)?.text ?? null
  const text = explainSolution(puzzle.explanation, facts)
  const original = source?.analysis?.moves.find((m) => m.ply === puzzle.ply)
  const percentChange = winChangeText(original?.winBefore, original?.winAfter)
  // Chess says it in points, like Chess.com (analyses saved before points were stored say it in percent).
  const change =
    percentChange && game.pointScores && original?.evalBefore && original.evalAfter ? pointChangeText(original.evalBefore, original.evalAfter) : percentChange
  // How the game goes on after the right move, so its point can be seen move by move; and the
  // opponent's best reply to the game's move, which the right move does not allow.
  const [line, setLine] = useState<string[] | null>(null)
  const [stopped, setStopped] = useState<{ text: string | null; reply?: string } | null>(null)
  useEffect(() => {
    let alive = true
    const engine = game.engine('coach')
    const { depth, maxMs } = quickSettings(game)
    const after = game.playAt(puzzle.position, puzzle.bestMove)
    const mistake = game.playAt(puzzle.position, puzzle.playedMove)
    ;(async () => {
      if (after && !after.ended) {
        const lines = await engine.analyze(after.position, { depth, multiPV: 1, maxMs: maxMs ?? 1500 })
        if (alive && lines[0]) setLine(lineLabels(game, after.position, lines[0].pv, 3))
      }
      // A move that took or missed something needs no "what it stops" (the mistake says it).
      if (!mistake || mistake.ended || mistake.turn === puzzle.userSide || puzzle.errorType.startsWith('missed')) {
        if (alive) setStopped({ text: null })
        return
      }
      const reply = (await engine.analyze(mistake.position, { depth, multiPV: 1, maxMs: maxMs ?? 1500 }))[0]?.pv[0]
      if (!alive) return
      const replyLabel = reply ? game.moveLabel(mistake.position, reply) : undefined
      setStopped({
        text: reply && replyLabel ? preventionText(puzzle.bestLabel, replyLabel, game.describeMove?.(mistake.position, reply)?.text ?? null) : null,
        reply: replyLabel,
      })
    })().catch(() => alive && setStopped({ text: null }))
    return () => {
      alive = false
    }
  }, [game, puzzle])
  // Nothing to say about the right move itself: what it stops is its point.
  const right = text.right ?? stopped?.text ?? (stopped ? QUIET_RIGHT_MOVE : '…')
  return (
    <div className="solution-explain">
      <h3>Oyundaki hatan</h3>
      <p>
        <strong>{puzzle.playedLabel}</strong>: {text.mistake}
      </p>
      <h3>Doğru hamle ne işe yarıyor?</h3>
      <p>
        <strong>{puzzle.bestLabel}</strong>: {right}
      </p>
      {/* Said with the right move's own facts, unless the mistake's text already names that reply. */}
      {text.right && stopped?.text && stopped.reply && !text.mistake.includes(stopped.reply) && <p>{stopped.text}</p>}
      {line && line.length > 0 && (
        <p>
          Devamı: {puzzle.bestLabel} {line.join(' ')}
        </p>
      )}
      {change && <p className="solution-change">{change}</p>}
    </div>
  )
}

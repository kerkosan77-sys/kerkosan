import { useEffect, useMemo, useRef, useState } from 'react'
import StopParts from '../components/StopParts'
import TopBar from '../components/TopBar'
import { autoSave } from '../core/cloud'
import { EngineCancelledError } from '../core/engine'
import { engineEvaluator } from '../core/puzzles/checkAnswer'
import { explainTry } from '../core/puzzles/explainTry'
import { schedule } from '../core/puzzles/leitner'
import { moveSound, sounds } from '../core/sound'
import { stepLink } from '../core/training/links'
import { refreshPreparing } from '../core/training/prepare'
import { statFor } from '../core/training/profile'
import { LESSON_PASS, PRACTICE_PASS } from '../core/training/roadmap'
import { TEST, buildSession, buildTest, canResume, type RunningStep, type SessionRule } from '../core/training/session'
import { loadTraining, saveSession, saveTest, stageOf, type Training } from '../core/training/store'
import type { Exercise, Topic, TrainingKit } from '../core/training/types'
import type { BoardMark, GameModule } from '../core/types'
import { addAttempt, clearSavedSession, listPuzzles, loadExerciseStock, loadSavedSession, savePuzzle, saveSavedSession } from '../db/db'
import type { PuzzleRecord } from '../db/types'

/** Wrong tries after which the solution may be shown. */
const TRIES = 2
/** How deep an answer the exercise does not know is searched. */
const JUDGE_DEPTH = 12

interface Session {
  steps: RunningStep[]
  stage: 1 | 2
  /** Where it starts: later than the first step when it was left in the middle. */
  index: number
  /** Exercise -> solved on the first try. */
  results: Map<string, boolean>
  /** The puzzles behind the exercises from the user's own games. */
  puzzles: Map<string, PuzzleRecord>
}

const puzzleKey = (exercise: Exercise) => (exercise.own ? `${exercise.own.gameId}:${exercise.own.ply}` : '')

/** "#/<oyun>/calisma/<konu>": a lesson or practice made for the user; "/calisma/test": the short test. */
export default function TrainingPage({ game, topicId }: { game: GameModule; topicId: string }) {
  /** Another session at the same address. */
  const [round, setRound] = useState(0)
  return <TrainingRun key={round} game={game} topicId={topicId} onAgain={() => setRound(round + 1)} />
}

function TrainingRun({ game, topicId, onAgain }: { game: GameModule; topicId: string; onAgain: () => void }) {
  const kit = game.training!
  const topic = kit.topics.find((entry) => entry.id === topicId) ?? null
  const [session, setSession] = useState<Session | null>(null)
  const [index, setIndex] = useState(0)
  const [results, setResults] = useState<Map<string, boolean>>(new Map())
  const [after, setAfter] = useState<Training | null>(null)
  const [finished, setFinished] = useState(false)

  useEffect(() => {
    let alive = true
    const engine = game.engine('coach')
    engine.start().catch(() => undefined)
    prepareSession(game, kit, topic).then((made) => {
      if (!alive) return
      setIndex(made.index)
      setResults(made.results)
      setSession(made)
    })
    return () => {
      alive = false
      engine.cancelAll()
    }
  }, [game, kit, topic])

  const title = topic?.title ?? 'Seni tanıyalım'
  const backTo = `${game.slug}/harita`

  if (!session) {
    return (
      <div className="page fit-page">
        <TopBar title={title} backTo={backTo} backLabel="Yol haritası" />
        <p className="center">Hazırlanıyor…</p>
      </div>
    )
  }

  if (!session.steps.some(({ step }) => step.kind === 'exercise')) {
    return (
      <div className="page fit-page">
        <TopBar title={title} backTo={backTo} backLabel="Yol haritası" />
        <section className="card center-card">
          <h2>Bu ders şu an açılamadı</h2>
          <div className="button-row">
            <button type="button" className="btn primary" onClick={() => window.location.reload()}>
              Tekrar dene
            </button>
          </div>
        </section>
      </div>
    )
  }

  const right = [...results.values()].filter(Boolean).length
  if (finished) {
    return (
      <div className="page fit-page">
        <TopBar title={title} backTo={backTo} backLabel="Yol haritası" />
        <Result game={game} topic={topic} stage={session.stage} right={right} total={results.size} training={after} onAgain={onAgain} />
      </div>
    )
  }

  const { step, again } = session.steps[index]

  async function finish(all: Map<string, boolean>) {
    setFinished(true)
    const ids = [...all.keys()]
    const at = Date.now()
    if (topic) {
      const solved = [...all.values()].filter(Boolean).length
      await saveSession(game, topic, { at, stage: session!.stage, right: solved, total: all.size }, ids)
    } else {
      const topics: Record<string, { right: number; total: number }> = {}
      for (const entry of session!.steps) {
        if (entry.step.kind !== 'exercise' || entry.again) continue
        const sum = (topics[entry.step.exercise.topic] ??= { right: 0, total: 0 })
        sum.total++
        if (all.get(entry.step.exercise.id)) sum.right++
      }
      await saveTest(game, topics, ids)
    }
    await clearSavedSession(game.id)
    setAfter(await loadTraining(game))
    void autoSave()
    void refreshPreparing(game)
  }

  /** Goes on; an exercise that went wrong at first comes back once at the end (not in the test). */
  function next(firstTry: boolean | null) {
    let all = results
    let steps = session!.steps
    if (step.kind === 'exercise' && !again && firstTry !== null) {
      all = new Map(results).set(step.exercise.id, firstTry)
      setResults(all)
      if (!firstTry && topic) steps = [...steps, { step, again: true }]
    }
    if (steps !== session!.steps) setSession({ ...session!, steps })
    if (index + 1 >= steps.length) return void finish(all)
    setIndex(index + 1)
    // Left here (a call, the app closed), it goes on with the next step.
    void saveSavedSession(game.id, { topic: topic?.id ?? TEST, stage: session!.stage, steps, index: index + 1, results: [...all], at: Date.now() })
  }

  return (
    <div className="page">
      <TopBar title={title} backTo={backTo} backLabel="Yol haritası" />
      {step.kind === 'rule' ? (
        <RuleStep key={index} game={game} kit={kit} rule={step.rule} dots={<Dots steps={session.steps} index={index} />} onNext={() => next(null)} />
      ) : (
        <ExerciseStep
          key={index}
          game={game}
          kit={kit}
          exercise={step.exercise}
          again={again ?? false}
          puzzle={session.puzzles.get(puzzleKey(step.exercise)) ?? null}
          dots={<Dots steps={session.steps} index={index} />}
          onNext={next}
        />
      )}
    </div>
  )
}

/**
 * Puts a session together from the user's analysis, the exercises prepared for them and the shipped
 * ones; one left in the middle goes on instead.
 */
async function prepareSession(game: GameModule, kit: TrainingKit, topic: Topic | null): Promise<Session> {
  // Without the shipped exercises a session is made of what is on the device.
  const [training, stock, pool, bank, left] = await Promise.all([
    loadTraining(game),
    loadExerciseStock(game.id),
    kit.pool().catch(() => []),
    listPuzzles(game.id),
    loadSavedSession(game.id),
  ])
  const puzzles = new Map(bank.map((puzzle) => [puzzle.id, puzzle]))
  const state = training!.state
  const id = topic?.id ?? TEST
  const stage = stageOf(training!.map, id)
  if (canResume(left, id, stage, Date.now())) return { steps: left.steps, stage, puzzles, index: left.index, results: new Map(left.results) }
  const start = { index: 0, results: new Map<string, boolean>() }
  if (!topic) return { steps: buildTest(kit, pool, state.seen, Math.random).map((step) => ({ step })), stage, puzzles, ...start }
  const steps = buildSession({ kit, topic, stage, stat: statFor(training!.profile, topic.id), state, stock, pool, random: Math.random })
  return {
    stage,
    puzzles,
    ...start,
    steps: steps.map((step) => {
      if (step.kind !== 'exercise' || step.exercise.kind !== 'move') return { step }
      // The puzzle made from the same mistake knows more right answers.
      const puzzle = puzzles.get(puzzleKey(step.exercise))
      if (!puzzle) return { step }
      const exercise: Exercise = {
        ...step.exercise,
        best: puzzle.bestMove,
        good: [...new Set([puzzle.bestMove, ...puzzle.candidates.map((candidate) => candidate.move)])],
        ...(puzzle.prevMove ? { lastMove: puzzle.prevMove } : {}),
      }
      return { step: { kind: 'exercise', exercise } }
    }),
  }
}

function Dots({ steps, index }: { steps: RunningStep[]; index: number }) {
  return (
    <div className="lesson-steps" aria-label={`Adım ${index + 1} / ${steps.length}`}>
      {steps.map((_, i) => (
        <span key={i} className={`lesson-dot${i < index ? ' past' : ''}${i === index ? ' current' : ''}`} />
      ))}
    </div>
  )
}

/** The rule against the user's habit, shown on a solved position. */
function RuleStep({ game, kit, rule, dots, onNext }: { game: GameModule; kit: TrainingKit; rule: SessionRule; dots: React.ReactNode; onNext: () => void }) {
  const Board = game.Board
  const { example } = rule
  return (
    <div className={game.wideBoard ? 'game-layout wide' : 'game-layout'}>
      <div className="board-column">
        {example && (
          <Board
            id="training-board"
            position={example.position}
            perspective={example.side}
            interactive={false}
            lastMove={example.lastMove ?? null}
            marks={kit.solutionMarks(example)}
          />
        )}
      </div>
      <aside className="side-panel">
        {dots}
        <div className="panel-scroll">
          <section className="lesson-text-card task rule-card">
            <strong className="lesson-task-label">Kural</strong>
            <p>{rule.text}</p>
          </section>
        </div>
        <div className="button-row lesson-buttons">
          <button type="button" className="btn primary" onClick={onNext}>
            Devam →
          </button>
        </div>
      </aside>
    </div>
  )
}

type Status = 'try' | 'checking' | 'wrong' | 'solved' | 'shown'

interface Feedback {
  text: string
  tone: 'good' | 'bad' | 'hint' | 'shown'
}

function ExerciseStep({
  game,
  kit,
  exercise,
  again,
  puzzle,
  dots,
  onNext,
}: {
  game: GameModule
  kit: TrainingKit
  exercise: Exercise
  again: boolean
  puzzle: PuzzleRecord | null
  dots: React.ReactNode
  onNext: (firstTry: boolean) => void
}) {
  const Board = game.Board
  const start = exercise.lastMove ?? null
  const [status, setStatus] = useState<Status>('try')
  const [wrongs, setWrongs] = useState(0)
  const [position, setPosition] = useState(exercise.position)
  const [lastMove, setLastMove] = useState<string | null>(start)
  const [feedback, setFeedback] = useState<Feedback | null>(null)
  /** Touch questions: the square touched last. */
  const [touched, setTouched] = useState<string | null>(null)
  const evaluate = useMemo(() => engineEvaluator(game, game.engine('coach'), Math.min(game.analysisDepth, JUDGE_DEPTH)), [game, exercise])
  const alive = useRef(true)
  const timer = useRef<number | undefined>(undefined)
  const said = useRef<HTMLParagraphElement>(null)

  // On small screens the text under the board scrolls: what was just said is always in view.
  useEffect(() => {
    said.current?.scrollIntoView({ block: 'nearest' })
  }, [feedback])

  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
      window.clearTimeout(timer.current)
    }
  }, [])

  const later = (work: () => void, ms: number) => {
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => alive.current && work(), ms)
  }

  /** The user's own mistake replayed is also that puzzle's repetition. */
  function settle(right: boolean) {
    if (!puzzle || exercise.kind !== 'move' || again) return
    const now = Date.now()
    void savePuzzle({ ...puzzle, ...schedule(puzzle, right ? 'correct' : 'wrong', now), lastReviewedAt: now })
    void addAttempt({ gameType: game.id, puzzleId: puzzle.id, at: now, result: right ? 'correct' : 'failed' })
  }

  function wrong(text: string) {
    sounds.bad()
    setFeedback({ text, tone: 'bad' })
    setWrongs((count) => count + 1)
    setStatus('wrong')
  }

  function touch(square: string) {
    if (status !== 'try') return
    const text = kit.tapText(exercise, square)
    setTouched(square)
    if (exercise.squares?.includes(square)) {
      sounds.good()
      setFeedback({ text, tone: 'good' })
      setStatus('solved')
      return
    }
    wrong(text)
    later(() => {
      setTouched(null)
      setStatus('try')
    }, 700)
  }

  function back() {
    setPosition(exercise.position)
    setLastMove(start)
    setStatus('try')
  }

  async function judge(move: string) {
    try {
      const verdict = await kit.judge(exercise, move, evaluate)
      if (!alive.current) return
      if (verdict.correct) {
        sounds.good()
        const facts = game.describeMove?.(exercise.position, move)?.text
        const better = verdict.equal || !exercise.best ? '' : ` En iyisi ${game.moveLabel(exercise.position, exercise.best)} idi.`
        setFeedback({ text: `Doğru! ${verdict.label}${facts ? `: ${facts}` : ''}${better}`, tone: 'good' })
        setStatus('solved')
        settle(wrongs === 0)
        return
      }
      if (verdict.retry) {
        setFeedback({ text: verdict.text ?? '', tone: 'hint' })
        setStatus('wrong')
      } else {
        const known = {
          position: exercise.position,
          userSide: exercise.side,
          bestMove: exercise.best ?? '',
          bestLabel: exercise.best ? game.moveLabel(exercise.position, exercise.best) : '',
        }
        wrong(verdict.text ?? explainTry(game, known, move, verdict.label ?? '', verdict.why))
      }
      later(back, 1100)
    } catch (error) {
      if (!alive.current || error instanceof EngineCancelledError) return
      setFeedback({ text: 'Hamle kontrol edilemedi. Tekrar dene.', tone: 'hint' })
      back()
    }
  }

  function play(move: string): boolean {
    if (status !== 'try') return false
    const played = game.playAt(exercise.position, move)
    if (!played) return false
    setPosition(played.position)
    setLastMove(move)
    moveSound(game.id, played.label, game.stonesPlaced?.(exercise.position, move))
    setStatus('checking')
    void judge(move)
    return true
  }

  function show() {
    window.clearTimeout(timer.current)
    setPosition(exercise.position)
    setLastMove(start)
    setTouched(null)
    setStatus('shown')
    settle(false)
    if (exercise.kind === 'tap') {
      setFeedback({ text: kit.tapText(exercise, exercise.squares?.[0] ?? '').replace(/^Doğru! /, ''), tone: 'shown' })
      return
    }
    const best = exercise.best!
    const facts = game.describeMove?.(exercise.position, best)?.text
    setFeedback({ text: `${game.moveLabel(exercise.position, best)}${facts ? `: ${facts}` : ''}`, tone: 'shown' })
    later(() => {
      const played = game.playAt(exercise.position, best)
      if (!played) return
      setPosition(played.position)
      setLastMove(best)
    }, 1300)
  }

  const done = status === 'solved' || status === 'shown'
  let marks: BoardMark[] = []
  if (exercise.kind === 'tap') {
    if (done) marks = kit.solutionMarks(exercise)
    else if (touched) marks = [{ kind: 'danger', square: touched }]
  } else if (status === 'shown' && position === exercise.position) {
    marks = kit.solutionMarks(exercise)
  }

  return (
    <div className={game.wideBoard ? 'game-layout wide' : 'game-layout'}>
      <div className="board-column">
        <Board
          id="training-board"
          position={position}
          perspective={exercise.side}
          interactive={status === 'try' && exercise.kind === 'move'}
          onMove={play}
          onSquare={exercise.kind === 'tap' ? touch : undefined}
          lastMove={lastMove}
          marks={marks}
        />
      </div>

      <aside className="side-panel">
        {dots}
        <div className="panel-scroll">
          <section className="lesson-text-card task">
            {exercise.own && <strong className="lesson-task-label">Kendi oyunun</strong>}
            <p>{kit.question(exercise)}</p>
          </section>
          {feedback && (
            <p ref={said} className={`lesson-feedback ${feedback.tone}`}>
              {feedback.text}
            </p>
          )}
          {status === 'checking' && <p className="lesson-feedback hint checking">Kontrol ediliyor…</p>}
        </div>
        <div className="button-row lesson-buttons">
          {!done && wrongs >= TRIES && (
            <button type="button" className="btn" disabled={status === 'checking'} onClick={show}>
              Çözümü göster
            </button>
          )}
          <button type="button" className="btn primary" disabled={!done} onClick={() => onNext(status === 'solved' && wrongs === 0)}>
            Devam →
          </button>
        </div>
      </aside>
    </div>
  )
}

/** How it went, how far the stop is, and what comes next. */
function Result({
  game,
  topic,
  stage,
  right,
  total,
  training,
  onAgain,
}: {
  game: GameModule
  topic: Topic | null
  stage: 1 | 2
  right: number
  total: number
  training: Training | null
  /** Starts another session here. */
  onAgain: () => void
}) {
  const stop = topic && training?.map.stops.find((entry) => entry.topic.id === topic.id)
  const passed = total === 0 || right / total >= (stage === 1 ? LESSON_PASS : PRACTICE_PASS)
  const next = training && stepLink(game, training.next)
  const heading = !topic ? 'Haritan hazır' : passed ? (stage === 1 ? 'Ders bitti' : 'Pekiştirdin') : 'Biraz daha çalışalım'
  return (
    <section className="card center-card">
      <div className="big-icon" aria-hidden="true">
        {!topic ? '🗺️' : passed ? '🎉' : '💪'}
      </div>
      <h2>{topic ? `${heading}: ${topic.title}` : heading}</h2>
      <p>
        İlk denemede <strong>{right}</strong> / {total}
      </p>
      {stop && <StopParts stop={stop} labels />}
      <div className="button-row">
        {!topic ? (
          <a className="btn primary" href={`#/${game.slug}/harita`}>
            Yol haritanı gör
          </a>
        ) : (
          <>
            {next &&
              // The same topic again is this very address: a link to it would do nothing.
              (next.href === window.location.hash ? (
                <button type="button" className="btn primary" onClick={onAgain}>
                  {passed ? next.action : 'Yeni sorularla tekrar'}
                </button>
              ) : (
                <a className="btn primary" href={next.href}>
                  {next.action}
                </a>
              ))}
            <a className="btn" href={`#/${game.slug}/harita`}>
              Yol haritası
            </a>
          </>
        )}
      </div>
    </section>
  )
}

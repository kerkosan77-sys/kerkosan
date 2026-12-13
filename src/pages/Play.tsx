import { useEffect, useRef, useState } from 'react'
import Captures from '../components/Captures'
import EvalBar from '../components/EvalBar'
import EvalChange from '../components/EvalChange'
import MoveList from '../components/MoveList'
import Toggle from '../components/Toggle'
import TopBar from '../components/TopBar'
import { useLiveCoach, type LiveCoach } from '../components/useLiveCoach'
import { holdAnalysis, queueAnalysis, watchAnalysis, type AnalysisJob } from '../core/analysis/background'
import { autoSave } from '../core/cloud'
import { evalBarText, evalWords } from '../core/evalScore'
import { CLASSIFICATION_INFO, isErrorClass } from '../core/classify'
import { moveSound, sounds } from '../core/sound'
import { cachedProgress, loadProgress } from '../core/stats/homeCache'
import { pointsTotal, signed } from '../core/stats/points'
import { WINDOW, WINS_NEEDED, levelFromGames, nextLevelText, type BotLevel } from '../core/stats/level'
import { EngineCancelledError } from '../core/engine'
import { prepareStart } from '../core/phaseStart'
import { MODE_LABELS, START_PHASE_LABELS, dotColor, lossResult, newId, playerName, resignation, startNote } from '../core/records'
import { opposite, type CoachWarning, type GameEnd, type GameModule, type GamePhase, type Level, type MoveRecord, type Side } from '../core/types'
import {
  clearSavedPlay,
  listGames,
  loadGameSettings,
  loadSavedPlay,
  saveGame,
  saveGameSettings,
  saveSavedPlay,
} from '../db/db'
import type { CoachStats, GameRecord, GameSettings, Opponent, PlayMode, SavedPlay } from '../db/types'
import { navigate } from '../router'

const MIN_THINK_MS = 450

const OPPONENT_OPTIONS: { value: Opponent; label: string }[] = [
  { value: 'computer', label: '🤖 Bilgisayar' },
  { value: 'friend', label: '👥 İki kişi' },
]

const NO_STATS: CoachStats = { warnings: 0, takebacks: 0 }

interface StartOptions {
  side: Side
  level: number
  mode: PlayMode
  record?: string
  startedAt?: number
  stats?: CoachStats
  /** Two people on this device: their names. */
  duo?: Record<Side, string> | null
  /** Started from a later part of the game: the computers' moves at the start. */
  prep?: Prep | null
}

/** A game started from a later part: how many moves the computers played to get there. */
interface Prep {
  plies: number
  phase: GamePhase
}

/** The computers playing up to the part of the game the user chose. */
interface Preparing {
  phase: Exclude<GamePhase, 'opening'>
  /** The side shown at the bottom. */
  perspective: Side
  plies: number
  position: string
  lastMove: string | null
  error: string | null
}

const START_OPTIONS: { value: GamePhase; label: string; note: string }[] = [
  { value: 'opening', label: 'Oyun başı', note: 'Oyun en baştan başlar.' },
  {
    value: 'middlegame',
    label: 'Oyun ortası',
    note: 'İki bilgisayar oyunu baştan oynar; oyun ortasında, denk bir pozisyonda sıra sana geçer. Onların hamleleri puanına sayılmaz.',
  },
  {
    value: 'endgame',
    label: 'Oyun sonu',
    note: 'İki bilgisayar taşlar azalana kadar oynar; oyun sonunda, denk bir pozisyonda sıra sana geçer. Hazırlamak birkaç saniye sürebilir.',
  },
]

const MODE_OPTIONS: { value: PlayMode; icon: string; title: string; text: string }[] = [
  {
    value: 'learn',
    icon: '🎓',
    title: 'Öğrenme modu',
    text: 'Koç her hamleden önce kısa bir not verir, hamleleri analiz eder ve kimin önde olduğunu gösterir. Bir şey kaptıracak bir hamlede seni uyarır; hamleni geri alabilirsin.',
  },
  {
    value: 'play',
    icon: '♟',
    title: 'Oynama modu',
    text: 'Yardım yok, gerçek bir oyun gibi. Oyun yine kaydedilir ve analiz edilebilir.',
  },
]

type Phase = 'loading' | 'setup' | 'preparing' | 'playing'

function levelOf(game: GameModule, id: number): Level {
  return game.levels.find((level) => level.id === id) ?? game.levels[0]
}

export default function Play({ game }: { game: GameModule }) {
  const engine = game.engine('play')
  const Board = game.Board
  const [phase, setPhase] = useState<Phase>('loading')
  const [settings, setSettings] = useState<GameSettings | null>(null)
  const [saved, setSaved] = useState<SavedPlay | null>(null)

  const stateRef = useRef<unknown>(game.newState())
  const userSideRef = useRef<Side>('w')
  const levelRef = useRef(game.defaultLevel)
  const startedAtRef = useRef(Date.now())
  // The mode is fixed for a game once it starts, so its saved data stays meaningful.
  const modeRef = useRef<PlayMode>('learn')
  const statsRef = useRef<CoachStats>({ warnings: 0, takebacks: 0 })
  // The finished game as saved, so end-of-game corrections (Go dead stones) can update it.
  const savedRecordRef = useRef<GameRecord | null>(null)
  /** Two people on this device: their names (null against the computer). Fixed for a game once it starts. */
  const duoRef = useRef<Record<Side, string> | null>(null)
  const [duo, setDuo] = useState<Record<Side, string> | null>(null)
  /** Started from a later part: the computers' moves at the start. Fixed for a game once it starts. */
  const prepRef = useRef<Prep | null>(null)
  const [prep, setPrep] = useState<Prep | null>(null)
  const [preparing, setPreparing] = useState<Preparing | null>(null)
  const prepareAbort = useRef<AbortController | null>(null)

  // Bumped after every move so effects and rendering see the new state in stateRef.
  const [version, setVersion] = useState(0)
  const [gameMode, setGameMode] = useState<PlayMode>('learn')
  const [userSide, setUserSide] = useState<Side>('w')
  const [levelId, setLevelId] = useState(game.defaultLevel)
  const [thinking, setThinking] = useState(false)
  const [end, setEnd] = useState<GameEnd | null>(null)
  const [savedGameId, setSavedGameId] = useState<string | null>(null)
  const [engineState, setEngineState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [errorText, setErrorText] = useState<string | null>(null)
  const [confirmResign, setConfirmResign] = useState(false)
  const [confirmPass, setConfirmPass] = useState(false)
  /** Learning mode: the warning about the user's last move (the move is played anyway; it can be taken back). */
  const [lastWarning, setLastWarning] = useState<CoachWarning | null>(null)
  /** Bumped whenever the warning shown would no longer fit (new move, take-back, new game). */
  const warningToken = useRef(0)
  /** The state before each move of this game, newest last: "Geri al" goes back through them. */
  const undoStack = useRef<unknown[]>([])
  const [gameKey, setGameKey] = useState(0)
  /** Go, learning mode: the likely territory is shown on the board. */
  const [showTerritory, setShowTerritory] = useState(false)
  /** The bot level the player summary suggests (marked in the level list). */
  const [suggested, setSuggested] = useState<number | null>(null)
  const [endJob, setEndJob] = useState<AnalysisJob | null>(null)
  /** The points total and level after the finished game, and the level before it. */
  const [endRank, setEndRank] = useState<EndRank | null>(null)
  /** The finished game (with its analysis) was saved to Google Drive. */
  const [cloudSaved, setCloudSaved] = useState(false)

  // While a game is on, earlier games' analyses wait (the computer and the coach need the engines).
  useEffect(() => {
    if ((phase === 'playing' && !end) || phase === 'preparing') return holdAnalysis()
  }, [phase, end])

  // Leaving the page stops the computers preparing a game.
  useEffect(() => () => prepareAbort.current?.abort(), [])

  // The finished game is analysed in the background; its puzzles are saved by themselves.
  useEffect(() => {
    setEndJob(null)
    setEndRank(null)
    setCloudSaved(false)
    if (!savedGameId) return
    let alive = true
    const stop = watchAnalysis(savedGameId, (job) => {
      setEndJob(job)
      if (job.status === 'error') void autoSave()
      if (job.status !== 'done' && job.status !== 'unsupported') return
      // The finished game and its analysis go to Google Drive by themselves.
      void autoSave().then((saved) => alive && setCloudSaved(saved))
      // Two-player games change neither the points nor the level.
      if (duoRef.current) return
      listGames(game.id)
        .then((games) => {
          if (!alive) return
          const { total } = pointsTotal(games)
          const state = levelFromGames(games, Math.max(...game.levels.map((l) => l.id)))
          const nameOf = (id: number) => game.levels.find((l) => l.id === id)?.name ?? `${id}. düzey`
          setEndRank({ text: rankText(total, state, nameOf), up: state.level > state.previous })
        })
        .catch(() => undefined)
    })
    return () => {
      alive = false
      stop()
    }
  }, [savedGameId, game])

  // Learning mode: the coach's own engine looks at every position as the game goes.
  const liveState = stateRef.current
  // Boards the engine cannot judge (Go 13×13 and 19×19): no move analysis and no advantage bar.
  const judged = !game.canAnalyse || game.canAnalyse(game.position(liveState))
  const coachOn = phase === 'playing' && gameMode === 'learn' && !!settings?.liveAnalysis && engineState === 'ready' && judged
  // The side at the bottom of the board: the user, or in two-player games the first player (the board never turns).
  const perspective: Side = duo ? 'w' : userSide
  const coach = useLiveCoach({
    game,
    enabled: coachOn,
    gameKey,
    history: game.history(liveState),
    position: game.position(liveState),
    turn: game.turn(liveState),
    userSide: perspective,
    bothPlayers: Boolean(duo),
    startPly: prep?.plies ?? 0,
  })

  useEffect(() => {
    let alive = true
    Promise.all([loadGameSettings(game.id, game.defaultLevel), loadSavedPlay(game.id)]).then(([loaded, play]) => {
      if (!alive) return
      setSettings(loaded)
      setSaved(play ?? null)
      setPhase('setup')
    })
    // The bot to suggest comes from the stored player summary (reading every game again would be slow).
    const known = cachedProgress(game.id)
    if (known) setSuggested(known.summary.recommended)
    else
      loadProgress(game)
        .then((progress) => alive && setSuggested(progress.summary.recommended))
        .catch(() => undefined)
    engine
      .start()
      .then(() => alive && setEngineState('ready'))
      .catch((error: Error) => {
        if (!alive) return
        setEngineState('error')
        setErrorText(error.message)
      })
    return () => {
      alive = false
      engine.cancelAll()
    }
  }, [game, engine])

  function updateSettings(patch: Partial<GameSettings>) {
    if (!settings) return
    const next = { ...settings, ...patch }
    setSettings(next)
    void saveGameSettings(game.id, next)
  }

  function persist() {
    void saveSavedPlay(game.id, {
      record: game.stateToRecord(stateRef.current),
      userSide: userSideRef.current,
      level: levelRef.current,
      startedAt: startedAtRef.current,
      mode: modeRef.current,
      coachStats: { ...statsRef.current },
      ...(duoRef.current ? { twoPlayer: true, names: duoRef.current } : {}),
      ...(prepRef.current ? { prepPlies: prepRef.current.plies, startPhase: prepRef.current.phase } : {}),
    })
  }

  function startGame({ side, level, mode, record, startedAt = Date.now(), stats = NO_STATS, duo = null, prep = null }: StartOptions) {
    let state: unknown
    try {
      state = record ? game.stateFromRecord(record) : game.newState({ boardSize: settings?.boardSize })
    } catch {
      state = game.newState({ boardSize: settings?.boardSize })
    }
    engine.cancelAll()
    void engine.newGame().catch(() => undefined)

    stateRef.current = state
    userSideRef.current = side
    levelRef.current = level
    startedAtRef.current = startedAt
    modeRef.current = mode
    statsRef.current = { ...stats }
    duoRef.current = duo
    prepRef.current = prep

    setDuo(duo)
    setPrep(prep)
    setPreparing(null)
    setGameMode(mode)
    setUserSide(side)
    setLevelId(level)
    setEnd(null)
    setSavedGameId(null)
    savedRecordRef.current = null
    setConfirmResign(false)
    setConfirmPass(false)
    clearWarning()
    undoStack.current = []
    setThinking(false)
    setSaved(null)
    setGameKey((k) => k + 1)
    setShowTerritory(false)
    setVersion((v) => v + 1)
    setPhase('playing')
    persist()
  }

  function handleStart() {
    if (!settings) return
    if (settings.opponent === 'friend') {
      const names = { w: playerName(settings.playerNames, 'w', game.sideLabels), b: playerName(settings.playerNames, 'b', game.sideLabels) }
      // Two players with the same name could not be told apart in the analysis.
      if (names.w === names.b) names.b = `${names.b} 2`
      begin({ side: 'w', level: settings.level, mode: settings.mode, duo: names })
      return
    }
    const choice = settings.sideChoice
    const side: Side = choice === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : choice
    begin({ side, level: settings.level, mode: settings.mode })
  }

  /** Starts the game, from the start or (games with phaseStart) from the part the user chose. */
  function begin(options: StartOptions) {
    const start = settings?.startPhase
    if (!game.phaseStart || !game.phaseOf || !start || start === 'opening') {
      startGame(options)
      return
    }
    void prepare(options, start)
  }

  /** Two computers play up to the chosen part of the game, then the game is handed over. */
  async function prepare(options: StartOptions, phase: Exclude<GamePhase, 'opening'>) {
    prepareAbort.current?.abort()
    const controller = new AbortController()
    prepareAbort.current = controller
    const first = game.newState()
    const perspective: Side = options.duo ? 'w' : options.side
    setPreparing({ phase, perspective, plies: 0, position: game.position(first), lastMove: null, error: null })
    setPhase('preparing')
    // The board follows the computers' game, redrawn now and then rather than after every move.
    let shown = 0
    try {
      await engine.start()
      engine.cancelAll()
      const prepared = await prepareStart(game, engine, {
        phase,
        turn: options.duo ? undefined : options.side,
        signal: controller.signal,
        onMove: (state, plies) => {
          const now = performance.now()
          if (now - shown < 120) return
          shown = now
          const history = game.history(state)
          setPreparing((current) =>
            current && { ...current, plies, position: game.position(state), lastMove: history[history.length - 1]?.code ?? null },
          )
        },
      })
      if (controller.signal.aborted) return
      startGame({ ...options, record: game.stateToRecord(prepared.state), prep: { plies: prepared.plies, phase } })
    } catch (error) {
      if (controller.signal.aborted || error instanceof EngineCancelledError) return
      const text = error instanceof Error ? error.message : 'Pozisyon hazırlanamadı.'
      setPreparing((current) => current && { ...current, error: text })
    }
  }

  function cancelPrepare() {
    prepareAbort.current?.abort()
    prepareAbort.current = null
    engine.cancelAll()
    setPreparing(null)
    setPhase('setup')
  }

  /** How the game stands: the end, if over. Two-player games are told for the winner, by name. */
  function endOf(state: unknown): GameEnd | null {
    const names = duoRef.current
    if (!names) return game.end(state, userSideRef.current)
    const plain = game.end(state, 'w')
    if (!plain || plain.result === '1/2-1/2') return plain && { ...plain, outcome: 'draw' }
    const winner: Side = plain.result === '1-0' ? 'w' : 'b'
    const told = winner === 'w' ? plain : (game.end(state, 'b') ?? plain)
    return { ...told, outcome: 'win', title: `${names[winner]} kazandı!` }
  }

  /** Two-player games: the player to move gives up, or both agree to a draw. */
  function endByPlayers(loser: Side | null) {
    const names = duoRef.current
    if (!names) return
    setConfirmResign(false)
    if (loser === null) {
      void finish({ result: '1/2-1/2', outcome: 'draw', title: 'Berabere', detail: 'Oyuncular oyunu berabere bitirdi.' })
      return
    }
    void finish({
      result: lossResult(loser),
      outcome: 'win',
      title: `${names[opposite(loser)]} kazandı!`,
      detail: `${names[loser]} teslim oldu.`,
    })
  }

  async function finish(ending: GameEnd) {
    setEnd(ending)
    if (ending.outcome === 'win') window.setTimeout(sounds.good, 250)
    else if (ending.outcome === 'loss') window.setTimeout(sounds.bad, 250)
    setConfirmResign(false)
    setConfirmPass(false)
    clearWarning()
    engine.cancelAll()
    await clearSavedPlay(game.id)

    // Re-read the state: the user may already have corrected the count while this was saving.
    const state = stateRef.current
    // Nothing to keep before the players' first move (the computers' moves alone are no game).
    if (game.history(state).length <= (prepRef.current?.plies ?? 0)) return
    const result = (game.end(state, userSideRef.current) ?? ending).result
    const side = userSideRef.current
    const bot = `${game.engineName} (${levelOf(game, levelRef.current).name})`
    const duoNames = duoRef.current
    const names = duoNames ?? (side === 'w' ? { w: 'Sen', b: bot } : { w: bot, b: 'Sen' })
    const record: GameRecord = {
      id: newId(),
      gameType: game.id,
      createdAt: Date.now(),
      source: 'play',
      record: game.stateToRecord(state, { names, result, date: new Date(startedAtRef.current) }),
      userSide: duoNames ? 'w' : side,
      names,
      result,
      ...(duoNames ? { twoPlayer: true } : { level: levelRef.current }),
      ...(prepRef.current ? { prepPlies: prepRef.current.plies, startPhase: prepRef.current.phase } : {}),
      mode: modeRef.current,
      ...(modeRef.current === 'learn' ? { coachStats: { ...statsRef.current } } : {}),
    }
    await saveGame(record)
    savedRecordRef.current = record
    setSavedGameId(record.id)
    void queueAnalysis(game, record.id)
  }

  /** Go: the user taps a group after the game to count it as dead (or alive again). */
  function toggleDead(square: string) {
    if (!game.scoring) return
    const next = game.scoring.toggle(stateRef.current, square)
    if (!next) return
    const ending = endOf(next)
    if (!ending) return
    stateRef.current = next
    setEnd(ending)
    setVersion((v) => v + 1)
    const saved = savedRecordRef.current
    if (saved) {
      const updated: GameRecord = {
        ...saved,
        record: game.stateToRecord(next, { names: saved.names, result: ending.result, date: new Date(startedAtRef.current) }),
        result: ending.result,
        analysis: undefined,
      }
      savedRecordRef.current = updated
      void saveGame(updated).then(() => queueAnalysis(game, updated.id))
    }
  }

  function applyMove(move: string): boolean {
    const next = game.play(stateRef.current, move)
    if (next === null) return false
    undoStack.current.push(stateRef.current)
    stateRef.current = next
    const played = game.history(next)
    const last = played[played.length - 1]
    moveSound(game.id, last?.label, last && game.stonesPlaced?.(last.before, last.code))
    setVersion((v) => v + 1)
    const ending = endOf(next)
    if (ending) void finish(ending)
    else persist()
    return true
  }

  function clearWarning() {
    warningToken.current++
    setLastWarning(null)
  }

  /** Learning mode: the coach's warning for a move that gives something away (null when it is safe or the warning is off). */
  function warningFor(move: string, before: unknown = stateRef.current): CoachWarning | null {
    if (modeRef.current !== 'learn' || !settings?.dangerWarning) return null
    return game.coachWarning(before, move)
  }

  function handleUserMove(move: string): boolean {
    if (phase !== 'playing' || end || thinking) return false
    const state = stateRef.current
    // Two players: whoever's turn it is moves on this device.
    if (!duoRef.current && game.turn(state) !== userSideRef.current) return false
    // The move is played right away; a risky one gets a short warning and can be taken back.
    if (!applyMove(move)) return false
    clearWarning()
    // The check is worked out just after the move is drawn, so the board never waits for it.
    const token = warningToken.current
    window.setTimeout(() => {
      if (token !== warningToken.current) return
      const warning = warningFor(move, state)
      if (!warning || token !== warningToken.current) return
      statsRef.current.warnings++
      setLastWarning(warning)
    }, 30)
    return true
  }

  /**
   * Takes back the user's last move (and the computer's reply), even while the computer is thinking.
   * Two-player games: the last move, whoever made it.
   */
  function takeBack() {
    if (phase !== 'playing' || end) return
    const stack = undoStack.current
    let target: unknown = duoRef.current ? (stack.pop() ?? null) : null
    while (target === null && stack.length > 0) {
      const earlier = stack.pop()!
      if (game.turn(earlier) === userSideRef.current) {
        target = earlier
        break
      }
    }
    if (target === null) return
    engine.cancelAll()
    stateRef.current = target
    statsRef.current.takebacks++
    clearWarning()
    setThinking(false)
    setConfirmPass(false)
    setShowTerritory(false)
    setVersion((v) => v + 1)
    persist()
  }

  // Computer's turn (possibly several moves in a row in games with extra turns).
  useEffect(() => {
    if (phase !== 'playing' || end || engineState !== 'ready' || duo) return
    const state = stateRef.current
    if (game.turn(state) === userSide || game.end(state, userSide)) return

    let cancelled = false
    const started = performance.now()
    setThinking(true)
    engine
      .chooseMove(game.position(state), levelId)
      .then(async (move) => {
        const wait = Math.max(MIN_THINK_MS, game.computerDelayMs) - (performance.now() - started)
        if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait))
        if (cancelled) return
        setThinking(false)
        if (move) applyMove(move)
      })
      .catch((error: unknown) => {
        if (cancelled || error instanceof EngineCancelledError) return
        setThinking(false)
        setErrorText(error instanceof Error ? error.message : 'Bilgisayar hamle bulamadı.')
      })
    return () => {
      cancelled = true
    }
    // applyMove only touches refs and state setters, so it is intentionally not a dependency.
  }, [version, phase, end, engineState, userSide, levelId, game, engine, duo])

  const title = `${game.name} · Oyna`

  if (phase === 'loading' || !settings) {
    return (
      <div className="page">
        <TopBar title={title} />
        <p className="muted center">Yükleniyor…</p>
      </div>
    )
  }

  if (phase === 'setup') {
    const friend = settings.opponent === 'friend'
    let savedSummary: string | null = null
    if (saved) {
      try {
        const history = game.history(game.stateFromRecord(saved.record))
        const last = history[history.length - 1]
        savedSummary = last ? `Son hamle: ${game.moveTitle(history.length - 1, last.side, last.label)}` : 'Henüz hamle yok'
      } catch {
        savedSummary = null
      }
    }
    return (
      <div className="page">
        <TopBar title={title} />
        <div className="setup">
          {saved && savedSummary && (
            <section className="card resume-card">
              <h2>Yarım kalan bir oyunun var</h2>
              <p className="muted">
                {savedSummary} ·{' '}
                {saved.twoPlayer && saved.names
                  ? `İki kişi: ${saved.names.w} – ${saved.names.b}`
                  : `${levelOf(game, saved.level).name} · ${game.sideLabels[saved.userSide]}`}{' '}
                · {MODE_LABELS[saved.mode ?? 'learn']}
                {saved.prepPlies && saved.startPhase ? ` · ${START_PHASE_LABELS[saved.startPhase]}` : ''}
              </p>
              <div className="button-row">
                <button
                  type="button"
                  className="btn primary"
                  onClick={() =>
                    startGame({
                      side: saved.userSide,
                      level: saved.level,
                      mode: saved.mode ?? 'learn',
                      record: saved.record,
                      startedAt: saved.startedAt,
                      stats: saved.coachStats,
                      duo: saved.twoPlayer && saved.names ? saved.names : null,
                      prep: saved.prepPlies && saved.startPhase ? { plies: saved.prepPlies, phase: saved.startPhase } : null,
                    })
                  }
                >
                  Devam et
                </button>
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    setSaved(null)
                    void clearSavedPlay(game.id)
                  }}
                >
                  Sil
                </button>
              </div>
            </section>
          )}

          {game.rules && (
            <details className="card rules-card" open={!saved}>
              <summary>{game.rules.title}</summary>
              <ol>
                {game.rules.items.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ol>
            </details>
          )}

          <section className="card">
            <h2>Kiminle oynayacaksın?</h2>
            <div className="segmented two" role="radiogroup" aria-label="Kiminle oynayacaksın?">
              {OPPONENT_OPTIONS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  role="radio"
                  aria-checked={(settings.opponent ?? 'computer') === option.value}
                  className={(settings.opponent ?? 'computer') === option.value ? 'selected' : ''}
                  onClick={() => updateSettings({ opponent: option.value })}
                >
                  {option.label}
                </button>
              ))}
            </div>
            {friend && <p className="muted small opponent-note">Aynı cihazda sırayla oynarsınız: hamlesini yapan, cihazı diğerine verir.</p>}
          </section>

          {friend && <PlayerNames game={game} settings={settings} onChange={updateSettings} />}

          {!friend && (
          <section className="card">
            <h2>Zorluk</h2>
            <div className="level-list">
              {game.levels.map((level) => (
                <label key={level.id} className={`level-option${settings.level === level.id ? ' selected' : ''}`}>
                  <input
                    type="radio"
                    name="level"
                    checked={settings.level === level.id}
                    onChange={() => updateSettings({ level: level.id })}
                  />
                  <span className="level-number">{level.id}</span>
                  <span className="level-text">
                    <strong>
                      {level.name}
                      {suggested === level.id && <span className="level-chip">Sana uygun</span>}
                    </strong>
                  </span>
                </label>
              ))}
            </div>
          </section>
          )}

          {game.boardSizes && <BoardSizeChoice game={game} value={settings.boardSize} onChange={(boardSize) => updateSettings({ boardSize })} />}

          {game.phaseStart && game.phaseOf && (
            <StartPhaseChoice value={settings.startPhase ?? 'opening'} onChange={(startPhase) => updateSettings({ startPhase })} />
          )}

          {!friend && (
          <section className="card">
            <h2>{game.sideChoiceTitle}</h2>
            <div className="segmented" role="radiogroup" aria-label={game.sideChoiceTitle}>
              {game.sideChoices.map((choice) => (
                <button
                  key={choice.value}
                  type="button"
                  role="radio"
                  aria-checked={settings.sideChoice === choice.value}
                  className={settings.sideChoice === choice.value ? 'selected' : ''}
                  onClick={() => updateSettings({ sideChoice: choice.value })}
                >
                  {choice.label}
                </button>
              ))}
            </div>
          </section>
          )}

          <section className="card">
            <h2>{friend ? 'Nasıl oynamak istersiniz?' : 'Nasıl oynamak istersin?'}</h2>
            <div className="mode-options" role="radiogroup" aria-label="Oyun modu">
              {MODE_OPTIONS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  role="radio"
                  aria-checked={settings.mode === option.value}
                  className={`mode-option${settings.mode === option.value ? ' selected' : ''}`}
                  onClick={() => updateSettings({ mode: option.value })}
                >
                  <span className="mode-icon" aria-hidden="true">
                    {option.icon}
                  </span>
                  <span className="mode-text">
                    <strong>{option.title}</strong>
                    <small>{option.text}</small>
                  </span>
                </button>
              ))}
            </div>
            {settings.mode === 'learn' && (
              <div className="mode-details">
                <p className="muted small">Öğrenme modunda açık olacaklar:</p>
                <CoachToggles game={game} settings={settings} onChange={updateSettings} />
              </div>
            )}
            <p className="muted small mode-note">
              {friend
                ? 'Oyun kaydedilir ve iki oyuncunun hamleleri de analiz edilir. İki kişilik oyunlar puanına, düzeyine ve bulmacalarına sayılmaz.'
                : 'İki modda da oyun kaydedilir; analizde hangi modda oynadığın görünür.'}
            </p>
          </section>

          {engineState === 'error' && !friend && <p className="error-box">{errorText}</p>}
          <button type="button" className="btn primary big" onClick={handleStart}>
            Oyunu başlat
          </button>
        </div>
      </div>
    )
  }

  if (phase === 'preparing' && preparing) {
    return (
      <div className="page">
        <TopBar title={title} />
        <div className="setup prepare">
          <section className="card prepare-card" aria-live="polite">
            <h2>{preparing.phase === 'endgame' ? 'Oyun sonu hazırlanıyor' : 'Oyun ortası hazırlanıyor'}</h2>
            {preparing.error ? (
              <p className="error-box">{preparing.error}</p>
            ) : (
              <p className="prepare-status">
                <span className="prepare-spinner" aria-hidden="true" />
                İki bilgisayar oynuyor… {preparing.plies > 0 && <strong>{preparing.plies}. hamle</strong>}
              </p>
            )}
            <div className="prepare-board">
              <Board id="prepare-board" position={preparing.position} perspective={preparing.perspective} interactive={false} lastMove={preparing.lastMove} />
            </div>
            <p className="muted small">
              {preparing.phase === 'endgame' ? 'Taşlar azalınca' : 'Oyun ortasına gelince'}, denk bir pozisyonda sıra sana geçecek. Bilgisayarların
              hamleleri analizde gri görünür ve puanına sayılmaz.
            </p>
            <div className="button-row">
              {preparing.error && (
                <button type="button" className="btn primary" onClick={handleStart}>
                  Tekrar dene
                </button>
              )}
              <button type="button" className="btn" onClick={cancelPrepare}>
                Vazgeç
              </button>
            </div>
          </section>
        </div>
      </div>
    )
  }

  const level = levelOf(game, levelId)
  const state = stateRef.current
  const position = game.position(state)
  const history = game.history(state)
  const lastMove = history.length > 0 ? history[history.length - 1].code : null
  // The computers' moves at the start (games started from a later part).
  const prepPlies = prep?.plies ?? 0
  const played = history.length > prepPlies
  const captures = game.captures?.(position, history)
  const turn = game.turn(state)
  // Two players move on this device by turns; they never wait for the computer.
  const canMove = !end && (duo ? true : !thinking && engineState === 'ready')
  const canTakeBack =
    gameMode === 'learn' && !end && (duo ? undoStack.current.length > 0 : undoStack.current.some((earlier) => game.turn(earlier) === userSide))
  const userToMove = !end && !thinking && (Boolean(duo) || turn === userSide)
  const bottom = perspective
  const top = opposite(perspective)
  // Games counted at the end (Go): after a counted finish the user may correct dead stones.
  const scoringOpen = Boolean(end?.marks && game.scoring)
  const passOption = game.pass
  const territory = showTerritory && game.territory && gameMode === 'learn' && !end ? game.territory(state) : null
  // Go: passing too early is the one warning shown before the move, inside the pass confirmation.
  const passWarning = confirmPass && game.pass ? warningFor(game.pass.move) : null

  let status: string
  if (duo) {
    const note = game.statusNote(state, turn)
    status = note ? `${duo[turn]}: ${note}` : `Sıra: ${duo[turn]}`
  } else if (engineState === 'loading') status = 'Bilgisayar hazırlanıyor…'
  else if (errorText) status = errorText
  else if (thinking) status = 'Bilgisayar düşünüyor…'
  else status = game.statusNote(state, userSide) ?? 'Sıra sende.'

  return (
    <div className="page">
      <TopBar
        title={title}
        aside={
          !end && (
            <button
              type="button"
              className="btn resign-btn"
              onClick={() => setConfirmResign(true)}
              disabled={!played}
              title={
                !played
                  ? `İlk hamleden sonra ${duo ? 'oyunu bitirebilirsiniz' : 'teslim olabilirsin'}`
                  : duo
                    ? 'Sırası gelen teslim olur ya da oyunu berabere bitirirsiniz'
                    : 'Oyunu bırak (kaybetmiş sayılırsın)'
              }
            >
              🏳 {duo ? 'Bitir' : 'Teslim ol'}
            </button>
          )
        }
      />
      {confirmResign && !end && duo && (
        <div className="confirm-overlay" role="dialog" aria-modal="true" aria-label="Oyunu bitir">
          <div className="confirm-card">
            <p>
              {duo[turn]} teslim olursa {duo[opposite(turn)]} kazanır. İsterseniz oyunu berabere de bitirebilirsiniz. Oyun yine kaydedilir ve
              analiz edilir.
            </p>
            <div className="button-row">
              <button type="button" className="btn danger" onClick={() => endByPlayers(turn)}>
                {duo[turn]} teslim oluyor
              </button>
              <button type="button" className="btn" onClick={() => endByPlayers(null)}>
                Berabere bitir
              </button>
              <button type="button" className="btn" onClick={() => setConfirmResign(false)}>
                Vazgeç
              </button>
            </div>
          </div>
        </div>
      )}
      {confirmResign && !end && !duo && (
        <div className="confirm-overlay" role="dialog" aria-modal="true" aria-label="Teslim ol">
          <div className="confirm-card">
            <p>Teslim olmak istediğine emin misin? Oyunu kaybetmiş sayılırsın; oyun yine kaydedilir ve analiz edilir.</p>
            <div className="button-row">
              <button
                type="button"
                className="btn danger"
                onClick={() => {
                  setConfirmResign(false)
                  void finish(resignation(userSide))
                }}
              >
                Evet, teslim ol
              </button>
              <button type="button" className="btn" onClick={() => setConfirmResign(false)}>
                Vazgeç
              </button>
            </div>
          </div>
        </div>
      )}
      <div className={game.wideBoard ? 'game-layout wide' : 'game-layout'}>
        <div className="board-column">
          <div className="player-tag">
            <span className="player-dot" data-color={dotColor(game, top)} />
            {duo ? duo[top] : <>Bilgisayar · {level.name}</>}
            {duo ? !end && turn === top && <span className="turn-chip">sırada</span> : thinking && <span className="thinking">düşünüyor…</span>}
            <Captures info={captures?.[top]} you={false} />
          </div>
          <div className="board-with-bar">
            {coachOn && (
              <EvalBar
                win={coach.win}
                userColor={dotColor(game, bottom)}
                label={game.pointScores && coach.eval ? evalBarText(coach.eval) : null}
                title={game.pointScores && coach.eval ? evalWords(coach.eval, game.sideLabels) : duo ? `${duo[bottom]} için kazanma şansı` : null}
              />
            )}
            <Board
              id="board"
              position={position}
              perspective={bottom}
              interactive={canMove && (Boolean(duo) || turn === userSide)}
              onMove={handleUserMove}
              lastMove={lastMove}
              marks={end?.marks ?? passWarning?.marks ?? territory?.marks}
              onMark={scoringOpen ? toggleDead : undefined}
            />
          </div>
          <div className="player-tag">
            <span className="player-dot" data-color={dotColor(game, bottom)} />
            {duo ? duo[bottom] : <>Sen · {game.sideLabels[userSide]}</>}
            {duo && !end && turn === bottom && <span className="turn-chip">sırada</span>}
            <Captures info={captures?.[bottom]} you={!duo} />
            <span className={`mode-chip ${gameMode}`}>{duo ? `👥 ${MODE_LABELS[gameMode]}` : MODE_LABELS[gameMode]}</span>
            {prep && <span className="mode-chip phase-chip">{START_PHASE_LABELS[prep.phase]}</span>}
          </div>
        </div>

        <aside className="side-panel">
          {end ? (
            <section className={`end-panel ${end.outcome}`}>
              <h2>{end.title}</h2>
              <p>{end.detail}</p>
              {scoringOpen && game.scoring && <p className="muted small">{game.scoring.help}</p>}
              {endJob && <EndAnalysisStatus job={endJob} rank={endRank} cloudSaved={cloudSaved} duo={Boolean(duo)} />}
              {savedGameId && (
                <button
                  type="button"
                  className="btn primary big"
                  onClick={() => navigate(`${game.slug}/analiz/${savedGameId}`)}
                >
                  Bu oyunu analiz et
                </button>
              )}
              <div className="button-row">
                <button type="button" className="btn" onClick={() => setPhase('setup')}>
                  Yeni oyun
                </button>
                <a className="btn" href="#/">
                  Ana ekran
                </a>
              </div>
            </section>
          ) : (
            <>
              <div className={`status-box${errorText ? ' error' : ''}`}>{status}</div>
              {prep && <p className="start-note">{startNote(prep.phase, prep.plies, Boolean(duo))}</p>}
              {lastWarning && (
                <p className="warning-note" role="status">
                  ⚠️ {duo && history.length > 0 && `${duo[history[history.length - 1].side]}: `}
                  {lastWarning.text}
                </p>
              )}
              {gameMode === 'learn' && (
                <div className="button-row takeback-row">
                  <button type="button" className={`btn${lastWarning ? ' primary' : ''}`} onClick={takeBack} disabled={!canTakeBack}>
                    ↶ Geri al
                  </button>
                  {duo && lastWarning && (
                    <button type="button" className="btn" onClick={clearWarning}>
                      Devam et
                    </button>
                  )}
                </div>
              )}
              {passOption &&
                userToMove &&
                (Boolean(duo) || engineState === 'ready') &&
                (confirmPass ? (
                  <div className="confirm-row">
                    {passWarning && <p className="warning-note">⚠️ {passWarning.text}</p>}
                    <span>{passOption.confirm(state)}</span>
                    <div className="button-row">
                      <button
                        type="button"
                        className="btn primary"
                        onClick={() => {
                          setConfirmPass(false)
                          handleUserMove(passOption.move)
                        }}
                      >
                        Evet, pas geç
                      </button>
                      <button type="button" className="btn" onClick={() => setConfirmPass(false)}>
                        Vazgeç
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="button-row pass-row">
                    <button type="button" className="btn pass-btn" onClick={() => setConfirmPass(true)}>
                      Pas geç
                    </button>
                    {game.territory && gameMode === 'learn' && (
                      <button
                        type="button"
                        className={`btn territory-btn${showTerritory ? ' primary' : ''}`}
                        aria-pressed={showTerritory}
                        onClick={() => setShowTerritory((on) => !on)}
                      >
                        {showTerritory ? 'Alanı gizle' : 'Alanı göster'}
                      </button>
                    )}
                  </div>
                ))}
              {territory && <p className="territory-text">{territory.text}</p>}
              {gameMode === 'learn' && (settings.coachMode || settings.liveAnalysis) && engineState === 'ready' && (
                <CoachPanel
                  game={game}
                  state={state}
                  position={position}
                  history={history}
                  userSide={duo ? turn : userSide}
                  names={duo}
                  startPly={prepPlies}
                  showTip={settings.coachMode && userToMove && !(duo && lastWarning)}
                  coach={settings.liveAnalysis && judged ? coach : null}
                />
              )}
            </>
          )}

          <MoveList
            layout={game.moveListLayout}
            moves={history.map((move, i) => ({ label: move.label, side: dotColor(game, move.side), muted: i < prepPlies }))}
          />

          {!end && gameMode === 'learn' && (
            <details className="coach-settings">
              <summary>Koç ayarları</summary>
              <CoachToggles game={game} settings={settings} onChange={updateSettings} />
            </details>
          )}
        </aside>
      </div>
    </div>
  )
}

function CoachToggles({
  game,
  settings,
  onChange,
}: {
  game: GameModule
  settings: GameSettings
  onChange: (patch: Partial<GameSettings>) => void
}) {
  return (
    <div className="toggle-list">
      <Toggle
        label="Koçun notu"
        description="Her hamleden önce neye dikkat etmen gerektiğini kısaca söyler. Oynaman gereken hamleyi söylemez."
        checked={settings.coachMode}
        onChange={(coachMode) => onChange({ coachMode })}
      />
      <Toggle
        label="Hamle analizi ve üstünlük çubuğu"
        description="Her hamleden sonra hamlenin ne kadar iyi olduğunu anlatır; tahtanın yanındaki çubuk kimin önde olduğunu gösterir."
        checked={settings.liveAnalysis}
        onChange={(liveAnalysis) => onChange({ liveAnalysis })}
      />
      <Toggle
        label={game.warningLabel.title}
        description={game.warningLabel.description}
        checked={settings.dangerWarning}
        onChange={(dangerWarning) => onChange({ dangerWarning })}
      />
    </div>
  )
}

/**
 * Learning mode coach: a short note before the user's move (never the move itself) and, below it,
 * the analysis of the latest moves: the user's last move and the computer's replies.
 */
function CoachPanel({
  game,
  state,
  position,
  history,
  userSide,
  names,
  showTip,
  coach,
  startPly,
}: {
  game: GameModule
  state: unknown
  position: string
  history: MoveRecord[]
  /** The first move the players made (the computers played the ones before; games started from a later part). */
  startPly: number
  /** The user; in two-player games the player to move. */
  userSide: Side
  /** Two-player games: the players' names, shown instead of "Senin hamlen" and "Rakip". */
  names: Record<Side, string> | null
  showTip: boolean
  coach: LiveCoach | null
}) {
  // The note depends only on the position, and some games search a little to write it: it is worked
  // out only when it is shown (the user's turn) and just after the board is drawn, so a move never waits for it.
  const [note, setNote] = useState<{ position: string; text: string | null } | null>(null)
  useEffect(() => {
    if (!showTip || note?.position === position) return
    let timer = 0
    const frame = requestAnimationFrame(() => {
      timer = window.setTimeout(() => setNote({ position, text: game.coachTip?.(state) ?? game.coachQuestions(state)[0] ?? null }))
    })
    return () => {
      cancelAnimationFrame(frame)
      clearTimeout(timer)
    }
    // state goes with the position.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game, position, showTip])
  const baseTip = note?.position === position ? note.text : null

  const lastUser = history.map((m) => m.side).lastIndexOf(userSide)
  const first = Math.max(lastUser >= 0 ? lastUser : 0, startPly)
  const entries = coach ? history.slice(first).map((move, k) => ({ ply: first + k, move, analysis: coach.moves.get(first + k) })) : []
  const lastOpponent = [...entries].reverse().find((e) => e.move.side !== userSide)
  const punish = lastOpponent?.analysis?.classification === 'mistake' || lastOpponent?.analysis?.classification === 'blunder'
  const tip = showTip ? (punish ? 'Rakip hata yaptı! Bunu cezalandıracak hamleyi bul.' : baseTip) : null

  if (!tip && entries.length === 0) return null
  return (
    <section className="coach-card" aria-live="polite">
      {tip && (
        <p className="coach-tip">
          <span className="coach-tip-icon" aria-hidden="true">
            💡
          </span>
          {tip}
        </p>
      )}
      {entries.length > 0 && (
        <div className="coach-moves">
          <h3>Hamle analizi</h3>
          {entries.map(({ ply, move, analysis }) => {
            const info = analysis?.classification ? CLASSIFICATION_INFO[analysis.classification] : null
            const error = isErrorClass(analysis?.classification)
            return (
              <div key={ply} className={`coach-move ${info?.className ?? 'waiting'}`}>
                <div className="coach-move-head">
                  <span className="coach-move-who">{names ? names[move.side] : move.side === userSide ? 'Senin hamlen' : 'Rakip'}</span>
                  <strong>{move.label}</strong>
                  {info && (
                    <span className={`class-chip ${info.className}`}>
                      {info.symbol} {info.label}
                    </span>
                  )}
                </div>
                <p>{analysis ? analysis.explanation : 'Koç inceliyor…'}</p>
                {analysis && error && (
                  <p className="coach-move-win">
                    <EvalChange game={game} move={analysis} change player={names?.[move.side]} />
                  </p>
                )}
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
}

interface EndRank {
  text: string
  /** The game moved the player up a level. */
  up: boolean
}

/**
 * The level after the game (the strongest bot beaten regularly) and what the next one needs, with a
 * cheer when the game moved the player up; then the points total.
 */
function rankText(total: number, state: BotLevel, nameOf: (level: number) => string): string {
  const points = ` Toplam ${total.toLocaleString('tr-TR')} puan.`
  if (state.level > state.previous) {
    return `🎉 Tebrikler, ${nameOf(state.level)} düzeyine çıktın: bu botu son ${WINDOW} oyunun en az ${WINS_NEEDED}'ünde yendin!${points}`
  }
  if (state.level < state.previous) {
    return `Bir düzey indin${state.level > 0 ? ` (${nameOf(state.level)})` : ''}: acele etme, tekrar çıkarsın. ${nextLevelText(state, nameOf)}${points}`
  }
  const where = state.level > 0 ? `Düzeyin: ${nameOf(state.level)}.` : 'Henüz bir düzeyin yok.'
  return `${where} ${nextLevelText(state, nameOf)}${points}`
}

/** Progress of the background analysis of the game that just ended, how many puzzles it saved, and the points level. */
function EndAnalysisStatus({ job, rank, cloudSaved, duo }: { job: AnalysisJob; rank: EndRank | null; cloudSaved: boolean; duo: boolean }) {
  if (job.status === 'error') return <p className="end-analysis error">Analiz yapılamadı: {job.error}</p>
  // Two-player games: no points, level or puzzles to tell about.
  if (duo && (job.status === 'done' || job.status === 'unsupported')) {
    return (
      <div className="end-analysis done">
        <p>
          {job.status === 'done'
            ? '✓ Analiz hazır: iki oyuncunun hamleleri de incelendi.'
            : '✓ Oyun kaydedildi. Bu tahta boyutunda hamle analizi yapılmıyor.'}
        </p>
        {cloudSaved && <p className="end-cloud">☁️ Google Drive'a kaydedildi.</p>}
      </div>
    )
  }
  if (job.status === 'unsupported') {
    return (
      <div className="end-analysis done">
        <p>
          ✓ Oyun kaydedildi.{job.points !== undefined && ` Sonucundan ${signed(job.points)} puan.`} Bu tahta boyutunda hamle analizi
          yapılmıyor.
        </p>
        {rank && <p className={`end-rank${rank.up ? ' level-up' : ''}`}>{rank.text}</p>}
        {cloudSaved && <p className="end-cloud">☁️ Google Drive'a kaydedildi.</p>}
      </div>
    )
  }
  if (job.status === 'done') {
    const n = job.newPuzzles ?? 0
    return (
      <div className="end-analysis done">
        <p>
          ✓ Analiz hazır.{job.points !== undefined && ` Bu oyundan ${signed(job.points)} puan.`}{' '}
          {n > 0 ? `Hatalarından ${n} yeni bulmaca kaydedildi.` : 'Bu oyundan yeni bulmaca çıkmadı: büyük bir hata yapmadın.'}
        </p>
        {rank && <p className={`end-rank${rank.up ? ' level-up' : ''}`}>{rank.text}</p>}
        {cloudSaved && <p className="end-cloud">☁️ Google Drive'a kaydedildi.</p>}
      </div>
    )
  }
  const pct = job.total > 0 ? Math.round((job.done / job.total) * 100) : 0
  return (
    <div className="end-analysis">
      <p>
        {duo ? 'Oyun analiz ediliyor…' : 'Oyun analiz ediliyor, hatalarından bulmacalar hazırlanıyor…'} {job.total > 0 ? `%${pct}` : ''}
      </p>
      <div className="progress-bar" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
        <div style={{ width: `${pct}%` }} />
      </div>
    </div>
  )
}

/** Two-player games: the players' names (the side's own name when left empty). */
function PlayerNames({
  game,
  settings,
  onChange,
}: {
  game: GameModule
  settings: GameSettings
  onChange: (patch: Partial<GameSettings>) => void
}) {
  const sides: Side[] = ['w', 'b']
  return (
    <section className="card">
      <h2>Oyuncular</h2>
      <div className="player-names">
        {sides.map((side) => (
          <label key={side} className="player-name">
            <span className="player-dot" data-color={dotColor(game, side)} />
            <span className="player-name-side">{game.sideLabels[side]}</span>
            <input
              type="text"
              maxLength={20}
              autoComplete="off"
              placeholder="İsim yaz"
              value={settings.playerNames?.[side] ?? ''}
              onChange={(event) => onChange({ playerNames: { w: '', b: '', ...settings.playerNames, [side]: event.target.value } })}
            />
          </label>
        ))}
      </div>
      <p className="muted small">
        {game.sideLabels.w} başlar. Analizde hamleler bu isimlerle görünür; isim yazmazsanız “{game.sideLabels.w}” ve “{game.sideLabels.b}”
        yazılır.
      </p>
    </section>
  )
}

/** Where the game starts: from the beginning, or from the middle or the end (two computers play up to it). */
function StartPhaseChoice({ value, onChange }: { value: GamePhase; onChange: (phase: GamePhase) => void }) {
  const current = START_OPTIONS.find((option) => option.value === value) ?? START_OPTIONS[0]
  return (
    <section className="card">
      <h2>Nereden başlansın?</h2>
      <div className="segmented" role="radiogroup" aria-label="Nereden başlansın?">
        {START_OPTIONS.map((option) => (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={current.value === option.value}
            className={current.value === option.value ? 'selected' : ''}
            onClick={() => onChange(option.value)}
          >
            {option.label}
          </button>
        ))}
      </div>
      <p className="muted small board-size-note">{current.note}</p>
    </section>
  )
}

/** Board sizes (Go): small for learning, the full board for real games. */
function BoardSizeChoice({ game, value, onChange }: { game: GameModule; value?: number; onChange: (size: number) => void }) {
  const sizes = game.boardSizes ?? []
  const current = sizes.find((s) => s.value === value) ?? sizes[0]
  return (
    <section className="card">
      <h2>Tahta boyutu</h2>
      <div className="segmented" role="radiogroup" aria-label="Tahta boyutu">
        {sizes.map((size) => (
          <button
            key={size.value}
            type="button"
            role="radio"
            aria-checked={current?.value === size.value}
            className={current?.value === size.value ? 'selected' : ''}
            onClick={() => onChange(size.value)}
          >
            {size.label}
          </button>
        ))}
      </div>
      {current && <p className="muted small board-size-note">{current.note}</p>}
    </section>
  )
}

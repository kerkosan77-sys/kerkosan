import { useEffect, useRef, useState, type ChangeEvent, type TouchEvent } from 'react'
import FullscreenButton from '../components/FullscreenButton'
import Modal from '../components/Modal'
import NextStep, { FinishedStops } from '../components/NextStep'
import PhaseBars from '../components/PhaseBars'
import SoundButton from '../components/SoundButton'
import { useTraining } from '../components/useTraining'
import { analyseMissing, onAnalysed } from '../core/analysis/background'
import {
  cameBackFromGoogle,
  cameBackQuietly,
  cloudConfigured,
  connectAndSync,
  disconnect,
  finishSignIn,
  needsTap,
  signInQuietlyIfNeeded,
  syncQuietly,
  useCloudState,
  type SyncResult,
} from '../core/cloud'
import {
  canPromptInstall,
  chromeLink,
  installPlatform,
  isAndroidChrome,
  isInstalledApp,
  onInstallChange,
  promptInstall,
} from '../core/install'
import { cachedProgress, loadProgress, type Progress } from '../core/stats/homeCache'
import { WINS_NEEDED, type BotLevel } from '../core/stats/level'
import { setGameTheme } from '../core/theme'
import { startPreparing } from '../core/training/prepare'
import type { Stop } from '../core/training/roadmap'
import type { Training } from '../core/training/store'
import { navigate } from '../router'
import type { GameModule } from '../core/types'
import { backupFileName, restoredText } from '../db/backup'
import type { MergeStats, MineStats, SudokuStats } from '../db/types'
import {
  exportBackup,
  importBackup,
  listGames,
  loadAppSettings,
  loadMergeStats,
  loadMineStats,
  loadSudokuStats,
  readBackup,
  updateAppSettings,
} from '../db/db'
import { GAMES, MERGE, MINESWEEPER, SUDOKU, TABS, UPCOMING, gameById, isSoloGame, soloById, type SoloGame } from '../games/registry'
import { MINE_LEVELS, levelById, timeText } from '../games/minesweeper/logic'
import { MERGE_LEVELS, mergeLevelById } from '../games/merge/logic'
import { SUDOKU_LEVELS, sudokuLevelById } from '../games/sudoku/logic'
import type { GameId } from '../core/types'

/** Work done once when the app opens (not on every return to the home screen): sync, and analysing missed games. */
let startedThisVisit = false

export default function Home() {
  const [selected, setSelected] = useState<GameModule | SoloGame | null>(null)
  /** Every game's summary, loaded up front so switching games is instant. */
  const [progress, setProgress] = useState<Record<string, Progress>>(() => {
    const known: Record<string, Progress> = {}
    for (const game of GAMES) {
      const cached = cachedProgress(game.id)
      if (cached) known[game.id] = cached
    }
    return known
  })
  const touchStart = useRef<{ x: number; y: number } | null>(null)
  // Just back from Google's sign-in page: the sync window opens and finishes the sync.
  const [panel, setPanel] = useState<'data' | 'install' | 'cloud' | 'ranks' | null>(() => (cameBackFromGoogle() ? 'cloud' : null))
  /** Bumped after a backup is loaded so the progress card is read again. */
  const [dataVersion, setDataVersion] = useState(0)

  useEffect(() => {
    loadAppSettings().then((settings) =>
      setSelected(soloById(settings.lastGame) ?? gameById(settings.lastGame as GameId) ?? GAMES[0]),
    )
    if (startedThisVisit) return
    startedThisVisit = true
    // Games never analysed (for example finished while the app was closed) get analysed now, so their puzzles exist.
    listGames()
      .then((games) => analyseMissing(games, (record) => gameById(record.gameType)))
      .catch(() => undefined)
    // Google sync: bring in what the other devices saved. Back from a quiet sign-in, finish it; with a
    // valid token, just sync; connected but without one, renew it at Google's page without asking anything.
    const refresh = (result: SyncResult | null) => result && (result.games > 0 || result.puzzles > 0) && setDataVersion((v) => v + 1)
    if (cameBackQuietly()) void finishSignIn().then(refresh).catch(() => undefined)
    else if (!cameBackFromGoogle() && !signInQuietlyIfNeeded()) void syncQuietly().then(refresh)
  }, [])

  useEffect(() => {
    let alive = true
    for (const game of GAMES) {
      // The stored summary is used until a game changes (see homeCache), so this is quick.
      loadProgress(game)
        .then((entry) => alive && setProgress((all) => ({ ...all, [game.id]: entry })))
        .catch(() => undefined)
    }
    return () => {
      alive = false
    }
  }, [dataVersion])

  // A game analysed while the home screen is open changes its figures and the next step.
  useEffect(() => onAnalysed(() => setDataVersion((v) => v + 1)), [])

  // The whole app takes the selected game's colour.
  useEffect(() => {
    if (selected) setGameTheme(selected.id)
  }, [selected])

  function choose(game: GameModule | SoloGame) {
    setSelected(game)
    void updateAppSettings({ lastGame: game.id })
  }

  /** The next (step 1) or previous (step -1) game, going round. */
  function step(by: 1 | -1) {
    if (!selected) return
    const index = (TABS.indexOf(selected) + by + TABS.length) % TABS.length
    setSelected(TABS[index])
    void updateAppSettings({ lastGame: TABS[index].id })
  }

  // Keyboard: ← → switch games, Enter starts playing (when nothing else has the focus).
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (panel || event.altKey || event.ctrlKey || event.metaKey) return
      const target = event.target as HTMLElement | null
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return
      if (event.key === 'ArrowRight') step(1)
      else if (event.key === 'ArrowLeft') step(-1)
      else if (event.key === 'Enter' && selected && (target === document.body || target === null))
        navigate(isSoloGame(selected) ? selected.slug : `${selected.slug}/oyna`)
      else return
      event.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  // Touch: swipe left or right across the screen to switch games.
  function onTouchStart(event: TouchEvent<HTMLDivElement>) {
    const touch = event.touches[0]
    touchStart.current = { x: touch.clientX, y: touch.clientY }
  }

  function onTouchEnd(event: TouchEvent<HTMLDivElement>) {
    const start = touchStart.current
    touchStart.current = null
    if (!start || panel) return
    const touch = event.changedTouches[0]
    const dx = touch.clientX - start.x
    const dy = touch.clientY - start.y
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) step(dx < 0 ? 1 : -1)
  }

  /** The selected game against the computer (null on the Mayın Tarlası tab). */
  const module = selected && !isSoloGame(selected) ? selected : null
  const current = module ? (progress[module.id] ?? null) : null
  const [training] = useTraining(module, dataVersion)

  // The next lessons' exercises are prepared while the app has nothing else to do.
  useEffect(() => {
    if (!module?.training) return
    const timer = window.setTimeout(() => startPreparing(module), 4000)
    return () => window.clearTimeout(timer)
  }, [module, dataVersion])

  return (
    <div className="home-screen" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
      <header className="home-top">
        <div className="home-brand">
          <span className="logo" aria-hidden="true">
            🧠
          </span>
          <h1>Akıl Oyunları Koçu</h1>
        </div>
        <div className="home-tools">
          <SoundButton />
          <FullscreenButton />
        </div>
      </header>

      <div className="game-tabs" role="tablist" aria-label="Oyun seçimi">
        {TABS.map((game) => (
          <button
            key={game.id}
            type="button"
            role="tab"
            aria-selected={selected?.id === game.id}
            className={selected?.id === game.id ? 'selected' : ''}
            onClick={() => choose(game)}
          >
            <span className="game-tab-icon" aria-hidden="true">
              {game.icon}
            </span>
            {game.name}
          </button>
        ))}
        {UPCOMING.map((game) => (
          <button key={game.name} type="button" role="tab" aria-selected={false} disabled className="upcoming">
            <span className="game-tab-icon" aria-hidden="true">
              {game.icon}
            </span>
            {game.name}
          </button>
        ))}
      </div>

      <main className={`home-main${module?.training ? ' with-road' : ''}`}>
        {selected?.id === 'minesweeper' && <MineHome />}
        {selected?.id === 'merge' && <MergeHome />}
        {selected?.id === 'sudoku' && <SudokuHome />}
        {module && (
          <>
            {module.training && <RoadCard game={module} training={training} />}
            <nav className="home-buttons">
              <HomeButton href={`#/${module.slug}/oyna`} icon="♟" title="Oyna" className="play" />
              {module.lessons && module.lessons.length > 0 && (
                <HomeButton href={`#/${module.slug}/dersler`} icon="📘" title="Dersler" className="lessons" />
              )}
              <HomeButton href={`#/${module.slug}/analiz`} icon="🔍" title="Analiz" />
              <HomeButton
                href={`#/${module.slug}/bulmaca`}
                icon="🧩"
                title="Bulmaca"
                badge={current?.due || undefined}
              />
            </nav>
            <PlayerCard game={module} progress={current} onShowRanks={() => setPanel('ranks')} />
          </>
        )}
      </main>

      <footer className="home-footer">
        <button type="button" className="btn subtle footer-btn" onClick={() => setPanel('cloud')}>
          ☁️ Eşitle
          {needsTap() && <span className="cloud-alert" title="Otomatik kayıt için bir kez dokun">!</span>}
        </button>
        <button type="button" className="btn subtle footer-btn" onClick={() => setPanel('data')}>
          💾 Verilerin
        </button>
        {!isInstalledApp() && (
          <button
            type="button"
            className="btn subtle footer-btn"
            onClick={() => {
              // When the browser allows it, the install starts right away; otherwise the steps open.
              if (canPromptInstall()) void promptInstall()
              else setPanel('install')
            }}
          >
            <span className="label-long">⬇ Uygulamayı kur</span>
            <span className="label-short">⬇ Kur</span>
          </button>
        )}
      </footer>

      {panel && (
        <Modal title={panel === 'ranks' && module ? `${PANEL_TITLES.ranks} · ${module.name}` : PANEL_TITLES[panel]} onClose={() => setPanel(null)}>
          {panel === 'data' && <DataCard onRestored={() => setDataVersion((v) => v + 1)} />}
          {panel === 'install' && <InstallCard />}
          {panel === 'cloud' && <CloudCard onSynced={() => setDataVersion((v) => v + 1)} />}
          {panel === 'ranks' && module && current && <RankCard game={module} state={current.summary.botLevel} />}
        </Modal>
      )}
    </div>
  )
}

/** The Mayın Tarlası tab: a play button and the results on every level. */
function MineHome() {
  const [stats, setStats] = useState<MineStats | null>(null)
  useEffect(() => {
    let alive = true
    loadMineStats()
      .then((loaded) => alive && setStats(loaded))
      .catch(() => undefined)
    return () => {
      alive = false
    }
  }, [])
  const level = levelById(stats?.level ?? 2)

  return (
    <>
      <nav className="home-buttons solo">
        <HomeButton href={`#/${MINESWEEPER.slug}`} icon={MINESWEEPER.icon} title="Oyna" className="play" />
      </nav>
      <section className="player-card" aria-busy={stats ? undefined : true}>
        <div className="player-head">
          <h2>
            Sonuçların<span className="player-game-name"> · Mayın Tarlası</span>
          </h2>
        </div>
        <div className="player-levels mine-home-levels">
          {MINE_LEVELS.map((option) => {
            const entry = stats?.levels[String(option.id)]
            return (
              <div key={option.id} className={`level-box${option.id === level.id ? ' suggested' : ''}`}>
                <span>{option.name}</span>
                <strong>{entry?.best != null ? timeText(entry.best) : '—'}</strong>
              </div>
            )
          })}
        </div>
      </section>
    </>
  )
}

/** The Sayı Birleştir tab: a play button and the best scores on every level. */
function MergeHome() {
  const [stats, setStats] = useState<MergeStats | null>(null)
  useEffect(() => {
    let alive = true
    loadMergeStats()
      .then((loaded) => alive && setStats(loaded))
      .catch(() => undefined)
    return () => {
      alive = false
    }
  }, [])
  const level = mergeLevelById(stats?.level ?? 2)

  return (
    <>
      <nav className="home-buttons solo">
        <HomeButton href={`#/${MERGE.slug}`} icon={MERGE.icon} title="Oyna" className="play" />
      </nav>
      <section className="player-card" aria-busy={stats ? undefined : true}>
        <div className="player-head">
          <h2>
            Sonuçların<span className="player-game-name"> · {MERGE.name}</span>
          </h2>
        </div>
        <div className="player-levels mine-home-levels solo-home-levels three">
          {MERGE_LEVELS.map((option) => {
            const entry = stats?.levels[String(option.id)]
            return (
              <div key={option.id} className={`level-box${option.id === level.id ? ' suggested' : ''}`}>
                <span>
                  {option.name} · {option.size}×{option.size}
                </span>
                <strong>{entry?.best != null ? `${entry.best.toLocaleString('tr-TR')} puan` : '—'}</strong>
              </div>
            )
          })}
        </div>
      </section>
    </>
  )
}

/** The Sudoku tab: a play button and the results on every level. */
function SudokuHome() {
  const [stats, setStats] = useState<SudokuStats | null>(null)
  useEffect(() => {
    let alive = true
    loadSudokuStats()
      .then((loaded) => alive && setStats(loaded))
      .catch(() => undefined)
    return () => {
      alive = false
    }
  }, [])
  const level = sudokuLevelById(stats?.level ?? 2)

  return (
    <>
      <nav className="home-buttons solo">
        <HomeButton href={`#/${SUDOKU.slug}`} icon={SUDOKU.icon} title="Oyna" className="play" />
      </nav>
      <section className="player-card" aria-busy={stats ? undefined : true}>
        <div className="player-head">
          <h2>
            Sonuçların<span className="player-game-name"> · {SUDOKU.name}</span>
          </h2>
        </div>
        <div className="player-levels mine-home-levels">
          {SUDOKU_LEVELS.map((option) => {
            const entry = stats?.levels[String(option.id)]
            return (
              <div key={option.id} className={`level-box${option.id === level.id ? ' suggested' : ''}`}>
                <span>{option.name}</span>
                <strong>{entry?.best != null ? timeText(entry.best) : '—'}</strong>
              </div>
            )
          })}
        </div>
      </section>
    </>
  )
}

function HomeButton({ href, icon, title, className = '', badge }: { href: string; icon: string; title: string; className?: string; badge?: number }) {
  return (
    <a href={href} className={`big-button ${className}`}>
      <span className="big-button-icon" aria-hidden="true">
        {icon}
      </span>
      <strong className="big-button-text">{title}</strong>
      {badge !== undefined && <span className="count-badge">{badge}</span>}
    </a>
  )
}

/** The stops of the road map in small, those done first, and the next thing to do. */
function RoadCard({ game, training }: { game: GameModule; training: Training | null }) {
  if (!training) return <section className="road-card" aria-busy="true" />
  const { stops } = training.map
  const settled = (stop: Stop) => stop.state === 'good' || stop.state === 'done'
  const path = [...stops.filter(settled), ...stops.filter((stop) => !settled(stop))]
  return (
    <section className="road-card">
      <a className="road-strip" href={`#/${game.slug}/harita`}>
        <strong>Yol haritan</strong>
        <span className="road-dots" aria-hidden="true">
          {path.map((stop) => (
            <span key={stop.topic.id} className={`road-dot ${stop.state}`}>
              {settled(stop) ? '✓' : stop.topic.icon}
            </span>
          ))}
        </span>
        <span className="road-strip-arrow" aria-hidden="true">
          ›
        </span>
      </a>
      <FinishedStops training={training} />
      <NextStep game={game} training={training} />
    </section>
  )
}

const levelName = (game: GameModule, id: number) => game.levels.find((l) => l.id === id)?.name ?? `Seviye ${id}`

/**
 * The player's summary for the selected game: points, level, the bot to play and how often each
 * part of the game goes wrong (each game in detail is in Analiz; on phones the parts of games with
 * a road map are left to its analysis page, where there is room for them).
 */
function PlayerCard({ game, progress, onShowRanks }: { game: GameModule; progress: Progress | null; onShowRanks: () => void }) {
  if (!progress) return <section className="player-card" aria-busy="true" />
  const summary = progress.summary
  const state = summary.botLevel
  const levelProgress = state.next ? (WINS_NEEDED - state.next.winsNeeded) / WINS_NEEDED : 1

  return (
    <section className="player-card">
      <div className="player-head">
        <h2>
          Oyuncu özeti<span className="player-game-name"> · {game.name}</span>
        </h2>
        <button type="button" className="points-badge" onClick={onShowRanks} title="Düzeyleri ve puanı gör">
          ⭐ {summary.points.toLocaleString('tr-TR')} puan
        </button>
      </div>
      <div className="player-levels">
        <button type="button" className="level-box rank-box" onClick={onShowRanks} title="Düzeyleri gör">
          <span>Düzeyin</span>
          <strong>
            {state.level > 0 ? (
              <>
                <span className="rank-number">{state.level}. düzey · </span>
                {levelName(game, state.level)}
              </>
            ) : (
              'Henüz yok'
            )}
          </strong>
          <span className="rank-bar" aria-hidden="true">
            <span style={{ width: `${Math.round(levelProgress * 100)}%` }} />
          </span>
        </button>
        <div className="level-box suggested">
          <span>Sana uygun bot</span>
          <strong>
            <span className="rank-number">{summary.recommended}. seviye · </span>
            {levelName(game, summary.recommended)}
          </strong>
        </div>
      </div>

      <PhaseBars summary={summary} />
    </section>
  )
}

/** Backup and restore: the data lives only in this browser, so this is how it moves or survives. */
function DataCard({ onRestored }: { onRestored: () => void }) {
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null)
  const [busy, setBusy] = useState(false)

  async function save() {
    setBusy(true)
    try {
      const backup = await exportBackup()
      const url = URL.createObjectURL(new Blob([JSON.stringify(backup)], { type: 'application/json' }))
      const link = document.createElement('a')
      link.href = url
      link.download = backupFileName(new Date())
      document.body.append(link)
      link.click()
      link.remove()
      setTimeout(() => URL.revokeObjectURL(url), 10000)
      setMessage({ text: `Yedek indirildi: ${backup.games.length} oyun, ${backup.puzzles.length} bulmaca.` })
    } catch {
      setMessage({ text: 'Yedek alınamadı. Sayfayı yenileyip tekrar dene.', error: true })
    } finally {
      setBusy(false)
    }
  }

  async function load(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setBusy(true)
    try {
      if (file.size > 100 * 1024 * 1024) throw new Error('Bu dosya bir yedek için fazla büyük.')
      const result = await importBackup(readBackup(await file.text()))
      setMessage({ text: restoredText(result) })
      onRestored()
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : 'Yedek yüklenemedi.', error: true })
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="data-card">
      <div className="button-row">
        <button type="button" className="btn" onClick={save} disabled={busy}>
          Yedekle
        </button>
        <label className={`btn file-btn${busy ? ' disabled' : ''}`}>
          Yedeği yükle
          <input type="file" accept=".json,application/json" onChange={load} disabled={busy} />
        </label>
      </div>
      {message && (
        <p className={message.error ? 'error-text' : 'ok-text'} role="status">
          {message.text}
        </p>
      )}
    </section>
  )
}

/**
 * Shown in a browser tab only: installing the app keeps games and puzzles in the app's own storage
 * and lets it open without the server or internet.
 */
function InstallCard() {
  const [, rerender] = useState(0)
  const [installed, setInstalled] = useState(isInstalledApp())
  useEffect(() => onInstallChange(() => rerender((n) => n + 1)), [])

  if (installed) return null
  if (import.meta.env.DEV) {
    return (
      <section className="install-card">
        <p>
          Kurmak için: <code>npm.cmd run app</code>
        </p>
      </section>
    )
  }
  const platform = installPlatform(navigator.userAgent, navigator.maxTouchPoints)
  return (
    <section className="install-card">
      {canPromptInstall() ? (
        <button
          type="button"
          className="btn primary"
          onClick={() => {
            void promptInstall().then((accepted) => accepted && setInstalled(true))
          }}
        >
          Uygulamayı kur
        </button>
      ) : (
        <InstallSteps platform={platform} />
      )}
    </section>
  )
}

/** How to install by hand, for the device in hand. */
function InstallSteps({ platform }: { platform: ReturnType<typeof installPlatform> }) {
  if (platform === 'ios') {
    return (
      <ol className="install-steps">
        <li>
          Sayfayı <strong>Safari</strong>'de aç.
        </li>
        <li>
          Alttaki <strong>Paylaş</strong>'a bas.
        </li>
        <li>
          <strong>Ana Ekrana Ekle → Ekle</strong>
        </li>
      </ol>
    )
  }
  if (platform === 'android') {
    if (!isAndroidChrome(navigator.userAgent)) {
      // The Google app, WhatsApp and the like: from here only a shortcut without the app's icon can be made.
      return (
        <>
          <a className="btn primary install-chrome" href={chromeLink(location.href)}>
            Chrome'da aç
          </a>
          <ol className="install-steps">
            <li>
              Chrome'da <strong>⬇&nbsp;Kur → Yükle</strong>'ye bas.
            </li>
            <li>
              Chrome açılmazsa adresi Chrome'a yaz: <strong className="install-address">{location.host + location.pathname}</strong>
            </li>
          </ol>
        </>
      )
    }
    return (
      <ol className="install-steps">
        <li>
          Sağ üstteki <strong>⋮</strong> menüsüne bas.
        </li>
        <li>
          <strong>Uygulamayı yükle</strong>'yi seç (<strong>Kısayol</strong>'u değil).
        </li>
      </ol>
    )
  }
  return (
    <ol className="install-steps">
      <li>
        Chrome: adres çubuğundaki <strong>yükle</strong> simgesi
      </li>
      <li>
        Edge: <strong>⋯ → Uygulamalar → Bu siteyi uygulama olarak yükle</strong>
      </li>
    </ol>
  )
}

/** The windows that open over the home screen. */
const PANEL_TITLES = { data: 'Verilerin', install: 'Uygulama olarak kur', cloud: 'Google ile eşitleme', ranks: 'Düzeyler' } as const

function syncedText(result: SyncResult): string {
  if (result.games === 0 && result.puzzles === 0) return 'Eşitlendi. Her şey güncel.'
  const parts = [result.games > 0 && `${result.games} oyun`, result.puzzles > 0 && `${result.puzzles} bulmaca`].filter(Boolean)
  return `Eşitlendi. Bu cihaza ${parts.join(' ve ')} geldi.`
}

function sinceText(timestamp: number): string {
  const minutes = Math.round((Date.now() - timestamp) / 60000)
  if (minutes < 1) return 'az önce'
  if (minutes < 60) return `${minutes} dakika önce`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `${hours} saat önce`
  return new Date(timestamp).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' })
}

/** Google sign-in and sync: the same games, puzzles and lessons on every device. */
function CloudCard({ onSynced }: { onSynced: () => void }) {
  const state = useCloudState()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null)

  // Back from Google's sign-in page: finish the sync (or say why the sign-in did not work).
  useEffect(() => {
    if (!cameBackFromGoogle()) return
    setBusy(true)
    finishSignIn()
      .then((result) => {
        if (!result) return
        setMessage({ text: syncedText(result) })
        onSynced()
      })
      .catch((error: unknown) => setMessage({ text: error instanceof Error ? error.message : 'Eşitlenemedi.', error: true }))
      .finally(() => setBusy(false))
  }, [onSynced])

  if (!cloudConfigured()) {
    return (
      <section className="cloud-card">
        <p>Google ile eşitleme henüz kurulmadı.</p>
      </section>
    )
  }

  function sync() {
    setBusy(true)
    setMessage(null)
    // Not signed in during this visit: the app goes to Google's page and comes back by itself.
    connectAndSync()
      .then((result) => {
        if (!result) {
          setMessage({ text: "Google'a gidiliyor…" })
          return
        }
        setMessage({ text: syncedText(result) })
        onSynced()
        setBusy(false)
      })
      .catch((error: unknown) => {
        setMessage({ text: error instanceof Error ? error.message : 'Eşitlenemedi.', error: true })
        setBusy(false)
      })
  }

  return (
    <section className="cloud-card">
      {state.email && (
        <p>
          <strong>{state.email}</strong>
          {state.lastSync !== null && (
            <>
              <br />
              Son kayıt: {sinceText(state.lastSync)}
            </>
          )}
        </p>
      )}
      {needsTap() && <p className="error-text">Bağlantı yenilenemedi: "Şimdi eşitle"ye bas.</p>}
      <div className="button-row">
        <button type="button" className="btn primary" onClick={sync} disabled={busy}>
          {busy ? 'Bekle…' : state.email ? 'Şimdi eşitle' : 'Google ile bağlan'}
        </button>
        {state.email && (
          <button
            type="button"
            className="btn"
            disabled={busy}
            onClick={() => {
              disconnect()
              setMessage({ text: "Bağlantı kesildi. Drive'daki kayıtların duruyor." })
            }}
          >
            Bağlantıyı kes
          </button>
        )}
      </div>
      {message && (
        <p className={message.error ? 'error-text' : 'ok-text'} role="status">
          {message.text}
        </p>
      )}
    </section>
  )
}

/** Every level of the game, where the user is and how many wins the next level still needs. */
function RankCard({ game, state }: { game: GameModule; state: BotLevel }) {
  return (
    <section className="rank-card">
      <ol className="rank-ladder">
        {[...game.levels]
          .sort((a, b) => b.id - a.id)
          .map((step) => (
            <li key={step.id} className={step.id === state.level ? 'current' : step.id < state.level ? 'passed' : ''}>
              <span className="rank-name">
                {step.id}. {step.name}
              </span>
              <span className="rank-range">
                {step.id === state.next?.level
                  ? `${WINS_NEEDED - state.next.winsNeeded} / ${WINS_NEEDED} galibiyet`
                  : step.id <= state.level
                    ? '✓'
                    : ''}
              </span>
            </li>
          ))}
      </ol>
    </section>
  )
}

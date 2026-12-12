import { useEffect, useRef, useState, type ChangeEvent, type ReactNode, type TouchEvent } from 'react'
import FullscreenButton from '../components/FullscreenButton'
import SoundButton from '../components/SoundButton'
import { analyseMissing } from '../core/analysis/background'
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
  offlineReady,
  onInstallChange,
  promptInstall,
} from '../core/install'
import { cachedProgress, loadProgress, type Progress } from '../core/stats/homeCache'
import type { PlayerSummary } from '../core/stats/player'
import { MOVE_POINTS, RESULT_POINTS, signed } from '../core/stats/points'
import { LOSSES_TO_DROP, WINDOW, WINS_NEEDED, nextLevelText, type BotLevel } from '../core/stats/level'
import { CLASSIFICATION_INFO, type Classification } from '../core/classify'
import { setGameTheme } from '../core/theme'
import { navigate } from '../router'
import { PHASE_LABELS, type GameModule, type GamePhase } from '../core/types'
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

  return (
    <div className="home-screen" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
      <header className="home-top">
        <div className="home-brand">
          <span className="logo" aria-hidden="true">
            🧠
          </span>
          <div>
            <h1>Akıl Oyunları Koçu</h1>
            <p className="muted home-tagline">Puan yok, sıralama yok. Sadece her gün biraz daha iyi oynamak.</p>
          </div>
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
            <small>yakında</small>
          </button>
        ))}
      </div>

      <main className="home-main">
        {selected?.id === 'minesweeper' && <MineHome />}
        {selected?.id === 'merge' && <MergeHome />}
        {selected?.id === 'sudoku' && <SudokuHome />}
        {module && (
          <>
            <nav className="home-buttons">
              <HomeButton
                href={`#/${module.slug}/oyna`}
                icon="♟"
                title="Oyna"
                text={current ? `Sana uygun bot: ${current.summary.recommended}. seviye · ${levelName(module, current.summary.recommended)}` : 'Bilgisayara karşı, kendi seviyende oyna'}
                className="play"
              />
              {module.lessons && module.lessons.length > 0 && (
                <HomeButton
                  href={`#/${module.slug}/dersler`}
                  icon="📘"
                  title="Dersler"
                  text={module.openings ? 'Dersler ve ünlü açılışlar' : undefined}
                  className="lessons"
                />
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
          {panel === 'ranks' && module && current && <RankCard game={module} points={current.summary.points} state={current.summary.botLevel} />}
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
        <HomeButton
          href={`#/${MINESWEEPER.slug}`}
          icon="💣"
          title="Oyna"
          text={`${level.name} · mayınları bul, tarlayı temizle`}
          className="play"
        />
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
                <small>{entry && entry.played > 0 ? `${entry.won} / ${entry.played} kazandın` : 'henüz oynamadın'}</small>
              </div>
            )
          })}
        </div>
        <p className="muted small mine-home-note">
          Süreler ipucusuz kazandığın en hızlı oyunlar. Takılınca oyundaki 💡 İpucu düğmesi hangi karenin kesin güvenli olduğunu ve
          nedenini gösterir.
        </p>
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
        <HomeButton
          href={`#/${MERGE.slug}`}
          icon={MERGE.icon}
          title="Oyna"
          text={`${level.name} · aynı sayıları birleştir, ${level.target} taşını yap`}
          className="play"
        />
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
                <small>
                  {entry && entry.bestTile > 0
                    ? `en büyük taş ${entry.bestTile}${entry.reached > 0 ? ` · ${entry.reached} kez hedef` : ''}`
                    : 'henüz oynamadın'}
                </small>
              </div>
            )
          })}
        </div>
        <p className="muted small mine-home-note">
          Puanlar ipucusuz ve geri almadan oynadığın en iyi oyunlar. Takılınca oyundaki 💡 İpucu düğmesi hangi yöne kaydırmanın
          iyi olduğunu ve nedenini söyler.
        </p>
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
        <HomeButton
          href={`#/${SUDOKU.slug}`}
          icon={SUDOKU.icon}
          title="Oyna"
          text={`${level.name} · her satıra, sütuna ve kutuya 1-9`}
          className="play"
        />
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
                <small>{entry && entry.solved > 0 ? `${entry.solved} bulmaca çözdün` : 'henüz çözmedin'}</small>
              </div>
            )
          })}
        </div>
        <p className="muted small mine-home-note">
          Süreler ipucusuz çözdüğün en hızlı bulmacalar. Takılınca oyundaki 💡 İpucu düğmesi sıradaki kolay adımı ve nedenini
          gösterir.
        </p>
      </section>
    </>
  )
}

function HomeButton({
  href,
  icon,
  title,
  text,
  className = '',
  badge,
}: {
  href: string
  icon: string
  title: string
  text?: string
  className?: string
  badge?: number
}) {
  return (
    <a href={href} className={`big-button ${className}`}>
      <span className="big-button-icon" aria-hidden="true">
        {icon}
      </span>
      <span className="big-button-text">
        <strong>{title}</strong>
        {text && <small>{text}</small>}
      </span>
      {badge !== undefined && <span className="count-badge">{badge}</span>}
    </a>
  )
}

const levelName = (game: GameModule, id: number) => game.levels.find((l) => l.id === id)?.name ?? `Seviye ${id}`

const PHASE_WHERE: Record<GamePhase, string> = {
  opening: 'oyun başında',
  middlegame: 'oyun ortasında',
  endgame: 'oyun sonunda',
}

const oneDecimal = (value: number) => value.toLocaleString('tr-TR', { maximumFractionDigits: 1 })

/** Changes every time the app is opened, so "Dikkat et" does not always say the same thing. */
const VISIT = Math.floor(Math.random() * 1000)
const pick = <T,>(pool: T[], offset = 0): T => pool[(VISIT + offset) % pool.length]

interface Tip {
  text: string
  /** The moment in the analysis the tip is about. */
  href?: string
}

/**
 * "Dikkat et": the worst error of the latest game (a concrete moment, with its advice), then a tip
 * for the weakest part of the game and another common error, picked anew on every app opening.
 */
function tipsFor(game: GameModule, summary: PlayerSummary): Tip[] {
  const tips: Tip[] = []
  const typeOf = (id: string) => game.errorTypes.find((e) => e.id === id)
  const last = summary.lastMistake
  if (last) {
    const type = typeOf(last.errorType)
    tips.push({
      text: `Son oyununda ${game.moveTitle(last.ply, last.side, last.label)}: ${type?.label ?? 'hata'}.${type?.tip ? ` ${type.tip}` : ''}`,
      href: `#/${game.slug}/analiz/${last.gameId}/${last.ply}`,
    })
  }
  if (game.phaseTips) {
    const phase = summary.weakest ?? pick<GamePhase>(['opening', 'middlegame', 'endgame'], 1)
    tips.push({ text: pick(game.phaseTips[phase], 2) })
  }
  const others = summary.topErrors.map(([id]) => id).filter((id) => id !== last?.errorType)
  if (others.length > 0) {
    const tip = typeOf(pick(others, 3))?.tip
    if (tip && !tips.some((t) => t.text.includes(tip))) tips.push({ text: tip })
  }
  return tips.slice(0, 2)
}

/**
 * The player's summary for the selected game: points level and the bot to play, the part of the
 * game that goes wrong most and what to watch out for (each game in detail is in Analiz).
 */
function PlayerCard({ game, progress, onShowRanks }: { game: GameModule; progress: Progress | null; onShowRanks: () => void }) {
  if (!progress) return <section className="player-card" aria-busy="true" />
  const summary = progress.summary
  const tips = tipsFor(game, summary)
  const hasPhases = summary.phases.some((p) => p.moves > 0)
  const top = Math.max(1, ...summary.phases.map((p) => p.per10))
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
          {summary.lastPoints !== null && summary.lastPoints !== 0 && (
            <small className={summary.lastPoints > 0 ? 'up' : 'down'}>{signed(summary.lastPoints)}</small>
          )}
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
            {summary.recommended}. seviye · {levelName(game, summary.recommended)}
          </strong>
        </div>
      </div>

      {summary.errorRate !== null && (
        <p className="trend-line">
          📈 Son oyunlarda 10 hamlede <strong>{oneDecimal(summary.errorRate)}</strong> hata
          {summary.previousErrorRate !== null &&
            (summary.errorRate < summary.previousErrorRate - 0.05
              ? ` (önce ${oneDecimal(summary.previousErrorRate)}): gelişiyorsun!`
              : summary.errorRate > summary.previousErrorRate + 0.05
                ? ` (önce ${oneDecimal(summary.previousErrorRate)}): biraz geriledin, acele etme.`
                : ' (önceki oyunlarla aynı).')}
        </p>
      )}

      <div className="player-block phase-block">
        <h3 title="Sayılar: 10 hamlede yapılan hata ve büyük hata.">Oyunun aşamaları · 10 hamlede hata</h3>
        {hasPhases ? (
          <>
            <ul className="phase-bars">
              {summary.phases.map((p) => (
                <li key={p.phase} className={p.phase === summary.weakest ? 'weak' : ''}>
                  <span className="phase-name">{PHASE_LABELS[p.phase]}</span>
                  <span className="phase-bar">
                    <span style={{ width: `${(p.per10 / top) * 100}%` }} />
                  </span>
                  <span className="phase-value">{p.moves === 0 ? '–' : oneDecimal(p.per10)}</span>
                </li>
              ))}
            </ul>
            <p className="muted small phase-note">
              {summary.weakest ? `En çok ${PHASE_WHERE[summary.weakest]} zorlanıyorsun.` : 'Belirgin bir zayıf aşaman yok.'}
            </p>
          </>
        ) : (
          <p className="muted small">Oyunların analiz edildikçe hangi aşamada zorlandığın burada görünecek.</p>
        )}
      </div>

      {tips.length > 0 && (
        <div className="player-block player-tips-block">
          <h3>Dikkat et</h3>
          <ul className="player-tips">
            {tips.map((tip) => (
              <li key={tip.text}>{tip.href ? <a href={tip.href}>{tip.text}</a> : tip.text}</li>
            ))}
          </ul>
        </div>
      )}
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
      setMessage({ text: `Yedek dosyası indirildi (${backup.games.length} oyun, ${backup.puzzles.length} bulmaca). İndirilenler klasörüne bak.` })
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
      <h2>Verilerin</h2>
      <p className="muted small">
        Oyunların ve bulmacaların yalnızca bu cihazda, bu tarayıcıda ya da uygulamada saklanır. Başka bir yere taşımak ya
        da kaybolmasın diye saklamak için yedek al; yedeği yüklemek buradaki hiçbir şeyi silmez.
      </p>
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
        <p className={`small ${message.error ? 'error-text' : ''}`} role="status">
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
        <h2>Uygulama olarak kur</h2>
        <p className="muted small">
          Bu, geliştirme sürümü. Kurulabilir uygulama için proje klasöründe <code>npm.cmd run app</code> komutunu çalıştır ve açılan
          sayfadaki <strong>Uygulamayı kur</strong> düğmesine bas. Kurulan uygulamada oyunların ve bulmacaların kalıcı olarak saklanır.
        </p>
      </section>
    )
  }
  const platform = installPlatform(navigator.userAgent, navigator.maxTouchPoints)
  return (
    <section className="install-card">
      <h2>Uygulama olarak kur</h2>
      <p className="muted small">
        Şu an tarayıcıda açıksın. Kurarsan {platform === 'desktop' ? 'masaüstünde' : 'telefonun ana ekranında'} simgesi olur, tarayıcı
        olmadan tam ekran açılır ve <strong>internet olmadan da çalışır</strong>: bütün oyunlar ve satranç motoru bu cihaza kaydedilir.
        İnternet yalnızca Google ile eşitleme için gerekir.
      </p>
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
      <OfflineStatus />
    </section>
  )
}

/** How to install by hand, for the device in hand. */
function InstallSteps({ platform }: { platform: ReturnType<typeof installPlatform> }) {
  if (platform === 'ios') {
    return (
      <ol className="install-steps small">
        <li>
          Bu sayfayı <strong>Safari</strong>'de aç (WhatsApp gibi başka bir uygulamanın içindeysen "Safari'de aç" de).
        </li>
        <li>
          Alttaki <strong>Paylaş</strong> düğmesine bas (kare ve yukarı ok).
        </li>
        <li>
          <strong>Ana Ekrana Ekle</strong>'yi seç, sonra <strong>Ekle</strong>'ye bas.
        </li>
      </ol>
    )
  }
  if (platform === 'android') {
    if (!isAndroidChrome(navigator.userAgent)) {
      // The Google app, WhatsApp and the like: from here only a shortcut without the app's icon can be made.
      return (
        <>
          <p className="warning-note">
            Sayfa şu an Chrome'da değil, başka bir uygulamanın (örneğin Google uygulamasının) içinde açık. Buradan ana ekrana eklersen
            uygulama kurulmaz, yalnızca simgesiz bir kısayol olur.
          </p>
          <a className="btn primary install-chrome" href={chromeLink(location.href)}>
            Chrome'da aç
          </a>
          <ol className="install-steps small">
            <li>
              Chrome'da açılan sayfada alttaki <strong>⬇&nbsp;Kur</strong>'a bas, sonra <strong>Yükle</strong>'ye bas.
            </li>
            <li>
              Düğme Chrome'u açmazsa sağ üstteki menüden <strong>Chrome'da aç</strong>'ı seç ya da Chrome'a bu adresi yaz:{' '}
              <strong className="install-address">{location.host + location.pathname}</strong>
            </li>
          </ol>
          <p className="small muted">Daha önce simgesiz bir kısayol oluştuysa onu silebilirsin.</p>
        </>
      )
    }
    return (
      <ol className="install-steps small">
        <li>
          Sağ üstteki <strong>⋮</strong> menüsüne bas (menüde <strong>Chrome'da aç</strong> görürsen önce ona bas).
        </li>
        <li>
          <strong>Uygulamayı yükle</strong>'yi (ya da <strong>Ana ekrana ekle → Yükle</strong>'yi) seç. <strong>Kısayol</strong>'u seçme:
          o, uygulamayı kurmaz.
        </li>
      </ol>
    )
  }
  return (
    <p className="small">
      Kurmak için adres çubuğundaki <strong>yükle</strong> simgesine bas. Edge'de: <strong>⋯ → Uygulamalar → Bu siteyi uygulama olarak
      yükle</strong>.
    </p>
  )
}

/** Whether this device already keeps the app's files, so it opens without internet. */
function OfflineStatus() {
  const [ready, setReady] = useState(false)
  useEffect(() => {
    let alive = true
    void offlineReady().then((ok) => alive && setReady(ok))
    return () => {
      alive = false
    }
  }, [])
  return ready ? <p className="small ok-text offline-ready">✓ Bu cihazda internetsiz kullanıma hazır.</p> : null
}

/** A small window over the home screen (data and backup, installing the app). Esc or the backdrop closes it. */
function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={title} onClick={(event) => event.stopPropagation()}>
        <div className="modal-head">
          <h2>{title}</h2>
          <button type="button" className="btn subtle modal-close" onClick={onClose} aria-label="Kapat">
            ✕
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}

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
        <p className="muted small">
          Google ile eşitleme henüz kurulmadı. Kurulum adımları README dosyasının "Google ile eşitleme" bölümünde.
        </p>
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
      <p className="muted small">
        Oyunların, bulmacaların ve derslerin Google Drive'ında, yalnızca bu uygulamanın görebildiği gizli bir klasörde saklanır. Aynı
        Google hesabıyla bağlandığın her cihazda aynı kayıtları görürsün. Eşitleme hiçbir şeyi silmez.
      </p>
      {state.email && (
        <p className="small">
          Bağlı hesap: <strong>{state.email}</strong>
          {state.lastSync !== null && <> · Son kayıt: {sinceText(state.lastSync)}</>}
        </p>
      )}
      {state.email && (
        <p className="small ok-text">
          ✓ Otomatik kayıt açık: her oyundan, bulmacadan ve dersten sonra kendiliğinden kaydedilir; uygulama açılınca diğer
          cihazların kayıtları gelir.
        </p>
      )}
      {needsTap() && (
        <p className="small error-text">Google bağlantısı yenilenemedi. Otomatik kaydın sürmesi için bir kez "Şimdi eşitle"ye bas.</p>
      )}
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
              setMessage({ text: "Bu cihazın bağlantısı kesildi. Drive'daki kayıtların duruyor." })
            }}
          >
            Bağlantıyı kes
          </button>
        )}
      </div>
      {message && (
        <p className={`small ${message.error ? 'error-text' : 'ok-text'}`} role="status">
          {message.text}
        </p>
      )}
    </section>
  )
}

/** Moves that change the points, best first (moves worth 0 are left out). */
const POINT_MOVES = (Object.keys(MOVE_POINTS) as Classification[]).filter((c) => MOVE_POINTS[c] !== 0)

/** Every level of the game, where the user is and what the next level needs; then how points are earned. */
function RankCard({ game, points, state }: { game: GameModule; points: number; state: BotLevel }) {
  const nameOf = (level: number) => levelName(game, level)
  return (
    <section className="rank-card">
      <p className="small">
        {state.level > 0 ? (
          <>
            Şu an <strong>{nameOf(state.level)}</strong> düzeyindesin.
          </>
        ) : (
          'Henüz bir düzeyin yok.'
        )}{' '}
        {nextLevelText(state, nameOf)}
      </p>
      {state.level > 0 && state.lossStreak > 0 && (
        <p className="muted small">
          Kendi düzeyindeki ya da daha kolay botlara art arda {state.lossStreak} kez kaybettin; {LOSSES_TO_DROP} olursa bir düzey inersin.
        </p>
      )}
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
                  ? state.next.played === 0
                    ? 'henüz oynamadın'
                    : `son ${state.next.played} oyunda ${state.next.wins} galibiyet`
                  : step.id < state.level
                    ? '✓'
                    : ''}
              </span>
              {step.id === state.level && <span className="rank-here">sen buradasın</span>}
            </li>
          ))}
      </ol>
      <h3>Düzey nasıl değişir?</h3>
      <p className="muted small">
        Bir düzeye çıkmak için o düzeyin botunu son {WINDOW} oyunun en az {WINS_NEEDED}'ünde yenmelisin. Daha güçlü bir botu böyle
        yenersen doğrudan onun düzeyine çıkarsın. Kendi düzeyindeki ya da daha kolay botlara art arda {LOSSES_TO_DROP} kez kaybedersen bir
        düzey inersin; daha güçlü botlara kaybetmek düzeyini düşürmez.
      </p>
      <h3>Puan nasıl kazanılır?</h3>
      <p className="small">
        Toplam <strong>{points.toLocaleString('tr-TR')} puan</strong>. Puan düzeyini belirlemez: ne kadar oynadığını ve iyi hamlelerini
        gösterir.
      </p>
      <p className="muted small">
        Her hamlen analiz edilir:{' '}
        {POINT_MOVES.map((c) => `${CLASSIFICATION_INFO[c].label} ${signed(MOVE_POINTS[c])}`).join(', ')}; İyi ve Çok iyi hamleler 0. Asıl
        puan sonuçtan gelir: bilgisayarı yenmek {RESULT_POINTS.win} × bot seviyesi kadar puan getirir, berabere {RESULT_POINTS.draw} × bot
        seviyesi, kaybetmek {RESULT_POINTS.loss} × (9 − bot seviyesi) kadar götürür: güçlü bota kazanmak daha değerli, zayıf bota
        kaybetmek daha pahalı.
      </p>
    </section>
  )
}

import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import TopBar from '../components/TopBar'
import { sounds } from '../core/sound'
import { loadMergeStats, loadSavedMerge, saveMergeStats, saveSavedMerge } from '../db/db'
import type { MergeLevelStats, MergeStats } from '../db/types'
import { findMergeHint, type MergeHint } from '../games/merge/coach'
import {
  DIRECTION_LABELS,
  MERGE_LEVELS,
  canMove,
  maxTile,
  mergeLevelById,
  move,
  newMergeBoard,
  type Direction,
  type MergeBoard,
  type SavedMerge,
  type Tile,
} from '../games/merge/logic'

const EMPTY_STATS: MergeLevelStats = { played: 0, reached: 0, best: null, bestTile: 0 }

/** How long tiles take to slide (the merged and new tiles appear after it). Matches .merge-tile in styles.css. */
const SLIDE_MS = 120
/** Take-backs kept. */
const UNDO_LIMIT = 50
/** A finger or mouse must move this far for a swipe. */
const SWIPE_PX = 24

const KEYS: Record<string, Direction> = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
  w: 'up',
  s: 'down',
  a: 'left',
  d: 'right',
}

const ARROWS: Record<Direction, string> = { up: '⬆', down: '⬇', left: '⬅', right: '➡' }

/** Tile colours: cool blues for small numbers, warming through green and gold to violet for the biggest. */
const TILE_COLORS: Record<number, string> = {
  2: '#3a4a63',
  4: '#3f5f8a',
  8: '#2f7fa8',
  16: '#1f9ba1',
  32: '#24a37a',
  64: '#5fa83c',
  128: '#a9a22a',
  256: '#d08a28',
  512: '#df6439',
  1024: '#d6457a',
  2048: '#a64dd6',
}
const BIG_TILE = '#6c4ee0'

const tileColor = (value: number) => TILE_COLORS[value] ?? BIG_TILE

const rulesFor = (target: number) => [
  'Bütün taşlar aynı yöne kayar: bilgisayarda ok tuşlarıyla (ya da W A S D), telefonda tahtada parmağını kaydırarak.',
  'Aynı sayılı iki taş çarpışınca tek taş olur: 2 ile 2 → 4, 4 ile 4 → 8. Yeni sayı puanına eklenir.',
  'Her hamleden sonra boş bir kareye yeni bir 2 (bazen 4) gelir.',
  `Amaç: ${target} taşını yapmak. Hiçbir yöne kayamazsan oyun biter.`,
  'Taktik: en büyük taşını bir köşede tut, sayıları ona doğru sırala; onu köşeden çıkaran yöne ancak mecbur kalınca kaydır.',
  'Takılınca 💡 İpucu: koç iki hamle ileriye bakar, hangi yönün iyi olduğunu ve nedenini söyler. İpucu ya da Geri al kullanılan oyunlar en iyi puana sayılmaz.',
]

interface Game {
  level: number
  board: MergeBoard
  helped: boolean
  reached: boolean
}

/** The results after a game on `game.level` ended (or was left after some moves). */
function withFinished(stats: MergeStats, game: Game): MergeStats {
  const key = String(game.level)
  const old = stats.levels[key] ?? EMPTY_STATS
  const score = game.board.score
  const entry: MergeLevelStats = {
    played: old.played + 1,
    reached: old.reached,
    best: !game.helped && (old.best === null || score > old.best) ? score : old.best,
    bestTile: Math.max(old.bestTile, maxTile(game.board)),
  }
  return { ...stats, level: game.level, levels: { ...stats.levels, [key]: entry } }
}

function withReached(stats: MergeStats, game: Game): MergeStats {
  const key = String(game.level)
  const old = stats.levels[key] ?? EMPTY_STATS
  const entry = { ...old, reached: old.reached + 1, bestTile: Math.max(old.bestTile, maxTile(game.board)) }
  return { ...stats, level: game.level, levels: { ...stats.levels, [key]: entry } }
}

function freshGame(level: number): Game {
  return { level, board: newMergeBoard(mergeLevelById(level).size), helped: false, reached: false }
}

export default function MergeGame() {
  const [stats, setStats] = useState<MergeStats | null>(null)
  const [game, setGame] = useState<Game | null>(null)
  /** Tiles merged away by the last move, shown sliding into their partner for a moment. */
  const [ghosts, setGhosts] = useState<Tile[]>([])
  const [fresh, setFresh] = useState<{ merged: number[]; spawned: number | null }>({ merged: [], spawned: null })
  const [hint, setHint] = useState<MergeHint | null>(null)
  const [undo, setUndo] = useState<MergeBoard[]>([])
  const [reachedNote, setReachedNote] = useState(false)
  const [newBest, setNewBest] = useState(false)
  /** A level to switch to, waiting for "leave this game?" to be answered. */
  const [pendingLevel, setPendingLevel] = useState<number | null>(null)

  // The latest values for the key and swipe handlers.
  const latest = useRef({ game, stats, undo })
  latest.current = { game, stats, undo }
  const swipe = useRef<{ x: number; y: number } | null>(null)
  const ghostTimer = useRef(0)

  useEffect(() => {
    let alive = true
    Promise.all([loadMergeStats(), loadSavedMerge()])
      .then(([loaded, saved]) => {
        if (!alive) return
        setStats(loaded)
        setGame(saved && saved.board?.tiles ? { ...saved, level: mergeLevelById(saved.level).id } : freshGame(mergeLevelById(loaded.level).id))
      })
      .catch(() => {
        if (!alive) return
        setStats({ level: 2, levels: {} })
        setGame(freshGame(2))
      })
    return () => {
      alive = false
      clearTimeout(ghostTimer.current)
    }
  }, [])

  function save(next: Game | null) {
    const saved: SavedMerge | null = next && { level: next.level, board: next.board, helped: next.helped, reached: next.reached }
    void saveSavedMerge(saved).catch(() => undefined)
  }

  function saveStats(next: MergeStats) {
    setStats(next)
    void saveMergeStats(next).catch(() => undefined)
  }

  function startGame(level: number) {
    const { game: current, stats: known } = latest.current
    // A game left after some moves still counts (its score and biggest tile).
    let nextStats = known
    if (known && current && current.board.moves > 0 && canMove(current.board)) nextStats = withFinished(known, current)
    if (nextStats) saveStats({ ...nextStats, level })
    const next = freshGame(level)
    setGame(next)
    setGhosts([])
    setFresh({ merged: [], spawned: null })
    setHint(null)
    setUndo([])
    setReachedNote(false)
    setNewBest(false)
    setPendingLevel(null)
    save(next)
  }

  /** A new game; a game in progress is left only after asking. */
  function requestNew(level: number) {
    const current = latest.current.game
    if (current && current.board.moves > 0 && canMove(current.board)) setPendingLevel(level)
    else startGame(level)
  }

  function play(direction: Direction) {
    const { game: current, stats: known, undo: taken } = latest.current
    if (!current || !canMove(current.board)) return
    const result = move(current.board, direction)
    if (!result) return
    const target = mergeLevelById(current.level).target
    let next: Game = { ...current, board: result.board }
    let nextStats = known
    const justReached = !current.reached && maxTile(result.board) >= target
    if (justReached) {
      next = { ...next, reached: true }
      if (nextStats) nextStats = withReached(nextStats, next)
      sounds.good()
    }
    // The "target reached" note stays until the next move.
    setReachedNote(justReached)
    const over = !canMove(result.board)
    if (over && nextStats) {
      const old = nextStats.levels[String(next.level)]?.best ?? null
      nextStats = withFinished(nextStats, next)
      setNewBest(!next.helped && next.board.score > 0 && (old === null || next.board.score > old))
      sounds.bad()
    }
    if (nextStats && nextStats !== known) saveStats(nextStats)
    latest.current = { game: next, stats: nextStats, undo: [...taken, current.board].slice(-UNDO_LIMIT) }
    setGame(next)
    setUndo(latest.current.undo)
    setGhosts(result.ghosts)
    setFresh({ merged: result.merged, spawned: result.spawned })
    setHint(null)
    clearTimeout(ghostTimer.current)
    ghostTimer.current = window.setTimeout(() => setGhosts([]), SLIDE_MS + 20)
    save(over ? null : next)
  }

  function takeBack() {
    const { game: current, undo: taken } = latest.current
    if (!current || taken.length === 0 || !canMove(current.board)) return
    const next: Game = { ...current, board: taken[taken.length - 1], helped: true }
    setGame(next)
    setUndo(taken.slice(0, -1))
    setGhosts([])
    setFresh({ merged: [], spawned: null })
    setHint(null)
    save(next)
  }

  function askHint() {
    if (!game) return
    const found = findMergeHint(game.board)
    setHint(found)
    if (found && !game.helped) {
      const next = { ...game, helped: true }
      setGame(next)
      save(next)
    }
  }

  // Keyboard: the arrow keys (or W A S D) slide the tiles.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey) return
      const target = event.target as HTMLElement | null
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return
      const direction = KEYS[event.key] ?? KEYS[event.key.toLowerCase()]
      if (!direction) return
      event.preventDefault()
      play(direction)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return
    swipe.current = { x: event.clientX, y: event.clientY }
    event.currentTarget.setPointerCapture?.(event.pointerId)
  }

  function onPointerUp(event: PointerEvent<HTMLDivElement>) {
    const start = swipe.current
    swipe.current = null
    if (!start) return
    const dx = event.clientX - start.x
    const dy = event.clientY - start.y
    if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE_PX) return
    play(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up')
  }

  if (!game || !stats) {
    return (
      <div className="page mine-page">
        <TopBar title="Sayı Birleştir" />
      </div>
    )
  }

  const level = mergeLevelById(game.level)
  const size = game.board.size
  const over = !canMove(game.board)
  const levelStats = stats.levels[String(level.id)] ?? EMPTY_STATS
  const best = Math.max(levelStats.best ?? 0, game.helped ? 0 : game.board.score)
  // In id order, so a tile keeps its place among the others and slides instead of jumping (new tiles come last, on top).
  const tiles = [...ghosts.map((tile) => ({ tile, ghost: true })), ...game.board.tiles.map((tile) => ({ tile, ghost: false }))].sort(
    (a, b) => a.tile.id - b.tile.id,
  )

  return (
    <div className="page mine-page merge-page">
      <TopBar title="Sayı Birleştir" />

      <div className="mine-levels merge-levels" role="radiogroup" aria-label="Zorluk">
        {MERGE_LEVELS.map((option) => (
          <button
            key={option.id}
            type="button"
            role="radio"
            aria-checked={option.id === level.id}
            className={option.id === level.id ? 'selected' : ''}
            onClick={() => requestNew(option.id)}
          >
            <strong>{option.name}</strong>
            <small>
              {option.size}×{option.size} · hedef {option.target}
            </small>
          </button>
        ))}
      </div>

      <div className="mine-layout">
        <div className="mine-board-column">
          <div className="mine-toolbar">
            <span className="mine-counter" title="Puan">
              ⭐ {game.board.score.toLocaleString('tr-TR')}
            </span>
            <span className="mine-counter" title="Bu düzeyde ipucusuz en iyi puanın">
              🏆 {best.toLocaleString('tr-TR')}
            </span>
            <button type="button" className="btn merge-undo-btn" onClick={takeBack} disabled={undo.length === 0 || over}>
              ↶ Geri al
            </button>
            <button type="button" className="btn primary" onClick={askHint} disabled={over}>
              💡 İpucu
            </button>
          </div>

          {pendingLevel !== null ? (
            <div className="confirm-row mine-end" role="dialog" aria-label="Yeni oyun">
              <span>
                Bu oyunu bırakıp yeni bir oyun ({mergeLevelById(pendingLevel).name.toLocaleLowerCase('tr-TR')}) başlasın mı? Bu oyunun puanı sonuçlarına
                yine yazılır.
              </span>
              <div className="button-row">
                <button type="button" className="btn primary" onClick={() => startGame(pendingLevel)}>
                  Evet, yeni oyun
                </button>
                <button type="button" className="btn" onClick={() => setPendingLevel(null)}>
                  Vazgeç
                </button>
              </div>
            </div>
          ) : over ? (
            <section className="end-panel mine-end loss" role="status">
              <h2>Hamle kalmadı</h2>
              <p>
                {game.board.score.toLocaleString('tr-TR')} puan, en büyük taşın {maxTile(game.board)}.
                {game.reached ? ` Hedefe (${level.target}) ulaştın!` : ''}
                {newBest && ' Bu düzeyde en iyi puanın!'}
                {game.helped && ' İpucu ya da Geri al kullandığın için en iyi puana sayılmadı.'}
              </p>
              <div className="button-row">
                <button type="button" className="btn primary" onClick={() => startGame(level.id)}>
                  Yeni oyun
                </button>
                <a className="btn" href="#/">
                  Ana ekran
                </a>
              </div>
            </section>
          ) : reachedNote ? (
            <section className="end-panel mine-end win" role="status">
              <h2>🎉 {level.target} taşını yaptın!</h2>
              <p>Hedefe ulaştın. İstersen devam et, daha büyük taşlar yapabilirsin.</p>
              <div className="button-row">
                <button type="button" className="btn primary" onClick={() => setReachedNote(false)}>
                  Devam et
                </button>
                <button type="button" className="btn" onClick={() => requestNew(level.id)}>
                  Yeni oyun
                </button>
              </div>
            </section>
          ) : (
            hint && (
              <p className="mine-hint" role="status">
                {hint.text}
              </p>
            )
          )}

          <div
            className={`merge-board${over ? ' over' : ''}`}
            style={{ '--size': size } as CSSProperties}
            onPointerDown={onPointerDown}
            onPointerUp={onPointerUp}
            onPointerCancel={() => (swipe.current = null)}
            role="application"
            aria-label={`Sayı Birleştir tahtası, ${size}×${size}. Ok tuşlarıyla ya da kaydırarak oyna.`}
          >
            {Array.from({ length: size * size }, (_, cell) => (
              <div key={cell} className="merge-cell" />
            ))}
            {tiles.map(({ tile, ghost }) => {
              const digits = String(tile.value).length
              const born = fresh.merged.includes(tile.id) ? ' pop' : fresh.spawned === tile.id ? ' spawn' : ''
              return (
                <div
                  key={`t${tile.id}`}
                  className={`merge-tile${ghost ? ' ghost' : ''}`}
                  style={{ '--r': Math.floor(tile.cell / size), '--c': tile.cell % size } as CSSProperties}
                >
                  <div
                    className={`merge-face d${Math.min(digits, 5)}${tile.value >= 1024 ? ' glow' : ''}${born}`}
                    style={{ '--tile': tileColor(tile.value) } as CSSProperties}
                  >
                    {tile.value}
                  </div>
                </div>
              )
            })}
            {hint && !over && (
              <div className="merge-hint-arrow" aria-hidden="true">
                {ARROWS[hint.direction]}
              </div>
            )}
          </div>
        </div>

        <aside className="side-panel">
          {!over && (
            <>
              <div className="status-box">
                {hint ? `Koçun önerisi: ${DIRECTION_LABELS[hint.direction]}` : 'Kaydır: ok tuşları ya da tahtada parmağını (fareyi) kaydır.'}
              </div>
              <div className="button-row">
                <button type="button" className="btn" onClick={() => requestNew(level.id)}>
                  ↻ Yeni oyun
                </button>
              </div>
            </>
          )}

          <section className="mine-stats">
            <h2>{level.name} · senin sonuçların</h2>
            <div className="player-levels">
              <div className="level-box">
                <span>En iyi puanın</span>
                <strong>{levelStats.best === null ? '—' : levelStats.best.toLocaleString('tr-TR')}</strong>
                <small>ipucusuz, geri almadan</small>
              </div>
              <div className="level-box">
                <span>En büyük taşın</span>
                <strong>{levelStats.bestTile || '—'}</strong>
                <small>
                  {levelStats.reached > 0 ? `${levelStats.reached} kez hedefe ulaştın` : `${levelStats.played} oyun`}
                </small>
              </div>
            </div>
          </section>

          <details className="mine-rules" open={levelStats.played === 0 || undefined}>
            <summary>Nasıl oynanır?</summary>
            <ul>
              {rulesFor(level.target).map((rule) => (
                <li key={rule}>{rule}</li>
              ))}
            </ul>
          </details>
        </aside>
      </div>
    </div>
  )
}

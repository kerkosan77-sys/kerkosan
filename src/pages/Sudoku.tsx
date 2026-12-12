import { useEffect, useRef, useState } from 'react'
import Toggle from '../components/Toggle'
import TopBar from '../components/TopBar'
import { sounds } from '../core/sound'
import { loadSavedSudoku, loadSudokuStats, saveSavedSudoku, saveSudokuStats } from '../db/db'
import type { SudokuLevelStats, SudokuStats } from '../db/types'
import { timeText } from '../games/minesweeper/logic'
import {
  PEERS,
  SUDOKU_LEVELS,
  boxOf,
  colOf,
  conflicts,
  digitsOf,
  findSudokuHint,
  generatePuzzle,
  rowOf,
  sudokuLevelById,
  type SavedSudoku,
  type SudokuHint,
} from '../games/sudoku/logic'

const EMPTY_STATS: SudokuLevelStats = { solved: 0, best: null, perfect: 0 }
const DIGITS = [1, 2, 3, 4, 5, 6, 7, 8, 9]
const UNDO_LIMIT = 200

const RULES = [
  'Amaç: boş karelere 1-9 arası sayılar yazmak. Her satırda, her sütunda ve kalın çizgili her 3×3 kutuda 1-9 arası sayıların her biri bir kez bulunur.',
  'Bir kareye dokun, sonra alttan bir sayı seç (bilgisayarda klavyeden de yazabilirsin; oklarla kare değiştirirsin).',
  '✏️ Not açıkken seçtiğin sayılar karenin köşesine küçük not olarak yazılır: "buraya 3 ya da 7 gelebilir" diye hatırlamak için. Bir sayı yazınca aynı satır, sütun ve kutudaki o sayının notları kendiliğinden silinir.',
  'Kurala uymayan sayı (aynı satırda, sütunda ya da kutuda ikinci kez) hep kırmızı görünür. "Yanlışları hemen göster" açıksa çözüme uymayan sayılar da kırmızı olur.',
  'İki kolay yol: 1) Bir karenin satırında, sütununda ve kutusunda 8 farklı sayı varsa oraya kalan sayı gelir. 2) Bir kutuda bir sayının gidebileceği tek kare kaldıysa o sayı oraya gelir.',
  'Takılınca 💡 İpucu: koç sıradaki kolay adımı gösterir ve nedenini anlatır. Bulmacalar tahminsiz, bu adımlarla çözülebilir. İpucu kullanılan bulmacalar en iyi süreye sayılmaz.',
]

type Game = SavedSudoku

function newGame(level: number): Game {
  const { puzzle, solution } = generatePuzzle(sudokuLevelById(level))
  return { level, puzzle, solution, values: puzzle.slice(), notes: new Array<number>(81).fill(0), mistakes: 0, hints: 0, seconds: 0 }
}

const solvedGame = (game: Game) => game.values.every((value, cell) => value === game.solution[cell])
const hasProgress = (game: Game) => game.values.some((value, cell) => value !== game.puzzle[cell]) || game.notes.some((n) => n !== 0)

function isSaved(value: unknown): value is SavedSudoku {
  const game = value as SavedSudoku | undefined
  return !!game && [game.puzzle, game.solution, game.values, game.notes].every((list) => Array.isArray(list) && list.length === 81)
}

export default function Sudoku() {
  const [stats, setStats] = useState<SudokuStats | null>(null)
  const [game, setGame] = useState<Game | null>(null)
  const [selected, setSelected] = useState<number | null>(null)
  const [noteMode, setNoteMode] = useState(false)
  const [hint, setHint] = useState<SudokuHint | null>(null)
  const [undo, setUndo] = useState<Pick<Game, 'values' | 'notes'>[]>([])
  /** A level to switch to, waiting for "leave this puzzle?" to be answered. */
  const [pendingLevel, setPendingLevel] = useState<number | null>(null)
  const [newBest, setNewBest] = useState(false)
  const [preparing, setPreparing] = useState(false)

  const latest = useRef({ game, selected, noteMode, stats })
  latest.current = { game, selected, noteMode, stats }

  useEffect(() => {
    let alive = true
    Promise.all([loadSudokuStats(), loadSavedSudoku()])
      .then(([loaded, saved]) => {
        if (!alive) return
        setStats(loaded)
        if (isSaved(saved) && !solvedGame(saved)) setGame({ ...saved, level: sudokuLevelById(saved.level).id })
        else start(sudokuLevelById(loaded.level).id)
      })
      .catch(() => {
        if (!alive) return
        setStats({ level: 2, levels: {} })
        start(2)
      })
    return () => {
      alive = false
    }
    // Runs once on opening.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const won = game !== null && solvedGame(game)

  // The clock runs while the puzzle is unsolved and the page is in sight; the puzzle is kept every few seconds.
  useEffect(() => {
    if (!game || won) return
    const timer = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return
      setGame((current) => {
        if (!current) return current
        const next = { ...current, seconds: current.seconds + 1 }
        if (next.seconds % 5 === 0) void saveSavedSudoku(next).catch(() => undefined)
        return next
      })
    }, 1000)
    return () => clearInterval(timer)
  }, [game === null, won]) // eslint-disable-line react-hooks/exhaustive-deps

  function start(level: number) {
    setPreparing(true)
    setPendingLevel(null)
    // Made after the "preparing" note is drawn (making a hard puzzle takes a moment).
    window.setTimeout(() => {
      const next = newGame(level)
      setGame(next)
      setSelected(null)
      setHint(null)
      setUndo([])
      setNewBest(false)
      setPreparing(false)
      void saveSavedSudoku(next).catch(() => undefined)
      const known = latest.current.stats
      if (known && known.level !== level) saveStats({ ...known, level })
    }, 30)
  }

  function requestNew(level: number) {
    const current = latest.current.game
    if (current && !solvedGame(current) && hasProgress(current)) setPendingLevel(level)
    else start(level)
  }

  function saveStats(next: SudokuStats) {
    setStats(next)
    void saveSudokuStats(next).catch(() => undefined)
  }

  /** Applies a change to the puzzle (kept for "Geri al"), then checks for a solve. */
  function change(next: Game) {
    const current = latest.current.game
    if (!current) return
    setUndo((taken) => [...taken, { values: current.values, notes: current.notes }].slice(-UNDO_LIMIT))
    setGame(next)
    setHint(null)
    if (solvedGame(next)) finish(next)
    else void saveSavedSudoku(next).catch(() => undefined)
  }

  function finish(done: Game) {
    sounds.good()
    void saveSavedSudoku(null).catch(() => undefined)
    const known = latest.current.stats
    if (!known) return
    const key = String(done.level)
    const old = known.levels[key] ?? EMPTY_STATS
    const best = done.hints === 0 && (old.best === null || done.seconds < old.best)
    setNewBest(best)
    const entry: SudokuLevelStats = {
      solved: old.solved + 1,
      best: best ? done.seconds : old.best,
      perfect: old.perfect + (done.hints === 0 && done.mistakes === 0 ? 1 : 0),
    }
    saveStats({ ...known, level: done.level, levels: { ...known.levels, [key]: entry } })
  }

  function enter(digit: number) {
    const { game: current, selected: cell, noteMode: notes } = latest.current
    if (!current || cell === null || solvedGame(current) || current.puzzle[cell] !== 0) return
    if (notes) {
      if (current.values[cell] !== 0) return
      const next = current.notes.slice()
      next[cell] ^= 1 << digit
      change({ ...current, notes: next })
      return
    }
    if (current.values[cell] === digit) {
      erase()
      return
    }
    const values = current.values.slice()
    values[cell] = digit
    const nextNotes = current.notes.slice()
    nextNotes[cell] = 0
    // The number is no longer a choice for the squares that see it.
    for (const peer of PEERS[cell]) nextNotes[peer] &= ~(1 << digit)
    const wrong = digit !== current.solution[cell]
    if (wrong) sounds.bad()
    change({ ...current, values, notes: nextNotes, mistakes: current.mistakes + (wrong ? 1 : 0) })
  }

  function erase() {
    const { game: current, selected: cell } = latest.current
    if (!current || cell === null || solvedGame(current) || current.puzzle[cell] !== 0) return
    if (current.values[cell] === 0 && current.notes[cell] === 0) return
    const values = current.values.slice()
    const notes = current.notes.slice()
    values[cell] = 0
    notes[cell] = 0
    change({ ...current, values, notes })
  }

  function takeBack() {
    const current = latest.current.game
    if (!current || undo.length === 0 || solvedGame(current)) return
    const last = undo[undo.length - 1]
    setUndo(undo.slice(0, -1))
    const next = { ...current, ...last }
    setGame(next)
    setHint(null)
    void saveSavedSudoku(next).catch(() => undefined)
  }

  function askHint() {
    if (!game || won) return
    const found = findSudokuHint(game.values, game.solution)
    setHint(found)
    if (!found) return
    setSelected(found.cell)
    const next = { ...game, hints: game.hints + 1 }
    setGame(next)
    void saveSavedSudoku(next).catch(() => undefined)
  }

  // Keyboard: numbers write, Backspace / Delete erase, arrows move, N switches notes.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey) return
      const target = event.target as HTMLElement | null
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return
      const { selected: cell } = latest.current
      if (/^[1-9]$/.test(event.key)) enter(Number(event.key))
      else if (event.key === 'Backspace' || event.key === 'Delete' || event.key === '0') erase()
      else if (event.key === 'n' || event.key === 'N') setNoteMode((on) => !on)
      else if (event.key.startsWith('Arrow')) {
        const at = cell ?? 40
        const r = rowOf(at)
        const c = colOf(at)
        const next =
          event.key === 'ArrowUp'
            ? ((r + 8) % 9) * 9 + c
            : event.key === 'ArrowDown'
              ? ((r + 1) % 9) * 9 + c
              : event.key === 'ArrowLeft'
                ? r * 9 + ((c + 8) % 9)
                : r * 9 + ((c + 1) % 9)
        setSelected(cell === null ? 40 : next)
      } else return
      event.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  if (!game || !stats) {
    return (
      <div className="page mine-page">
        <TopBar title="Sudoku" />
        <p className="status-box">Bulmaca hazırlanıyor…</p>
      </div>
    )
  }

  const level = sudokuLevelById(game.level)
  const levelStats = stats.levels[String(level.id)] ?? EMPTY_STATS
  const showMistakes = stats.showMistakes !== false
  const clashes = conflicts(game.values)
  const chosen = selected === null ? 0 : game.values[selected]
  const placed = DIGITS.map((digit) => game.values.filter((value) => value === digit).length)
  const hintArea = new Set(hint?.area ?? [])
  const hintClues = new Set(hint?.clues ?? [])

  const cells = game.values.map((value, cell) => {
    const given = game.puzzle[cell] !== 0
    const classes = ['sudoku-cell']
    if (colOf(cell) % 3 === 2 && colOf(cell) < 8) classes.push('box-right')
    if (rowOf(cell) % 3 === 2 && rowOf(cell) < 8) classes.push('box-bottom')
    if (given) classes.push('given')
    if (selected !== null) {
      if (cell === selected) classes.push('selected')
      else if (rowOf(cell) === rowOf(selected) || colOf(cell) === colOf(selected) || boxOf(cell) === boxOf(selected)) classes.push('peer')
      if (chosen !== 0 && value === chosen && cell !== selected) classes.push('same')
    }
    if (hintArea.has(cell)) classes.push('hint-area')
    if (hintClues.has(cell)) classes.push('hint-clue')
    if (hint?.cell === cell) classes.push('hint-cell')
    if (value !== 0 && (clashes.has(cell) || (showMistakes && !given && value !== game.solution[cell]))) classes.push('wrong')
    const notes = value === 0 ? digitsOf(game.notes[cell]) : []
    return (
      <button
        key={cell}
        type="button"
        className={classes.join(' ')}
        onClick={() => setSelected(cell)}
        aria-label={`${rowOf(cell) + 1}. satır, ${colOf(cell) + 1}. sütun: ${value === 0 ? (notes.length ? `not ${notes.join(', ')}` : 'boş') : value}`}
      >
        {value !== 0 ? (
          value
        ) : notes.length > 0 ? (
          <span className="sudoku-notes" aria-hidden="true">
            {DIGITS.map((digit) => (
              <span key={digit}>{notes.includes(digit) ? digit : ''}</span>
            ))}
          </span>
        ) : null}
      </button>
    )
  })

  let status: string
  if (preparing) status = 'Yeni bulmaca hazırlanıyor…'
  else if (selected === null) status = 'Bir kareye dokun, sonra alttan sayısını seç.'
  else if (game.puzzle[selected] !== 0) status = 'Bu sayı bulmacanın kendi sayısı; değişmez. Boş bir kare seç.'
  else if (noteMode) status = '✏️ Not açık: seçtiğin sayılar karenin köşesine not olarak yazılır.'
  else status = 'Alttan bir sayı seç. Aynı sayıya tekrar basmak siler.'

  return (
    <div className="page mine-page sudoku-page">
      <TopBar title="Sudoku" />

      <div className="mine-levels" role="radiogroup" aria-label="Zorluk">
        {SUDOKU_LEVELS.map((option) => (
          <button
            key={option.id}
            type="button"
            role="radio"
            aria-checked={option.id === level.id}
            className={option.id === level.id ? 'selected' : ''}
            onClick={() => requestNew(option.id)}
            disabled={preparing}
          >
            <strong>{option.name}</strong>
            <small>{option.id === 4 ? 'en az ipucu sayısı' : `${option.clues} sayı verili`}</small>
          </button>
        ))}
      </div>

      <div className="mine-layout">
        <div className="mine-board-column sudoku-column">
          <div className="mine-toolbar">
            <span className="mine-counter" title="Süre">
              ⏱ {timeText(game.seconds)}
            </span>
            {showMistakes && (
              <span className="mine-counter" title="Çözüme uymayan sayılar">
                ❌ {game.mistakes}
              </span>
            )}
            <button type="button" className="btn sudoku-undo-btn" onClick={takeBack} disabled={undo.length === 0 || won}>
              ↶ Geri al
            </button>
            <button type="button" className="btn primary" onClick={askHint} disabled={won || preparing}>
              💡 İpucu
            </button>
          </div>

          {pendingLevel !== null ? (
            <div className="confirm-row mine-end" role="dialog" aria-label="Yeni bulmaca">
              <span>Bu bulmacayı bırakıp yeni bir {sudokuLevelById(pendingLevel).name.toLocaleLowerCase('tr-TR')} bulmaca açılsın mı? Buradaki sayılar silinir.</span>
              <div className="button-row">
                <button type="button" className="btn primary" onClick={() => start(pendingLevel)}>
                  Evet, yeni bulmaca
                </button>
                <button type="button" className="btn" onClick={() => setPendingLevel(null)}>
                  Vazgeç
                </button>
              </div>
            </div>
          ) : won ? (
            <section className="end-panel mine-end win" role="status">
              <h2>🎉 Çözdün!</h2>
              <p>
                {level.name} bulmacayı {timeText(game.seconds)} içinde çözdün.
                {game.mistakes === 0 && game.hints === 0 && ' Hiç yanlış yapmadan, ipucusuz!'}
                {newBest && ' Bu düzeyde en iyi süren!'}
                {game.hints > 0 && ` ${game.hints} ipucu kullandın; ipuçlu bulmacalar en iyi süreye sayılmaz.`}
              </p>
              <div className="button-row">
                <button type="button" className="btn primary" onClick={() => start(level.id)} disabled={preparing}>
                  Yeni bulmaca
                </button>
                <a className="btn" href="#/">
                  Ana ekran
                </a>
              </div>
            </section>
          ) : (
            hint && (
              <div className="mine-hint" role="status">
                <p>{hint.text}</p>
                {hint.digit !== null ? (
                  <button
                    type="button"
                    className="btn"
                    onClick={() => {
                      setSelected(hint.cell)
                      latest.current.selected = hint.cell
                      latest.current.noteMode = false
                      setNoteMode(false)
                      enter(hint.digit!)
                    }}
                  >
                    {hint.digit} yaz
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn"
                    onClick={() => {
                      setSelected(hint.cell)
                      latest.current.selected = hint.cell
                      erase()
                    }}
                  >
                    Sil
                  </button>
                )}
              </div>
            )
          )}

          <div className={`sudoku-grid${won ? ' over' : ''}`} aria-label="Sudoku tahtası">
            {cells}
          </div>

          <div className="sudoku-pad">
            {DIGITS.map((digit, k) => (
              <button
                key={digit}
                type="button"
                className={`sudoku-key${placed[k] >= 9 ? ' done' : ''}`}
                onClick={() => enter(digit)}
                disabled={won || selected === null}
                aria-label={`${digit}${placed[k] >= 9 ? ' (dokuzu da yerinde)' : ''}`}
              >
                {digit}
                <small>{placed[k] >= 9 ? '✓' : 9 - placed[k]}</small>
              </button>
            ))}
          </div>
          <div className="sudoku-tools">
            <button
              type="button"
              className={`btn${noteMode ? ' primary' : ''}`}
              aria-pressed={noteMode}
              onClick={() => setNoteMode((on) => !on)}
              disabled={won}
            >
              ✏️ {noteMode ? 'Not: açık' : 'Not'}
            </button>
            <button type="button" className="btn" onClick={erase} disabled={won || selected === null}>
              ⌫ Sil
            </button>
          </div>
        </div>

        <aside className="side-panel">
          {!won && (
            <>
              <div className="status-box">{status}</div>
              <div className="button-row">
                <button type="button" className="btn" onClick={() => requestNew(level.id)} disabled={preparing}>
                  ↻ Yeni bulmaca
                </button>
              </div>
            </>
          )}

          <div className="toggle-list">
            <Toggle
              label="Yanlışları hemen göster"
              description="Çözüme uymayan bir sayı yazınca hemen kırmızı olur ve yanlış sayısı sayılır."
              checked={showMistakes}
              onChange={(on) => saveStats({ ...stats, showMistakes: on })}
            />
          </div>

          <section className="mine-stats">
            <h2>{level.name} · senin sonuçların</h2>
            <div className="player-levels">
              <div className="level-box">
                <span>Çözdüğün</span>
                <strong>{levelStats.solved}</strong>
                <small>{levelStats.perfect > 0 ? `${levelStats.perfect} tanesi hatasız, ipucusuz` : 'bulmaca'}</small>
              </div>
              <div className="level-box">
                <span>En iyi süren</span>
                <strong>{levelStats.best === null ? '—' : timeText(levelStats.best)}</strong>
                <small>ipucusuz</small>
              </div>
            </div>
          </section>

          <details className="mine-rules" open={levelStats.solved === 0 || undefined}>
            <summary>Nasıl oynanır?</summary>
            <ul>
              {RULES.map((rule) => (
                <li key={rule}>{rule}</li>
              ))}
            </ul>
          </details>
        </aside>
      </div>
    </div>
  )
}

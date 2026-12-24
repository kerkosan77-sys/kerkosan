import { useEffect, useMemo, useRef, useState } from 'react'
import ListHead from '../components/ListHead'
import TopBar from '../components/TopBar'
import TrainingTabs from '../components/TrainingTabs'
import { autoSave } from '../core/cloud'
import {
  continuationsOf,
  numberedLabel,
  openingLabels,
  openingPositions,
  parentOf,
  type Opening,
} from '../core/openings'
import { moveSound, sounds } from '../core/sound'
import type { BoardMark, GameModule, Side } from '../core/types'
import { loadOpeningProgress, markOpeningLearned } from '../db/db'

/** "#/<oyun>/acilislar" lists the openings, "#/<oyun>/acilislar/<id>" shows one. */
export default function Openings({ game, openingId }: { game: GameModule; openingId?: string }) {
  const set = game.openings
  const list = useMemo(() => set?.list() ?? [], [set])
  const [learned, setLearned] = useState<string[]>([])

  useEffect(() => {
    let alive = true
    loadOpeningProgress(game.id).then((done) => alive && setLearned(done))
    return () => {
      alive = false
    }
  }, [game])

  const opening = openingId ? list.find((o) => o.id === openingId) : undefined
  if (opening) {
    return (
      <OpeningViewer
        key={opening.id}
        game={game}
        opening={opening}
        learned={learned.includes(opening.id)}
        onLearned={async () => {
          setLearned(await markOpeningLearned(game.id, opening.id))
          void autoSave()
        }}
      />
    )
  }

  return (
    <div className="page fit-page">
      <TopBar title={`${game.name} · Açılışlar`} />
      <TrainingTabs game={game} current="openings" />
      <div className="narrow fit-body">
        {set ? <OpeningList game={game} list={list} learned={learned} /> : <p className="center">Bu oyun için açılış listesi yok.</p>}
      </div>
    </div>
  )
}

const fold = (text: string) => text.toLocaleLowerCase('tr-TR').replace(/[^\p{L}\p{N}]+/gu, ' ')

/** The heading, the progress and the search stay in place; the openings scroll under them, group by group. */
function OpeningList({ game, list, learned }: { game: GameModule; list: Opening[]; learned: string[] }) {
  const set = game.openings!
  const [query, setQuery] = useState('')
  const done = list.filter((o) => learned.includes(o.id)).length
  const words = fold(query).split(' ').filter(Boolean)
  const matches = (opening: Opening) => {
    if (words.length === 0) return true
    const text = fold(`${opening.name} ${opening.aka ?? ''} ${openingLabels(game, opening).join(' ')}`)
    return words.every((word) => text.includes(word))
  }
  const shown = list.filter(matches)
  const popular = list.filter((o) => o.popular)
  // A new search shows its first results, wherever the list was scrolled to.
  const listRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (listRef.current) listRef.current.scrollTop = 0
  }, [query])

  return (
    <section className="card scroll-box">
      <ListHead title={`${game.name} açılışları`} done={done} total={list.length} />
      {list.length > 20 && (
        <input
          type="search"
          className="opening-search"
          placeholder="Açılış ara"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          aria-label="Açılış ara"
        />
      )}

      <div className="lesson-list scroll-list" ref={listRef}>
        {words.length === 0 && popular.length > 0 && (
          <section className="lesson-level">
            <h3>⭐ Önce bunları öğren</h3>
            {popular.map((opening) => (
              <OpeningCard key={opening.id} game={game} opening={opening} learned={learned.includes(opening.id)} />
            ))}
          </section>
        )}

        {set.groups.map((group) => {
          const items = shown.filter((o) => o.group === group.id)
          if (items.length === 0) return null
          return (
            <section key={group.id} className="lesson-level">
              <h3>{group.title}</h3>
              {items.map((opening) => (
                <OpeningCard key={opening.id} game={game} opening={opening} learned={learned.includes(opening.id)} />
              ))}
            </section>
          )
        })}
        {shown.length === 0 && <p className="center">Bulunamadı</p>}
      </div>
    </section>
  )
}

function OpeningCard({ game, opening, learned }: { game: GameModule; opening: Opening; learned: boolean }) {
  return (
    <a href={`#/${game.slug}/acilislar/${opening.id}`} className={`lesson-card opening-card${learned ? ' done' : ''}`}>
      <span className="lesson-number" aria-hidden="true">
        {learned ? '✓' : opening.trap ? '!' : opening.moves.length}
      </span>
      <strong className="lesson-text">{opening.name}</strong>
    </a>
  )
}

/** `helped`: a move had to be shown with an arrow, so the run does not count as learned. */
type Practice = { side: Side; status: 'try' | 'wrong' | 'done'; tries: number; helped: boolean }

/** One opening: its moves one by one, then the learner plays them from memory. */
function OpeningViewer({
  game,
  opening,
  learned,
  onLearned,
}: {
  game: GameModule
  opening: Opening
  learned: boolean
  onLearned: () => Promise<void>
}) {
  const Board = game.Board
  const positions = useMemo(() => openingPositions(game, opening), [game, opening])
  const labels = useMemo(() => openingLabels(game, opening), [game, opening])
  const parent = useMemo(() => parentOf(game, opening), [game, opening])
  const next = useMemo(() => continuationsOf(game, opening), [game, opening])
  const total = opening.moves.length
  const [ply, setPly] = useState(total)
  const [autoplay, setAutoplay] = useState(false)
  const [practice, setPractice] = useState<Practice | null>(null)
  const timer = useRef<number | undefined>(undefined)

  useEffect(() => () => window.clearTimeout(timer.current), [])

  // On phones the moves are one sliding line: the move on the board stays in view.
  const movesRef = useRef<HTMLOListElement>(null)
  useEffect(() => {
    const line = movesRef.current
    const move = line?.querySelector<HTMLElement>('.current')
    if (line) line.scrollLeft = move ? move.offsetLeft - (line.clientWidth - move.offsetWidth) / 2 : 0
  }, [ply, practice])

  const sideAt = (at: number): Side => (at % 2 === 0 ? 'w' : 'b')

  function step(to: number, sound = true) {
    const target = Math.max(0, Math.min(total, to))
    if (sound && target === ply + 1) {
      const played = game.playAt(positions[ply], opening.moves[ply])
      moveSound(game.id, played?.label, game.stonesPlaced?.(positions[ply], opening.moves[ply]))
    }
    setPly(target)
  }

  // Watching: one move a little more than every second.
  useEffect(() => {
    if (!autoplay) return
    if (ply >= total) {
      setAutoplay(false)
      return
    }
    timer.current = window.setTimeout(() => step(ply + 1), ply === 0 ? 500 : 1100)
    return () => window.clearTimeout(timer.current)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoplay, ply, total])

  // Practising: the other side's moves are played for the learner.
  useEffect(() => {
    if (!practice || practice.status === 'done' || ply >= total || sideAt(ply) === practice.side) return
    timer.current = window.setTimeout(() => step(ply + 1), 650)
    return () => window.clearTimeout(timer.current)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [practice, ply, total])

  function startPractice(side: Side) {
    window.clearTimeout(timer.current)
    setAutoplay(false)
    setPly(0)
    setPractice({ side, status: 'try', tries: 0, helped: false })
  }

  function stopPractice() {
    window.clearTimeout(timer.current)
    setPractice(null)
    setPly(total)
  }

  function handleMove(move: string): boolean {
    if (!practice || practice.status === 'done' || ply >= total || sideAt(ply) !== practice.side) return false
    if (move !== opening.moves[ply]) {
      if (!game.playAt(positions[ply], move)) return false
      window.setTimeout(sounds.bad, 60)
      const tries = practice.tries + 1
      setPractice({ ...practice, status: 'wrong', tries, helped: practice.helped || tries >= 2 })
      return false
    }
    step(ply + 1)
    if (ply + 1 >= total) {
      window.setTimeout(sounds.good, 180)
      setPractice({ ...practice, status: 'done', tries: 0 })
      if (!practice.helped) void onLearned()
    } else {
      setPractice({ ...practice, status: 'try', tries: 0 })
    }
    return true
  }

  const position = positions[ply] ?? positions[0]
  const lastMove = ply > 0 ? opening.moves[ply - 1] : null
  const yourTurn = !!practice && practice.status !== 'done' && ply < total && sideAt(ply) === practice.side
  // After two wrong tries the move is shown with an arrow.
  const marks: BoardMark[] | undefined = yourTurn && practice.tries >= 2 ? [{ kind: 'best', move: opening.moves[ply] }] : undefined
  const perspective: Side = practice ? practice.side : game.id === 'chess' ? opening.side : 'w'
  const note = ply > 0 ? opening.notes?.[ply - 1] : undefined
  const sideName = (side: Side) => game.sideLabels[side]
  const otherSide: Side = opening.side === 'w' ? 'b' : 'w'

  return (
    <div className="page">
      <TopBar title={`${game.name} · Açılışlar`} backTo={`${game.slug}/acilislar`} backLabel="Açılışlar" />
      <div className={game.wideBoard ? 'game-layout wide' : 'game-layout'}>
        <div className="board-column">
          <Board
            id="opening-board"
            position={position}
            perspective={perspective}
            interactive={yourTurn}
            onMove={handleMove}
            lastMove={lastMove}
            marks={marks}
          />
        </div>

        <aside className="side-panel opening-panel">
          <h2 className="opening-title">
            {opening.name}
            {learned && <span className="ok-text"> ✓</span>}
          </h2>

          <ol className="opening-moves-list" aria-label="Hamleler" ref={movesRef}>
            {/* While practising, only the moves already played are shown: the rest is from memory. */}
            {(practice && practice.status !== 'done' ? labels.slice(0, ply) : labels).map((label, i) => (
              <li key={i}>
                <button
                  type="button"
                  className={`opening-move${i < ply ? ' played' : ''}${i === ply - 1 ? ' current' : ''}`}
                  onClick={() => !practice && step(i + 1, false)}
                  disabled={!!practice}
                >
                  {numberedLabel(game, label, i)}
                </button>
              </li>
            ))}
          </ol>

          <div className="panel-scroll">
            {note && <p className="lesson-feedback hint opening-note">💡 {note}</p>}

            <section className={`lesson-text-card${opening.trap ? ' trap' : ''}`}>
              <p>{opening.idea}</p>
            </section>

            {parent && <RelatedOpenings game={game} title="Bu açılış şunun devamı" list={[parent]} />}
            {next.length > 0 && <RelatedOpenings game={game} title="Devamları" list={next} />}
          </div>

          {practice ? (
            <PracticeStatus
              practice={practice}
              yourTurn={yourTurn}
              sideName={sideName(practice.side)}
              onAgain={() => startPractice(practice.side)}
              onOther={() => startPractice(practice.side === 'w' ? 'b' : 'w')}
              otherName={sideName(practice.side === 'w' ? 'b' : 'w')}
              onStop={stopPractice}
            />
          ) : (
            <>
              <div className="button-row opening-nav" role="group" aria-label="Hamleler arasında gez">
                <button type="button" className="btn" onClick={() => step(0, false)} disabled={ply === 0} aria-label="Başa dön">
                  ⏮
                </button>
                <button type="button" className="btn" onClick={() => step(ply - 1, false)} disabled={ply === 0} aria-label="Bir hamle geri">
                  ◀
                </button>
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    if (autoplay) setAutoplay(false)
                    else {
                      if (ply >= total) setPly(0)
                      setAutoplay(true)
                    }
                  }}
                >
                  {autoplay ? '⏸ Durdur' : '▶ Oynat'}
                </button>
                <button type="button" className="btn" onClick={() => step(ply + 1)} disabled={ply >= total} aria-label="Bir hamle ileri">
                  ▶
                </button>
                <button type="button" className="btn" onClick={() => step(total, false)} disabled={ply >= total} aria-label="Sona git">
                  ⏭
                </button>
              </div>
              <div className="button-row">
                <button type="button" className="btn primary" onClick={() => startPractice(opening.side)}>
                  {sideName(opening.side)} ile oyna
                </button>
                {total > 1 && (
                  <button type="button" className="btn" onClick={() => startPractice(otherSide)}>
                    {sideName(otherSide)} ile oyna
                  </button>
                )}
              </div>
            </>
          )}
        </aside>
      </div>
    </div>
  )
}

function RelatedOpenings({ game, title, list }: { game: GameModule; title: string; list: Opening[] }) {
  return (
    <section className="opening-related">
      <h3>{title}</h3>
      <ul>
        {list.map((opening) => (
          <li key={opening.id}>
            <a href={`#/${game.slug}/acilislar/${opening.id}`}>{opening.name}</a>
          </li>
        ))}
      </ul>
    </section>
  )
}

function PracticeStatus({
  practice,
  yourTurn,
  sideName,
  otherName,
  onAgain,
  onOther,
  onStop,
}: {
  practice: Practice
  yourTurn: boolean
  sideName: string
  otherName: string
  onAgain: () => void
  onOther: () => void
  onStop: () => void
}) {
  return (
    <div className="opening-practice">
      {practice.status === 'done' ? (
        practice.helped ? (
          <p className="lesson-feedback hint">Bir de oksuz dene</p>
        ) : (
          <p className="lesson-feedback good">🎉 Açılışı ezberden oynadın!</p>
        )
      ) : practice.status === 'wrong' ? (
        <p className="lesson-feedback bad">✗ {practice.tries >= 2 ? 'Doğru hamle okla gösterildi' : 'Başka bir hamle dene'}</p>
      ) : (
        <p className="lesson-feedback hint">{yourTurn ? `Sıra sende (${sideName})` : 'Rakip oynuyor…'}</p>
      )}
      <div className="button-row">
        {practice.status === 'done' ? (
          <>
            <button type="button" className="btn primary" onClick={onAgain}>
              Tekrar oyna
            </button>
            <button type="button" className="btn" onClick={onOther}>
              {otherName} ile dene
            </button>
          </>
        ) : null}
        <button type="button" className="btn" onClick={onStop}>
          {practice.status === 'done' ? 'Hamlelere dön' : 'Alıştırmayı bırak'}
        </button>
      </div>
    </div>
  )
}

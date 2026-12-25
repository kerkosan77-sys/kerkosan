import { useEffect, useState } from 'react'
import NextStep, { FinishedStops } from '../components/NextStep'
import PhaseBars from '../components/PhaseBars'
import StopParts from '../components/StopParts'
import TopBar from '../components/TopBar'
import TopicSheet, { STATUS_LABELS, Trend } from '../components/TopicSheet'
import { useMedia } from '../components/useMedia'
import { useTraining } from '../components/useTraining'
import { onAnalysed } from '../core/analysis/background'
import { cachedProgress, loadProgress, type Progress } from '../core/stats/homeCache'
import { stepLink } from '../core/training/links'
import { refreshPreparing, watchPreparing, type PrepareStatus } from '../core/training/prepare'
import { statFor } from '../core/training/profile'
import type { Stop } from '../core/training/roadmap'
import { habitsOf } from '../core/training/session'
import { chooseStop, type Training } from '../core/training/store'
import type { TopicStat } from '../core/training/types'
import type { GameModule } from '../core/types'

type Tab = 'map' | 'analysis'

/** "#/<oyun>/harita": the user's own road map; "#/<oyun>/harita/analiz": the analysis it comes from. */
export default function RoadMapPage({ game, tab }: { game: GameModule; tab: Tab }) {
  const [version, setVersion] = useState(0)
  const [training] = useTraining(game, version)
  const [open, setOpen] = useState<string | null>(null)

  useEffect(() => {
    void refreshPreparing(game).catch(() => undefined)
    // A game analysed meanwhile changes the map.
    return onAnalysed((which) => which.id === game.id && setVersion((v) => v + 1))
  }, [game])

  const tabs: { id: Tab; href: string; icon: string; label: string }[] = [
    { id: 'map', href: `#/${game.slug}/harita`, icon: '🗺️', label: 'Yol haritası' },
    { id: 'analysis', href: `#/${game.slug}/harita/analiz`, icon: '🔬', label: 'Analizim' },
  ]
  const topic = training?.kit.topics.find((entry) => entry.id === open)
  const stat = topic && training ? statFor(training.profile, topic.id) : undefined

  async function workOn(topicId: string) {
    await chooseStop(game, topicId)
    window.location.hash = `#/${game.slug}/calisma/${topicId}`
  }

  return (
    <div className="page fit-page road-page">
      <TopBar title={`${game.name} · ${tab === 'map' ? 'Yol haritam' : 'Analizim'}`} />
      <nav className="training-tabs" aria-label="Yol haritası bölümleri">
        {tabs.map((entry) => (
          <a key={entry.id} href={entry.href} className={entry.id === tab ? 'selected' : ''} aria-current={entry.id === tab ? 'page' : undefined}>
            <span aria-hidden="true">{entry.icon}</span> {entry.label}
          </a>
        ))}
      </nav>
      {!training ? (
        <p className="center">Yükleniyor…</p>
      ) : (
        <div className="road-body fit-body">
          <div className="road-main fit-body">
            {tab === 'map' ? <MapTab game={game} training={training} onOpen={setOpen} /> : <AnalysisTab game={game} training={training} onOpen={setOpen} />}
          </div>
          <PrepareCard game={game} />
        </div>
      )}
      {topic && stat && (
        <TopicSheet
          game={game}
          topic={topic}
          stat={stat}
          current={training?.map.current?.topic.id === topic.id}
          onWork={() => void workOn(topic.id)}
          onClose={() => setOpen(null)}
        />
      )}
    </div>
  )
}

/** The next step, then every stop in the user's own order: what holds them back most comes first. */
function MapTab({ game, training, onOpen }: { game: GameModule; training: Training; onOpen: (topic: string) => void }) {
  const { stops } = training.map
  const open = stops.filter((stop) => stop.state !== 'good' && stop.state !== 'done')
  const settled = stops.filter((stop) => stop.state === 'good' || stop.state === 'done')
  return (
    <>
      <section className="card next-step-card">
        <FinishedStops training={training} />
        <NextStep game={game} training={training} parts />
      </section>
      <section className="card scroll-box road-box">
        <ol className="road scroll-list">
          {open.map((stop, i) => (
            <RoadStop key={stop.topic.id} stop={stop} onOpen={onOpen} end={i === open.length - 1} />
          ))}
          {settled.length > 0 && (
            <li className="road-heading">
              <h2>Bunlar tamam</h2>
            </li>
          )}
          {settled.map((stop) => (
            <RoadStop key={stop.topic.id} stop={stop} onOpen={onOpen} />
          ))}
        </ol>
      </section>
    </>
  )
}

/** `end`: the road ends here. */
function RoadStop({ stop, onOpen, end = false }: { stop: Stop; onOpen: (topic: string) => void; end?: boolean }) {
  const { topic, stat, state } = stop
  const settled = state === 'good' || state === 'done'
  // The habit behind most of the mistakes: why this stop is on this user's map.
  const habit = settled ? undefined : habitsOf(topic, stat)[0]?.habit.label
  return (
    <li className={`road-stop ${state}${end ? ' road-end' : ''}`}>
      <button type="button" onClick={() => onOpen(topic.id)} aria-current={state === 'now' ? 'step' : undefined}>
        <span className="road-mark" aria-hidden="true">
          {state === 'done' ? '✓' : topic.icon}
        </span>
        <span className="road-text">
          <strong>{topic.title}</strong>
          {habit && <span className="road-habit">{habit}</span>}
        </span>
        {state === 'good' ? <ScoreBadge stat={stat} /> : <StopParts stop={stop} />}
      </button>
    </li>
  )
}

function ScoreBadge({ stat }: { stat: TopicStat }) {
  return <span className={`score-badge ${stat.status}`}>{stat.score ?? '–'}</span>
}

/** Every skill measured in the user's games, the weakest first. */
function AnalysisTab({ game, training, onOpen }: { game: GameModule; training: Training; onOpen: (topic: string) => void }) {
  const [progress, setProgress] = useState<Progress | null>(() => cachedProgress(game.id))
  useEffect(() => {
    let alive = true
    loadProgress(game)
      .then((loaded) => alive && setProgress(loaded))
      .catch(() => undefined)
    return () => {
      alive = false
    }
  }, [game, training])

  const { profile, kit } = training
  const rows = kit.topics
    .map((topic) => ({ topic, stat: statFor(profile, topic.id)! }))
    .sort((a, b) => (a.stat.score ?? 200) - (b.stat.score ?? 200))
  const measured = rows.some((row) => row.stat.score !== null)
  const link = stepLink(game, training.next, training.half)

  if (!measured) {
    return (
      <section className="card center-card">
        <div className="big-icon" aria-hidden="true">
          🔬
        </div>
        <h2>Analizin için birkaç oyun gerek</h2>
        <div className="button-row">
          <a className="btn primary" href={`#/${game.slug}/oyna`}>
            Oyna
          </a>
          {training.next.kind === 'test' && (
            <a className="btn" href={link.href}>
              {link.action}
            </a>
          )}
        </div>
      </section>
    )
  }

  return (
    <section className="card scroll-box">
      <div className="list-head">
        <h2>{profile.games > 0 ? `Son ${profile.games} oyunun` : 'Test sonucun'}</h2>
      </div>
      <div className="scroll-list skill-scroll">
        <ul className="skill-list">
          {rows.map(({ topic, stat }) => (
            <li key={topic.id}>
              <button type="button" className={`skill ${stat.status}`} onClick={() => onOpen(topic.id)}>
                <span className="skill-icon" aria-hidden="true">
                  {topic.icon}
                </span>
                <span className="skill-name">
                  <strong>{topic.title}</strong>
                  <Trend value={stat.trend} />
                </span>
                <strong className="skill-score">{stat.score ?? '–'}</strong>
                <span className="skill-bar" role="img" aria-label={STATUS_LABELS[stat.status]}>
                  <span style={{ width: `${stat.score ?? 0}%` }} />
                </span>
              </button>
            </li>
          ))}
        </ul>
        {progress && <PhaseBars summary={progress.summary} />}
      </div>
    </section>
  )
}

/** Windows with room for the bots' game beside the map. */
const LIVE_BOARD = '(min-width: 900px) and (min-height: 521px) and (pointer: fine)'

/** The exercises being prepared for the user: on computers with the bots' game, played live. */
function PrepareCard({ game }: { game: GameModule }) {
  const [status, setStatus] = useState<PrepareStatus | null>(null)
  const live = useMedia(LIVE_BOARD)
  useEffect(() => watchPreparing(setStatus), [])
  if (!status || status.wanted === 0) return null
  const Board = game.Board
  const complete = status.ready >= status.wanted
  const share = Math.round((status.ready / status.wanted) * 100)
  return (
    <section className="card prepare-status">
      <div className="prepare-status-head">
        <h2>{complete ? 'Bulmacaların hazır' : 'Sana bulmaca hazırlanıyor'}</h2>
        <strong>
          {status.ready} / {status.wanted}
        </strong>
      </div>
      <div className="progress-bar" role="progressbar" aria-label="Hazır bulmacalar" aria-valuenow={share} aria-valuemin={0} aria-valuemax={100}>
        <div style={{ width: `${share}%` }} />
      </div>
      {!complete && status.position && live && (
        <div className="prepare-live">
          <Board id="prepare-live" position={status.position} perspective="w" interactive={false} lastMove={status.lastMove} />
        </div>
      )}
    </section>
  )
}

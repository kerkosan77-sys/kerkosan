import { habitsOf } from '../core/training/session'
import type { Topic, TopicStat, TopicStatus } from '../core/training/types'
import type { GameModule } from '../core/types'
import Modal from './Modal'

export const STATUS_LABELS: Record<TopicStatus, string> = { good: 'İyi', mid: 'Orta', weak: 'Zayıf', unknown: 'Henüz belli değil' }

/** Examples of a topic's mistakes shown as small boards. */
const EXAMPLES = 4

const dayText = (at: number) => new Date(at).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' })

/** "▲ 12": how a topic's score changed from the earlier games to the latest ones (small changes say nothing). */
export function Trend({ value }: { value: number | null }) {
  if (value === null || Math.abs(value) < 5) return null
  const up = value > 0
  return (
    <span className={`trend ${up ? 'up' : 'down'}`} title={up ? 'Son oyunlarında daha iyi' : 'Son oyunlarında daha kötü'}>
      {up ? '▲' : '▼'} {Math.abs(value)}
    </span>
  )
}

/** One topic of the user's analysis in detail: how it goes, the habits behind the mistakes, and where they happened. */
export default function TopicSheet({
  game,
  topic,
  stat,
  current,
  onWork,
  onClose,
}: {
  game: GameModule
  topic: Topic
  stat: TopicStat
  /** It is the stop being worked on. */
  current: boolean
  onWork: () => void
  onClose: () => void
}) {
  const Board = game.Board
  const habits = habitsOf(topic, stat)
  const most = Math.max(1, ...habits.map((entry) => entry.count))
  const examples = stat.spots.slice(0, EXAMPLES)
  return (
    <Modal title={`${topic.icon} ${topic.title}`} onClose={onClose}>
      <div className="topic-sheet">
        <div className={`topic-score ${stat.status}`}>
          <strong>{stat.score ?? '–'}</strong>
          <span className="skill-bar" aria-hidden="true">
            <span style={{ width: `${stat.score ?? 0}%` }} />
          </span>
          <span className="topic-status">{STATUS_LABELS[stat.status]}</span>
          <Trend value={stat.trend} />
          {stat.chances > 0 && <span className="topic-figure">{topic.figure(stat)}</span>}
        </div>

        {habits.length > 0 && (
          <section>
            <h3>Neden oluyor?</h3>
            <ul className="habit-list">
              {habits.map(({ id, habit, count }) => (
                <li key={id}>
                  <span>{habit.label}</span>
                  <strong>{count}</strong>
                  <span className="habit-bar" aria-hidden="true">
                    <span style={{ width: `${(count / most) * 100}%` }} />
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {examples.length > 0 && (
          <section>
            <h3>Senin oyunlarından</h3>
            <div className="topic-examples">
              {examples.map((spot) => (
                <a key={`${spot.gameId}:${spot.ply}`} href={`#/${game.slug}/analiz/${encodeURIComponent(spot.gameId)}/${spot.ply}`}>
                  <span className="topic-example-board">
                    <Board
                      id={`example-${spot.gameId}-${spot.ply}`}
                      position={spot.position}
                      perspective={spot.side}
                      interactive={false}
                      marks={[{ kind: 'played', move: spot.move }]}
                    />
                  </span>
                  <span>
                    {dayText(spot.at)} · <strong>{game.moveLabel(spot.position, spot.move)}</strong>
                  </span>
                </a>
              ))}
            </div>
          </section>
        )}

        <div className="button-row">
          <button type="button" className="btn primary" onClick={onWork}>
            {current ? 'Devam et' : 'Buna çalış'}
          </button>
          {topic.lesson && (
            <a className="btn" href={`#/${game.slug}/dersler/${topic.lesson}`}>
              Temel ders
            </a>
          )}
        </div>
      </div>
    </Modal>
  )
}

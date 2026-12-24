import { useEffect, useState } from 'react'
import { OUTCOME_LABELS, dotColor, duoResultText, formatDate, opponentName, outcomeFor } from '../core/records'
import type { GameModule } from '../core/types'
import { listGames } from '../db/db'
import type { GameRecord } from '../db/types'

/** "Oyunların": the heading stays in place while the games scroll under it. */
export default function GameList({ game }: { game: GameModule }) {
  const [games, setGames] = useState<GameRecord[] | null>(null)

  useEffect(() => {
    listGames(game.id).then(setGames)
  }, [game.id])

  if (!games) return null

  return (
    <section className="card scroll-box">
      <h2>Oyunların</h2>
      {games.length === 0 ? (
        <div className="empty-list">
          <p>Henüz oyun yok</p>
          <a className="btn primary" href={`#/${game.slug}/oyna`}>
            Oyna
          </a>
        </div>
      ) : (
        <ul className="game-list scroll-list">
          {games.map((record) => {
            const duo = Boolean(record.twoPlayer)
            const outcome = outcomeFor(record.result, record.userSide)
            return (
              <li key={record.id}>
                <a href={`#/${game.slug}/analiz/${record.id}`} className="game-row">
                  <strong className="game-row-name">
                    {duo ? (
                      <>
                        <span className="player-dot" data-color={dotColor(game, 'w')} /> {record.names.w} –{' '}
                        <span className="player-dot" data-color={dotColor(game, 'b')} /> {record.names.b}
                      </>
                    ) : (
                      <>
                        <span className="player-dot" data-color={dotColor(game, record.userSide)} /> {opponentName(record)}
                      </>
                    )}
                  </strong>
                  <span className="game-row-date">{formatDate(record.playedAt ?? record.createdAt)}</span>
                  {duo ? (
                    <span className="outcome draw">{duoResultText(record.result, record.names)}</span>
                  ) : (
                    <span className={`outcome ${outcome}`}>{OUTCOME_LABELS[outcome]}</span>
                  )}
                </a>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

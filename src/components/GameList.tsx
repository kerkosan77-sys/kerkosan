import { useEffect, useState } from 'react'
import { analysable } from '../core/analysable'
import { accuracyText, gameAccuracy } from '../core/analysis/accuracy'
import { MODE_LABELS, OUTCOME_LABELS, START_PHASE_LABELS, dotColor, duoResultText, formatDate, opponentName, outcomeFor } from '../core/records'
import type { GameModule } from '../core/types'
import { listGames } from '../db/db'
import type { GameRecord, GameSource } from '../db/types'

const SOURCE_LABELS: Record<GameSource, string> = {
  play: 'Uygulamada',
  pgn: 'PGN',
  chesscom: 'Chess.com',
  sgf: 'SGF',
}

export default function GameList({ game }: { game: GameModule }) {
  const [games, setGames] = useState<GameRecord[] | null>(null)

  useEffect(() => {
    listGames(game.id).then(setGames)
  }, [game.id])

  if (!games) return null

  return (
    <section className="card">
      <h2>Oyunların</h2>
      {games.length === 0 ? (
        <p className="muted">
          Henüz {game.name.toLocaleLowerCase('tr-TR')} oyunu yok.{' '}
          {game.ImportPanel ? 'Yukarıdan bir oyun ekle ya da' : 'Önce'} <a href={`#/${game.slug}/oyna`}>Oyna</a> bölümünde bir oyun
          oyna.
        </p>
      ) : (
        <ul className="game-list">
          {games.map((record) => {
            const duo = Boolean(record.twoPlayer)
            const outcome = outcomeFor(record.result, record.userSide)
            const counts = record.analysis?.summary.counts
            const both = record.analysis ? gameAccuracy(record.analysis.moves) : null
            const accuracy = both?.user ?? null
            // Two players: both accuracies, and the errors of both.
            const duoNote =
              duo && both && counts
                ? `${both.user !== null ? accuracyText(both.user) : '–'} / ${both.opponent !== null ? accuracyText(both.opponent) : '–'} doğruluk · ${counts.blunder + (record.analysis?.summary.opponentCounts?.blunder ?? 0)} büyük hata`
                : null
            return (
              <li key={record.id}>
                <a href={`#/${game.slug}/analiz/${record.id}`} className="game-row">
                  <div className="game-row-main">
                    <strong>
                      {duo ? (
                        <>
                          <span className="player-dot" data-color={dotColor(game, 'w')} /> {record.names.w} –{' '}
                          <span className="player-dot" data-color={dotColor(game, 'b')} /> {record.names.b}
                        </>
                      ) : (
                        <>
                          <span className="player-dot" data-color={dotColor(game, record.userSide)} /> vs {opponentName(record)}
                        </>
                      )}
                    </strong>
                    <small className="muted">
                      {formatDate(record.playedAt ?? record.createdAt)} · {duo ? '👥 İki kişi' : SOURCE_LABELS[record.source]}
                      {record.mode && <> · {MODE_LABELS[record.mode]}</>}
                      {record.prepPlies && record.startPhase ? <> · {START_PHASE_LABELS[record.startPhase]}</> : null}
                    </small>
                  </div>
                  <div className="game-row-side">
                    {duo ? (
                      <span className="outcome draw">{duoResultText(record.result, record.names)}</span>
                    ) : (
                      <span className={`outcome ${outcome}`}>{OUTCOME_LABELS[outcome]}</span>
                    )}
                    <small className="muted">
                      {duoNote ?? (counts
                        ? `${accuracy !== null ? `${accuracyText(accuracy)} doğruluk · ` : ''}${counts.blunder} büyük hata · ${counts.mistake} hata`
                        : analysable(game, record.record)
                          ? 'Dokun: hızlı analiz'
                          : 'Analiz yok (büyük tahta)')}
                    </small>
                  </div>
                </a>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

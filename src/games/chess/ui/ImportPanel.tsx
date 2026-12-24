import { useEffect, useState, type FormEvent } from 'react'
import { ChessComError, chessComOutcome, fetchRecentGames, type ChessComGame } from '../import/chesscom'
import { importChessComGame, importPgnGame } from '../import/importGame'
import { guessUserColor, parsePgn, type ParsedPgn } from '../import/pgn'
import { OUTCOME_LABELS, formatDate } from '../../../core/records'
import type { Side as Color } from '../../../core/types'
import { loadAppSettings, updateAppSettings } from '../../../db/db'
import { navigate } from '../../../router'

type Tab = 'pgn' | 'chesscom'

export default function ImportPanel() {
  const [tab, setTab] = useState<Tab>('pgn')
  const [username, setUsername] = useState<string | null>(null)

  useEffect(() => {
    loadAppSettings().then((settings) => setUsername(settings.chesscomUsername))
  }, [])

  return (
    <section className="card import-card">
      <div className="import-head">
        <h2>Oyun ekle</h2>
        <div className="tabs" role="tablist">
          <button type="button" role="tab" aria-selected={tab === 'pgn'} className={tab === 'pgn' ? 'selected' : ''} onClick={() => setTab('pgn')}>
            PGN
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'chesscom'}
            className={tab === 'chesscom' ? 'selected' : ''}
            onClick={() => setTab('chesscom')}
          >
            Chess.com
          </button>
        </div>
      </div>
      {tab === 'pgn' ? (
        <PgnImport knownName={username ?? ''} />
      ) : username !== null ? (
        <ChessComImport initialUsername={username} onUsePgn={() => setTab('pgn')} />
      ) : null}
    </section>
  )
}

function PgnImport({ knownName }: { knownName: string }) {
  const [text, setText] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [askColor, setAskColor] = useState<ParsedPgn | null>(null)
  const [saving, setSaving] = useState(false)

  async function save(parsed: ParsedPgn, color: Color) {
    setSaving(true)
    const id = await importPgnGame(parsed, color)
    navigate(`satranc/analiz/${id}`)
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    setAskColor(null)
    try {
      const parsed = parsePgn(text)
      const color = guessUserColor(parsed.white, parsed.black, [knownName, 'Sen'])
      if (color) void save(parsed, color)
      else setAskColor(parsed)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'PGN okunamadı.')
    }
  }

  return (
    <form className="import-form" onSubmit={submit}>
      <div className="inline-form">
        <textarea
          value={text}
          onChange={(e) => {
            setText(e.target.value)
            setAskColor(null)
          }}
          placeholder="PGN yapıştır"
          rows={1}
          spellCheck={false}
          aria-label="Oyunun PGN'si"
        />
        <button type="submit" className="btn primary" disabled={saving || askColor !== null || !text.trim()}>
          Analiz et
        </button>
      </div>
      {error && <p className="error-box">{error}</p>}
      {askColor && (
        <div className="color-question">
          <p>Bu oyunda hangi renkle oynadın?</p>
          <div className="button-row">
            <button type="button" className="btn" disabled={saving} onClick={() => void save(askColor, 'w')}>
              <span className="player-dot" data-color="w" /> Beyaz · {askColor.white}
            </button>
            <button type="button" className="btn" disabled={saving} onClick={() => void save(askColor, 'b')}>
              <span className="player-dot" data-color="b" /> Siyah · {askColor.black}
            </button>
          </div>
        </div>
      )}
    </form>
  )
}

function ChessComImport({ initialUsername, onUsePgn }: { initialUsername: string; onUsePgn: () => void }) {
  const [username, setUsername] = useState(initialUsername)
  const [loading, setLoading] = useState(false)
  const [games, setGames] = useState<ChessComGame[] | null>(null)
  const [error, setError] = useState<ChessComError | null>(null)
  const [opening, setOpening] = useState<string | null>(null)

  async function load(event: FormEvent) {
    event.preventDefault()
    setLoading(true)
    setError(null)
    setGames(null)
    try {
      const list = await fetchRecentGames(username)
      setGames(list)
      await updateAppSettings({ chesscomUsername: username.trim() })
    } catch (e) {
      setError(e instanceof ChessComError ? e : new ChessComError('Beklenmedik bir hata oluştu.', 'other'))
    } finally {
      setLoading(false)
    }
  }

  async function open(game: ChessComGame) {
    setOpening(game.url)
    try {
      const id = await importChessComGame(game)
      navigate(`satranc/analiz/${id}`)
    } catch (e) {
      setOpening(null)
      setError(new ChessComError(e instanceof Error ? e.message : 'Oyun açılamadı.', 'other'))
    }
  }

  const showPgnHint = error && (error.kind === 'network' || error.kind === 'other' || error.kind === 'rate_limit')

  return (
    <div className="import-form">
      <form className="inline-form" onSubmit={load}>
        <input
          type="text"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          placeholder="Kullanıcı adın"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          aria-label="Chess.com kullanıcı adı"
        />
        <button type="submit" className="btn primary" disabled={loading || !username.trim()}>
          {loading ? 'Getiriliyor…' : 'Oyunları getir'}
        </button>
      </form>

      {error && (
        <div className="error-box">
          <p>{error.message}</p>
          {showPgnHint && (
            <button type="button" className="btn" onClick={onUsePgn}>
              PGN yapıştırmaya geç
            </button>
          )}
        </div>
      )}

      {games && (
        <ul className="game-list scroll-list chesscom-list">
          {games.map((game) => {
            const outcome = chessComOutcome(game.userResult)
            const opponent = game.userColor === 'w' ? game.black : game.white
            return (
              <li key={game.url}>
                <button type="button" className="game-row" disabled={opening !== null} title="Analiz et" onClick={() => void open(game)}>
                  <strong className="game-row-name">
                    <span className="player-dot" data-color={game.userColor} /> {opponent}
                  </strong>
                  {game.endTime > 0 && <span className="game-row-date">{formatDate(game.endTime * 1000)}</span>}
                  <span className={`outcome ${outcome}`}>{opening === game.url ? 'Açılıyor…' : OUTCOME_LABELS[outcome]}</span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

import { useEffect } from 'react'
import { setGameTheme } from './core/theme'
import { useRoute } from './router'
import { gameBySlug, soloBySlug } from './games/registry'
import Home from './pages/Home'
import Play from './pages/Play'
import Analysis from './pages/Analysis'
import Puzzles from './pages/Puzzles'
import Lessons from './pages/Lessons'
import RoadMapPage from './pages/RoadMap'
import TrainingPage from './pages/Training'
import Openings from './pages/Openings'
import Minesweeper from './pages/Minesweeper'
import MergeGame from './pages/MergeGame'
import Sudoku from './pages/Sudoku'

/** Addresses from the chess-only version ("#/oyna", "#/analiz/<id>") now live under "#/satranc/...". */
const LEGACY_PAGES = ['oyna', 'analiz', 'bulmaca']

export default function App() {
  const segments = useRoute()
  const legacy = segments[0] !== undefined && LEGACY_PAGES.includes(segments[0])

  useEffect(() => {
    if (legacy) window.location.replace(`#/satranc/${segments.map(encodeURIComponent).join('/')}`)
  }, [legacy, segments])

  const [slug, page, param, extra] = legacy ? ['satranc', ...segments] : segments
  const game = gameBySlug(slug)
  // Each game's pages use its colour (the home screen sets it for the selected game).
  const solo = soloBySlug(slug)
  useEffect(() => {
    if (game) setGameTheme(game.id)
    else if (solo) setGameTheme(solo.id)
  }, [game, solo])
  if (solo?.id === 'minesweeper') return <Minesweeper />
  if (solo?.id === 'merge') return <MergeGame />
  if (solo?.id === 'sudoku') return <Sudoku />
  if (!game) return <Home />

  switch (page) {
    case 'oyna':
      return <Play key={`${game.id}/${param ?? ''}`} game={game} missionId={param} />
    case 'analiz': {
      const ply = extra !== undefined && /^\d+$/.test(extra) ? Number(extra) : undefined
      return <Analysis key={`${game.id}/${param ?? ''}/${extra ?? ''}`} game={game} gameId={param} initialPly={ply} />
    }
    case 'bulmaca':
      return <Puzzles key={`${game.id}/${param ?? ''}`} game={game} gameId={param} />
    case 'dersler':
      return <Lessons key={`${game.id}/${param ?? ''}`} game={game} lessonId={param} />
    case 'acilislar':
      return <Openings key={`${game.id}/${param ?? ''}`} game={game} openingId={param} />
    case 'harita':
      return game.training ? <RoadMapPage key={game.id} game={game} tab={param === 'analiz' ? 'analysis' : 'map'} /> : <Home />
    case 'calisma':
      return game.training && param ? <TrainingPage key={`${game.id}/${param}`} game={game} topicId={param} /> : <Home />
    default:
      return <Home />
  }
}

import { useEffect, useState } from 'react'
import { cachedTraining, loadTraining, type Training } from '../core/training/store'
import type { GameModule } from '../core/types'

/**
 * The user's training in a game (null while it loads, and for games without it): what was known
 * last at once, then as it is now (the second value says when). A change of `version` reads it again.
 */
export function useTraining(game: GameModule | null, version = 0): [Training | null, boolean] {
  const [training, setTraining] = useState<Training | null>(() => (game ? cachedTraining(game.id) : null))
  const [fresh, setFresh] = useState(false)
  useEffect(() => {
    let alive = true
    setTraining(game ? cachedTraining(game.id) : null)
    setFresh(false)
    if (game?.training) {
      loadTraining(game)
        .then((loaded) => {
          if (!alive) return
          setTraining(loaded)
          setFresh(true)
        })
        .catch(() => undefined)
    }
    return () => {
      alive = false
    }
  }, [game, version])
  return [training, fresh]
}

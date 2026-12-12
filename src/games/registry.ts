import type { GameId, GameModule, SoloGameId } from '../core/types'
import { chessModule } from './chess'
import { damaModule } from './dama'
import { goModule } from './go'
import { mangalaModule } from './mangala'
import { reversiModule } from './reversi'

/** Playable games, in the order of the home screen tabs. */
export const GAMES: GameModule[] = [
  chessModule as GameModule,
  mangalaModule as GameModule,
  goModule as GameModule,
  damaModule as GameModule,
  reversiModule as GameModule,
]

/** A game played alone, with a page of its own instead of the shared play, analysis and puzzle screens. */
export interface SoloGame {
  id: SoloGameId
  slug: string
  name: string
  icon: string
}

export const MINESWEEPER: SoloGame = { id: 'minesweeper', slug: 'mayin-tarlasi', name: 'Mayın Tarlası', icon: '💣' }
export const MERGE: SoloGame = { id: 'merge', slug: 'sayi-birlestir', name: 'Sayı Birleştir', icon: '🔢' }
export const SUDOKU: SoloGame = { id: 'sudoku', slug: 'sudoku', name: 'Sudoku', icon: '📝' }

export const SOLO_GAMES: SoloGame[] = [MINESWEEPER, MERGE, SUDOKU]

/** The home screen tabs: the games against the computer, then the ones played alone. */
export const TABS: (GameModule | SoloGame)[] = [...GAMES, ...SOLO_GAMES]

export const isSoloGame = (tab: GameModule | SoloGame): tab is SoloGame => SOLO_GAMES.some((solo) => solo.id === tab.id)

export const soloBySlug = (slug: string | undefined): SoloGame | undefined => SOLO_GAMES.find((solo) => solo.slug === slug)

export const soloById = (id: string): SoloGame | undefined => SOLO_GAMES.find((solo) => solo.id === id)

/** Shown as "coming soon" tabs until their module exists. */
export const UPCOMING: { name: string; icon: string }[] = []

export function gameBySlug(slug: string | undefined): GameModule | undefined {
  return GAMES.find((game) => game.slug === slug)
}

export function gameById(id: GameId): GameModule | undefined {
  return GAMES.find((game) => game.id === id)
}

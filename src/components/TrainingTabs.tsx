import type { GameModule } from '../core/types'

/** Switches between the lessons and the openings of a game (shown when the game has both). */
export default function TrainingTabs({ game, current }: { game: GameModule; current: 'lessons' | 'openings' }) {
  if (!game.openings || !game.lessons?.length) return null
  const tabs = [
    { id: 'lessons', href: `#/${game.slug}/dersler`, icon: '📘', label: 'Dersler' },
    { id: 'openings', href: `#/${game.slug}/acilislar`, icon: '📖', label: 'Açılışlar' },
  ]
  return (
    <nav className="training-tabs" aria-label="Eğitim bölümleri">
      {tabs.map((tab) => (
        <a key={tab.id} href={tab.href} className={tab.id === current ? 'selected' : ''} aria-current={tab.id === current ? 'page' : undefined}>
          <span aria-hidden="true">{tab.icon}</span> {tab.label}
        </a>
      ))}
    </nav>
  )
}

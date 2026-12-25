import type { GameModule } from '../types'
import type { NextStep } from './roadmap'
import { TEST } from './session'

/** How a next step is shown: what it is about, what its button says and where it leads. */
export interface StepLink {
  href: string
  icon: string
  title: string
  action: string
}

/** `half`: the topic of a session left in the middle: its button goes on with it. */
export function stepLink(game: Pick<GameModule, 'slug'>, step: NextStep, half: string | null = null): StepLink {
  switch (step.kind) {
    case 'fix':
      return { href: `#/${game.slug}/bulmaca/${encodeURIComponent(step.gameId)}`, icon: '🔧', title: 'Son oyunun', action: `Hatalarını düzelt (${step.count})` }
    case 'test':
      return { href: `#/${game.slug}/calisma/${TEST}`, icon: '🧭', title: 'Seni tanıyalım', action: half === TEST ? 'Teste devam et' : 'Teste başla' }
    case 'lesson':
      return { href: `#/${game.slug}/calisma/${step.topic.id}`, icon: step.topic.icon, title: step.topic.title, action: half === step.topic.id ? 'Derse devam et' : 'Derse başla' }
    case 'practice':
      return { href: `#/${game.slug}/calisma/${step.topic.id}`, icon: step.topic.icon, title: step.topic.title, action: half === step.topic.id ? 'Pekiştirmeye devam et' : 'Pekiştir' }
    case 'mission':
      return { href: `#/${game.slug}/oyna/${step.topic.id}`, icon: step.topic.icon, title: step.topic.title, action: 'Oyunda dene' }
    case 'play':
      return { href: `#/${game.slug}/oyna`, icon: '♟', title: 'Haritan tamam', action: 'Oyna' }
  }
}

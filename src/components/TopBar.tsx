import type { ReactNode } from 'react'
import FullscreenButton from './FullscreenButton'
import SoundButton from './SoundButton'

interface TopBarProps {
  title: string
  backTo?: string
  /** Goes back inside the page instead of to another one (e.g. from a puzzle to the sections). */
  onBack?: () => void
  backLabel?: string
  /** Shown right after the title (e.g. a game's result). */
  aside?: ReactNode
}

export default function TopBar({ title, backTo = '', onBack, backLabel = 'Ana ekran', aside }: TopBarProps) {
  const label = (
    <>
      <span aria-hidden="true">←</span> <span className="back-link-label">{backLabel}</span>
    </>
  )
  return (
    <header className="top-bar">
      {onBack ? (
        <button type="button" className="back-link" onClick={onBack} aria-label={backLabel}>
          {label}
        </button>
      ) : (
        <a className="back-link" href={`#/${backTo}`} aria-label={backLabel}>
          {label}
        </a>
      )}
      <h1>{title}</h1>
      {aside}
      <span className="top-bar-tools">
        <SoundButton />
        <FullscreenButton compact />
      </span>
    </header>
  )
}

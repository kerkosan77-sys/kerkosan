import type { ReactNode } from 'react'

/** A question in the middle of the screen; the children are the buttons that answer it. */
export default function Confirm({ text, children }: { text: string; children: ReactNode }) {
  return (
    <div className="confirm-overlay" role="dialog" aria-modal="true" aria-label={text}>
      <div className="confirm-card">
        <p>{text}</p>
        <div className="button-row">{children}</div>
      </div>
    </div>
  )
}

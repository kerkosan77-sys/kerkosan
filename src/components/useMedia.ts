import { useSyncExternalStore } from 'react'

/** Whether a media query matches, also after the window changed. For parts that must not be there at all when there is no room (a hidden board cannot be drawn). */
export function useMedia(query: string): boolean {
  return useSyncExternalStore(
    (changed) => {
      const list = window.matchMedia(query)
      list.addEventListener('change', changed)
      return () => list.removeEventListener('change', changed)
    },
    () => window.matchMedia(query).matches,
  )
}

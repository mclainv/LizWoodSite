import { useSyncExternalStore } from 'react'

const onResize = (heard: () => void) => {
  window.addEventListener('resize', heard)
  return () => window.removeEventListener('resize', heard)
}

/** For parts drawn in the browser only, as the Editor is. */
export const useWindowWidth = () => useSyncExternalStore(onResize, () => window.innerWidth)

/** A phone, held either way: it shows one Arrangement, the phone's, with everything within a thumb's reach. */
export const useIsSmall = () =>
  useSyncExternalStore(onResize, () => window.innerWidth < 720 || window.innerHeight < 520)

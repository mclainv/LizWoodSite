import { useEffect, useState } from 'react'
import { useServerFn } from '@tanstack/react-start'
import { loadProgress } from '../server/draft.ts'
import type { Progress } from '../server/publish.ts'
import type { Keeper } from './keeper.ts'

const POLL_MS = 5000

/**
 * Watches a publish that is on its way, wherever in the Editor Liz is, and reads
 * everything afresh once that has changed. Answers with whether the copy that is
 * live went out while she was here.
 */
export function useProgress(keeper: Keeper, progress: Progress): boolean {
  const ask = useServerFn(loadProgress)
  const [seen, setSeen] = useState<number | null>(null)
  if (progress.state === 'publishing' && seen !== progress.number) setSeen(progress.number)

  useEffect(() => {
    if (progress.state !== 'publishing' && !progress.onItsWay) return
    let timer: ReturnType<typeof setTimeout>
    let stopped = false
    const poll = async () => {
      try {
        const now = await ask()
        if (stopped) return
        // What is live, and so what has changed, is read afresh.
        const same = now.state === progress.state && now.onItsWay === progress.onItsWay && now.live === progress.live
        if (!same) return await keeper.reread()
      } catch {
        // Offline, or the new site is just going out: the next try tells.
      }
      if (!stopped) timer = setTimeout(() => void poll(), POLL_MS)
    }
    timer = setTimeout(() => void poll(), POLL_MS)
    return () => {
      stopped = true
      clearTimeout(timer)
    }
  }, [progress, ask, keeper])

  return progress.state === 'live' && progress.number !== null && progress.number === seen
}

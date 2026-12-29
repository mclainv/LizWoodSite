/**
 * For a list that scrolls, as its `ref`: says in its attributes whether there is
 * more of it above or below, so that the edge in question can fade.
 */
export function markMore(list: HTMLElement | null) {
  if (!list) return
  const mark = () => {
    list.toggleAttribute('data-more-above', list.scrollTop > 1)
    list.toggleAttribute('data-more-below', list.scrollHeight - list.clientHeight - list.scrollTop > 1)
  }
  const sizes = new ResizeObserver(mark)
  sizes.observe(list)
  for (const part of list.children) sizes.observe(part) // unfolding changes these, not the list
  list.addEventListener('scroll', mark, { passive: true })
  return () => {
    sizes.disconnect()
    list.removeEventListener('scroll', mark)
  }
}

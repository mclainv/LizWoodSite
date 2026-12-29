/**
 * A dialog is not inside the page it lies over, so a wheel turned over it would
 * scroll that page, unless a list of the dialog's own takes it. Answers with
 * how to stop. Fingers are held by `touch-action` in the stylesheets.
 */
export function holdStill(dialog: HTMLDialogElement) {
  function wheel(event: WheelEvent) {
    if (event.ctrlKey) return // zooming
    const list = (event.target as Element).closest('[data-scroller]')
    if (!list || list.scrollHeight <= list.clientHeight) event.preventDefault()
  }
  dialog.addEventListener('wheel', wheel, { passive: false })
  return () => dialog.removeEventListener('wheel', wheel)
}

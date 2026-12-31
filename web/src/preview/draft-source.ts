import { siteFromDraft } from '../content/published-copy.ts'
import { about, categories, home, type Source } from '../content/site.ts'
import type { Draft } from '../editor/what-changed.ts'
import type { EditorData } from '../server/editor-data.ts'
import { loadEditor } from '../server/draft.ts'

declare global {
  interface Window {
    /** Left by the Editor for the preview in its frame: the Draft as Liz sees it, saved yet or not. */
    draftToPreview?: Draft
  }
}

/** The Draft for the pages to show: the Editor's, or in a tab of its own the saved one. */
export async function draftSource(): Promise<Source> {
  if (window.parent.draftToPreview) hideScrollBars()
  const draft = window.parent.draftToPreview ?? (await savedDraft())
  const site = siteFromDraft(draft, { home, about, categories })
  return {
    categories: site.categories,
    loadBoard: async (path) => site.boards.find((board) => board.path === path)!,
    loadGallery: async (path) => site.galleries.find((gallery) => gallery.path === path)!.entries,
  }
}

/** On all of the preview's screens but the laptop: held in a hand, none has a scroll bar that takes up room. */
function hideScrollBars() {
  const rule = new CSSStyleSheet()
  rule.replaceSync('@media (max-width: 1000px) { * { scrollbar-width: none } }')
  document.adoptedStyleSheets.push(rule)
}

async function savedDraft(): Promise<Draft> {
  const response = await loadEditor()
  return ((await response.json()) as EditorData).draft
}

// Made by build/site-content.ts out of the published copy. Types are named with
// import(): a module declared like this may not import from a relative path.

declare module '#site' {
  type Site = import('./site.ts').Site
  export const home: Site['home']
  export const about: Site['about']
  export const categories: Site['categories']
}

declare module '#boards' {
  export const boards: Record<string, () => Promise<{ default: import('./board.ts').Board }>>
}

declare module '#galleries' {
  export const galleries: Record<string, () => Promise<{ default: import('./gallery.ts').Gallery }>>
}

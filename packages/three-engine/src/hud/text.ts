export interface HudLine {
  title: string
  subtitle: string
}

export type HudMode = 'view' | 'inspect' | 'assembly'

/** One line of text: whitespace collapsed, cut with an ellipsis if longer than `max`. */
export function truncate(text: string, max: number): string {
  const clean = text.replace(/\s+/g, ' ').trim()
  if (clean.length <= max) return clean
  return `${clean.slice(0, Math.max(0, max - 1)).trimEnd()}…`
}

const count = (n: number, word: string): string => `${n} ${word}${n === 1 ? '' : 'S'}`
const heading = (name: string): string => truncate(name, 40).toUpperCase() || 'UNNAMED'

export function objectHud(i: { name: string; parts: number; exploded: boolean; mode: HudMode; held: boolean }): HudLine {
  const tags = [count(i.parts, 'PART')]
  if (i.held) tags.push('HELD')
  if (i.exploded) tags.push('EXPLODED')
  if (i.mode === 'inspect') tags.push('INSPECT')
  if (i.mode === 'assembly') tags.push('ASSEMBLY')
  return { title: heading(i.name), subtitle: tags.join(' · ') }
}

/** A selected part shows what it does. A selected group shows how many parts it holds. */
export function partHud(i: { name: string; group: boolean; parts: number; detail?: string }): HudLine {
  return {
    title: heading(i.name),
    subtitle: i.group ? `GROUP · ${count(i.parts, 'PART')}` : truncate(i.detail ?? '', 70),
  }
}
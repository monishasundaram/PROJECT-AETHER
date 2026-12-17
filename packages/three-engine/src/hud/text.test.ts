import { describe, expect, it } from 'vitest'
import { objectHud, partHud, truncate } from './text'

describe('truncate', () => {
  it('collapses whitespace and leaves short text alone', () => {
    expect(truncate('  a   b\n c ', 20)).toBe('a b c')
    expect(truncate('', 5)).toBe('')
  })

  it('cuts long text with an ellipsis, exactly at the limit', () => {
    const cut = truncate('abcdefghij', 5)
    expect(cut).toBe('abcd…')
    expect(cut).toHaveLength(5)
    expect(truncate('abcde', 5)).toBe('abcde')
  })
})

describe('objectHud', () => {
  const base = { name: 'Single-cylinder engine', parts: 12, exploded: false, mode: 'view' as const, held: false }

  it('names the object and counts its parts', () => {
    expect(objectHud(base)).toEqual({ title: 'SINGLE-CYLINDER ENGINE', subtitle: '12 PARTS' })
    expect(objectHud({ ...base, parts: 1 }).subtitle).toBe('1 PART')
  })

  it('adds what is happening to it, in a fixed order', () => {
    expect(objectHud({ ...base, held: true, exploded: true, mode: 'inspect' }).subtitle).toBe('12 PARTS · HELD · EXPLODED · INSPECT')
    expect(objectHud({ ...base, mode: 'assembly' }).subtitle).toBe('12 PARTS · ASSEMBLY')
  })

  it('shortens long names and never leaves the title empty', () => {
    expect(objectHud({ ...base, name: 'x'.repeat(100) }).title).toHaveLength(40)
    expect(objectHud({ ...base, name: '   ' }).title).toBe('UNNAMED')
  })
})

describe('partHud', () => {
  it('shows a part\'s function, shortened', () => {
    const line = partHud({ name: 'Piston', group: false, parts: 1, detail: 'Receives the combustion pressure and pushes the connecting rod. '.repeat(3) })
    expect(line.title).toBe('PISTON')
    expect(line.subtitle).toHaveLength(70)
    expect(line.subtitle.endsWith('…')).toBe(true)
  })

  it('shows how many parts a group holds', () => {
    expect(partHud({ name: 'Top end', group: true, parts: 7 }).subtitle).toBe('GROUP · 7 PARTS')
    expect(partHud({ name: 'Cap', group: true, parts: 1 }).subtitle).toBe('GROUP · 1 PART')
  })

  it('copes with a part that has no description', () => {
    expect(partHud({ name: 'Bolt', group: false, parts: 1 }).subtitle).toBe('')
  })
})
import { describe, expect, it } from 'vitest'
import { asm, part } from './builders'
import { connectionsOf, indexModel, isWithin, leafIdsWithin } from './hierarchy'
import type { ModelDef } from './schema'

const model: ModelDef = {
  id: 't',
  name: 'T',
  category: 'Test',
  description: '',
  source: 'procedural',
  dataQuality: 'sample',
  restY: 0,
  components: [
    asm('root', 'Root', null, 'f', 'd'),
    asm('grp', 'Group', 'root', 'f', 'd'),
    part({ id: 'a', name: 'A', parent: 'grp', shape: { type: 'sphere', radius: 1 }, at: [0, 0, 0], color: '#fff', push: [[0, 1, 0], 1], fn: 'f', about: 'd' }),
    part({ id: 'b', name: 'B', parent: 'grp', shape: { type: 'sphere', radius: 1 }, at: [1, 0, 0], color: '#fff', push: [[0, 1, 0], 1], fn: 'f', about: 'd' }),
    part({ id: 'c', name: 'C', parent: 'root', shape: { type: 'sphere', radius: 1 }, at: [2, 0, 0], color: '#fff', push: [[0, 1, 0], 1], fn: 'f', about: 'd' }),
  ],
  links: [
    { a: 'a', b: 'b', kind: 'bolted' },
    { a: 'b', b: 'c', kind: 'seated', note: 'n' },
  ],
}

describe('hierarchy', () => {
  const index = indexModel(model)

  it('indexes root, children, parts and ancestors', () => {
    expect(index.rootId).toBe('root')
    expect(index.children.get('root')).toEqual(['grp', 'c'])
    expect(index.parts.map((p) => p.id)).toEqual(['a', 'b', 'c'])
    expect(index.ancestors.get('a')).toEqual(['grp', 'root'])
  })

  it('isWithin and leafIdsWithin follow the hierarchy', () => {
    expect(isWithin(index, 'a', 'grp')).toBe(true)
    expect(isWithin(index, 'a', 'a')).toBe(true)
    expect(isWithin(index, 'c', 'grp')).toBe(false)
    expect(leafIdsWithin(index, 'grp')).toEqual(['a', 'b'])
    expect(leafIdsWithin(index, 'root')).toEqual(['a', 'b', 'c'])
  })

  it('part connections list every link on that part', () => {
    expect(connectionsOf(model, 'b')).toEqual([
      { self: 'b', other: 'a', kind: 'bolted', note: undefined },
      { self: 'b', other: 'c', kind: 'seated', note: 'n' },
    ])
  })

  it('assembly connections only include links crossing its boundary', () => {
    expect(connectionsOf(model, 'grp')).toEqual([{ self: 'b', other: 'c', kind: 'seated', note: 'n' }])
    expect(connectionsOf(model, 'root')).toEqual([])
  })
})
import { BoxGeometry, DataTexture, Group, Mesh, MeshStandardMaterial } from 'three'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { acquireAsset, addAsset, getAsset, listAssets, releaseAsset, retireAsset } from './assetStore'

function newAsset(id: string) {
  const geometry = new BoxGeometry()
  const map = new DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1)
  const material = new MeshStandardMaterial({ map })
  const group = new Group()
  group.add(new Mesh(geometry, material))
  const geometrySpy = vi.fn()
  const textureSpy = vi.fn()
  geometry.addEventListener('dispose', geometrySpy)
  map.addEventListener('dispose', textureSpy)
  const record = addAsset({ id, modelId: id, fileName: 'x.glb', bytes: 1, templates: new Map([[0, group]]) })
  return { record, geometrySpy, textureSpy }
}

afterEach(() => {
  for (const a of listAssets()) {
    a.users = 0
    retireAsset(a.id)
  }
})

describe('asset store', () => {
  it('finds registered assets and refuses duplicates', () => {
    newAsset('a')
    expect(getAsset('a')?.id).toBe('a')
    expect(getAsset('nope')).toBeUndefined()
    expect(() => newAsset('a')).toThrow(/already exists/)
  })

  it('frees GPU resources only after retirement AND the last user releasing', () => {
    const { record, geometrySpy, textureSpy } = newAsset('a')
    acquireAsset('a')
    acquireAsset('a')
    expect(record.users).toBe(2)

    retireAsset('a')
    expect(geometrySpy).not.toHaveBeenCalled() // two parts are still on screen

    releaseAsset(record)
    expect(geometrySpy).not.toHaveBeenCalled()
    releaseAsset(record)
    expect(geometrySpy).toHaveBeenCalledTimes(1)
    expect(textureSpy).toHaveBeenCalledTimes(1)
    expect(record.disposed).toBe(true)
    expect(listAssets().find((a) => a.id === 'a')).toBeUndefined()
  })

  it('frees immediately when retired with nobody using it', () => {
    const { geometrySpy } = newAsset('b')
    expect(retireAsset('b')).toBe(true)
    expect(geometrySpy).toHaveBeenCalledTimes(1)
    expect(retireAsset('b')).toBe(false)
  })

  it('stops handing out a retired asset, so no new part can be built from it', () => {
    const { record } = newAsset('c')
    acquireAsset('c')
    retireAsset('c')
    expect(getAsset('c')).toBeUndefined()
    expect(acquireAsset('c')).toBeUndefined()
    releaseAsset(record)
  })

  it('never lets the user count go negative', () => {
    const { record } = newAsset('d')
    releaseAsset(record)
    releaseAsset(record)
    expect(record.users).toBe(0)
  })

  it('frees nothing while the asset is still in use and not retired', () => {
    const { record, geometrySpy } = newAsset('e')
    acquireAsset('e')
    releaseAsset(record)
    expect(geometrySpy).not.toHaveBeenCalled()
    expect(getAsset('e')).toBe(record)
  })
})
import { beforeEach, describe, expect, it } from 'vitest'
import { MAX_SCENE_OBJECTS, captureSnapshot, parseSnapshot, snapshotKey } from './snapshot'
import { useSceneStore } from './sceneStore'
import type { SceneObjectData } from './types'

const get = () => useSceneStore.getState()
const sceneOf = () => ({ order: get().order, objects: get().objects, views: get().views })
const ENGINE = 'single-cylinder-engine#1'

beforeEach(() => get().resetScene())

const obj = (over: Record<string, unknown> = {}) => ({
  modelId: 'single-cylinder-engine',
  position: [0, 0.8, 0],
  quaternion: [0, 0, 0, 1],
  scale: 1,
  exploded: false,
  explode: { mode: 'authored', axis: 'y', spread: 1 },
  ...over,
})
const scene = (...objects: unknown[]) => ({ schemaVersion: 1, objects })

describe('captureSnapshot', () => {
  it('captures the initial scene', () => {
    expect(captureSnapshot(sceneOf())).toEqual({
      schemaVersion: 1,
      objects: [
        {
          modelId: 'single-cylinder-engine',
          position: [0, 0.8, 0],
          quaternion: [0, 0, 0, 1],
          scale: 1,
          exploded: false,
          explode: { mode: 'authored', axis: 'y', spread: 1 },
        },
      ],
    })
  })

  it('reflects transforms and explode state, rounded', () => {
    get().update(ENGINE, { position: [1.23456, 0.8, -2.34567] })
    get().setExploded(ENGINE, true)
    get().setExplodeConfig(ENGINE, { mode: 'radial', spread: 1.5 })
    const o = captureSnapshot(sceneOf()).objects[0]
    expect(o.position).toEqual([1.235, 0.8, -2.346])
    expect(o.exploded).toBe(true)
    expect(o.explode).toEqual({ mode: 'radial', axis: 'y', spread: 1.5 })
  })

  it('keeps scene order and skips non-model objects', () => {
    const second = get().addModel('induction-motor')!
    const fake: SceneObjectData = { ...get().objects[ENGINE], id: 'box', kind: 'box', modelId: undefined }
    const snap = captureSnapshot({ order: [ENGINE, 'box', second], objects: { ...get().objects, box: fake }, views: get().views })
    expect(snap.objects.map((o) => o.modelId)).toEqual(['single-cylinder-engine', 'induction-motor'])
  })

  it('equal scenes have equal keys, changed scenes do not', () => {
    const a = snapshotKey(captureSnapshot(sceneOf()))
    expect(snapshotKey(captureSnapshot(sceneOf()))).toBe(a)
    get().update(ENGINE, { scale: 2 })
    expect(snapshotKey(captureSnapshot(sceneOf()))).not.toBe(a)
  })
})

describe('parseSnapshot', () => {
  it('round-trips a captured scene through JSON', () => {
    get().addModel('desktop-motherboard')
    get().update(ENGINE, { position: [1.5, 1, -2], scale: 1.4 })
    get().toggleExploded(ENGINE)
    const snap = captureSnapshot(sceneOf())
    const parsed = parseSnapshot(JSON.parse(JSON.stringify(snap)))
    expect(parsed).toEqual({ ok: true, snapshot: snap, warnings: [] })
  })

  it('rejects things that are not scenes', () => {
    for (const bad of [null, 'x', 3, [], { schemaVersion: 2, objects: [] }, { schemaVersion: 1 }]) {
      expect(parseSnapshot(bad).ok).toBe(false)
    }
  })

  it('skips unknown models with a warning and keeps the rest', () => {
    const r = parseSnapshot(scene(obj({ modelId: 'future-model' }), obj()))
    expect(r.ok && r.snapshot.objects).toHaveLength(1)
    expect(r.ok && r.warnings[0]).toMatch(/Skipped "future-model"/)
  })

  it('skips unreadable entries', () => {
    const r = parseSnapshot(scene(7, null, obj()))
    expect(r.ok && r.snapshot.objects).toHaveLength(1)
    expect(r.ok && r.warnings).toHaveLength(2)
  })

  it('clamps out-of-range values and normalizes the quaternion', () => {
    const r = parseSnapshot(scene(obj({ scale: 99, position: [99, 99, 99], quaternion: [0, 0, 0, 2] })))
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.snapshot.objects[0].scale).toBe(4)
    expect(r.snapshot.objects[0].position).toEqual([8, 6, 8])
    expect(r.snapshot.objects[0].quaternion).toEqual([0, 0, 0, 1])
  })

  it('resets invalid values and says so', () => {
    const r = parseSnapshot(scene(obj({ position: 'x', quaternion: [0, 0, 0, 0], scale: NaN })))
    expect(r.ok).toBe(true)
    if (!r.ok) return
    const o = r.snapshot.objects[0]
    expect(o.position).toEqual([0, 0.8, 0])
    expect(o.quaternion).toEqual([0, 0, 0, 1])
    expect(o.scale).toBe(1)
    expect(r.warnings.join()).toMatch(/reset to defaults/)
  })

  it('falls back to default explode settings', () => {
    const r = parseSnapshot(scene(obj({ exploded: 'yes', explode: { mode: 'sideways', axis: 'q', spread: 50 } })))
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.snapshot.objects[0].exploded).toBe(false)
    expect(r.snapshot.objects[0].explode).toEqual({ mode: 'authored', axis: 'y', spread: 2.5 })
  })

  it('caps the number of objects', () => {
    const r = parseSnapshot(scene(...Array.from({ length: MAX_SCENE_OBJECTS + 6 }, () => obj())))
    expect(r.ok && r.snapshot.objects).toHaveLength(MAX_SCENE_OBJECTS)
    expect(r.ok && r.warnings.join()).toMatch(/first 24/)
  })

  it('accepts an empty scene', () => {
    expect(parseSnapshot(scene())).toEqual({ ok: true, snapshot: scene(), warnings: [] })
  })
})
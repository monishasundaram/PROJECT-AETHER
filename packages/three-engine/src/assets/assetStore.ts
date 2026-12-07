import type { Object3D } from 'three'
import { disposeObjects } from './disposal'

export interface AssetRecord {
  readonly id: string
  readonly modelId: string
  readonly fileName: string
  readonly bytes: number
  /** One template per used mesh, keyed by the glTF mesh index. */
  readonly templates: ReadonlyMap<number, Object3D>
  /** On-screen parts currently using this asset. */
  users: number
  /** No new parts may be created from a retired asset. */
  retired: boolean
  disposed: boolean
}

export interface NewAsset {
  id: string
  modelId: string
  fileName: string
  bytes: number
  templates: ReadonlyMap<number, Object3D>
}

const assets = new Map<string, AssetRecord>()

export function addAsset(input: NewAsset): AssetRecord {
  if (assets.has(input.id)) throw new Error(`Asset "${input.id}" already exists.`)
  const record: AssetRecord = { ...input, templates: new Map(input.templates), users: 0, retired: false, disposed: false }
  assets.set(record.id, record)
  return record
}

/** The asset, unless it has been retired. */
export function getAsset(id: string): AssetRecord | undefined {
  const record = assets.get(id)
  return record && !record.retired ? record : undefined
}

export function listAssets(): AssetRecord[] {
  return [...assets.values()]
}

/** Call when a part starts using the asset. Pair every successful acquire with a release. */
export function acquireAsset(id: string): AssetRecord | undefined {
  const record = getAsset(id)
  if (record) record.users++
  return record
}

export function releaseAsset(record: AssetRecord): void {
  record.users = Math.max(0, record.users - 1)
  settle(record)
}

/** Marks the asset for removal. Its GPU resources are freed once the last user releases it. */
export function retireAsset(id: string): boolean {
  const record = assets.get(id)
  if (!record) return false
  record.retired = true
  settle(record)
  return true
}

function settle(record: AssetRecord): void {
  if (!record.retired || record.users > 0 || record.disposed) return
  record.disposed = true
  disposeObjects(record.templates.values())
  assets.delete(record.id)
}
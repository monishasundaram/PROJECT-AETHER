import type { ModelDef } from '../schema'
import { validateModel } from '../validate'
import { engine } from './engine'
import { motherboard } from './motherboard'
import { motor } from './motor'

/** The built-in sample models. Imported models are not in this list: use listModels(). */
export const MODELS: readonly ModelDef[] = [engine, motherboard, motor]

export const MAX_IMPORTED_MODELS = 8

const imported = new Map<string, ModelDef>()
const listeners = new Set<() => void>()
let version = 0

const changed = () => {
  version++
  listeners.forEach((l) => l())
}

export function getModel(id: string): ModelDef | undefined {
  return MODELS.find((m) => m.id === id) ?? imported.get(id)
}

/** Built-in models followed by imported ones. */
export function listModels(): ModelDef[] {
  return [...MODELS, ...imported.values()]
}

export function listImportedModels(): ModelDef[] {
  return [...imported.values()]
}

/** Adds an imported model for this session. Throws with a readable message if it cannot be added. */
export function registerModel(model: ModelDef): void {
  if (model.source !== 'gltf') throw new Error('Only imported models can be added at runtime.')
  if (MODELS.some((m) => m.id === model.id) || imported.has(model.id)) {
    throw new Error(`A model with id "${model.id}" already exists.`)
  }
  if (imported.size >= MAX_IMPORTED_MODELS) {
    throw new Error(`At most ${MAX_IMPORTED_MODELS} imported models can be loaded at once. Remove one first.`)
  }
  const problems = validateModel(model)
  if (problems.length > 0) throw new Error(`The imported model is invalid: ${problems[0]}`)
  imported.set(model.id, model)
  changed()
}

export function unregisterModel(id: string): boolean {
  const had = imported.delete(id)
  if (had) changed()
  return had
}

export function subscribeModels(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** Changes whenever a model is added or removed. */
export const getModelsVersion = (): number => version
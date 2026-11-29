import type { ModelDef } from '../schema'
import { engine } from './engine'
import { motherboard } from './motherboard'
import { motor } from './motor'

export const MODELS: readonly ModelDef[] = [engine, motherboard, motor]

export const getModel = (id: string): ModelDef | undefined => MODELS.find((m) => m.id === id)
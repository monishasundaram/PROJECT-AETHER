import { create } from 'zustand'
import {
  DEFAULT_EXPLODE,
  checkDetach,
  createAssembly,
  describeDetach,
  describePlacement,
  detachPart,
  evaluatePlacement,
  getAssemblySpec,
  getModel,
  indexModel,
  placePart,
  setPose,
  verifyAssembly,
  type AssemblySpec,
  type AssemblyState,
  type ExplodeConfig,
  type Message,
  type ModelDef,
} from '@aether/engineering'
import { nextFreePosition } from './placement'
import type {
  AssemblyApi,
  Feedback,
  HandMode,
  InspectionApi,
  ModelView,
  PartRef,
  Quat,
  SceneApi,
  SceneObjectData,
  Vec3,
} from './types'

import { MAX_SCENE_OBJECTS, type SceneSnapshot } from './snapshot'

const IDENTITY: Quat = [0, 0, 0, 1]
const INITIAL_MODEL = 'single-cylinder-engine'
let seq = 0

const defaultView = (): ModelView => ({ exploded: false, config: DEFAULT_EXPLODE })

export function createModelObject(modelId: string, existing: Vec3[]): SceneObjectData | null {
  const model = getModel(modelId)
  if (!model) return null
  seq += 1
  const position = nextFreePosition(existing, model.restY)
  return {
    id: `${modelId}#${seq}`,
    name: model.name,
    kind: 'model',
    modelId,
    color: '#94a3b8',
    position,
    quaternion: IDENTITY,
    scale: 1,
    home: { position, quaternion: IDENTITY, scale: 1 },
  }
}

function initialState() {
  seq = 0
  const first = createModelObject(INITIAL_MODEL, [])!
  return {
    objects: { [first.id]: first } as Record<string, SceneObjectData>,
    order: [first.id],
    views: { [first.id]: defaultView() } as Record<string, ModelView>,
    selectedId: null as string | null,
    hoveredId: null as string | null,
    grabbedId: null as string | null,
    selectedPart: null as PartRef | null,
    hoveredPart: null as PartRef | null,
    inspectingId: null as string | null,
    handMode: 'select' as HandMode,
    // virtual assembly
    assemblies: {} as Record<string, AssemblyState>,
    assemblingId: null as string | null,
    grabbedPart: null as PartRef | null,
    feedback: null as Feedback | null,
  }
}

interface SceneState extends ReturnType<typeof initialState> {
  select: SceneApi['select']
  hover: SceneApi['hover']
  setGrabbed: SceneApi['setGrabbed']
  update: SceneApi['update']
  selectNext: () => void
  resetObject: (id: string) => void
  resetAll: () => void
  resetScene: () => void
  loadScene: (snapshot: SceneSnapshot) => void
  setHandMode: (mode: HandMode) => void
  addModel: (modelId: string) => string | null
  removeObject: (id: string) => void
  setInspecting: (id: string | null) => void
  selectPart: InspectionApi['selectPart']
  hoverPart: InspectionApi['hoverPart']
  setExploded: (id: string, exploded: boolean) => void
  toggleExploded: (id: string) => void
  setExplodeConfig: (id: string, patch: Partial<ExplodeConfig>) => void
  startAssembly: (id: string, mode?: 'scatter' | 'assembled') => void
  stopAssembly: () => void
  resetAssembly: (id: string) => void
  completeAssembly: (id: string) => void
  releasePart: (objectId: string, partId: string) => boolean
  beginPartDrag: (objectId: string, partId: string) => boolean
  movePart: (objectId: string, partId: string, position: Vec3, delta: Quat) => void
  endPartDrag: (objectId: string, partId: string) => void
  commitPart: (objectId: string, partId: string) => void
}

const samePart = (a: PartRef | null, b: PartRef | null) => a?.objectId === b?.objectId && a?.partId === b?.partId
const toRef = (objectId: string | null, partId: string | null): PartRef | null =>
  objectId && partId ? { objectId, partId } : null

// ---------- assembly helpers ----------

interface AssemblyContext {
  model: ModelDef
  spec: AssemblySpec
}

function contextFor(objects: Record<string, SceneObjectData>, id: string): AssemblyContext | null {
  const modelId = objects[id]?.modelId
  if (!modelId) return null
  const model = getModel(modelId)
  const spec = getAssemblySpec(modelId)
  return model && spec ? { model, spec } : null
}

function without<T>(record: Record<string, T>, key: string): Record<string, T> {
  const copy = { ...record }
  delete copy[key]
  return copy
}

/** A new feedback entry, or the current one if there is nothing to say. */
const note = (current: Feedback | null, message: Message | null): Feedback | null =>
  message && message.text ? { seq: (current?.seq ?? 0) + 1, ...message } : current

/** State changes that leave assembly mode and discard its progress. */
function endAssembly(s: { assemblies: Record<string, AssemblyState>; assemblingId: string | null }) {
  return {
    assemblingId: null as string | null,
    assemblies: s.assemblingId === null ? s.assemblies : without(s.assemblies, s.assemblingId),
    grabbedPart: null as PartRef | null,
    feedback: null as Feedback | null,
  }
}

/** Evaluates a release and returns the state change for it (installs the part if it's at its seat). */
function resolveDrop(s: SceneState, objectId: string, partId: string, explicit: boolean): Partial<SceneState> {
  const ctx = contextFor(s.objects, objectId)
  const asm = s.assemblies[objectId]
  if (!ctx || !asm) return {}

  const result = evaluatePlacement(ctx.model, ctx.spec, asm, partId)
  if (result.kind === 'snap') {
    const next = placePart(ctx.model, asm, partId)
    const report = verifyAssembly(ctx.model, ctx.spec, next)
    const name = indexModel(ctx.model).byId.get(partId)?.name ?? partId
    const text = report.complete
      ? `Assembly complete: all ${report.totalParts} parts installed and ${report.totalMates} connections verified.`
      : `${name} installed (${report.placedParts}/${report.totalParts} parts).`
    return { assemblies: { ...s.assemblies, [objectId]: next }, feedback: note(s.feedback, { tone: 'ok', text }) }
  }

  const message = describePlacement(result, ctx.model, partId)
  if (message) return { feedback: note(s.feedback, message) }
  if (explicit && result.kind === 'free') {
    return { feedback: note(s.feedback, { tone: 'info', text: 'Move the part onto its outline to install it.' }) }
  }
  return {}
}

export const useSceneStore = create<SceneState>()((set, get) => ({
  ...initialState(),

  select: (id) =>
    set((s) => {
      const inspectingId = s.inspectingId === null ? null : id // inspection follows the selection
      const selectedPart = s.selectedPart && s.selectedPart.objectId === id ? s.selectedPart : null
      const leavingAssembly = s.assemblingId !== null && s.assemblingId !== id
      if (s.selectedId === id && s.inspectingId === inspectingId && s.selectedPart === selectedPart && !leavingAssembly) {
        return s
      }
      return { selectedId: id, inspectingId, selectedPart, ...(leavingAssembly ? endAssembly(s) : {}) }
    }),
  hover: (id) => set((s) => (s.hoveredId === id ? s : { hoveredId: id })),
  setGrabbed: (id) => set((s) => (s.grabbedId === id ? s : { grabbedId: id })),

  update: (id, patch) =>
    set((s) => {
      const o = s.objects[id]
      return o ? { objects: { ...s.objects, [id]: { ...o, ...patch } } } : s
    }),

  selectNext: () =>
    set((s) => {
      if (s.order.length === 0) return s
      const i = s.selectedId ? s.order.indexOf(s.selectedId) : -1
      const next = s.order[(i + 1) % s.order.length]
      return {
        selectedId: next,
        inspectingId: s.inspectingId === null ? null : next,
        selectedPart: null,
        ...(s.assemblingId !== null && s.assemblingId !== next ? endAssembly(s) : {}),
      }
    }),

  resetObject: (id) =>
    set((s) => {
      const o = s.objects[id]
      if (!o) return s
      const v = s.views[id]
      return {
        objects: { ...s.objects, [id]: { ...o, ...o.home } },
        views: v ? { ...s.views, [id]: { ...v, exploded: false } } : s.views,
      }
    }),

  resetAll: () =>
    set((s) => ({
      objects: Object.fromEntries(Object.values(s.objects).map((o) => [o.id, { ...o, ...o.home }])),
      views: Object.fromEntries(Object.entries(s.views).map(([id, v]) => [id, { ...v, exploded: false }])),
    })),

  resetScene: () => set(initialState()),
    /** Replaces the whole scene. Loaded objects get new ids, and "home" is the loaded transform. */
  loadScene: (snapshot) =>
    set(() => {
      seq = 0
      const objects: Record<string, SceneObjectData> = {}
      const views: Record<string, ModelView> = {}
      const order: string[] = []
      for (const item of snapshot.objects.slice(0, MAX_SCENE_OBJECTS)) {
        const model = getModel(item.modelId)
        if (!model) continue
        seq += 1
        const id = `${item.modelId}#${seq}`
        const position: Vec3 = [...item.position]
        const quaternion: Quat = [...item.quaternion]
        objects[id] = {
          id,
          name: model.name,
          kind: 'model',
          modelId: item.modelId,
          color: '#94a3b8',
          position,
          quaternion,
          scale: item.scale,
          home: { position: [...position], quaternion: [...quaternion], scale: item.scale },
        }
        views[id] = { exploded: item.exploded, config: { ...item.explode } }
        order.push(id)
      }
      return {
        objects,
        views,
        order,
        selectedId: null,
        hoveredId: null,
        grabbedId: null,
        selectedPart: null,
        hoveredPart: null,
        inspectingId: null,
        assemblies: {},
        assemblingId: null,
        grabbedPart: null,
        feedback: null,
      }
    }),
  setHandMode: (mode) => set({ handMode: mode }),

  addModel: (modelId) => {
    if (get().order.length >= MAX_SCENE_OBJECTS) return null
    const obj = createModelObject(modelId, Object.values(get().objects).map((o) => o.position))
    if (!obj) return null
    set((s) => ({
      objects: { ...s.objects, [obj.id]: obj },
      order: [...s.order, obj.id],
      views: { ...s.views, [obj.id]: defaultView() },
    }))
    return obj.id
  },

  removeObject: (id) =>
    set((s) => {
      if (!s.objects[id]) return s
      const objects = { ...s.objects }
      delete objects[id]
      const views = { ...s.views }
      delete views[id]
      return {
        objects,
        views,
        order: s.order.filter((o) => o !== id),
        selectedId: s.selectedId === id ? null : s.selectedId,
        hoveredId: s.hoveredId === id ? null : s.hoveredId,
        grabbedId: s.grabbedId === id ? null : s.grabbedId,
        inspectingId: s.inspectingId === id ? null : s.inspectingId,
        selectedPart: s.selectedPart?.objectId === id ? null : s.selectedPart,
        hoveredPart: s.hoveredPart?.objectId === id ? null : s.hoveredPart,
        ...(s.assemblingId === id ? endAssembly(s) : {}),
      }
    }),

  setInspecting: (id) =>
    set((s) => {
      if (id !== null && s.objects[id]?.kind !== 'model') return s
      if (id === s.inspectingId) return s
      return {
        inspectingId: id,
        selectedId: id ?? s.selectedId,
        selectedPart: null,
        hoveredPart: null,
        ...(id !== null && s.assemblingId !== null ? endAssembly(s) : {}),
      }
    }),

  selectPart: (objectId, partId) =>
    set((s) => {
      const next = toRef(objectId, partId)
      return samePart(s.selectedPart, next) ? s : { selectedPart: next }
    }),

  hoverPart: (objectId, partId) =>
    set((s) => {
      const next = toRef(objectId, partId)
      return samePart(s.hoveredPart, next) ? s : { hoveredPart: next }
    }),

  setExploded: (id, exploded) =>
    set((s) => {
      const v = s.views[id]
      return !v || v.exploded === exploded ? s : { views: { ...s.views, [id]: { ...v, exploded } } }
    }),

  toggleExploded: (id) => {
    const v = get().views[id]
    if (v) get().setExploded(id, !v.exploded)
  },

  setExplodeConfig: (id, patch) =>
    set((s) => {
      const v = s.views[id]
      if (!v) return s
      const config = { ...v.config, ...patch }
      config.spread = Math.min(2.5, Math.max(0.25, config.spread))
      return { views: { ...s.views, [id]: { ...v, config } } }
    }),

  // ---------- virtual assembly ----------

  startAssembly: (id, mode = 'scatter') =>
    set((s) => {
      const ctx = contextFor(s.objects, id)
      const view = s.views[id]
      if (!ctx || !view) return s
      const others =
        s.assemblingId !== null && s.assemblingId !== id ? without(s.assemblies, s.assemblingId) : s.assemblies
      return {
        assemblies: { ...others, [id]: createAssembly(ctx.model, ctx.spec, mode) },
        assemblingId: id,
        inspectingId: null,
        selectedId: id,
        selectedPart: null,
        hoveredPart: null,
        grabbedPart: null,
        views: { ...s.views, [id]: { ...view, exploded: false } },
        feedback: note(s.feedback, {
          tone: 'info',
          text:
            mode === 'scatter'
              ? 'Parts are laid out around the model. Pick one up and carry it to its seat.'
              : 'Assembly shown complete.',
        }),
      }
    }),

  stopAssembly: () =>
    set((s) => (s.assemblingId === null ? s : { ...endAssembly(s), selectedPart: null, hoveredPart: null })),

  resetAssembly: (id) =>
    set((s) => {
      const ctx = contextFor(s.objects, id)
      if (!ctx || s.assemblingId !== id) return s
      return {
        assemblies: { ...s.assemblies, [id]: createAssembly(ctx.model, ctx.spec, 'scatter') },
        selectedPart: null,
        hoveredPart: null,
        grabbedPart: null,
        feedback: note(s.feedback, { tone: 'info', text: 'Parts returned to the tray.' }),
      }
    }),

  completeAssembly: (id) =>
    set((s) => {
      const ctx = contextFor(s.objects, id)
      if (!ctx || s.assemblingId !== id) return s
      const next = createAssembly(ctx.model, ctx.spec, 'assembled')
      const report = verifyAssembly(ctx.model, ctx.spec, next)
      return {
        assemblies: { ...s.assemblies, [id]: next },
        selectedPart: null,
        hoveredPart: null,
        grabbedPart: null,
        feedback: note(s.feedback, {
          tone: report.complete ? 'ok' : 'error',
          text: report.complete
            ? `Auto-completed: ${report.totalParts} parts and ${report.totalMates} connections verified.`
            : 'Auto-complete produced an invalid assembly.',
        }),
      }
    }),

  releasePart: (objectId, partId) => {
    const s = get()
    const ctx = contextFor(s.objects, objectId)
    const asm = s.assemblies[objectId]
    if (!ctx || !asm || s.assemblingId !== objectId) return false

    const part = indexModel(ctx.model).byId.get(partId)
    if (!part || part.kind !== 'part') return false
    if (!asm.placed[partId]) return true // already loose

    const check = checkDetach(ctx.model, ctx.spec, asm, partId)
    if (!check.ok) {
      set({ feedback: note(s.feedback, describeDetach(check, ctx.model, partId)) })
      return false
    }
    set({
      assemblies: { ...s.assemblies, [objectId]: detachPart(asm, partId) },
      feedback: note(s.feedback, { tone: 'info', text: `${part.name} removed.` }),
    })
    return true
  },

  beginPartDrag: (objectId, partId) => {
    if (!get().releasePart(objectId, partId)) return false
    set({ grabbedPart: { objectId, partId } })
    return true
  },

  movePart: (objectId, partId, position, delta) =>
    set((s) => {
      const asm = s.assemblies[objectId]
      if (!asm || asm.placed[partId] !== false) return s // only loose parts move
      return { assemblies: { ...s.assemblies, [objectId]: setPose(asm, partId, { position, delta }) } }
    }),

  endPartDrag: (objectId, partId) =>
    set((s) => ({ ...resolveDrop(s, objectId, partId, false), grabbedPart: null })),

  commitPart: (objectId, partId) =>
    set((s) => {
      const patch = resolveDrop(s, objectId, partId, true)
      return Object.keys(patch).length > 0 ? patch : s
    }),
}))

/** Non-React access for the interaction controller and DOM input handlers. */
export const sceneApi: SceneApi = {
  getObject: (id) => useSceneStore.getState().objects[id],
  getSelected: () => useSceneStore.getState().selectedId,
  getHandMode: () => useSceneStore.getState().handMode,
  select: (id) => useSceneStore.getState().select(id),
  hover: (id) => useSceneStore.getState().hover(id),
  setGrabbed: (id) => useSceneStore.getState().setGrabbed(id),
  update: (id, patch) => useSceneStore.getState().update(id, patch),
}

export const inspectionApi: InspectionApi = {
  getInspecting: () => useSceneStore.getState().inspectingId,
  setInspecting: (id) => useSceneStore.getState().setInspecting(id),
  selectPart: (objectId, partId) => useSceneStore.getState().selectPart(objectId, partId),
  hoverPart: (objectId, partId) => useSceneStore.getState().hoverPart(objectId, partId),
  setExploded: (id, exploded) => useSceneStore.getState().setExploded(id, exploded),
  hasModel: (id) => useSceneStore.getState().objects[id]?.kind === 'model',
}

export const assemblyApi: AssemblyApi = {
  getAssembling: () => useSceneStore.getState().assemblingId,
  getSelectedPart: () => useSceneStore.getState().selectedPart,
  getPartPose: (objectId, partId) => {
    const asm = useSceneStore.getState().assemblies[objectId]
    const pose = asm?.poses[partId]
    return asm && pose ? { position: pose.position, delta: pose.delta, placed: asm.placed[partId] === true } : undefined
  },
  beginDrag: (objectId, partId) => useSceneStore.getState().beginPartDrag(objectId, partId),
  moveDrag: (objectId, partId, position, delta) => useSceneStore.getState().movePart(objectId, partId, position, delta),
  endDrag: (objectId, partId) => useSceneStore.getState().endPartDrag(objectId, partId),
}
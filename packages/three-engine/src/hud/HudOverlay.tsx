import { Fragment, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Box3, type Object3D, type Scene } from 'three'
import { getModel, indexModel, leafIdsWithin } from '@aether/engineering'
import { useSceneStore } from '../sceneStore'
import { objectBounds, partsBounds } from './bounds'
import { labelPosition, projectBox, smoothRect, type ScreenRect, type Viewport } from './projection'
import { objectHud, partHud, type HudLine, type HudMode } from './text'

/** The HTML elements for one bracket-and-label pair. Filled in by the layer, used by the driver. */
export interface HudPair {
  box: HTMLDivElement | null
  label: HTMLDivElement | null
  title: HTMLElement | null
  sub: HTMLElement | null
}

export interface HudSurface {
  object: HudPair
  part: HudPair
}

const emptyPair = (): HudPair => ({ box: null, label: null, title: null, sub: null })
export const createHudSurface = (): HudSurface => ({ object: emptyPair(), part: emptyPair() })

/** The HTML half of the HUD: brackets and labels, positioned each frame by HudDriver. */
export function HudLayer({ surface }: { surface: HudSurface }) {
  return (
    <div className="hud" aria-hidden="true">
      {(['object', 'part'] as const).map((kind) => (
        <Fragment key={kind}>
          <div
            className={`hud-box hud-${kind}`}
            ref={(el) => {
              surface[kind].box = el
            }}
          />
          <div
            className={`hud-label hud-${kind}`}
            ref={(el) => {
              surface[kind].label = el
            }}
          >
            <b
              ref={(el) => {
                surface[kind].title = el
              }}
            />
            <span
              ref={(el) => {
                surface[kind].sub = el
              }}
            />
          </div>
        </Fragment>
      ))}
    </div>
  )
}

interface Tracked {
  rect: ScreenRect | null
  selection: string
  key: string
  shown: boolean
  width: number
  height: number
}
const freshTracked = (): Tracked => ({ rect: null, selection: '', key: '', shown: false, width: 0, height: 0 })

const px = (n: number) => `${n.toFixed(1)}px`

/** Shows, moves or hides one bracket-and-label pair. Writes to the DOM only what changed. */
function apply(
  t: Tracked,
  els: HudPair,
  rect: ScreenRect | null,
  text: HudLine | null,
  selection: string,
  viewport: Viewport,
  dt: number,
  opacity: number,
): void {
  const { box, label, title, sub } = els
  if (!box || !label || !title || !sub) return

  if (!rect || !text) {
    if (t.shown) {
      box.style.display = 'none'
      label.style.display = 'none'
      t.shown = false
    }
    t.rect = null
    t.selection = ''
    return
  }

  const smooth = t.selection === selection ? smoothRect(t.rect, rect, dt) : rect // a new selection snaps, the same one glides
  t.selection = selection
  t.rect = smooth

  if (!t.shown) {
    box.style.display = 'block'
    label.style.display = 'block'
    t.shown = true
  }
  const key = `${text.title}|${text.subtitle}`
  if (key !== t.key) {
    title.textContent = text.title
    sub.textContent = text.subtitle
    t.key = key
    t.width = label.offsetWidth // measured only when the text changes, not every frame
    t.height = label.offsetHeight
  }

  box.style.transform = `translate3d(${px(smooth.left)}, ${px(smooth.top)}, 0)`
  box.style.width = px(smooth.right - smooth.left)
  box.style.height = px(smooth.bottom - smooth.top)
  box.style.opacity = String(opacity)

  const at = labelPosition(smooth, viewport, { width: t.width, height: t.height })
  label.style.transform = `translate3d(${px(at.x)}, ${px(at.y)}, 0)`
  label.style.opacity = String(opacity)
}

function findObjectGroup(scene: Scene, id: string): Object3D | null {
  for (const child of scene.children) if (child.userData.objectId === id) return child
  return null
}

/** Inside the canvas: works out where the selected object and part are on screen, and moves the HTML to match. */
export function HudDriver({ surface }: { surface: HudSurface }) {
  const object = useRef<Tracked>(freshTracked())
  const part = useRef<Tracked>(freshTracked())
  const ids = useRef<{ key: string; set: Set<string> } | null>(null)
  const objectBox = useMemo(() => new Box3(), [])
  const partBox = useMemo(() => new Box3(), [])

  useFrame(({ camera, scene, size }, delta) => {
    const viewport: Viewport = { width: size.width, height: size.height }
    const s = useSceneStore.getState()
    const objectId = s.selectedId
    const data = objectId ? s.objects[objectId] : undefined
    const group = objectId ? findObjectGroup(scene, objectId) : null

    if (!objectId || !data || !group) {
      apply(object.current, surface.object, null, null, '', viewport, delta, 1)
      apply(part.current, surface.part, null, null, '', viewport, delta, 1)
      return
    }

    camera.updateMatrixWorld()
    const model = data.modelId ? getModel(data.modelId) : undefined
    const index = model ? indexModel(model) : undefined
    const assembling = s.assemblingId === objectId
    const mode: HudMode = assembling ? 'assembly' : s.inspectingId === objectId ? 'inspect' : 'view'
    const partId = s.selectedPart && s.selectedPart.objectId === objectId ? s.selectedPart.partId : null

    let partRect: ScreenRect | null = null
    let partText: HudLine | null = null
    if (partId && model && index) {
      const component = index.byId.get(partId)
      if (component) {
        const key = `${model.id}:${partId}`
        let cached = ids.current
        if (!cached || cached.key !== key) {
          cached = { key, set: new Set(leafIdsWithin(index, partId)) }
          ids.current = cached
        }
        if (partsBounds(group, cached.set, partBox)) {
          partRect = projectBox(partBox, camera, viewport.width, viewport.height, 5)
          partText = partHud({
            name: component.name,
            group: component.kind === 'assembly',
            parts: cached.set.size,
            detail: component.kind === 'part' ? component.function : undefined,
          })
        }
      }
    }

    // While assembling, loose parts are scattered around the model, so a box around "the object" would be enormous.
    let objectRect: ScreenRect | null = null
    if (!assembling && objectBounds(group, objectBox)) {
      objectRect = projectBox(objectBox, camera, viewport.width, viewport.height, 8)
    }
    const objectText = objectRect
      ? objectHud({
          name: data.name,
          parts: index ? index.parts.length : 1,
          exploded: s.views[objectId]?.exploded === true,
          mode,
          held: s.grabbedId === objectId,
        })
      : null

    apply(object.current, surface.object, objectRect, objectText, objectId, viewport, delta, partRect ? 0.45 : 1)
    apply(part.current, surface.part, partRect, partText, `${objectId}:${partId ?? ''}`, viewport, delta, 1)
  })

  return null
}
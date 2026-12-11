import { BoxGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, PerspectiveCamera, PlaneGeometry, Scene } from 'three'
import { describe, expect, it } from 'vitest'
import { pickSurface } from './picking'

const camera = (x = 0, z = 10) => {
  const c = new PerspectiveCamera(50, 1.5, 0.1, 100)
  c.position.set(x, 0, z)
  c.lookAt(0, 0, 0)
  c.updateMatrixWorld()
  return c
}

function sceneWithBox() {
  const scene = new Scene()
  const group = new Group()
  group.userData.objectId = 'a'
  const box = new Mesh(new BoxGeometry(2, 2, 2), new MeshBasicMaterial())
  group.add(box)
  scene.add(group)
  return { scene, group, box }
}

const centre = { x: 0, y: 0 }

describe('pickSurface', () => {
  it('returns the point, a normal facing the camera, and the distance along the view axis', () => {
    const { scene } = sceneWithBox()
    scene.updateMatrixWorld(true)
    const hit = pickSurface(camera(), scene, centre)!
    expect(hit.point.z).toBeCloseTo(1, 6)
    expect(hit.normal.toArray().map((n) => Math.round(n * 1e6) / 1e6)).toEqual([0, 0, 1])
    expect(hit.distance).toBeCloseTo(9, 6)
  })

  it('misses when the ray does not hit anything', () => {
    const { scene } = sceneWithBox()
    scene.updateMatrixWorld(true)
    expect(pickSurface(camera(), scene, { x: 0.95, y: 0.95 })).toBeNull()
  })

  it('skips overlays that draw without depth testing, and finds the object behind them', () => {
    const { scene, group } = sceneWithBox()
    const ghost = new Mesh(new BoxGeometry(2, 2, 2), new MeshBasicMaterial({ depthTest: false }))
    ghost.position.z = 3
    group.add(ghost)
    scene.updateMatrixWorld(true)
    expect(pickSurface(camera(), scene, centre)!.distance).toBeCloseTo(9, 6)
  })

  it('skips hidden meshes and meshes that do not belong to a scene object', () => {
    const { scene, box } = sceneWithBox()
    const stray = new Mesh(new BoxGeometry(2, 2, 2), new MeshBasicMaterial())
    stray.position.z = 3
    scene.add(stray) // no objectId anywhere above it
    scene.updateMatrixWorld(true)
    expect(pickSurface(camera(), scene, centre)!.distance).toBeCloseTo(9, 6)

    box.visible = false
    expect(pickSurface(camera(), scene, centre)).toBeNull()
  })

  it('transforms the normal by the object\'s own rotation', () => {
    const scene = new Scene()
    const group = new Group()
    group.userData.objectId = 'a'
    group.rotation.y = Math.PI / 2 // a plane that faces +z now faces +x
    group.add(new Mesh(new PlaneGeometry(4, 4), new MeshBasicMaterial({ side: DoubleSide })))
    scene.add(group)
    scene.updateMatrixWorld(true)

    const hit = pickSurface(camera(10, 0), scene, centre)!
    expect(hit.normal.x).toBeCloseTo(1, 6)
    expect(hit.normal.z).toBeCloseTo(0, 6)
  })

  it('turns the normal toward the camera when the back of a surface is hit', () => {
    const scene = new Scene()
    const group = new Group()
    group.userData.objectId = 'a'
    group.add(new Mesh(new PlaneGeometry(4, 4), new MeshBasicMaterial({ side: DoubleSide })))
    scene.add(group)
    scene.updateMatrixWorld(true)
    const hit = pickSurface(camera(0, -10), scene, centre)! // looking at the plane's back
    expect(hit.normal.z).toBeLessThan(0)
  })
})
import { useMemo } from 'react'
import { Canvas } from '@react-three/fiber'
import { Grid, OrbitControls } from '@react-three/drei'
import { createLogger } from '@aether/shared'
import { CAMERA_TARGET, GestureDriver } from './GestureDriver'
import type { GestureBus } from './gestureBus'
import { HandCursor } from './HandCursor'
import { HoloHands } from './HandAvatar'
import { HudDriver, HudLayer, createHudSurface, type HudSurface } from './hud/HudOverlay'
import type { RotationMode } from './InteractionController'
import { KeyboardInput } from './KeyboardInput'
import { ModelObject } from './ModelObject'
import { MouseInput } from './MouseInput'
import { QUALITY_PROFILES, type GraphicsQuality } from './quality'
import { RenderStatsReporter, type RenderStats } from './RenderStats'
import { RoomLight } from './RoomLight'
import { SceneObject } from './SceneObject'
import { useSceneStore } from './sceneStore'

const log = createLogger('render')
const TARGET: [number, number, number] = [CAMERA_TARGET.x, CAMERA_TARGET.y, CAMERA_TARGET.z]

export interface WorkspaceProps {
  bus: GestureBus
  quality?: GraphicsQuality
  showGrid?: boolean
  showCursor?: boolean
  /** Draw the user's hands as 3D skeletons in the scene. */
  showHands?: boolean
  /** Small dots on the joints of the 3D hands. Off leaves only the lines. */
  handJoints?: boolean
  /** The 3D hand rests on what it points at, and a ring marks the spot. */
  handTouch?: boolean
  /** Targeting brackets and name labels around the selected object and part. */
  showHud?: boolean
  /** How a held object follows the wrist. */
  rotation?: RotationMode
  /** A fast turn at the moment of release keeps the object spinning. */
  flickSpin?: boolean
  mouseEnabled?: boolean
  keyboardEnabled?: boolean
  onRenderStats?: (stats: RenderStats) => void
}

function SceneItem({ id }: { id: string }) {
  const kind = useSceneStore((s) => s.objects[id]?.kind)
  if (kind === 'model') return <ModelObject id={id} />
  if (kind) return <SceneObject id={id} />
  return null
}

interface ContentsProps {
  bus: GestureBus
  showGrid: boolean
  showHands: boolean
  joints: boolean
  touch: boolean
  hud: HudSurface | null
  rotation: RotationMode
  flickSpin: boolean
  mouseEnabled: boolean
  environment: boolean
  onRenderStats?: (stats: RenderStats) => void
}

function Contents({
  bus,
  showGrid,
  showHands,
  joints,
  touch,
  hud,
  rotation,
  flickSpin,
  mouseEnabled,
  environment,
  onRenderStats,
}: ContentsProps) {
  const order = useSceneStore((s) => s.order)

  return (
    <>
      <color attach="background" args={['#07080a']} />
      <fog attach="fog" args={['#07080a', 18, 40]} />

      <ambientLight intensity={0.5} />
      <directionalLight position={[5, 8, 5]} intensity={1.4} />
      <directionalLight position={[-6, 3, -4]} intensity={0.4} color="#22d3ee" />
      {environment && <RoomLight />}

      {showGrid && (
        <Grid
          args={[40, 40]}
          cellSize={0.5}
          cellThickness={0.6}
          cellColor="#134e5e"
          sectionSize={2.5}
          sectionThickness={1}
          sectionColor="#0e7490"
          fadeDistance={30}
          fadeStrength={1.5}
          infiniteGrid
        />
      )}

      {order.map((id) => (
        <SceneItem key={id} id={id} />
      ))}
      {showHands && <HoloHands bus={bus} touch={touch} joints={joints} />}
      {hud && <HudDriver surface={hud} />}

      <OrbitControls
        makeDefault
        enabled={mouseEnabled}
        target={TARGET}
        enablePan={false}
        enableDamping
        dampingFactor={0.12}
        minDistance={2.5}
        maxDistance={20}
        maxPolarAngle={Math.PI * 0.49}
      />
      <GestureDriver bus={bus} reach={showHands && touch} rotation={rotation} flickSpin={flickSpin} />
      {mouseEnabled && <MouseInput />}
      {onRenderStats && <RenderStatsReporter onStats={onRenderStats} />}
    </>
  )
}

export function Workspace({
  bus,
  quality = 'medium',
  showGrid = true,
  showCursor = true,
  showHands = true,
  handJoints = true,
  handTouch = true,
  showHud = true,
  rotation = 'full',
  flickSpin = true,
  mouseEnabled = true,
  keyboardEnabled = true,
  onRenderStats,
}: WorkspaceProps) {
  const profile = QUALITY_PROFILES[quality]
  const hud = useMemo(() => createHudSurface(), [])

  return (
    <div className="workspace">
      {/* Keyed by quality: antialiasing can only be changed by recreating the GL context. Scene state lives in the store. */}
      <Canvas
        key={quality}
        camera={{ position: [0, 3.5, 9.5], fov: 50, near: 0.1, far: 100 }}
        dpr={profile.dpr}
        gl={{ antialias: profile.antialias, powerPreference: 'high-performance' }}
        onCreated={({ gl }) => {
          gl.domElement.addEventListener('webglcontextlost', (e) => {
            e.preventDefault() // lets the browser restore the context
            log.error('WebGL context lost; waiting for the browser to restore it')
          })
          gl.domElement.addEventListener('webglcontextrestored', () => log.info('WebGL context restored'))
        }}
      >
        <Contents
          bus={bus}
          showGrid={showGrid}
          showHands={showHands}
          joints={handJoints}
          touch={handTouch}
          hud={showHud ? hud : null}
          rotation={rotation}
          flickSpin={flickSpin}
          mouseEnabled={mouseEnabled}
          environment={quality !== 'low'}
          onRenderStats={onRenderStats}
        />
      </Canvas>
      {showHud && <HudLayer surface={hud} />}
      {showCursor && <HandCursor bus={bus} />}
      {keyboardEnabled && <KeyboardInput />}
    </div>
  )
}
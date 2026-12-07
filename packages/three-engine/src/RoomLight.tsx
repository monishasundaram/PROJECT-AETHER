import { useEffect } from 'react'
import { useThree } from '@react-three/fiber'
import { PMREMGenerator } from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'

/**
 * A neutral studio environment made in code (no downloads, works offline), so metallic
 * materials reflect something instead of looking black.
 */
export function RoomLight() {
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)

  useEffect(() => {
    const generator = new PMREMGenerator(gl)
    const room = new RoomEnvironment()
    const target = generator.fromScene(room, 0.04)
    scene.environment = target.texture
    scene.environmentIntensity = 0.7
    if ('dispose' in room && typeof room.dispose === 'function') room.dispose()

    return () => {
      scene.environment = null
      target.dispose()
      generator.dispose()
    }
  }, [gl, scene])

  return null
}
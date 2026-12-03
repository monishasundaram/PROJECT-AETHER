import { useEffect, useState } from 'react'
import { AutoQuality } from '@aether/core'
import { createLogger } from '@aether/shared'
import { monitorStore, settingsStore } from '../lib/stores'

const log = createLogger('quality')
const NOTICE_MS = 10_000

export interface QualityNotice {
  text: string
  seq: number
}

/** Steps graphics quality down when the frame rate stays low, and says so. */
export function useAutoQuality(active: boolean): QualityNotice | null {
  const [notice, setNotice] = useState<QualityNotice | null>(null)

  useEffect(() => {
    if (!active) return
    const controller = new AutoQuality()
    let lastRender = monitorStore.getState().render
    let seq = 0
    let hideTimer: ReturnType<typeof setTimeout> | undefined

    const id = setInterval(() => {
      const { graphics } = settingsStore.getState().settings
      const render = monitorStore.getState().render
      // The render stats object is replaced twice a second while the 3D view is drawing.
      // If it did not change, nothing is being drawn (hidden tab, intro screen), so there is no measurement.
      const fresh = render !== lastRender
      lastRender = render
      if (!graphics.autoQuality) {
        controller.reset()
        return
      }
      const fps = fresh && document.visibilityState === 'visible' ? render.fps : 0
      const next = controller.update(fps, graphics.quality)
      if (!next) return

      log.warn(`Frame rate stayed low (${fps.toFixed(0)} FPS): lowering graphics quality to ${next}`)
      settingsStore.getState().update({ graphics: { quality: next } })
      setNotice({
        seq: ++seq,
        text: `Graphics quality lowered to ${next} because the frame rate stayed low (${fps.toFixed(0)} FPS). You can change this in Settings → Graphics.`,
      })
      clearTimeout(hideTimer)
      hideTimer = setTimeout(() => setNotice(null), NOTICE_MS)
    }, 1000)

    return () => {
      clearInterval(id)
      clearTimeout(hideTimer)
    }
  }, [active])

  return notice
}
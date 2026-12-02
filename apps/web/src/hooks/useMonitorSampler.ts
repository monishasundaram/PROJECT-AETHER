import { useEffect } from 'react'
import { readMemory } from '@aether/core'
import { monitorStore } from '../lib/stores'

/** Records a performance sample and the JS heap size once a second, whichever tab is open. */
export function useMonitorSampler() {
  useEffect(() => {
    const id = setInterval(() => {
      const s = monitorStore.getState()
      s.sample(Date.now())
      s.setMemory(readMemory())
    }, 1000)
    return () => clearInterval(id)
  }, [])
}
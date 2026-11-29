import { useEffect } from 'react'
import { applyKey, applyPartKey } from './keys'
import { useSceneStore } from './sceneStore'

const TEXT_TARGETS = new Set(['INPUT', 'SELECT', 'TEXTAREA'])

export function KeyboardInput() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && TEXT_TARGETS.has(e.target.tagName)) return
      if (e.ctrlKey || e.metaKey || e.altKey) return

      const s = useSceneStore.getState()
      const sp = s.selectedPart

      // Assembly: carry the selected loose part with the keyboard.
      if (s.assemblingId !== null && sp !== null && sp.objectId === s.assemblingId) {
        const asm = s.assemblies[sp.objectId]
        const pose = asm?.poses[sp.partId]
        if (asm && pose && asm.placed[sp.partId] === false) {
          if (e.key === 'Enter') {
            e.preventDefault()
            s.commitPart(sp.objectId, sp.partId)
            return
          }
          const patch = applyPartKey(e.key, pose)
          if (patch) {
            e.preventDefault()
            s.movePart(sp.objectId, sp.partId, patch.position ?? pose.position, patch.delta ?? pose.delta)
            return
          }
        }
      }

      switch (e.key) {
        case 'Escape':
          if (sp) s.selectPart(null, null)
          else if (s.assemblingId) s.stopAssembly()
          else if (s.inspectingId) s.setInspecting(null)
          else s.select(null)
          return
        case 'Tab':
          e.preventDefault()
          s.selectNext()
          return
        case 'Home':
          s.resetAll()
          return
        case '0':
          if (s.selectedId) s.resetObject(s.selectedId)
          return
        case 'x':
        case 'X':
          if (s.selectedId && s.assemblingId === null) s.toggleExploded(s.selectedId)
          return
        case 'i':
        case 'I':
          if (s.selectedId) s.setInspecting(s.inspectingId === s.selectedId ? null : s.selectedId)
          return
        case 'a':
        case 'A':
          if (s.selectedId && s.objects[s.selectedId]?.kind === 'model') {
            if (s.assemblingId === s.selectedId) s.stopAssembly()
            else s.startAssembly(s.selectedId)
          }
          return
        case 'Delete':
          if (s.assemblingId !== null && sp !== null && sp.objectId === s.assemblingId) s.releasePart(sp.objectId, sp.partId)
          else if (s.selectedId) s.removeObject(s.selectedId)
          return
      }

      if (!s.selectedId) return
      const obj = s.objects[s.selectedId]
      const patch = obj ? applyKey(e.key, obj) : null
      if (patch) {
        e.preventDefault()
        s.update(s.selectedId, patch)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return null
}
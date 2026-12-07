import { useCallback, useRef, useState } from 'react'
import { createLogger } from '@aether/shared'
import { importGlbFile, removeImportedModel, useSceneStore, type FileLike } from '@aether/three-engine'

const log = createLogger('import')

export interface ImportNotice {
  tone: 'ok' | 'warn' | 'error'
  lines: string[]
  seq: number
}

export function useModelImport() {
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<ImportNotice | null>(null)
  const busyRef = useRef(false)
  const seq = useRef(0)

  const say = useCallback((tone: ImportNotice['tone'], lines: string[]) => {
    setNotice({ tone, lines, seq: ++seq.current })
  }, [])

  const importFile = useCallback(
    async (file: FileLike): Promise<void> => {
      if (busyRef.current) return
      busyRef.current = true
      setBusy(true)
      try {
        const result = await importGlbFile(file)
        if (!result.ok) {
          say('error', [`"${file.name}" could not be imported.`, ...result.errors])
          return
        }
        const store = useSceneStore.getState()
        const id = store.addModel(result.model.id)
        if (id) store.select(id)

        const lines = [
          `Imported "${result.model.name}": ${result.stats.parts} parts, ${result.stats.triangles.toLocaleString('en-US')} triangles.`,
          ...result.warnings,
        ]
        if (!id) lines.push('The scene is full, so it was not added. Remove an object, then add it from the library.')
        say(result.warnings.length > 0 || !id ? 'warn' : 'ok', lines)
      } catch (err) {
        log.error('Import failed unexpectedly:', err instanceof Error ? err.message : String(err))
        say('error', ['Something went wrong while importing the file.'])
      } finally {
        busyRef.current = false
        setBusy(false)
      }
    },
    [say],
  )

  const remove = useCallback(
    (modelId: string) => {
      const removed = removeImportedModel(modelId)
      say('ok', [removed > 0 ? `Removed the model and ${removed} object${removed === 1 ? '' : 's'} in the scene.` : 'Removed the model.'])
    },
    [say],
  )

  return { busy, notice, importFile, remove }
}
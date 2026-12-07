import { useCallback, useEffect, useRef, useState } from 'react'
import {
  ApiClientError,
  describeApiError,
  hasCode,
  settingsForUpload,
  settingsFromCloud,
  type WorkspaceSummary,
} from '@aether/core'
import { createLogger } from '@aether/shared'
import { countUnsavable, parseSnapshot, snapshotKey, useSceneStore } from '@aether/three-engine'
import { api } from '../lib/cloud'
import { settingsStore } from '../lib/stores'
import { captureScene, currentSceneKey, workspaceSession } from '../lib/workspaceSession'

const log = createLogger('cloud')

export type CloudStatus = 'loading' | 'online' | 'offline'
export type NoticeTone = 'ok' | 'warn' | 'error' | 'info'
export interface Notice {
  tone: NoticeTone
  text: string
  seq: number
}

export function useCloud() {
  const [status, setStatus] = useState<CloudStatus>('loading')
  const [workspaces, setWorkspaces] = useState<WorkspaceSummary[]>([])
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<Notice | null>(null)
  const mounted = useRef(true)
  const busyRef = useRef(false)
  const noticeSeq = useRef(0)

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  const say = useCallback((tone: NoticeTone, text: string) => {
    if (mounted.current) setNotice({ tone, text, seq: ++noticeSeq.current })
  }, [])

  const refresh = useCallback(async () => {
    try {
      const list = await api.listWorkspaces()
      if (!mounted.current) return
      setWorkspaces(list)
      setStatus('online')
    } catch (err) {
      log.warn('Could not list workspaces:', err instanceof Error ? err.message : String(err))
      if (!mounted.current) return
      setStatus('offline')
      say('error', describeApiError(err))
    }
  }, [say])

  useEffect(() => {
    void refresh()
  }, [refresh])

  /** Runs one operation at a time. The action returns true on success. */
  const run = useCallback(
    async (action: () => Promise<boolean>): Promise<boolean> => {
      if (busyRef.current) return false
      busyRef.current = true
      setBusy(true)
      try {
        return await action()
      } catch (err) {
        log.warn('Cloud request failed:', err instanceof Error ? err.message : String(err))
        if (err instanceof ApiClientError && (err.kind === 'network' || err.kind === 'timeout') && mounted.current) {
          setStatus('offline')
        }
        say('error', describeApiError(err))
        return false
      } finally {
        busyRef.current = false
        if (mounted.current) setBusy(false)
      }
    },
    [say],
  )

  const saveNew = useCallback(
    (name: string) =>
      run(async () => {
        const snapshot = captureScene()
                if (snapshot.objects.length === 0) {
          const s = useSceneStore.getState()
          const skipped = countUnsavable({ order: s.order, objects: s.objects, views: s.views })
          say(
            'warn',
            skipped > 0
              ? 'Imported models cannot be saved to the cloud yet. Add a built-in model first.'
              : 'The scene is empty. Add a model before saving.',
          )
          return false
        }
        const ws = await api.createWorkspace(name.trim(), snapshot)
        workspaceSession.getState().open({ id: ws.id, name: ws.name, revision: ws.revision }, snapshotKey(snapshot))
        say('ok', `Saved "${ws.name}".`)
        await refresh()
        return true
      }),
    [run, say, refresh],
  )

  const saveCurrent = useCallback(
    () =>
      run(async () => {
        const cur = workspaceSession.getState().current
        if (!cur) return false
        const snapshot = captureScene()
        try {
          const ws = await api.updateWorkspace(cur.id, { baseRevision: cur.revision, payload: snapshot })
          workspaceSession.getState().open({ id: ws.id, name: ws.name, revision: ws.revision }, snapshotKey(snapshot))
          say('ok', `Saved changes to "${ws.name}".`)
        } catch (err) {
          if (hasCode(err, 'revision_conflict')) {
            say('error', 'This workspace was changed somewhere else. Load it again, or save your scene as a new workspace.')
            return false
          }
          if (hasCode(err, 'not_found')) {
            workspaceSession.getState().clear()
            say('error', 'This workspace no longer exists in the cloud. Save your scene as a new workspace.')
            await refresh()
            return false
          }
          throw err
        }
        await refresh()
        return true
      }),
    [run, say, refresh],
  )

  const load = useCallback(
    (id: string) =>
      run(async () => {
        const ws = await api.getWorkspace(id)
        const parsed = parseSnapshot(ws.payload)
        if (!parsed.ok) {
          say('error', `"${ws.name}" could not be opened: ${parsed.error}`)
          return false
        }
        useSceneStore.getState().loadScene(parsed.snapshot)
        workspaceSession.getState().open({ id: ws.id, name: ws.name, revision: ws.revision }, currentSceneKey())
        say(
          parsed.warnings.length > 0 ? 'warn' : 'ok',
          parsed.warnings.length > 0 ? `Loaded "${ws.name}". ${parsed.warnings.join(' ')}` : `Loaded "${ws.name}".`,
        )
        return true
      }),
    [run, say],
  )

  const remove = useCallback(
    (id: string) =>
      run(async () => {
        try {
          await api.deleteWorkspace(id)
        } catch (err) {
          if (!hasCode(err, 'not_found')) throw err // already gone is fine
        }
        if (workspaceSession.getState().current?.id === id) workspaceSession.getState().clear()
        say('ok', 'Workspace deleted.')
        await refresh()
        return true
      }),
    [run, say, refresh],
  )

  const uploadSettings = useCallback(
    () =>
      run(async () => {
        const remote = await api.getSettings()
        await api.putSettings(remote?.revision ?? 0, settingsForUpload(settingsStore.getState().settings))
        say('ok', 'Settings uploaded. The camera choice stays on this device.')
        return true
      }),
    [run, say],
  )

  const downloadSettings = useCallback(
    () =>
      run(async () => {
        const remote = await api.getSettings()
        if (!remote) {
          say('info', 'No settings are saved in the cloud yet. Upload yours first.')
          return false
        }
        const next = settingsFromCloud(settingsStore.getState().settings, remote.data)
        if (!next) {
          say('error', 'The settings saved in the cloud could not be read.')
          return false
        }
        settingsStore.getState().update({
          camera: next.camera,
          gesture: next.gesture,
          graphics: next.graphics,
          input: next.input,
          ui: next.ui,
        })
        say('ok', 'Cloud settings downloaded and applied.')
        return true
      }),
    [run, say],
  )

  const erase = useCallback(
    () =>
      run(async () => {
        await api.deleteAccount()
        workspaceSession.getState().clear()
        if (mounted.current) setWorkspaces([])
        say('ok', 'Everything stored in the cloud for this device was erased.')
        return true
      }),
    [run, say],
  )

  return { status, workspaces, busy, notice, refresh, saveNew, saveCurrent, load, remove, uploadSettings, downloadSettings, erase }
}
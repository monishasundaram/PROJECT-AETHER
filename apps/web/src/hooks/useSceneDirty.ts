import { useMemo } from 'react'
import { captureSnapshot, snapshotKey, useSceneStore } from '@aether/three-engine'
import { useWorkspaceSession } from '../lib/workspaceSession'

/** True when the scene differs from how it was last saved or loaded. */
export function useSceneDirty(): boolean {
  const order = useSceneStore((s) => s.order)
  const objects = useSceneStore((s) => s.objects)
  const views = useSceneStore((s) => s.views)
  const baselineKey = useWorkspaceSession((s) => s.baselineKey)
  const key = useMemo(() => snapshotKey(captureSnapshot({ order, objects, views })), [order, objects, views])
  return key !== baselineKey
}
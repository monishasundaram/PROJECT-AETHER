import { useMemo, useSyncExternalStore } from 'react'
import { getModelsVersion, listModels, subscribeModels, type ModelDef } from '@aether/engineering'

/** Built-in models plus imported ones. Re-renders when an import is added or removed. */
export function useModelList(): ModelDef[] {
  const version = useSyncExternalStore(subscribeModels, getModelsVersion)
  return useMemo(() => listModels(), [version])
}
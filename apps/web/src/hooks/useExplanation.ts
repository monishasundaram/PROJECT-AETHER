import { useEffect, useState } from 'react'
import type { Explanation, ModelDef } from '@aether/engineering'
import { createLogger } from '@aether/shared'
import { explanationProvider } from '../lib/explanations'

const log = createLogger('explain')

/** The explanation for a component, or null until it is ready. Late answers for an old selection are dropped. */
export function useExplanation(model: ModelDef | undefined, componentId: string | null): Explanation | null {
  const [result, setResult] = useState<{ key: string; value: Explanation } | null>(null)
  const key = model && componentId ? `${model.id}:${componentId}` : null

  useEffect(() => {
    if (!model || !componentId || !key) return
    let current = true
    Promise.resolve()
      .then(() => explanationProvider.explain({ model, componentId }))
      .then((value) => {
        if (current) setResult({ key, value })
      })
      .catch((err) => log.warn('Explanation failed:', err instanceof Error ? err.message : String(err)))
    return () => {
      current = false
    }
  }, [model, componentId, key])

  return result && result.key === key ? result.value : null
}
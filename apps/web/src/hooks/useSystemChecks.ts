import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { runSystemChecks, summarizeChecks, type CheckResult } from '@aether/core'
import { createBrowserProbe } from '../lib/probe'
import { storagePersistent } from '../lib/stores'

export function useSystemChecks() {
  const [results, setResults] = useState<CheckResult[]>([])
  const [running, setRunning] = useState(true)
  const runId = useRef(0)

  const run = useCallback(async () => {
    const id = ++runId.current
    setRunning(true)
    setResults([])
    const all = await runSystemChecks(createBrowserProbe(storagePersistent), (r) => {
      if (id === runId.current) setResults((prev) => [...prev, r])
    })
    if (id === runId.current) {
      setResults(all)
      setRunning(false)
    }
  }, [])

  useEffect(() => {
    void run()
  }, [run])

  const summary = useMemo(() => summarizeChecks(results), [results])
  return { results, running, summary, rerun: run }
}
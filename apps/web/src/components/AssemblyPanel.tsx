import { useMemo } from 'react'
import {
  PORT_LABEL,
  getAssemblySpec,
  getModel,
  indexModel,
  nextInstallable,
  portsOf,
  requiresOf,
  verifyAssembly,
} from '@aether/engineering'
import { ASSEMBLY_KEYS, useSceneStore } from '@aether/three-engine'

export function AssemblyPanel() {
  const objectId = useSceneStore((s) => s.selectedId)
  const modelId = useSceneStore((s) => (s.selectedId ? s.objects[s.selectedId]?.modelId : undefined))
  const assembling = useSceneStore((s) => s.assemblingId !== null && s.assemblingId === s.selectedId)
  // Subscribing to `placed` (not the poses) keeps this panel from re-rendering on every drag frame.
  const placed = useSceneStore((s) => (s.selectedId ? s.assemblies[s.selectedId]?.placed : undefined))
  const partId = useSceneStore((s) =>
    s.selectedPart !== null && s.selectedPart.objectId === s.selectedId ? s.selectedPart.partId : null,
  )
  const feedback = useSceneStore((s) => s.feedback)
  const startAssembly = useSceneStore((s) => s.startAssembly)
  const stopAssembly = useSceneStore((s) => s.stopAssembly)
  const resetAssembly = useSceneStore((s) => s.resetAssembly)
  const completeAssembly = useSceneStore((s) => s.completeAssembly)
  const commitPart = useSceneStore((s) => s.commitPart)
  const releasePart = useSceneStore((s) => s.releasePart)
  const selectPart = useSceneStore((s) => s.selectPart)

  const model = useMemo(() => (modelId ? getModel(modelId) : undefined), [modelId])
  const spec = useMemo(() => (modelId ? getAssemblySpec(modelId) : undefined), [modelId])
  const index = useMemo(() => (model ? indexModel(model) : undefined), [model])
  const report = useMemo(
    () => (model && spec && placed ? verifyAssembly(model, spec, { placed }) : undefined),
    [model, spec, placed],
  )
  const ready = useMemo(
    () => new Set(model && spec && placed ? nextInstallable(model, spec, { placed }) : []),
    [model, spec, placed],
  )

    if (objectId && model && !spec) {
    return (
      <aside className="panel">
        <h2>Virtual assembly</h2>
        <div className="detail-title">{model.name}</div>
        <div className="banner">
          Assembly is only available for the built-in models. Imported models have no attachment-point rules, so they support exploded
          view and inspection only.
        </div>
      </aside>
    )
  }
  if (!objectId || !model || !spec || !index) {
    return (
      <aside className="panel">
        <h2>Virtual assembly</h2>
        <div className="muted">Select a model, then press A or use Start assembly.</div>
      </aside>
    )
  }

  const name = (id: string) => index.byId.get(id)?.name ?? id

  if (!assembling || !placed || !report) {
    return (
      <aside className="panel">
        <h2>Virtual assembly</h2>
        <div className="detail-title">{model.name}</div>
        <div className="muted note">
          {index.parts.length} parts, {spec.mates.length} connections. Parts are laid out around the model and you carry each
          one to its seat. The base part ({name(spec.anchor)}) is already in place.
        </div>
        <div className="actions">
          <button onClick={() => startAssembly(objectId)}>Start assembly</button>
        </div>
      </aside>
    )
  }

  const selected = partId ? index.byId.get(partId) : undefined
  const selectedPart = selected && selected.kind === 'part' ? selected : undefined
  const isPlaced = selectedPart ? placed[selectedPart.id] === true : false
  const ports = selectedPart ? portsOf(model, spec, selectedPart.id) : []
  const requires = selectedPart ? requiresOf(spec, selectedPart.id) : []

  return (
    <aside className="panel">
      <h2>Virtual assembly</h2>
      <div className="detail-title">{model.name}</div>

      <div className="progress-line mono">
        <span>
          {report.placedParts}/{report.totalParts} parts
        </span>
        <span className="muted">
          {report.connectedMates}/{report.totalMates} connections
        </span>
      </div>
      <div className="bar">
        <i style={{ width: `${report.progress * 100}%` }} />
      </div>

      {report.complete ? (
        <div className="feedback ok">
          Verified: every part is installed at its seat in a valid order, with all {report.totalMates} connections made.
        </div>
      ) : (
        feedback && (
          <div key={feedback.seq} className={`feedback ${feedback.tone}`}>
            {feedback.text}
          </div>
        )
      )}
      {report.violations.length > 0 && (
        <div className="feedback error">
          {report.violations.map((v) => (
            <div key={v}>{v}</div>
          ))}
        </div>
      )}

      <div className="actions">
        <button onClick={() => resetAssembly(objectId)}>Reset tray</button>
        <button onClick={() => stopAssembly()}>Exit</button>
      </div>
      <div className="actions">
        <button onClick={() => completeAssembly(objectId)} title="Demo shortcut: installs every part at once">
          Auto-complete (demo)
        </button>
      </div>

      <h2>Parts</h2>
      <div className="plist">
        {index.parts
          .filter((p) => p.id !== spec.anchor)
          .map((p) => {
            const inPlace = placed[p.id] === true
            return (
              <button
                key={p.id}
                className={`node ${partId === p.id ? 'on' : ''}`}
                onClick={() => selectPart(objectId, partId === p.id ? null : p.id)}
              >
                <span className={inPlace ? 'ok-mark' : ready.has(p.id) ? 'ready-mark' : 'muted'}>
                  {inPlace ? '✓' : ready.has(p.id) ? '●' : '○'}
                </span>{' '}
                {p.name}
              </button>
            )
          })}
      </div>
      <div className="muted note">✓ installed · ● can be fitted now · ○ waiting on another part</div>

      {selectedPart && (
        <>
          <h2>Selected part</h2>
          <div className="detail">
            <div className="detail-title">{selectedPart.name}</div>
            <div className="muted mono">{isPlaced ? 'Installed' : 'Loose'}</div>

            {requires.length > 0 && (
              <>
                <h3>Install after</h3>
                <ul>
                  {requires.map((id) => (
                    <li key={id}>
                      {placed[id] ? '✓' : '○'} {name(id)}
                    </li>
                  ))}
                </ul>
              </>
            )}
            {ports.length > 0 && (
              <>
                <h3>Attachment points</h3>
                <ul>
                  {ports.map((p) => {
                    const mate = spec.mates.find((m) => m.id === p.mateId)
                    const connected = placed[p.part] === true && placed[p.peer] === true
                    return (
                      <li key={p.mateId}>
                        {PORT_LABEL[p.type]} ↔ {name(p.peer)}{' '}
                        <span className="muted">
                          · {mate?.kind.replace('-', ' ')}
                          {connected ? ' · connected' : ''}
                        </span>
                      </li>
                    )
                  })}
                </ul>
              </>
            )}
          </div>
          <div className="actions">
            {isPlaced ? (
              <button onClick={() => releasePart(objectId, selectedPart.id)}>Remove</button>
            ) : (
              <button onClick={() => commitPart(objectId, selectedPart.id)}>Install</button>
            )}
          </div>
        </>
      )}

      <h2>Controls</h2>
      <div className="help mono">
        {ASSEMBLY_KEYS.map(([k, d]) => (
          <div key={k}>
            <span>{k}</span>
            <span className="muted">{d}</span>
          </div>
        ))}
      </div>
    </aside>
  )
}
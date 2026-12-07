import { useMemo } from 'react'
import {
  connectionsOf,
  getModel,
  indexModel,
  type Axis,
  type ExplodeMode,
  type ModelDef,
  type ModelIndex,
} from '@aether/engineering'
import { useSceneStore } from '@aether/three-engine'
import { useExplanation } from '../hooks/useExplanation'

function TreeNode({ index, id, depth, objectId, selected }: { index: ModelIndex; id: string; depth: number; objectId: string; selected: string | null }) {
  const selectPart = useSceneStore((s) => s.selectPart)
  const node = index.byId.get(id)
  if (!node) return null
  const kids = index.children.get(id) ?? []
  return (
    <>
      <button
        className={`node ${selected === id ? 'on' : ''}`}
        style={{ paddingLeft: 8 + depth * 14 }}
        onClick={() => selectPart(objectId, selected === id ? null : id)}
      >
        <span className="muted">{node.kind === 'assembly' ? '▾' : '•'}</span> {node.name}
      </button>
      {kids.map((k) => (
        <TreeNode key={k} index={index} id={k} depth={depth + 1} objectId={objectId} selected={selected} />
      ))}
    </>
  )
}

function Detail({ model, index, id }: { model: ModelDef; index: ModelIndex; id: string }) {
  const explanation = useExplanation(model, id)
  const c = index.byId.get(id)
  if (!c) return null

  const name = (cid: string) => index.byId.get(cid)?.name ?? cid
  const parent = c.parentId ? index.byId.get(c.parentId) : undefined
  const siblings = c.parentId
    ? (index.children.get(c.parentId) ?? []).filter((s) => s !== id).map((s) => name(s))
    : []
  const connections = connectionsOf(model, id)
  const specs = c.specs ? Object.entries(c.specs) : []

  return (
    <div className="detail">
      <div className="detail-title">{c.name}</div>
      <div className="muted mono">{c.kind === 'assembly' ? 'Assembly' : 'Part'}</div>

      {explanation && (
        <>
          <h3>Overview</h3>
          <p>{explanation.text}</p>
          <p className="muted">
            Generated from the component data{explanation.source === 'ai' ? ' by an AI model' : ''}.
          </p>
        </>
      )}
      <h3>Function</h3>
      <p>{c.function}</p>
      <h3>Description</h3>
      <p>{c.description}</p>
      {c.material && (
        <>
          <h3>Material</h3>
          <p>{c.material}</p>
        </>
      )}
      {parent && (
        <>
          <h3>Parent assembly</h3>
          <p>{parent.name}</p>
        </>
      )}
      {siblings.length > 0 && (
        <>
          <h3>Related components</h3>
          <p>{siblings.join(', ')}</p>
        </>
      )}
      {connections.length > 0 && (
        <>
          <h3>Connections</h3>
          <ul>
            {connections.map((l, i) => (
              <li key={`${l.self}-${l.other}-${i}`}>
                {c.kind === 'assembly' ? `${name(l.self)} ↔ ` : ''}
                {name(l.other)} <span className="muted">· {l.kind.replace('-', ' ')}</span>
                {l.note && <span className="muted"> ({l.note})</span>}
              </li>
            ))}
          </ul>
        </>
      )}
      {specs.length > 0 && (
        <>
          <h3>Specifications</h3>
          <ul>
            {specs.map(([k, v]) => (
              <li key={k}>
                {k}: {v}
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  )
}

export function InspectionPanel() {
  const objectId = useSceneStore((s) => s.selectedId)
  const modelId = useSceneStore((s) => (s.selectedId ? s.objects[s.selectedId]?.modelId : undefined))
  const view = useSceneStore((s) => (s.selectedId ? s.views[s.selectedId] : undefined))
  const inspecting = useSceneStore((s) => s.inspectingId !== null && s.inspectingId === s.selectedId)
  const partId = useSceneStore((s) => (s.selectedPart && s.selectedPart.objectId === s.selectedId ? s.selectedPart.partId : null))
  const setInspecting = useSceneStore((s) => s.setInspecting)
  const toggleExploded = useSceneStore((s) => s.toggleExploded)
  const setConfig = useSceneStore((s) => s.setExplodeConfig)

  const model = useMemo(() => (modelId ? getModel(modelId) : undefined), [modelId])
  const index = useMemo(() => (model ? indexModel(model) : undefined), [model])

  if (!objectId || !model || !index || !view) {
    return (
      <aside className="panel">
        <h2>Engineering inspection</h2>
        <div className="muted">Select a model to inspect it. Double pinch, or press I.</div>
      </aside>
    )
  }

  return (
    <aside className="panel">
      <h2>Engineering inspection</h2>
      <div className="detail-title">{model.name}</div>
      <div className="muted note">{model.description}</div>
            {model.dataQuality === 'imported' && (
        <div className="banner">
          Imported from a file. Names and structure come from the file; function and material are not specified, and nothing here has been verified.
        </div>
      )}
      {model.dataQuality === 'sample' && (
        <div className="banner">Sample data: illustrative descriptions of a simplified model, not manufacturer specifications.</div>
      )}

      <div className="actions">
        <button className={inspecting ? 'active' : ''} onClick={() => setInspecting(inspecting ? null : objectId)}>
          {inspecting ? 'Exit inspect' : 'Inspect'}
        </button>
        <button onClick={() => toggleExploded(objectId)}>{view.exploded ? 'Assemble' : 'Explode'}</button>
      </div>

      <label className="field">
        <span>Separation {view.config.spread.toFixed(2)}×</span>
        <input
          type="range"
          min={0.25}
          max={2.5}
          step={0.05}
          value={view.config.spread}
          onChange={(e) => setConfig(objectId, { spread: Number(e.target.value) })}
        />
      </label>
      <label className="field">
        <span>Direction</span>
        <select value={view.config.mode} onChange={(e) => setConfig(objectId, { mode: e.target.value as ExplodeMode })}>
          <option value="authored">Authored (per part)</option>
          <option value="radial">Radial (from center)</option>
          <option value="axial">Axial (split along axis)</option>
        </select>
      </label>
      <label className="field">
        <span>Axis (axial mode)</span>
        <select
          value={view.config.axis}
          disabled={view.config.mode !== 'axial'}
          onChange={(e) => setConfig(objectId, { axis: e.target.value as Axis })}
        >
          <option value="x">X</option>
          <option value="y">Y</option>
          <option value="z">Z</option>
        </select>
      </label>

      <h2>Hierarchy</h2>
      <div className="tree">
        <TreeNode index={index} id={index.rootId} depth={0} objectId={objectId} selected={partId} />
      </div>

      <h2>Component</h2>
      {partId ? <Detail model={model} index={index} id={partId} /> : <div className="muted note">Select a component in the tree{inspecting ? ' or tap one in the scene' : ''}.</div>}
    </aside>
  )
}
import { useRef } from 'react'
import type { ModelDef } from '@aether/engineering'
import { KEYBOARD_HELP, MAX_SCENE_OBJECTS, useSceneStore } from '@aether/three-engine'
import { useModelImport } from '../hooks/useModelImport'
import { useModelList } from '../hooks/useModelList'
import { ConfirmButton } from './controls'

function ObjectRow({ id }: { id: string }) {
  const name = useSceneStore((s) => s.objects[id]?.name)
  const selected = useSceneStore((s) => s.selectedId === id)
  const select = useSceneStore((s) => s.select)
  if (!name) return null
  return (
    <button className={`obj ${selected ? 'on' : ''}`} onClick={() => select(selected ? null : id)}>
      {name} <span className="muted">#{id.split('#')[1]}</span>
    </button>
  )
}

interface LibraryRowProps {
  model: ModelDef
  full: boolean
  busy: boolean
  onAdd: () => void
  onRemove: () => void
}

function LibraryRow({ model, full, busy, onAdd, onRemove }: LibraryRowProps) {
  const add = (
    <button
      className="lib"
      title={full ? `The scene is full (${MAX_SCENE_OBJECTS} objects).` : model.description}
      disabled={full}
      onClick={onAdd}
    >
      <span>+ {model.name}</span>
      <span className="muted">{model.category}</span>
    </button>
  )
  if (model.source !== 'gltf') return add
  return (
    <div className="librow">
      {add}
      <ConfirmButton label="Remove" confirmLabel="Remove?" disabled={busy} onConfirm={onRemove} />
    </div>
  )
}

export function ObjectPanel() {
  const models = useModelList()
  const importer = useModelImport()
  const fileInput = useRef<HTMLInputElement>(null)

  const order = useSceneStore((s) => s.order)
  const full = order.length >= MAX_SCENE_OBJECTS
  const selectedId = useSceneStore((s) => s.selectedId)
  const resetObject = useSceneStore((s) => s.resetObject)
  const resetAll = useSceneStore((s) => s.resetAll)
  const addModel = useSceneStore((s) => s.addModel)
  const removeObject = useSceneStore((s) => s.removeObject)
  const select = useSceneStore((s) => s.select)

  return (
    <aside className="panel">
      <h2>Asset library</h2>
      <div className="liblist">
        {models.map((m) => (
          <LibraryRow
            key={m.id}
            model={m}
            full={full}
            busy={importer.busy}
            onAdd={() => {
              const id = addModel(m.id)
              if (id) select(id)
            }}
            onRemove={() => importer.remove(m.id)}
          />
        ))}
      </div>

      <h2>Import</h2>
      <input
        ref={fileInput}
        type="file"
        accept=".glb,model/gltf-binary"
        hidden
        aria-label="Choose a GLB file"
        onChange={(e) => {
          const file = e.target.files?.[0]
          e.target.value = '' // so choosing the same file again still triggers a change
          if (file) void importer.importFile(file)
        }}
      />
      <div className="actions">
        <button disabled={importer.busy || full} onClick={() => fileInput.current?.click()}>
          {importer.busy ? 'Importing…' : 'Import GLB…'}
        </button>
      </div>
      <div className="muted note">
        Single .glb files up to 40 MB and 120 parts. Imported models last for this session only and cannot be saved to the cloud yet.
      </div>
      {importer.notice && (
        <div key={importer.notice.seq} className={`feedback ${importer.notice.tone}`}>
          {importer.notice.lines.map((line, i) => (
            <div key={i}>{line}</div>
          ))}
        </div>
      )}

      <h2>Scene</h2>
      <div className="objlist">
        {order.map((id) => (
          <ObjectRow key={id} id={id} />
        ))}
      </div>
      {order.length === 0 && <div className="muted note">Scene is empty. Add a model above.</div>}

      <div className="actions">
        <button disabled={!selectedId} onClick={() => selectedId && resetObject(selectedId)}>
          Reset selected
        </button>
        <button disabled={!selectedId} onClick={() => selectedId && removeObject(selectedId)}>
          Remove
        </button>
      </div>
      <div className="actions">
        <button onClick={resetAll}>Reset all</button>
      </div>

      <h2>Keyboard / mouse</h2>
      <div className="help mono">
        {KEYBOARD_HELP.map(([k, d]) => (
          <div key={k}>
            <span>{k}</span>
            <span className="muted">{d}</span>
          </div>
        ))}
        <div>
          <span>Drag object</span>
          <span className="muted">Move</span>
        </div>
        <div>
          <span>Drag space / wheel</span>
          <span className="muted">Orbit / zoom</span>
        </div>
      </div>
    </aside>
  )
}
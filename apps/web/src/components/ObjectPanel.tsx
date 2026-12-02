import { MODELS } from '@aether/engineering'
import { KEYBOARD_HELP, MAX_SCENE_OBJECTS, useSceneStore } from '@aether/three-engine'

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

export function ObjectPanel() {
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
        {MODELS.map((m) => (
          <button
            key={m.id}
            className="lib"
            title={full ? `The scene is full (${MAX_SCENE_OBJECTS} objects).` : m.description}
            disabled={full}
            onClick={() => {
              const id = addModel(m.id)
              if (id) select(id)
            }}
          >
            <span>+ {m.name}</span>
            <span className="muted">{m.category}</span>
          </button>
        ))}
      </div>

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
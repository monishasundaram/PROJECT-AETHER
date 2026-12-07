import { useState } from 'react'
import { MAX_SCENE_OBJECTS, countUnsavable, useSceneStore } from '@aether/three-engine'
import { useCloud } from '../hooks/useCloud'
import { useSceneDirty } from '../hooks/useSceneDirty'
import { API_URL } from '../lib/cloud'
import { storagePersistent } from '../lib/stores'
import { useWorkspaceSession } from '../lib/workspaceSession'
import { ConfirmButton } from './controls'

const STATUS_TEXT = { loading: 'checking…', online: 'connected', offline: 'offline' } as const
const STATUS_DOT = { loading: 'warn', online: 'ok', offline: 'bad' } as const

export function SavedPanel() {
  const cloud = useCloud()
  const current = useWorkspaceSession((s) => s.current)
  const dirty = useSceneDirty()
  const objectCount = useSceneStore((s) => s.order.length)
  const unsavable = useSceneStore((s) => countUnsavable({ order: s.order, objects: s.objects, views: s.views }))
  const [name, setName] = useState('')

  const trimmed = name.trim()
  const disabled = cloud.busy

  async function onSaveNew() {
    if (await cloud.saveNew(trimmed)) setName('')
  }

  return (
    <aside className="panel">
      <h2>Cloud workspaces</h2>
      <div className="row">
        <span className="label">Server</span>
        <span className="value">
          <i className={`dot ${STATUS_DOT[cloud.status]}`} />
          {STATUS_TEXT[cloud.status]}
        </span>
      </div>
      <div className="muted note mono">{API_URL}</div>
      {!storagePersistent && (
        <div className="banner">Browser storage is unavailable, so this device's cloud identity is lost when you close the tab.</div>
      )}

      <div className="detail-title">{current ? current.name : 'Unsaved scene'}</div>
      <div className="muted mono">
        {current ? `revision ${current.revision}` : 'not saved to the cloud'}
        {dirty ? ' · unsaved changes' : ''}
      </div>
      <div className="muted note">
        {objectCount}/{MAX_SCENE_OBJECTS} objects. Saves models, positions and explode state. Assembly progress is not saved.
      </div>
            {unsavable > 0 && (
        <div className="muted note">
          {unsavable} imported object{unsavable === 1 ? '' : 's'} will not be saved: imported models last for this session only.
        </div>
      )}

      <form
        className="saveform"
        onSubmit={(e) => {
          e.preventDefault()
          void onSaveNew()
        }}
      >
        <input
          type="text"
          value={name}
          maxLength={80}
          placeholder="Workspace name"
          aria-label="Workspace name"
          onChange={(e) => setName(e.target.value)}
        />
        <button type="submit" disabled={disabled || !trimmed || objectCount === 0}>
          Save as new
        </button>
      </form>
      {current && (
        <div className="actions">
          <button disabled={disabled || !dirty} onClick={() => void cloud.saveCurrent()}>
            Save changes to “{current.name}”
          </button>
        </div>
      )}

      {cloud.notice && (
        <div key={cloud.notice.seq} className={`feedback ${cloud.notice.tone}`}>
          {cloud.notice.text}
        </div>
      )}

      <h2>Saved ({cloud.workspaces.length})</h2>
      {cloud.workspaces.length > 0 && (
        <div className="wlist">
          {cloud.workspaces.map((w) => (
            <div key={w.id} className={`wrow ${current?.id === w.id ? 'on' : ''}`}>
              <div>
                <div>{w.name}</div>
                <div className="muted mono">
                  {w.objectCount} object{w.objectCount === 1 ? '' : 's'} · {new Date(w.updatedAt).toLocaleString()}
                </div>
              </div>
              <div className="wbtns">
                <ConfirmButton
                  label="Load"
                  confirmLabel="Replace?"
                  needsConfirm={dirty}
                  disabled={disabled}
                  onConfirm={() => void cloud.load(w.id)}
                />
                <ConfirmButton label="Delete" disabled={disabled} onConfirm={() => void cloud.remove(w.id)} />
              </div>
            </div>
          ))}
        </div>
      )}
      {cloud.workspaces.length === 0 && cloud.status === 'online' && <div className="muted note">Nothing saved yet.</div>}
      <div className="actions">
        <button disabled={disabled} onClick={() => void cloud.refresh()}>
          Refresh
        </button>
      </div>

      <h2>Settings sync</h2>
      <div className="muted note">Upload replaces the cloud copy. Download replaces your settings here. The camera choice is never synced.</div>
      <div className="actions">
        <button disabled={disabled} onClick={() => void cloud.uploadSettings()}>
          Upload settings
        </button>
        <ConfirmButton label="Download settings" confirmLabel="Replace?" disabled={disabled} onConfirm={() => void cloud.downloadSettings()} />
      </div>

      <h2>Your data</h2>
      <div className="muted note">Removes every workspace and the synced settings stored on the server for this device.</div>
      <div className="actions">
        <ConfirmButton label="Erase cloud data" confirmLabel="Erase everything?" disabled={disabled} onConfirm={() => void cloud.erase()} />
      </div>
    </aside>
  )
}
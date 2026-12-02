import { sanitizeSettings, stabilize, type Settings } from './settings'

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

/** The camera device id belongs to one machine, so it never goes to the cloud. */
export function settingsForUpload(settings: Settings): Settings {
  return { ...settings, camera: { ...settings.camera, deviceId: null } }
}

/** Cloud settings applied over local ones. Sanitized, and this machine keeps its own camera choice. */
export function settingsFromCloud(local: Settings, remote: unknown): Settings | null {
  if (!isRecord(remote)) return null
  const incoming = sanitizeSettings(remote)
  return stabilize(local, { ...incoming, camera: { ...incoming.camera, deviceId: local.camera.deviceId } })
}
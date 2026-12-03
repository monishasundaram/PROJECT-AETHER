import { contextBridge, ipcRenderer } from 'electron'
import type { CameraAccess, DesktopBridge, DesktopConfig } from '@aether/shared'
import { CHANNELS } from '../shared/channels'

// One synchronous call at startup, so the web app can read its settings immediately.
const config = ipcRenderer.sendSync(CHANNELS.config) as DesktopConfig | null

if (config) {
  const bridge: DesktopBridge = Object.freeze({
    isDesktop: true as const,
    ...config,
    getCameraAccess: (): Promise<CameraAccess> => ipcRenderer.invoke(CHANNELS.cameraAccess),
    openCameraSettings: (): Promise<boolean> => ipcRenderer.invoke(CHANNELS.openCameraSettings),
  })
  // The only thing the page can reach. No ipcRenderer, no require, no Node.
  contextBridge.exposeInMainWorld('aetherDesktop', bridge)
}
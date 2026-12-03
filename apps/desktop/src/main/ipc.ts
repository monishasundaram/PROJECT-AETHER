import { ipcMain, shell, systemPreferences } from 'electron'
import type { CameraAccess, DesktopConfig } from '@aether/shared'
import { CHANNELS } from '../shared/channels'
import { log } from './log'

const CAMERA_SETTINGS_URLS: Record<string, string> = {
  win32: 'ms-settings:privacy-webcam',
  darwin: 'x-apple.systempreferences:com.apple.preference.security?Privacy_Camera',
}

function cameraAccess(): CameraAccess {
  try {
    return systemPreferences.getMediaAccessStatus('camera')
  } catch {
    return 'unknown'
  }
}

/** Every handler checks who is asking. The pages we load are the only ones that get an answer. */
export function installIpc(config: DesktopConfig, isTrusted: (url: string | undefined) => boolean): void {
  ipcMain.on(CHANNELS.config, (event) => {
    event.returnValue = isTrusted(event.senderFrame?.url) ? config : null
  })

  ipcMain.handle(CHANNELS.cameraAccess, (event) => {
    if (!isTrusted(event.senderFrame?.url)) throw new Error('Untrusted sender')
    return cameraAccess()
  })

  ipcMain.handle(CHANNELS.openCameraSettings, async (event) => {
    if (!isTrusted(event.senderFrame?.url)) throw new Error('Untrusted sender')
    const url = CAMERA_SETTINGS_URLS[process.platform]
    if (!url) return false
    try {
      await shell.openExternal(url) // a fixed address: the page cannot choose what gets opened
      return true
    } catch (err) {
      log('warn', `Could not open the camera settings: ${String(err)}`)
      return false
    }
  })
}
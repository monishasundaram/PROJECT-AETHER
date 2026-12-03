import { app, BrowserWindow, dialog } from 'electron'
import { log } from './log'

export interface WindowOptions {
  preloadPath: string
  startUrl: string
  devToolsEnabled: boolean
}

export function createMainWindow(options: WindowOptions): BrowserWindow {
  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 640,
    show: false, // shown once the first frame is ready, so there is no white flash
    backgroundColor: '#0a0b0d',
    title: 'AETHER',
    autoHideMenuBar: true,
    webPreferences: {
      preload: options.preloadPath,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      webviewTag: false,
      devTools: options.devToolsEnabled,
      spellcheck: false,
    },
  })

  win.once('ready-to-show', () => win.show())

  win.webContents.on('render-process-gone', async (_event, details) => {
    log('error', `The window process stopped: ${details.reason} (exit code ${details.exitCode})`)
    if (details.reason === 'clean-exit') return
    const { response } = await dialog.showMessageBox(win, {
      type: 'error',
      title: 'AETHER',
      message: 'The AETHER window stopped unexpectedly.',
      detail: `Reason: ${details.reason}`,
      buttons: ['Reload', 'Quit'],
      defaultId: 0,
      cancelId: 1,
    })
    if (response === 0 && !win.isDestroyed()) win.reload()
    else app.quit()
  })

  win.webContents.on('did-fail-load', (_event, code, description, url, isMainFrame) => {
    if (!isMainFrame || code === -3) return // -3: the navigation was replaced, not a failure
    log('error', `Failed to load ${url}: ${description} (${code})`)
    dialog.showErrorBox('AETHER could not start', `The app files could not be loaded (${description}).\n\n${url}`)
  })

  win.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return
    if (input.key === 'F11') {
      win.setFullScreen(!win.isFullScreen())
      event.preventDefault()
    } else if (
      options.devToolsEnabled &&
      (input.key === 'F12' || (input.control && input.shift && input.key.toLowerCase() === 'i'))
    ) {
      win.webContents.toggleDevTools()
      event.preventDefault()
    }
  })

  void win.loadURL(options.startUrl)
  return win
}
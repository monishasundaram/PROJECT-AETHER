import { app, BrowserWindow, Menu, session } from 'electron'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import type { DesktopConfig } from '@aether/shared'
import { parseConfigFile, resolveApi } from '../lib/config'
import { APP_ORIGIN, buildCsp, isAllowedNavigation, originOf } from '../lib/security'
import { installIpc } from './ipc'
import { log, logPath } from './log'
import { installPermissionHandlers } from './permissions'
import { installAppProtocol, registerAppScheme } from './protocol'
import { createMainWindow } from './window'
import { runSmokeTest } from './smoke'
import { secureWebPreferences } from '../lib/webPreferences'

const APP_ID = 'com.aether.desktop'

// The dev server override only works when running from source, never in an installed app.
const devUrl = !app.isPackaged ? process.env.AETHER_DEV_URL : undefined

registerAppScheme()

if (!app.requestSingleInstanceLock()) {
  app.quit() // the camera can only be used by one window, so a second launch just focuses the first
} else {
  void start()
}
// Automated self-check, used by `pnpm desktop:smoke` and CI. Does nothing unless the runner sets these variables.
const smoke =
  process.env.AETHER_SMOKE_TEST === '1'
    ? { out: process.env.AETHER_SMOKE_OUT, userData: process.env.AETHER_SMOKE_USER_DATA }
    : null
if (smoke?.userData) app.setPath('userData', smoke.userData) // a private profile, so a running AETHER cannot block the test

function loadApiConfig() {
  let fileApi: string | undefined
  const warnings: string[] = []
  try {
    const text = readFileSync(path.join(app.getPath('userData'), 'config.json'), 'utf8')
    const parsed = parseConfigFile(text)
    fileApi = parsed.apiUrl
    warnings.push(...parsed.warnings)
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'ENOENT') warnings.push(`Could not read config.json: ${String(err)}`)
  }
  const resolved = resolveApi(process.env.AETHER_API_URL, fileApi)
  return { ...resolved, warnings: [...warnings, ...resolved.warnings] }
}

function installNavigationGuards(allowedOrigins: readonly string[]) {
  app.on('web-contents-created', (_event, contents) => {
    contents.on('will-navigate', (event, url) => {
      if (!isAllowedNavigation(url, allowedOrigins)) {
        event.preventDefault()
        log('warn', `Blocked navigation to ${url}`)
      }
    })
    contents.setWindowOpenHandler(({ url }) => {
      log('warn', `Blocked a new window: ${url}`)
      return { action: 'deny' }
    })
    contents.on('will-attach-webview', (event) => event.preventDefault())
  })
}

async function start() {
  process.on('uncaughtException', (err) => log('error', `Uncaught exception: ${err.stack ?? err.message}`))
  process.on('unhandledRejection', (reason) => log('error', `Unhandled rejection: ${String(reason)}`))

  if (process.platform === 'win32') app.setAppUserModelId(APP_ID)

  app.on('second-instance', () => {
    const win = BrowserWindow.getAllWindows()[0]
    if (!win) return
    if (win.isMinimized()) win.restore()
    win.focus()
  })
  app.on('window-all-closed', () => app.quit())

  await app.whenReady()
  Menu.setApplicationMenu(null)

  const api = loadApiConfig()
  for (const warning of api.warnings) log('warn', warning)

  const startUrl = devUrl ?? `${APP_ORIGIN}/index.html`
  const origin = originOf(startUrl)
  if (!origin) {
    log('error', `Invalid start address: ${startUrl}`)
    app.quit()
    return
  }
  const allowedOrigins = [origin]

  if (!devUrl) installAppProtocol(path.join(app.getAppPath(), 'renderer'), buildCsp(api.apiOrigin))
  installPermissionHandlers(session.defaultSession, allowedOrigins)
  installNavigationGuards(allowedOrigins)

  const config: DesktopConfig = {
    appVersion: app.getVersion(),
    apiUrl: api.apiUrl,
    platform: process.platform,
    versions: { electron: process.versions.electron, chrome: process.versions.chrome, node: process.versions.node },
  }
  installIpc(config, (url) => isAllowedNavigation(url, allowedOrigins))

      const webPreferences = secureWebPreferences(
    path.join(__dirname, 'preload.js'),
    !app.isPackaged || process.env.AETHER_DEVTOOLS === '1',
  )
  const win = createMainWindow({
    webPreferences,
    startUrl,
    devToolsEnabled: webPreferences.devTools === true,
  })
  if (smoke) void runSmokeTest(win, smoke.out, webPreferences)
  log(
    'info',
    `AETHER ${config.appVersion} started (Electron ${config.versions.electron}, ${devUrl ? 'dev server' : 'packaged files'}, ` +
      `server ${api.apiUrl} from ${api.source}). Log: ${logPath() ?? 'unavailable'}`,
  )
}
import type { BrowserWindowConstructorOptions } from 'electron'

type WebPreferences = NonNullable<BrowserWindowConstructorOptions['webPreferences']>

/** The window's security settings, in one place so a test can pin them. */
export function secureWebPreferences(preloadPath: string, devToolsEnabled: boolean): WebPreferences {
  return {
    preload: preloadPath,
    contextIsolation: true,
    nodeIntegration: false,
    sandbox: true,
    webSecurity: true,
    allowRunningInsecureContent: false,
    webviewTag: false,
    devTools: devToolsEnabled,
    spellcheck: false,
  }
}
import { describe, expect, it } from 'vitest'
import { secureWebPreferences } from './webPreferences'

describe('secureWebPreferences', () => {
  const prefs = secureWebPreferences('/app/preload.js', false)

  it('locks the window down', () => {
    expect(prefs).toMatchObject({
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      webviewTag: false,
    })
  })

  it('uses the given preload script and DevTools setting', () => {
    expect(prefs.preload).toBe('/app/preload.js')
    expect(prefs.devTools).toBe(false)
    expect(secureWebPreferences('/p.js', true).devTools).toBe(true)
  })

  it('has exactly these options, so adding a new one (say Node in workers) shows up in review', () => {
    expect(Object.keys(prefs).sort()).toEqual([
      'allowRunningInsecureContent',
      'contextIsolation',
      'devTools',
      'nodeIntegration',
      'preload',
      'sandbox',
      'spellcheck',
      'webSecurity',
      'webviewTag',
    ])
  })
})
import { app, type BrowserWindow } from 'electron'
import { writeFileSync } from 'node:fs'
import { originOf } from '../lib/security'
import { MOUNTED_SCRIPT, RENDERER_SCRIPT, evaluateSmoke, type SmokeReport } from '../lib/smoke'
import { log } from './log'

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

async function waitFor(win: BrowserWindow, script: string, timeoutMs: number): Promise<boolean> {
  const end = Date.now() + timeoutMs
  while (Date.now() < end) {
    try {
      if (await win.webContents.executeJavaScript(script)) return true
    } catch {
      // the page is still loading
    }
    await sleep(250)
  }
  return false
}

const failure = (detail: string): SmokeReport => ({
  ok: false,
  checks: [{ name: 'The smoke test completed', ok: false, severity: 'hard', detail }],
  meta: {},
})

/** Runs the automated self-check, writes a JSON report, and exits with 0 (pass) or 1 (fail). */
export async function runSmokeTest(win: BrowserWindow, outPath: string | undefined, webPreferences: object): Promise<void> {  let finished = false
  const finish = (report: SmokeReport) => {
    if (finished) return
    finished = true
    try {
      if (outPath) writeFileSync(outPath, JSON.stringify(report, null, 2))
    } catch (err) {
      log('error', `Could not write the smoke report: ${String(err)}`)
    }
    app.exit(report.ok ? 0 : 1)
  }

  const watchdog = setTimeout(() => finish(failure('timed out after 60 seconds')), 60_000)

  try {
    if (win.webContents.isLoading()) {
      await new Promise<void>((resolve) => win.webContents.once('did-finish-load', () => resolve()))
    }
    const mounted = await waitFor(win, MOUNTED_SCRIPT, 20_000)
    const raw = (await win.webContents.executeJavaScript(RENDERER_SCRIPT, true)) as Record<string, unknown>

    const before = win.webContents.getURL()
    await win.webContents.executeJavaScript("location.href = 'https://example.com/'; true").catch(() => undefined)
    await sleep(1000)
    const after = win.webContents.getURL()

    const prefs = { ...webPreferences } as Record<string, unknown>    
    clearTimeout(watchdog)
    finish(
      evaluateSmoke({
        raw: { ...raw, mounted },
        prefs,
        navigation: { before, after },
        meta: {
          electron: process.versions.electron,
          chrome: process.versions.chrome,
          packaged: app.isPackaged,
          origin: originOf(before),
          devTools: prefs.devTools === true,
        },
      }),
    )
  } catch (err) {
    clearTimeout(watchdog)
    finish(failure(err instanceof Error ? err.message : String(err)))
  }
}
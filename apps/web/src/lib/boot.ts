import { createLogger } from '@aether/shared'
import { settingsStore } from './stores'

let installed = false

/** Logs uncaught errors and makes sure pending settings are saved when the page is hidden or closed. */
export function installGlobalHandlers() {
  if (installed) return
  installed = true
  const log = createLogger('app')

  window.addEventListener('error', (e) => log.error('Uncaught error:', e.message))
  window.addEventListener('unhandledrejection', (e) => log.error('Unhandled promise rejection:', e.reason))

  const flush = () => settingsStore.getState().flush()
  window.addEventListener('pagehide', flush)
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flush()
  })
  log.info('AETHER started')
}
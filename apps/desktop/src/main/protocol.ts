import { protocol } from 'electron'
import { readFile } from 'node:fs/promises'
import { mimeFor, resolveAppFile } from '../lib/appFiles'
import { APP_HOST, APP_SCHEME } from '../lib/security'
import { log } from './log'

/** Must be called before the app is ready. */
export function registerAppScheme(): void {
  protocol.registerSchemesAsPrivileged([
    { scheme: APP_SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } },
  ])
}

/** Serves the packaged web app from app://aether/ with correct MIME types and a content security policy. */
export function installAppProtocol(rootDir: string, csp: string): void {
  protocol.handle(APP_SCHEME, async (request) => {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return new Response('Method not allowed', { status: 405 })
    }
    const file = resolveAppFile(rootDir, request.url, APP_HOST)
    if (!file) return new Response('Not found', { status: 404 })

    try {
      const data = await readFile(file)
      const type = mimeFor(file)
      const headers = new Headers({ 'Content-Type': type, 'X-Content-Type-Options': 'nosniff' })
      if (type.startsWith('text/html')) headers.set('Content-Security-Policy', csp)
      // A Buffer is a valid body at runtime; the cast only quiets a TypeScript lib mismatch.
      return new Response(request.method === 'HEAD' ? null : (data as unknown as BodyInit), { headers })
    } catch {
      log('warn', `app protocol: could not read ${request.url}`)
      return new Response('Not found', { status: 404 })
    }
  })
}
import type { Session } from 'electron'
import { allowPermissionCheck, allowPermissionRequest } from '../lib/security'
import { log } from './log'

export function installPermissionHandlers(session: Session, allowedOrigins: readonly string[]): void {
  session.setPermissionRequestHandler((_webContents, permission, callback, details) => {
    const mediaTypes = 'mediaTypes' in details ? details.mediaTypes : undefined
    const allowed = allowPermissionRequest({ permission, url: details.requestingUrl, mediaTypes }, allowedOrigins)
    if (!allowed) log('warn', `Denied permission "${permission}" requested by ${details.requestingUrl}`)
    callback(allowed)
  })

  session.setPermissionCheckHandler((_webContents, permission, requestingOrigin, details) => {
    const mediaType = 'mediaType' in details ? details.mediaType : undefined
    return allowPermissionCheck({ permission, url: requestingOrigin, mediaType }, allowedOrigins)
  })
}
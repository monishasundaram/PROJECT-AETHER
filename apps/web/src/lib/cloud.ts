import { createApiClient, getOrCreateDeviceKey } from '@aether/core'
import { desktop } from './desktop'
import { appStorage } from './stores'

export const API_URL: string =
  desktop?.apiUrl ?? (import.meta.env.VITE_API_URL as string | undefined) ?? 'http://localhost:8000'

// Read once: if browser storage is unavailable this key lives only for this session.
const deviceKey = getOrCreateDeviceKey(appStorage)

export const api = createApiClient({ baseUrl: API_URL, deviceKey: () => deviceKey })
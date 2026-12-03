import type { DesktopBridge } from '@aether/shared'

/** Present only inside the AETHER desktop app. In a normal browser this is null. */
export const desktop: DesktopBridge | null = typeof window === 'undefined' ? null : (window.aetherDesktop ?? null)
export type CameraAccess = 'granted' | 'denied' | 'not-determined' | 'restricted' | 'unknown'

export interface DesktopConfig {
  appVersion: string
  /** Server address chosen by the desktop shell (environment variable, config file, or the default). */
  apiUrl: string
  platform: string
  versions: { electron: string; chrome: string; node: string }
}

/** The only thing the desktop shell exposes to the web app. Absent when running in a plain browser. */
export interface DesktopBridge extends DesktopConfig {
  readonly isDesktop: true
  /** What the operating system's own privacy settings say about camera access for this app. */
  getCameraAccess(): Promise<CameraAccess>
  /** Opens the OS camera privacy page. Resolves false where that isn't possible. */
  openCameraSettings(): Promise<boolean>
}

declare global {
  interface Window {
    aetherDesktop?: DesktopBridge
  }
}
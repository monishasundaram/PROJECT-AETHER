/** IPC channel names. Kept in one place so the preload and the main process can never disagree. */
export const CHANNELS = {
  config: 'aether:config',
  cameraAccess: 'aether:camera-access',
  openCameraSettings: 'aether:open-camera-settings',
} as const
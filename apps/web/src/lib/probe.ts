import type { CameraPermission, EnvProbe } from '@aether/core'

export function createBrowserProbe(storagePersistent: boolean): EnvProbe {
  return {
    isSecureContext: () => window.isSecureContext,
    hasWebAssembly: () => typeof WebAssembly === 'object',
    hasMediaDevices: () => !!navigator.mediaDevices?.getUserMedia,

    webgl2: () => {
      const canvas = document.createElement('canvas')
      const gl = canvas.getContext('webgl2')
      if (!gl) return { ok: false, renderer: null }
      const info = gl.getExtension('WEBGL_debug_renderer_info')
      const renderer = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER))
      gl.getExtension('WEBGL_lose_context')?.loseContext()
      return { ok: true, renderer }
    },

    storagePersistent: () => storagePersistent,

    cameraPermission: async (): Promise<CameraPermission> => {
      try {
        const status = await navigator.permissions.query({ name: 'camera' as PermissionName })
        return status.state
      } catch {
        return 'unsupported' // e.g. Firefox does not expose camera permission
      }
    },

    cameraCount: async () => {
      const devices = await navigator.mediaDevices.enumerateDevices()
      return devices.filter((d) => d.kind === 'videoinput').length
    },
  }
}
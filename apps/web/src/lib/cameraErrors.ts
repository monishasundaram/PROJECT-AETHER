/** Plain-language explanation of why a camera permission request failed. */
export function describeCameraRequestError(err: unknown): string {
  const name = typeof err === 'object' && err !== null && 'name' in err ? String((err as { name: unknown }).name) : ''
  switch (name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return "Camera access was blocked. Allow it in your browser's site settings, then press Check again."
    case 'NotFoundError':
    case 'OverconstrainedError':
      return 'No camera was found. Connect one and press Check again.'
    case 'NotReadableError':
    case 'AbortError':
      return 'The camera is in use by another app. Close it (Teams, Zoom, Camera) and press Check again.'
    default:
      return err instanceof Error && err.message ? err.message : 'The camera could not be started.'
  }
}
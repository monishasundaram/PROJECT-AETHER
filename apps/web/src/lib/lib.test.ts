import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS } from '@aether/core'
import { describeCameraRequestError } from './cameraErrors'
import { gestureConfigFrom } from './gestureConfig'

describe('gestureConfigFrom', () => {
  it('maps the saved gesture settings onto engine config fields', () => {
    expect(gestureConfigFrom({ ...DEFAULT_SETTINGS.gesture, sensitivity: 1.3, dominantHand: 'Left', grabHoldMs: 400 })).toEqual({
      sensitivity: 1.3,
      dominantHand: 'Left',
      pinchEnter: 0.28,
      pinchExit: 0.4,
      grabHoldMs: 400,
    })
  })
})

describe('describeCameraRequestError', () => {
  it('explains the common failures', () => {
    expect(describeCameraRequestError({ name: 'NotAllowedError' })).toMatch(/blocked/)
    expect(describeCameraRequestError({ name: 'NotFoundError' })).toMatch(/No camera/)
    expect(describeCameraRequestError({ name: 'NotReadableError' })).toMatch(/in use/)
  })

  it('falls back to the error message, then to a generic one', () => {
    expect(describeCameraRequestError(new Error('boom'))).toBe('boom')
    expect(describeCameraRequestError(undefined)).toMatch(/could not be started/)
  })
})
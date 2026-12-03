import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { mimeFor, resolveAppFile } from './appFiles'

const root = path.resolve('renderer-fixture')
const resolve = (url: string) => resolveAppFile(root, url, 'aether')
const staysInside = (file: string | null) => file === null || !path.relative(root, file).startsWith('..')

describe('resolveAppFile', () => {
  it('serves index.html for the root', () => {
    expect(resolve('app://aether/')).toBe(path.join(root, 'index.html'))
    expect(resolve('app://aether')).toBe(path.join(root, 'index.html'))
  })

  it('maps paths into the folder and ignores query and hash', () => {
    expect(resolve('app://aether/assets/index-abc.js?v=1#x')).toBe(path.join(root, 'assets', 'index-abc.js'))
    expect(resolve('app://aether/mediapipe/wasm/vision_wasm_internal.wasm')).toBe(
      path.join(root, 'mediapipe', 'wasm', 'vision_wasm_internal.wasm'),
    )
  })

  it('decodes percent-encoded names', () => {
    expect(resolve('app://aether/my%20file.txt')).toBe(path.join(root, 'my file.txt'))
  })

  it('serves only its own host', () => {
    expect(resolve('app://other/index.html')).toBeNull()
    expect(resolve('not a url')).toBeNull()
  })

  it('never escapes the folder, however the path is encoded', () => {
    for (const url of [
      'app://aether/../secret.txt',
      'app://aether/%2e%2e/secret.txt',
      'app://aether/..%2f..%2fsecret.txt',
      'app://aether/%5c..%5csecret.txt',
      'app://aether/assets/..%2f..%2f..%2fsecret.txt',
    ]) {
      expect(staysInside(resolve(url)), url).toBe(true)
    }
  })

  it('rejects traversal that only appears after decoding', () => {
    expect(resolve('app://aether/..%2f..%2fsecret.txt')).toBeNull()
  })

  it('rejects null bytes and malformed escapes', () => {
    expect(resolve('app://aether/a%00b')).toBeNull()
    expect(resolve('app://aether/%E0%A4%A')).toBeNull()
  })
})

describe('mimeFor', () => {
  it('knows the types the app needs', () => {
    expect(mimeFor('index.html')).toBe('text/html; charset=utf-8')
    expect(mimeFor('app.js')).toBe('text/javascript; charset=utf-8')
    expect(mimeFor('vision_wasm_internal.wasm')).toBe('application/wasm')
    expect(mimeFor('model.glb')).toBe('model/gltf-binary')
    expect(mimeFor('hand_landmarker.task')).toBe('application/octet-stream')
  })

  it('is case-insensitive and has a safe default', () => {
    expect(mimeFor('APP.JS')).toBe('text/javascript; charset=utf-8')
    expect(mimeFor('file.unknown')).toBe('application/octet-stream')
  })
})
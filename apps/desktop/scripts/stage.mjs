import { access, cp, rm } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const desktopDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const webDist = path.resolve(desktopDir, '..', 'web', 'dist')
const target = path.join(desktopDir, 'renderer')

const required = ['index.html', path.join('mediapipe', 'hand_landmarker.task'), path.join('mediapipe', 'wasm')]
for (const item of required) {
  try {
    await access(path.join(webDist, item))
  } catch {
    console.error(
      `[stage] Missing ${item} in ${webDist}.\n  Run "pnpm --filter @aether/web build" first. ` +
        'It prepares the MediaPipe files (the model download needs internet once).',
    )
    process.exit(1)
  }
}

await rm(target, { recursive: true, force: true })
await cp(webDist, target, { recursive: true })
console.log(`[stage] Copied the web build to ${target}`)
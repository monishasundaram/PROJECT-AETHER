// Prepares MediaPipe files so hand tracking works offline:
//   - copies the wasm runtime out of node_modules (so JS and wasm versions always match)
//   - downloads the hand landmark model once
// Output goes to apps/web/public/mediapipe (git-ignored). Never fatal: the app falls back to the CDN.
import { existsSync } from 'node:fs'
import { cp, mkdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task'
const MIN_MODEL_BYTES = 1_000_000

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const outDir = path.join(root, 'apps', 'web', 'public', 'mediapipe')
const pkgDir = path.join(root, 'packages', 'vision', 'node_modules', '@mediapipe', 'tasks-vision')
const modelPath = path.join(outDir, 'hand_landmarker.task')
const force = process.argv.includes('--force')

const say = (message) => console.log(`[vision-assets] ${message}`)

async function modelIsPresent() {
  try {
    return (await stat(modelPath)).size >= MIN_MODEL_BYTES
  } catch {
    return false
  }
}

async function copyWasm() {
  if (!existsSync(pkgDir)) {
    throw new Error(`@mediapipe/tasks-vision is not installed (${pkgDir}). Run "pnpm install" first.`)
  }
  const pkg = JSON.parse(await readFile(path.join(pkgDir, 'package.json'), 'utf8'))
  const destination = path.join(outDir, 'wasm')
  await rm(destination, { recursive: true, force: true }) // always refreshed, so the version always matches
  await mkdir(outDir, { recursive: true })
  await cp(path.join(pkgDir, 'wasm'), destination, { recursive: true })
  say(`Copied the wasm runtime from @mediapipe/tasks-vision ${pkg.version}`)
}

async function downloadModel() {
  say('Downloading the hand landmark model (about 8 MB)...')
  const res = await fetch(MODEL_URL, { signal: AbortSignal.timeout(120_000) })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  const data = Buffer.from(await res.arrayBuffer())
  if (data.length < MIN_MODEL_BYTES) throw new Error(`the file is too small (${data.length} bytes)`)
  const temp = `${modelPath}.part`
  await writeFile(temp, data)
  await rename(temp, modelPath)
  say(`Saved hand_landmarker.task (${(data.length / 1048576).toFixed(1)} MB)`)
}

try {
  await copyWasm()
} catch (err) {
  say(`WARNING: ${err.message} The app will use the CDN instead.`)
}

if (force || !(await modelIsPresent())) {
  try {
    await mkdir(outDir, { recursive: true })
    await downloadModel()
  } catch (err) {
    say(`WARNING: could not download the model (${err.message}). The app will use the CDN while you are online.`)
  }
} else {
  say('Model already present.')
}
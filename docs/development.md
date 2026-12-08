# Development guide

## Setup

```powershell
pnpm install
pnpm dev                      # web app on http://localhost:5173
```

`pnpm dev` first runs `scripts/fetch-vision-assets.mjs`. It copies the MediaPipe wasm runtime out of
`node_modules` into `apps/web/public/mediapipe/` (git-ignored) and downloads the hand model once. Without them,
tracking falls back to a CDN while you are online.

Backend setup and configuration are in the [API reference](api.md#configuration). The web app finds the server
at `VITE_API_URL` (see `apps/web/.env.example`), defaulting to `http://localhost:8000`.

## Camera permissions

The app needs camera access in three places.

**Browser.** The first Start camera shows the browser's prompt. If you blocked it, click the lock icon in the
address bar, set Camera to Allow, and press Check again on the intro screen. The camera only works on `https`
or `localhost`. Close other apps that use the camera (Teams, Zoom, the Camera app) if you get "camera is busy".

**Windows privacy.** Settings, Privacy and security, Camera must allow the camera and "Let desktop apps access
your camera". Browsers and the desktop app both depend on it.

**Desktop app.** The app grants the camera itself for its own pages, so there is no prompt. If Windows blocks
desktop apps, the intro screen shows a warning with a button that opens the right Windows settings page.

## Configuration reference

| Variable | Used by | Meaning |
|---|---|---|
| `VITE_API_URL` | Web build | Backend address |
| `AETHER_API_URL` | Desktop | Overrides the backend address. Must be `https://`, or `http://` on localhost |
| `%APPDATA%\AETHER\config.json` | Desktop | `{ "apiUrl": "https://..." }`; the environment variable wins |
| `AETHER_DEVTOOLS=1` | Packaged desktop app | Enables DevTools (`F12`) for troubleshooting |
| `AETHER_TEST_DATABASE_URL` | pytest | Run the backend tests on PostgreSQL |

The desktop log is `%APPDATA%\AETHER\logs\aether-main.log`. The backend variables are in the API reference.

## Testing

```powershell
pnpm test              # unit tests (Vitest), all packages
pnpm typecheck
pnpm lint
cd backend; pytest     # API tests; add AETHER_TEST_DATABASE_URL to use PostgreSQL
pnpm desktop:smoke     # Electron security smoke test
```

The gesture engine is tested with synthetic hands (`packages/gestures/src/testing/`) and with recorded sessions
(`packages/gestures/fixtures/`). Run the [manual webcam test](manual-webcam-test.md) before a demo.

CI (`.github/workflows/ci.yml`) runs lint, typecheck, tests and the web build, and the backend suite on SQLite
and PostgreSQL. The Windows smoke job is allowed to fail until it has passed once on your repository.

## Adding an engineering model

1. Describe it in `packages/engineering/src/models/<name>.ts` as a `ModelDef`: a root assembly, sub-assemblies,
   and parts built with the `part()` helper (shape, assembled position, explode direction and distance,
   function, description, material). Give each model a unique `id` and a `restY` so it rests on the floor.
2. Add it to `MODELS` in `models/index.ts`.
3. Add an `AssemblySpec` to `assembly/specs.ts` (anchor part, mates with compatible port types, optional
   "install after" rules) and register it in `ASSEMBLY_SPECS`.
4. Run `pnpm test`. The model and assembly suites run over every registered model: validation, exact explode
   reversal, building the model part by part through the real rules, and verification. Fix what they report.

The sample models are labelled `dataQuality: 'sample'` and their materials say "(typical)", and a test enforces
that. If you add a model with verified data, mark it `'verified'` and adjust that test deliberately. Never invent
specifications.

## Packaging the desktop app

```powershell
pnpm desktop:pack      # unpacked app: apps/desktop/release/win-unpacked/AETHER.exe
pnpm desktop:dist      # NSIS installer: apps/desktop/release/AETHER-Setup-<version>.exe
```

Both build the web app first (which prepares the MediaPipe files) and stage it into the app. For a branded
installer add a 256 x 256 `apps/desktop/build/icon.ico`. The installer is unsigned: signing needs a certificate.

## Troubleshooting

| Symptom | Likely cause and fix |
|---|---|
| Tracking never starts, log says assets failed | The model is missing. Run `pnpm dev` once with internet, or `node scripts/fetch-vision-assets.mjs --force` |
| Hand labels are swapped | Raise your right hand: the panel should say Right. If not, flip `correctHandedness` in `HandTracker.ts` |
| Low FPS | Settings, Graphics: lower quality. Close other apps. The Monitor tab says what is slow |
| Saved tab shows "Cannot reach the AETHER server" | Start the backend, or check `VITE_API_URL` |
| CORS error in the desktop app | Add `"app://aether"` to `AETHER_CORS_ORIGINS` in `backend/.env` |
| Desktop dev: "Cannot reach http://localhost:5173" | Start `pnpm dev` first |
| `Cannot read properties of undefined (reading 'whenReady')` | `ELECTRON_RUN_AS_NODE` is set in your shell; remove it |
| electron-builder: "Cannot create symbolic link" | Turn on Windows Developer Mode, or run the terminal as administrator once |
| `ERR_PNPM_JSON_PARSE` | A trailing comma in a `package.json` |
| Backend: "table users already exists" when migrating | The database came from `create_all`. Delete it, or `alembic stamp head` |

## Importing a model

Use **Import GLB…** in the Workspace tab. Export from Blender as glTF Binary (.glb) with Draco compression off.
Name your objects: they become component names. Keep the hierarchy meaningful (one node per real part), merge tiny
meshes, and stay under 120 parts. A rejected file shows the reason in a red notice. The pipeline is
`parseGlb` -> `normalizeGltf` -> `GLTFLoader` -> `mapGltfToModel` (packages/engineering/src/gltf and
packages/three-engine/src/assets), and each stage has tests with generated fixtures.

## Benchmarking

Monitor tab, Benchmark. For comparable results: add the three sample models, explode them, start the camera, and leave
the window visible and the scene untouched. The run is rejected if the window was hidden, the scene changed, or the
graphics quality changed (turn off automatic step-down first). Targets: rendering averaging 30 FPS or more with the
slowest 5% of seconds at 24 or more, hand tracking averaging 24 or more, and GPU geometries and textures growing by
no more than 2 in a run. A 5-minute soak that fails the resource check is a leak: note what you did and report it.
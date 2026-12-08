# AETHER

**Advanced Environment for Technological Exploration & Reality**

A gesture-controlled 3D engineering workspace. Use your laptop webcam to pick up, rotate, explode and assemble
machines with your hands. The same code runs in a browser and as a Windows desktop app. Mouse and keyboard
always work as a fallback.

> **Status: working prototype.** Three simplified procedural models (single-cylinder engine, desktop
> motherboard, induction motor), real-time hand tracking, exploded views with component inspection,
> rule-checked virtual assembly, and cloud-saved workspaces. It is not a CAD tool, and it does not import
> arbitrary 3D models yet. See [Known limitations and roadmap](docs/limitations-and-roadmap.md).

## Features

- **Real hand tracking.** MediaPipe Hand Landmarker on the webcam feed, with One Euro smoothing, left/right
  identification, tracking-loss handling and a live skeleton overlay.
- **Gesture engine.** Open palm, pinch, pinch-and-hold (grab), double pinch, fist, two-hand scale/rotate and an
  explode/reassemble gesture. Every gesture needs several consistent frames before it fires, with hysteresis and
  a priority-based state machine. See the [gesture reference](docs/gestures.md).
- **3D workspace.** React Three Fiber scene: select, move, rotate, scale, orbit, multiple objects, hand cursor.
- **Exploded view.** Every model is a real hierarchy of separate parts. Explode in three directions modes with
  adjustable spread, and reassemble back to the exact original positions.
- **Component inspection.** Hierarchy tree, per-part function, material, parent, related parts and connections,
  plus a generated overview. Descriptions are labelled sample data and never invent specifications.
- **Virtual assembly.** Loose parts around the model, attachment points with compatible port types, snapping,
  installation order rules, wrong-seat and incompatible-part feedback, progress tracking and a final check.
- **Settings and monitor.** Persistent settings, pinch calibration, graphics quality (with automatic step-down),
  live FPS and diagnostics, startup system checks and copyable diagnostics.
- **Cloud workspaces.** Optional FastAPI + SQLAlchemy backend (SQLite or PostgreSQL) that saves scenes and
  settings. The app works fully without it.
- **Desktop app.** Hardened Electron shell with an offline-capable installer for Windows.
- **GLB import.** Load a single `.glb` file (up to 40 MB, 120 parts, 250k triangles). The node hierarchy becomes
  the component tree, so imported models get exploded view and inspection. Names come from the file;
  function and material are shown as "not specified".

## Architecture at a glance

```mermaid
flowchart LR
  subgraph Web["Web app (apps/web), the same code in the browser and in Electron"]
    Cam["Webcam"] --> Vision["packages/vision<br/>MediaPipe + smoothing"]
    Vision --> Gestures["packages/gestures<br/>poses, state machine, events"]
    Gestures -->|"GestureBus"| Scene["packages/three-engine<br/>R3F scene + interaction"]
    Eng["packages/engineering<br/>models, explode, assembly rules"]
    Scene --> Eng
    UI["React panels"] --> Core["packages/core<br/>settings, monitor, API client"]
    UI --> Scene
  end
  Desktop["apps/desktop<br/>Electron shell + app:// protocol"] --> Web
  Core -->|"HTTPS + X-Device-Key"| API["backend<br/>FastAPI"]
  API --> DB[("SQLite / PostgreSQL")]
```

More detail in [docs/architecture.md](docs/architecture.md).

## Tech stack

| Area | Technology |
|---|---|
| Web app | React 18, TypeScript, Vite, Zustand |
| 3D | Three.js, React Three Fiber, Drei |
| Hand tracking | MediaPipe Tasks Vision (Hand Landmarker) |
| Desktop | Electron, electron-builder (NSIS installer) |
| Backend | Python 3.11+, FastAPI, Pydantic, SQLAlchemy 2, Alembic |
| Storage | SQLite (default), PostgreSQL |
| Tests | Vitest, pytest, an Electron smoke test |
| Tooling | pnpm workspaces, ESLint, GitHub Actions |

## Quick start

**Prerequisites:** Node.js 20 or newer (CI uses 22), pnpm 9 (`corepack enable` picks the version pinned in
`package.json`), and a webcam. Python 3.11+ is needed only for the backend.

```powershell
git clone <repo-url>
cd AETHER
pnpm install
pnpm dev
```

Open <http://localhost:5173>, press **Enter workspace**, then **Start camera**. The first run downloads the
hand-tracking model (about 8 MB) once; after that everything works offline.

### Backend (optional, for cloud workspaces)

```powershell
cd backend
py -m venv .venv
.\.venv\Scripts\Activate.ps1          # macOS/Linux: python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

The default database is a local SQLite file. See [docs/development.md](docs/development.md) for PostgreSQL.

### Desktop app

```powershell
pnpm dev                 # terminal 1: the web app
pnpm desktop:dev         # terminal 2: opens it in Electron
pnpm desktop:dist        # builds the installer: apps/desktop/release/AETHER-Setup-<version>.exe
```

The installer is not code-signed, so Windows SmartScreen shows a warning. Choose **More info, then Run anyway**.

## Commands

| Command | What it does |
|---|---|
| `pnpm dev` | Web app with hot reload (also prepares the MediaPipe files) |
| `pnpm test` | All TypeScript unit tests (Vitest) |
| `pnpm typecheck` | Type-check every package |
| `pnpm lint` | ESLint |
| `pnpm --filter @aether/web build` | Production web build |
| `pnpm desktop:dev` | Electron against the running dev server |
| `pnpm desktop:pack` | Unpacked desktop build (`release/win-unpacked`) |
| `pnpm desktop:dist` | Windows installer |
| `pnpm desktop:smoke` | Launches Electron and checks its security settings |
| `pnpm desktop:smoke:packaged` | The same against the packaged app |
| `pytest` (in `backend/`) | Backend tests |
| `alembic upgrade head` (in `backend/`) | Apply database migrations |

## Controls

The short version. The full tables are in the [gesture reference](docs/gestures.md).

| Gesture | Does |
|---|---|
| Open palm | Point; objects highlight under the cursor |
| Pinch | Select (tap empty space to deselect) |
| Pinch and hold | Grab: move, bring nearer/farther, roll to rotate |
| Fist | Pause, and release anything held |
| Double pinch | Toggle inspection of the selected model |
| Both hands pinched | Scale / rotate the selection, or zoom the view |
| Both palms open, spread / close | Explode / reassemble |

Keyboard and mouse: drag to move, wheel to zoom, `Tab` selects next, `I` inspect, `A` assembly, `X` explode,
`Esc` back. `F11` toggles full screen in the desktop app.

## Testing

- **Unit tests** cover gesture maths and state transitions, recorded landmark sessions, object transforms,
  assembly validation, scene snapshots, settings validation, the API client and the desktop security rules.
- **Backend tests** cover every endpoint, validation, ownership, concurrency conflicts and the migrations.
- **Smoke test** launches the real Electron app and verifies its security configuration from inside the page.
- **CI** runs lint, typecheck, tests and the web build, plus the backend on SQLite and PostgreSQL.
- **Manual webcam test:** automated tests cannot judge how gestures feel, so there is a
  [checklist](docs/manual-webcam-test.md) for real hands in a real room.

## Performance

The target is 30 FPS or better for both rendering and hand tracking on a Windows 11 laptop with an Intel Core i5,
16 GB RAM and integrated graphics. **This has not been guaranteed or measured by the project itself.** To measure,
open the Monitor tab. If the frame rate stays low, quality steps down automatically (Settings, Graphics).
Fill in your own results:

Measure your own machine in **Monitor, Benchmark** (30 seconds) and **Soak test** (5 minutes), then paste the row
the app copies for you. Results from the project's author go here:

| Machine | Quality | Render FPS | Tracking FPS | Inference (ms) | Scene |
| --- | --- | --- | --- | --- | --- |
| | | | | | |

## Project layout

```
apps/
  web/            React + Vite app: screens, hooks, panels
  desktop/        Electron shell: main process, preload bridge, build scripts
packages/
  shared/         Types, logger, landmark indices, desktop bridge types
  vision/         Camera, MediaPipe hand tracking, smoothing
  gestures/       Pose classification, state machine, events, calibration, session recorder
  three-engine/   React Three Fiber workspace, interaction controller, scene store
  engineering/    Model schema, three models, explode maths, assembly rules, explanations
  core/           Settings, monitor, system checks, auto quality, API client
backend/          FastAPI app, Alembic migrations, tests
scripts/          fetch-vision-assets.mjs
docs/             Documentation
.github/workflows/ci.yml
```

The original plan also listed `packages/ui` and `packages/asset-manager`. They were not created: the UI lives in
`apps/web`, and asset loading is on the roadmap.

## Documentation

- [Architecture and module guide](docs/architecture.md)
- [Gesture reference](docs/gestures.md)
- [API reference](docs/api.md)
- [Development guide](docs/development.md): setup, camera permissions, configuration, adding models, packaging
- [Manual webcam test](docs/manual-webcam-test.md)
- [Known limitations and roadmap](docs/limitations-and-roadmap.md)

## License

[MIT](LICENSE). Third-party components keep their own licences (React, Three.js and MediaPipe among them).
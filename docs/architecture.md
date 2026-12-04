# Architecture

## The pipeline, frame by frame

1. **Camera** (`packages/vision/CameraManager`). Requests 640x480 at 30 FPS, maps permission errors to
   plain-language statuses, and can be stopped and restarted.
2. **Hand tracking** (`packages/vision/HandTracker`). MediaPipe Hand Landmarker in video mode, up to two hands,
   GPU delegate with automatic CPU fallback. Landmarks pass through a One Euro filter (adaptive smoothing: steady
   when still, responsive when moving). A hand lost for under 250 ms is reported as `stale` instead of vanishing.
   MediaPipe assumes mirrored input, so its left/right labels are swapped to match the user's actual hands.
3. **Gesture recognition** (`packages/gestures`). Per frame, each hand is turned into features (palm-relative
   distances and finger-extension ratios, so they work at any distance), classified into a raw pose, and passed
   through a stabilizer that needs several consistent frames before the stable pose changes. A state machine
   combines both hands into an interaction state, events (`pinch_start`, `grab_start`, `explode`...) and motion
   deltas (move, depth, rotate, zoom).
4. **GestureBus** (`packages/three-engine`). Carries gesture frames from the camera loop to the render loop. It
   queues them in order and never drops a frame that carries an event.
5. **Interaction** (`InteractionController`). Turns events and motion into scene changes: ray-picking, dragging
   on a plane at the object's depth, wrist roll, scaling, camera orbit and dolly. It is plain TypeScript with no
   React, so it is unit-tested with fake cameras.
6. **Rendering** (`Workspace`, `ModelObject`). Object and part transforms are applied imperatively inside the
   render loop and smoothed there, so 30 Hz tracking updates never cause React re-renders.

## Package dependencies

```
shared        <- vision, gestures, core
engineering   (no dependencies)
gestures, engineering, shared  <- three-engine
shared (types only)            <- apps/desktop
everything                     <- apps/web
```

`engineering`, `gestures` and the pure parts of `core` and `desktop` import neither React nor Three.js. That is
deliberate: the logic that decides what is correct stays testable without a browser.

## Packages

| Package | Responsibility | Key files |
|---|---|---|
| `shared` | Types (landmarks, hands, camera and tracker status, desktop bridge), a logger with an in-memory ring buffer | `types.ts`, `logger.ts`, `desktop.ts` |
| `vision` | Camera lifecycle, MediaPipe tracker with bundled-then-CDN asset sources, One Euro smoothing and presets | `CameraManager.ts`, `HandTracker.ts`, `OneEuroFilter.ts` |
| `gestures` | Feature extraction, pose classifier, stabilizer, engine/state machine, pinch calibration, session recorder and replay | `features.ts`, `classifier.ts`, `stabilizer.ts`, `engine.ts`, `recording.ts` |
| `three-engine` | R3F workspace, model and part rendering, assembly overlay, interaction controller, scene store, snapshots, keyboard and mouse input | `Workspace.tsx`, `ModelObject.tsx`, `InteractionController.ts`, `sceneStore.ts`, `snapshot.ts` |
| `engineering` | Model schema, the three models, hierarchy queries, explode layout, assembly specs and rules, quaternion maths, explanation providers | `schema.ts`, `models/`, `explode.ts`, `assembly/`, `explain.ts` |
| `core` | Settings (sanitised and versioned), settings store with debounced saves, startup system checks, monitor store, performance advice, auto quality, diagnostics report, API client, device key, settings sync | `settings.ts`, `settingsStore.ts`, `diagnostics.ts`, `autoQuality.ts`, `api/` |
| `apps/web` | Screens: intro, workspace, inspection, assembly, saved, settings, monitor; hooks tying the packages together | `App.tsx`, `hooks/useHandTracking.ts`, `components/` |
| `apps/desktop` | Electron main process, preload bridge, `app://` protocol, permission handling, build scripts | `src/main/`, `src/preload/`, `src/lib/` (pure and tested) |
| `backend` | REST API, ownership, validation, optimistic concurrency, migrations | `app/api/`, `app/services/`, `app/schemas/`, `migrations/` |

## State ownership

| State | Lives in | Persisted |
|---|---|---|
| Scene objects, selection, inspection, assembly progress | `three-engine` Zustand store | Scene layout only, via cloud workspaces |
| Settings | `core` settings store | `localStorage` (sanitised on load) |
| Performance samples, camera info | `core` monitor store | No |
| Which cloud workspace is open | `apps/web/lib/workspaceSession` | No |
| Device key | `localStorage` | Yes |

## How the engineering models work

A model (`ModelDef`) is a tree of **assemblies** (grouping nodes) and **parts** (real meshes). Each part has a
shape, an assembled position, its own explode direction and distance, a function, a material (labelled
"(typical)" in the sample models) and links to other parts. Round parts, including hollow tubes with a real hole,
are built from geometry, not faked with textures. The exploded position is `assembled + offset x factor`, and
the factor lands exactly on 0 when reassembling, so the assembly returns to the authored coordinates.

An **assembly spec** adds attachment points ("mates") between parts. Each mate names the base part and the part
being installed, a port type on each side (flat face, shaft, bore, key, keyway, thread, card edge, slot) and a
mating point. The compatibility table decides which ports connect. Installation order comes from the mates plus
a few explicit "install after" rules. When you release a part, `evaluatePlacement` decides what happens: snap,
wrong order, misaligned, wrong seat, incompatible, or nothing. The final `verifyAssembly` check confirms every
part is installed in a valid order at its exact seat.

## Key design decisions

1. **Pure engines, thin renderers.** Anything that decides correctness is pure TypeScript with tests.
2. **Temporal validation.** No gesture fires from a single frame. Pinch uses a wider release threshold than its
   enter threshold, and a hand that drops out for one frame does not drop a grab.
3. **No per-frame React state.** Tracking and animation write directly to Three.js objects.
4. **Settings are data with a validator.** Saved or downloaded settings are always sanitised; corrupt data falls
   back to defaults field by field.
5. **The server validates structure, the client owns settings.** Workspace payloads are strictly validated on the
   server. Settings are stored as an opaque, size-limited object because the client already clamps every field.
6. **Optimistic concurrency.** Every workspace and settings document has a revision. A stale write is rejected
   with `revision_conflict` and never silently overwrites.
7. **Custom `app://` protocol in the desktop app.** It gives the camera a secure context, correct wasm MIME types
   and a Content-Security-Policy, and it guards against path traversal.
8. **Offline-first tracking assets.** The MediaPipe runtime is copied from `node_modules` so JavaScript and wasm
   versions always match. The model is downloaded once. The CDN is only a fallback.

## Desktop security model

Context isolation and the sandbox are on, Node integration and webviews are off, and the page can reach exactly
one object (`window.aetherDesktop`, a frozen set of values and two functions). The camera permission is granted
to the app's own origin for video only; every other permission is denied. Navigation away from the app and new
windows are blocked. Every IPC handler checks which page is calling. `pnpm desktop:smoke` verifies these
settings from inside the running app.

## Backend security model

Identity is an anonymous device key: 32 random bytes generated in the browser and sent as `X-Device-Key`. The
server stores only its SHA-256 hash. The key is a bearer secret: whoever holds it can read and delete that
device's data. There are no accounts and no rate limiting. Put the API behind HTTPS and a reverse proxy before
exposing it publicly.
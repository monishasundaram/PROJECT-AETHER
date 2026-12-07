# Known limitations and roadmap

## Not built yet

| Item | Notes |
|---|---|
| Imported-model extras | Imports exist (see below) but have no assembly rules, are not saved to the cloud or between sessions, and `.gltf` with separate files, Draco/Meshopt/KTX2 compression and animation are not supported |
| Single-hand two-finger zoom | Replaced by two-hand pinch zoom |
| WebSocket communication | Skipped: nothing currently needs server push |
| `packages/ui`, `packages/asset-manager` | Not created. The UI is in `apps/web` |
| AI-written explanations | The provider interface and a deterministic default exist. No AI provider is connected |
| Desktop integration tests beyond the smoke test | The smoke test checks security configuration, not camera function |

## Limitations of what exists

- **Depth is approximate.** Hand depth comes from apparent hand size in one 2D camera, so it works for nudging
  an object nearer or farther, not for precise placement. Hands turned edge-on foreshorten the finger ratios and
  can be misclassified.
- **Lighting and background matter.** Tracking degrades in dim light, strong backlight and cluttered scenes.
- **The models are simplified.** No gears, fins, threads or wiring, and their descriptions are illustrative
  sample data, not manufacturer specifications.
- **Assembly progress is not saved.** Cloud workspaces save models, positions and explode state only. Leaving
  assembly mode discards its progress.
- **Which cloud workspace is open is not remembered** across a reload.
- **Hand tracking runs on the main thread.** It is fine at 640 x 480 on target hardware but competes with
  rendering. Measure before moving it to a worker.
- **Performance is a target, not a guarantee.** It has not been benchmarked across machines.
- **Identity is an anonymous device key.** It is a bearer secret in `localStorage`, there is no recovery if it is
  lost, and no cross-device login. There is no rate limiting.
- **The Windows installer is unsigned**, so SmartScreen warns. There is no auto-update, and only Windows x64 is
  packaged.
- **The window does not remember its size or position.**
- **Browser support.** Developed against Chromium-based browsers. Firefox hides camera names until permission is
  granted and cannot report permission state; the memory readout is Chromium-only.
- **Imported models:** single `.glb` only, scaled to 3 units, and kept for the session only. Hovering a very dense
  mesh (near the 250k-triangle limit) costs a ray test against every triangle, which can slow the frame rate.
  Units and the file's own lighting and cameras are ignored.

## Roadmap

In rough priority order.

1. **GLB/GLTF import.** A validated loader, an asset library, and a way to map imported meshes onto the component
   schema (names, hierarchy, explode directions, attachment points). This closes the largest gap with the
   original specification.
2. **Remember the open workspace and save assembly progress.**
3. **Measure and optimise.** A benchmark table across machines, a leak soak test, and tracking in a Web Worker
   if the numbers justify it.
4. **Real assets with verified metadata**, produced in Blender with proper part separation.
5. **Accounts** in place of device keys, plus rate limiting and HTTPS deployment documentation.
6. **Code signing and auto-update** for the desktop app.
7. **Better depth and rotation input.** A single-hand zoom gesture, and optional use of MediaPipe's world
   landmarks for rotation about more than one axis.
8. **AI explanation provider** behind the existing interface, with the deterministic text as the fallback.
9. **Accessibility.** Full keyboard operation of every mode, reduced motion, and larger controls.
10. **Live multi-device sync** over WebSocket, if a real need appears.
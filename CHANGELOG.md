# Changelog

## 0.1.0

First working version.

### Added
- Real-time hand tracking (MediaPipe) with smoothing, tracking-loss handling and a live skeleton overlay.
- Gesture engine: open palm, pinch, grab, double pinch, fist, two-hand scale and rotate, explode and reassemble,
  with temporal validation, hysteresis, calibration and a session recorder for regression tests.
- 3D workspace with selection, move, rotate, scale, orbit and mouse and keyboard fallbacks.
- Three procedural engineering models with exploded view, component inspection and generated overviews.
- Virtual assembly with attachment points, installation order, wrong-seat feedback and final verification.
- GLB import (single file, up to 40 MB and 120 parts) with exploded view and inspection.
- Persistent settings, startup system checks, system monitor, benchmark and soak test, automatic quality step-down.
- Optional FastAPI backend: cloud workspaces and synced settings, with migrations.
- Windows desktop app (Electron) with a hardened configuration and an installer.

### Known limitations
See [docs/limitations-and-roadmap.md](docs/limitations-and-roadmap.md).
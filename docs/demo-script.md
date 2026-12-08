# Demo script (about 5 minutes)

## Before you start

- Even light on your face and hands, no window behind you. Plain background. Hand 40 to 70 cm from the camera.
- Desktop app, Wi-Fi off (it proves the offline claim). Camera started, **Calibrate pinch** done.
- Close Teams, Zoom, browsers with camera access. Plug in power.
- Monitor tab: tracking at 24+ FPS and render at 30+ FPS. If not, lower quality before you start.
- Backend running only if you will show cloud saves. Have a tested `.glb` ready to import.
- Mouse within reach. If a gesture misbehaves, switch to the mouse and carry on; nobody minds.

## Script

| Time | Show | Say |
|---|---|---|
| 0:00 | Intro screen, then Enter workspace | "These are real startup checks, not a splash screen. If there is no camera, everything still works with the mouse." |
| 0:30 | Open palm, skeleton overlay | "MediaPipe finds 21 landmarks per hand. I smooth them and only act on a gesture after several consistent frames, so it does not flicker." |
| 1:00 | Pinch the engine, hold, move, move nearer, roll wrist | "Pinch selects, hold grabs. Depth comes from apparent hand size, so it is approximate; that is a single-camera limit." |
| 2:00 | Double pinch, then select the piston | "Inspection mode. Every part is a real mesh with a function, material and connections. The descriptions are labelled sample data." |
| 2:30 | Both palms open, spread, then together | "Exploded view, and it returns to the exact original positions." |
| 3:00 | Assembly tab on the motor: place two parts, then show a wrong-order message | "Rules decide what snaps: order, compatible attachment points, alignment. Wrong seats are rejected with a reason." |
| 3:45 | Auto-complete (demo) | "That button is a shortcut for the demo; building it by hand also ends in the same verified state." |
| 4:15 | Import your GLB, explode it | "Imported models get explode and inspection. Names come from the file; I do not invent functions." |
| 4:45 | Monitor tab | "Live frame rates, and the benchmark gives me numbers per machine. Here are ours." |

## Questions you will get

- **Is the tracking real?** Yes: MediaPipe on the live webcam. There is a recorder for sessions, but nothing is simulated.
- **Why not true 3D depth?** One ordinary camera. Depth is an estimate, so precise placement uses the keyboard or mouse.
- **Does it load CAD?** Single `.glb` files, with explode and inspection. No assembly rules for imports yet.
- **Is it secure?** The desktop app is sandboxed with no Node in the page, and an automated test checks that. The backend uses an anonymous device key, which is not real authentication.
- **What is not finished?** See `docs/limitations-and-roadmap.md`. Say it before they ask.

## Capture list for the README

Take these with the Windows Snipping Tool (`Win+Shift+S`) and save into `docs/images/`: `workspace.png`,
`exploded-motor.png`, `inspection.png`, `assembly-feedback.png`, `monitor.png`. For a 6 to 10 second GIF of a grab
and an explode, use ScreenToGif at 15 FPS and about 800 px wide, aiming for under 10 MB. Add the best one under the
README title: `![AETHER](docs/images/demo.gif)`.
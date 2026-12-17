# Gesture reference

All values below are the defaults in `packages/gestures/src/config.ts`. Most can be changed in
**Settings, Gestures**. Distances are measured relative to palm length, so they do not depend on how far you
are from the camera.

## Hand poses

| Pose | Detected when | Frames needed |
|---|---|---|
| Open palm | All four fingers extended (tip distance / knuckle distance above 1.2) | 3 |
| Pinch | Thumb and index tips closer than 0.28 x sensitivity of palm length, and the other fingers are not all curled | 2 |
| Fist | All four fingers curled (ratio below 0.9) | 4 |
| None | Anything else | 4 |

A pinch ends only when the gap exceeds 0.40 x sensitivity (hysteresis) for 2 frames, so it does not flicker at
the boundary. A fist takes priority over a pinch, since a fist can bring the thumb and index close together.

## Interaction states

`idle`, `workspace` (open palm), `pinching`, `grabbing`, `paused` (fist), `two_hand`.

Priority, highest first: **two hands pinching, pinch or grab, fist, open palm, idle.** Only the dominant hand
(default right) drives single-hand gestures; the other hand is ignored unless both are pinching. The hand that
started a pinch stays in charge until it releases. After a two-hand gesture, a hand that is still pinching is
ignored until it opens, so it cannot cause an accidental selection.

## Gestures by mode

### Workspace

| Gesture | Effect |
|---|---|
| Open palm, move | Cursor follows your knuckles; the object under it highlights. In the **Orbit camera** setting, moving orbits the view instead |
| Pinch on an object | Select it |
| Pinch on empty space, release | Deselect |
| Pinch and hold (0.25 s) | Grab. If the pinch began on empty space, the current selection is grabbed |
| While grabbing: move | Moves in the view plane at the object's depth |
| While grabbing: hand nearer or farther | Moves the object nearer or farther (starts after a 15% change in hand size) |
| While grabbing: turn your wrist | Turns the object the way your hand turns, in any direction (Settings, Input, "Rotating a held object": **Full wrist**, or **Roll only** for steering-wheel turns about the view axis). The first 8 degrees are ignored |
| While grabbing: a fast turn, then open your hand | **Flick**: the object keeps spinning and slows to a stop. Pinching it stops it. Turn this off with "Flick to spin" |
| Fist | Pause; releases anything held |
| Double pinch (second tap within 0.4 s) | Toggle inspection of the selected model |
| Both hands pinched, spread or close | Scale the selection. With nothing selected, zooms the camera |
| Both hands pinched, tilt or move | Rotate and move the selection |
| Both palms open, spread by 1.4x or more | Explode the selected or inspected model |
| Both palms open, close to 0.7x or less | Reassemble (cooldown 0.6 s between triggers) |

### Inspection

Pinch a component to select it (the others fade and its connections are drawn). Tapping empty space clears
the component. Explode and reassemble gestures work as above. `Esc` or a double pinch leaves inspection.

### Assembly

| Gesture | Effect |
|---|---|
| Pinch a part | Select it |
| Pinch and hold a part | Carry it. Roll the wrist to rotate it |
| Release near its outline | Snaps into place if it is the right part, at the right seat, in a valid order |
| Release elsewhere | Stays where you dropped it, with a message if it was at a wrong or incompatible seat |

Explode and double pinch are ignored while assembling, because the assembly state owns the part positions.

## Keyboard and mouse

| Input | Effect |
|---|---|
| Drag an object, wheel | Move, zoom |
| Drag empty space | Orbit |
| Arrow keys, `W` / `S` | Move X and Y, move away and toward |
| `Q` / `E` | Rotate |
| `+` / `-` | Scale |
| `Tab` | Select next object |
| `X` | Explode or assemble the selected model |
| `I` | Toggle inspection |
| `A` | Toggle assembly mode |
| `0` / `Home` | Reset the selected object / everything |
| `Delete` | Remove the selected object (in assembly, remove the selected installed part) |
| `Esc` | Clear the part, then leave the mode, then deselect |
| Assembly: `Q E Z C`, `T`, `Enter` | Rotate the part, reset its orientation, try to install it |
| Assembly: wheel while dragging | Change the part's depth |
| `F11` (desktop) | Full screen |

## Settings that change how gestures feel

| Setting | Effect |
|---|---|
| Pinch sensitivity (0.5 to 1.5) | Scales both pinch thresholds |
| Calibrate pinch | Measures your open and pinched hand and sets personal thresholds |
| Hold time before a grab (100 to 800 ms) | How long a pinch must be held to become a grab |
| Tracking smoothing | Smooth (steadier, more lag), Balanced, Responsive (faster, more jitter) |
| Dominant hand | Which hand drives single-hand gestures |
| Cursor edge reach | How much of the camera frame edge is skipped so screen edges are reachable |

## Debugging and tuning

In the Gesture panel, **Debug** shows each hand's raw and stable pose, the live pinch ratio against its
thresholds, the finger-extension ratios and cumulative motion. If the raw pose wobbles but the stable pose does
not, the temporal validation is working. If open palm reads as "none", your extension values are below 1.2: lower
`fingerExtendedRatio`. If a fist reads as "none", raise `fingerCurledRatio` toward 1.0.

**Record session** saves the post-smoothing landmarks as JSON. Put recordings in `packages/gestures/fixtures/`
and `pnpm test` replays them and checks that every start event has a matching end event. Keep any recording that
caught a bug.

## What is not implemented

The original specification also listed a single-hand two-finger distance gesture for zoom. Two-hand pinch zoom
replaces it. Gestures use 2D landmarks from one camera, so depth is approximate and hands turned edge-on can be
misclassified.
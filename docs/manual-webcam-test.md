# Manual webcam test

Automated tests cover the gesture maths with synthetic and recorded hands. They cannot tell you how it feels
on a real hand in a real room, so run this before a demo or a release. About 20 minutes.

**Setup.** Use the desktop app or Chrome. Even front lighting (a window behind you is the usual problem), a
plain background, hand 40–70 cm from the camera and fully in frame. Start the camera, then run
**Settings → Calibrate pinch** once. Keep the Gesture panel's Debug view open to watch the stable pose.

Pass criteria below are suggested targets. Adjust them to what your demo needs.

| # | What to do | Pass when | Result |
|---|---|---|---|
| T1 | Start the camera, stop it, start again. Then unplug the camera while it runs. | Preview and skeleton appear. The camera light goes off on Stop. Unplugging shows "The camera was disconnected" and nothing hangs. | |
| T2 | Hold an open hand still for 10 s. Raise your right hand. | No visible skeleton shake. Tracking FPS 24 or more. The panel says "Right hand". | |
| T3 | Open palm, move it across the screen. | The cyan ring follows smoothly and objects highlight under it. | |
| T4 | Pinch-and-release on an object 10 times. Then tap empty space. | 9 of 10 select it. Tapping empty space clears the selection. | |
| T5 | Pinch and hold for 0.3 s on an object, move, release. | The ring turns green, the object follows your hand, and it stays put on release. | |
| T6 | While grabbing, move your hand toward and away from the camera, then roll your wrist about 30°. | The object comes nearer and farther. It rotates only after about 8° of roll and never jitters on its own. | |
| T7 | Make a fist in the middle of a grab. | The object drops where it is. The state shows "paused" and no pinch events fire. | |
| T8 | Double pinch on a selected model 10 times. | 8 of 10 enter Inspect mode. A second double pinch leaves it. | |
| T9 | Select an object, pinch with both hands, spread, then tilt. Release one hand. | It scales and rotates. Releasing one hand does not trigger a new selection. | |
| T10 | Open both palms toward the camera, spread, then bring them together. | Explode and reassemble each work 8 of 10 times. Holding both palms still for 30 s fires nothing. | |
| T11 | Assembly mode on the induction motor: carry parts with your hand. | Parts snap at their outlines. A wrong seat gives a clear message. All 16 parts end in "Verified". | |
| T12 | Move your hand out of frame for 1 s in the middle of a grab, then back in. | The grab ends cleanly with no stuck object, and the next pinch works normally. | |
| T13 | Rest your hands out of frame for 60 s. | The Events list stays empty (no false triggers). | |
| T14 | Dim the room, then add a bright window behind you. | Tracking may drop out, but the app never crashes, and it recovers when light improves. Note what fails. | |
| T15 | Explode all three models and use the app for 5 minutes. Watch the Monitor tab. | Render FPS 30 or more. GPU geometries and textures do not keep growing. JS memory stays within about 20%. | |

## Recording a regression

If a gesture misbehaves, press **Record session** in the Gesture panel, reproduce it, stop, and save the JSON
file into `packages/gestures/fixtures/`. `pnpm test` replays it and checks that every start event has a matching
end event. Keep the files that caught a bug: they are your regression tests.

## Notes

Write down date, machine, camera, lighting and any T-number that failed or felt poor. Failures here usually
mean a threshold in `packages/gestures/src/config.ts` needs tuning for your setup.
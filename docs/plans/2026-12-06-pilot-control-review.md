# Pilot control review

An independent Codex reviewer read revisions 1 and 2 of [A hover the pilot owns](2026-12-06-pilot-control.md) against local baseline 695c588 in a fresh conversation. Gemini 3.8 Flash was absent from the configured review route's model list. The reviewer inspected the project brief, course and flight state, objective, camera, crossing input and frame loop, mountain player, keyboard and trackpad handlers, and phone Fly control.

The reviewer found three gaps in revision 1. All three were accepted.

- Touch has one held-forward command. Pitch must change its actual flight direction, and directions must bring a pilot facing away back toward the pass. The reviewed design also checks the camera boom near the span.
- Paused and ready scenes can stop rendering. Controller polling belongs to the screen, with Menu first and a neutral input required after interruptions. This keeps a held face button from launching a second action.
- A phone press can end before the physics step, or while its takeoff assist is still running. The phone owns both the held request and its assist. Keyboard repeats after pause also require a new physical press.

The reviewer re-read the changed decisions in revision 2 and reported that all three blockers were resolved. The gameplay and device checks below concern the implementation.

## Observations

From an untouched takeoff in the previous Cloven Arch simulation, the angel traveled 64.95 metres in three seconds. The same input in the revised build produced zero displacement. Both rescue lines retained a continuous strike opportunity. On release the pilot flares to a hover and stays there even in the rising air along the shoulder. The rescued travelers and signal fires continue after the pilot stops.

The production build passed type checking and all 2,841 unit tests. The landing page loaded 628.6 KB against its 629 KB script budget. Browser checks covered neutral takeoff, forward and reverse flight, turning at rest, manual strike, pause, focus loss, rotation, and controller reconnection. The mountain also kept a ground walk when a second input was only looking. On the mountain pause card, switching from a controller to a pointer kept the selected action under the pointer.

The local HTML includes both flights. At 1280 × 800 with networking disabled, Chromium took off, moved, and returned to hover on the mountain, completed the Arch rescue, showed both signal fires and returned to the mountain. Keyboard, simulated touch, and a simulated standard controller each completed the sequence with zero network requests or browser errors. The initial flight choice uses the touchscreen or pointer. Physical Steam Deck and iPhone feel remain untested.

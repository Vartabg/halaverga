# Flight objective design review

December 6, 2026. The independent Codex reviewer read revisions 1 and 2 of [The next move on Hermon](2026-12-06-flight-objectives.md) against `fbf267f`. It worked in a fresh conversation. The configured Gemini 3.8 Flash reviewer was absent from the available model list.

The reviewer read the project instructions, crossing screen and world, course, flight simulation, warning beats, battle HUD, target ring, Warden HUD, sword selection, combat paths, counter state and the browser interception test. It returned three findings on revision 1.

- The existing high-route test steers right from launch. The Watcher turns at 5.45 seconds. That test gives no evidence a late switch works. Accepted. Brief both routes up front and test what happens when a pilot steers in response to the instructions.
- A retained sword target can lose its clear path. An active dive, queued strike or pending counter also needs different wording from a new opening. Accepted. Share the target decision and validate against the command rules before inviting a press.
- An idle Warden and ordinary sword target could each give a different instruction. Accepted. The mission readout owns the instruction and its announcement with explicit priorities. Defense controls stay available during a Warden attack.

The same reviewer read revision 2 and reported that all three design findings were resolved. Its source review did not test a device or establish that the cues feel right while flying.

## Playtest evidence

The cue-driven flight tests sampled the instruction six times per second and steered the actual flight simulation at 30 and 120 frames per second. They reached the Watcher from the hollow, the shoulder and a delayed turn from the middle. A pilot who had already lost both routes saw the miss and an early adjustment on retry.

An offline copy of the Cloven Arch used the same flight, controls, terrain, actors and story account. In Chromium at 1280 × 800, a keyboard dive and a simulated touch approach both reached the rescue. The valley answered the first fire. The story opened and returned to the flight with network access disabled. Physical Steam Deck controls, performance and iPhone touch feel still need a device playtest.

The production build passed type checking, all 2,832 unit tests, the vote route checks and the 629 KB landing budget. The measured first load was 628.1 KB. All 30 selected browser checks passed, including automated accessibility, keyboard and touch interceptions, WebKit in both phone orientations, three consecutive sword hits, counter and retry, manual camera control, and Warden layout.

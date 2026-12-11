# Canal run review

A fresh-context Codex EGM reviewer (canal_review) completed a static review of revision 1 at 02e5d61 on December 11. The configured Gemini 3.8 Flash model was absent from the Antigravity model list. The reviewer confirmed the revision and baseline, read AGENTS, HANDOFF, the plan and excerpts of Player, CameraRig, shooterStep, navigation, motion, Scene, cityData, ruinBuilding, PauseCard, ShooterHud and Experience. The reviewer found no material blockers for an interaction proof.

Accepted checks and decisions

- Read runtime.elapsed after CameraRig. The shooter clock caps delta and would favor slower devices. Seed position at the qualifying kill because physics already ran.
- Use the existing tower approach as a climb reference. Score a landing on the eight metre square at altitude 61.415 with tolerance for the suit offset. Check the gate edges and roof against the actual colliders.
- Handle pose changes, disabling and leaving play before pausing. Keep course errors separate from combat faults and keep progress outside the HUD.
- Use the original district bounds documented in motion.ts to retire guidance. A missed turn near the course leaves the gate visible.

No proposals rejected. The independent review covered the design only.

## Playtest evidence

- The ten canal unit tests include checks against the actual Rapier colliders at the viaduct and tower. The production build passed its landing-page size and Open Graph checks.
- In Chrome, the automated route starts with a touch tap and uses keyboard steering, then checks a landing, pause, replay and exit. Automated accessibility scans cover the active route and the pause menu. Desktop and both phone orientations were inspected.
- A separate Chrome touch-only trial at 852 × 393 used one finger through the gate, two to line up the climb and landing, then Land. The clock stopped at 29.5 seconds. This trial exposed a misleading turn cue on an already valid approach. The final version points straight when the view passes through the opening and delays the look-down cue until closer to the roof.
- Physical iPhone Safari, VoiceOver and player preference remain unverified. On the phone, check whether a first-time player can find the gate and land without reading the guide.

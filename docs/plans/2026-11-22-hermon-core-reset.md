# Hermon Core Reset: Playable Controls, Grounded Physics, Pause/Exit, and Bloat Cut

Revision 2 (post-EGM review) · 2026-11-22 · Branch `codex/hermon-core-reset`, based on `codex/hermon-oath-pass` (`fbf267f`) + clean merge of `codex/archangel-design` (`1fe2ae5`).

## 1. User Feedback & Direction (Accepted / Rejected / Open)

From Garo's live playtest of `codex/hermon-oath-pass` on 2026-11-22:
- **Accepted**: Mount Hermon at dawn (1 Enoch 6), realistic MakeHuman archangel & fallen-angel Watchers (`archangel.glb` + `codex/archangel-design`, `watcher.glb`), baked SRTM regional relief, browser-first R3F/Three.js/Rapier architecture, thin test safety net, consolidating onto one active branch.
- **Rejected**:
  - Starting already gliding on locked-yaw rails (`/crossing` hardcodes `yaw = 0`, 22 m/s) or desktop edge-cursor turning (`/`).
  - Being trapped in the Pause screen with no Exit to Title button (`PauseCard.tsx` and `Crossing.tsx`).
  - Feet sinking into the ground (uncollided +19 cm stone slab in `villageCourt.ts`, legacy sole constants in `suitAnimation.ts`, and mocap pelvis drop after foot planting).
  - Non-game bloat: voting backend/UI, Gesture Lab (`draw`/`conduct`/`brush`), 10-control-scheme picker, retired `suit.glb` / `arm-cannon.glb`, and 354 bloated tests.
- **Selected Direction (2026-11-22)**:
  - **Option A controls**: Standard 3rd-person PC flight/action (`Pointer-locked Mouse/Trackpad 360° look + WASD`, with smooth drag & Arrow-key fallback when unlocked), grounded start on solid stone, `Space` take off / climb, `C` descend / land, `Shift` hold-to-surge, `Left-click`/`F` strike/chain, `Right-click`/`V` guard/shield, `1` rebuke, `B` brake to hover, `E` read tablet, `Esc` pause & unlock cursor.
  - **Single clean touch layout**: Twin-stick touch (left floating thumbstick moves/flies, right drag rotates 360° camera, dedicated `Strike`, `Guard`, `Climb`, `Descend/Land` buttons), preserving iOS Safari guards.

## 2. Architecture & Module Changes

### A. Merge `codex/archangel-design` (`1fe2ae5`)
- Clean merge bringing updated `archangel.glb`, garments/skirt scripts, and `angelRegalia.ts`.

### B. Ground & Foot Physics Truth (Zero Foot Sinking)
1. **Flush terrace visual surface (`src/world/villageCourt.ts`)**:
   - Anchor decorative court rings to `const floor = START.y - FOOT` (`20.00`) with thin offsets (`floor + 0.003` to `floor + 0.015`) instead of `20.06..20.19`.
2. **Post-spring sole grounding (`src/world/groundFeet.ts`, wired in `src/world/Suit.tsx`)**:
   - Verified bind measurements on `archangel.glb`: `foot_l`/`foot_r` bind Y = `-0.9551 m`, `toe_l`/`toe_r` bind Y = `-1.0243 m`, lowest sandal vertex = `-1.0416 m`. Thus per-joint local sole offsets are `FOOT_SOLE = -0.0865 m` (`foot_l`/`foot_r`) and `TOE_SOLE = -0.0173 m` (`toe_l`/`toe_r`).
   - Physics floor below capsule center: `<CapsuleCollider args={[0.6, 0.4]} />` + `CLEARANCE.margin = 0.04` (`src/game/navigation.ts:5`) settles at `COLLIDER_SOLE = 1.04 m` above the Rapier terrain surface (`21.04` on the `y = 20.00` terrace). We also add a tiny `0.015 m` court-finish allowance when grounded on the terrace plateau (`FLOOR_OFFSET = 1.025 m`) so sandals rest cleanly *on top* of the decorative stone rings (`20.015`).
   - Execution order in `Suit.tsx`: skip `suitAnimation.ts`'s legacy `REST_SOLE = -1` plant lift for skinned rigs (`joints.length >= BONE_COUNT`, keeping hover bob only); run `groundFeet(rig.root, rig.joints, pose.position.y - FLOOR_OFFSET, groundWeight)` **after** `followBody(springs, frame)` (so spring-lagged poses are grounded too!), then call `rig.root.updateMatrixWorld(true)` so wings, regalia, and flaming sword inherit the exact lift.
3. **Sword link without `blasterSkin`**:
   - Delete `public/models/suit.glb`, `public/models/arm-cannon.glb`, `src/world/ArmCannon.tsx`, `src/world/blasterSkin.ts`, `src/world/blasterWeights.ts`, `src/world/cannonRuntime.ts`.
   - Retain `src/world/cannonContract.ts` (`cannonLink.forearm`) and `src/world/suitBlaster.ts` (stripped of `blasterSkin` weight swapping and `hand_r` shrinking) so `FlamingSword.tsx`, `ShotFx.tsx`, and `luminousBracer.ts` continue working cleanly with zero broken callers.

### C. Pause, Restart, and Exit Navigation
1. **`src/ui/PauseCard.tsx` (`/`)**:
   - Actions: **`Resume flight`**, **`Restart at threshold`**, **`Exit to title`**, **`Field guide`**, **`Flight settings`**.
   - `Exit to title` synchronously calls `clearInput(true)`, `exitOwnPointerLock()`, resets `runtime.position`/`velocity`/`yaw`/`pitch`/`poseEpoch++`, `resetBattle`, `banish.resetRequested = true`, sets `{ started: false, paused: true, flying: false, landing: false, checkpoint: START }`, and `Player.tsx` syncs its `RigidBody` translation to `runtime.position` on `poseEpoch` change even while paused so the backdrop immediately returns to the clean Mount Hermon dawn terrace.
2. **`src/crossing/Crossing.tsx` (`/crossing`)**:
   - Pause panel: **`Resume flight`**, **`Restart`**, **`Exit to title`** (`href="/"`), **`Story & source`** (`href="/crossing/account"`).
   - Ending panels (`safe`/`late`): **`Fly again`**, **`Exit to title`** (`href="/"`), **`Story & source`**.
3. **`src/ui/Landing.tsx`**:
   - Remove the `children` voting/controls-demo callout completely.

### D. Unified Option-A 3rd-Person Controls (`/` and `/crossing`)
1. **Pointer lock lifecycle & unlocked fallback (both `/` and `/crossing`)**:
   - Acquire pointer lock synchronously on the always-mounted `<main>` element during `enter()` (and on play-surface `pointerdown` when unlocked, calling `.catch(() => {})`).
   - Whenever `!document.pointerLockElement`, dragging on the play surface OR pressing `Arrow` keys (`2.4 rad/s` yaw, `1.8 rad/s` pitch) smoothly rotates 360° look — zero dead state if pointer lock is denied or unsupported.
   - The `pointerdown` that acquires pointer lock does not fire a strike; once locked, `Left-click` strikes and `Right-click` holds shield.
   - Add `pointerlockchange` + `unlockExpected` guard to `Crossing.tsx` so `Esc` under pointer lock always pauses cleanly, and pause/`safe`/`late`/unmount always call `exitPointerLock()`.
2. **Exact desktop key map (zero collisions)**:
   - `W A S D`: walk on stone / fly relative to `(yaw, pitch)`.
   - `Space`: grounded → jump/take off (`flying = true`); airborne → climb (`vertical = +1`, never triggers landing).
   - `KeyC`: airborne → descend (`vertical = -0.85`) and trigger clean landing via unified `descend` / `descendUsed` latch in `runtime.ts`, `touchFlight.ts`, and `Player.tsx` (so `Player.tsx` does not cancel `landGoal` while `C` is held).
   - `ShiftLeft` / `ShiftRight`: **hold** to surge/fast dive (`keydown` sets `runtime.surge = true`, `keyup` sets `false`).
   - `Left-click` (when locked) or `KeyF` (anytime): sword strike / chain (`shooterKeys.ts`).
   - `Right-click` (when locked) or `KeyV` (anytime): hold Shield of Faith — add `mouse: 8` to `SHIELD` in `src/game/commands.ts` and clear `SHIELD.mouse` on `mouseup`, `pointerlockchange`, and `blur`. Drop right-click ADS zoom.
   - `Digit1`: rebuke; `KeyB`: brake to hover (moved directly into `useInput.ts`); `KeyE`: read nearby tablet; `Esc`: pause.
   - Update HUD/Settings/FieldGuide copy to match (`BattleHud.tsx`, `ShooterSettings.tsx`, `FieldGuide.tsx`, `TestPanel.tsx`).
3. **Responsive flight turning (`src/game/momentumFlight.ts`)**:
   - Raise `FLIGHT.turnRate` (`2.8 → 4.5 rad/s`), `FLIGHT.turnG` (`36 → 85 m/s²`), and lower `FLIGHT.turnCost` (`0.3 → 0.12`) so 360° turning tracks the camera crisply without draining speed to a stall.
4. **Touch controls (`/`)**:
   - Single twin-stick touch scheme (`useTwinStick.ts` + `TouchCluster.tsx`): left thumbstick moves/flies, right drag turns 360° camera, right cluster has `Strike`, hold `Guard` (`SHIELD.button`), `Climb`, `Descend/Land`. Hide `BattleHud.tsx`'s duplicate touch `Strike` button so touch shows one clean `Strike` button. Keep `src/game/pointerMode.ts` intact for iOS Safari guards (`usePlayGuard.ts`).
5. **Unified `/crossing` (`src/crossing/`)**:
   - Add real `yaw` and `pitch` to `Crossing` (`flight.ts`); start in steady hover at `(0, 34, 165)` facing north (`yaw = 0`, `pitch = -0.06`). Raise `ARRIVAL` from `8.1 s` → `11.5 s` so a 2 s orientation pause from hover still intercepts cleanly while a neutral pilot who never moves still triggers `late`.
   - Fix `withinReach`: remove `-Z`-locked `w.z <= p.z + 3`, checking `distance <= REACH && clearApproach(p, w, distance)` from any 360° angle.
   - Add soft horizontal/ceiling pass bounds in `course.ts` so 360° flyers stay within the modeled Hermon pass.
   - Update `crossingCamera.ts` to orbit smoothly behind `(player, yaw, pitch)` (single camera writer, ground clearance preserved).
   - Update `CrossingActors.tsx` to orient by `flight.yaw`, body-frame roll, and speed-scaled lean (`0` upright in hover → `-0.91` prone at cruise).
   - Add clean touch controls on `/crossing` (left thumbstick drag for move + right drag for 360° look + `Climb`/`Descend`/`Strike` touch buttons) and update accessible instructions/copy.

### E. Explicit Deletion & Caller-Cleanup Manifest
1. **Deleted subsystems**:
   - Voting: `src/app/api/vote/`, `src/app/api/results/`, `src/app/results/`, `src/app/privacy/`, `src/server/`, `src/lib/vote/`, `src/ui/vote/`, `scripts/check-vote-build.mjs`, `vitest.pg.config.ts`, `test:pg` in `package.json`, vote analytics stages in `src/lib/track.ts`.
   - Gesture Lab: `src/game/gesture/` (after moving `project`/`aimFrameFrom` to `src/game/screenProject.ts` for `CombatTarget.tsx`), `src/game/gestureCtx.ts`, `src/game/gestureLog.ts`, `src/ui/gesture/`, `src/ui/labSwitch.ts`, `src/world/DrawProbe.tsx`, `src/world/GestureRibbon.tsx`, `src/world/GestureTrack.tsx`, `src/world/HeroTrail.tsx`.
   - Multi-control picker & legacy trackpad/classic-thumb: `src/ui/controls/`, `src/ui/LazyControls.tsx`, `src/ui/SheetLost.tsx`, `src/ui/FlowHud.tsx`, `src/ui/FlowWelcome.tsx`, `src/ui/SimpleTrackpadHud.tsx`, `src/ui/TrackpadSettings.tsx`, `src/ui/useTrackpad.ts`, `src/ui/useFlowTrackpad.ts`, `src/ui/useSimpleTrackpad.ts`, `src/ui/useCruiseCapture.ts`, `src/ui/trackpadWindow.ts`, `src/ui/trackpadPill.ts`, `src/ui/hoverPress.ts`, `src/ui/ControlsHint.tsx`, `src/ui/HintSlot.tsx`, `src/ui/hintQueue.ts`, `src/ui/hintSteps.ts`, `src/ui/TapControls.tsx`, `src/ui/MoreControls.tsx`, `src/ui/PhoneFlight.tsx`, `src/ui/useClassicThumbs.tsx`, `src/game/trackpadFlight.ts`, `src/game/flowFlight.ts`, `src/game/controlTypes.ts`, `src/game/thumbFlight.ts`, `src/game/thumbGate.ts`, `src/game/adaptiveThumbs.ts`.
   - Retired models & blaster skin: `public/models/suit.glb`, `public/models/arm-cannon.glb`, `src/world/ArmCannon.tsx`, `src/world/blasterSkin.ts`, `src/world/blasterWeights.ts`, `src/world/cannonRuntime.ts`.
2. **Surviving callers cleaned explicitly**:
   - `src/game/commandKeys.ts` & `src/ui/BattleHud.tsx`: remove `controls/family` & `controls/keysPref` imports (digit `1` always triggers Rebuke).
   - `src/ui/CombatTarget.tsx`: import `project`/`aimFrameFrom` from `@/game/screenProject`.
   - `src/game/presentation.ts`: inline `FACING_PATH`/`FACING_AIM`.
   - `src/game/FlightPresentation.tsx`, `src/game/pilotFlight.ts`, `src/game/Player.tsx`, `src/game/runtime.ts`, `src/world/Scene.tsx`: remove all Gesture Lab, trackpad profile, and classic-thumb branches (keeps `Player.tsx` well under 200 lines!).
   - `src/game/shooterShots.ts`, `src/game/shooterStep.ts`, `src/world/shotBody.ts`, `src/world/suitBlaster.ts`: replace `shotDirOf(s)` with `s.aim.dir`.
   - `src/game/edgeTurn.ts`: keep only twin-stick edge rest (drop `trackpadFlight` / `sustainedEdges`).
   - `src/ui/StatusBanner.tsx` (new, <45 lines): replaces `HintSlot.tsx` + `ControlsHint.tsx` to render nearby tablet `Read` button, boundary `limitHint`, `canLand`/`descendBlocked` cues, and 4 s toast auto-clear.
   - `src/ui/FlightFeel.tsx`: strip `PhoneFlight`/`touchScheme` and mount cleanly in `Experience.tsx` (or keep brake button + speed readout).
   - `src/ui/Experience.tsx`, `src/ui/TouchControls.tsx` (new focused `useDesktopLook.ts` replacing `useTrackpad.ts`), `src/ui/TestPanel.tsx`, `src/ui/ShooterHud.tsx`, `src/ui/ShooterSettings.tsx`, `src/ui/TouchSettings.tsx`, `src/ui/useAudio.ts`, `src/ui/useFieldGuide.ts`, `src/game/limitCopy.ts`, `src/game/touchFlight.ts`, `src/ui/useTwinStick.ts`, `src/ui/TouchCluster.tsx`, `src/ui/ClusterFace.tsx`: updated for the single simplified store & control model.
3. **`src/game/store.ts` (`CONTROLS_VERSION = 7`)**:
   - **Retained persisted keys**: `checkpoint`, `camera`, `quality`, `reduced`, `muted`, `discovered`, `lookSensitivity`, `heroPoses`, `shooter`, `aimAssist`, `controlsVersion`, `autoFire`, `touchLook`, `touchAim`, `lookAccel`, `edgeRest`, `invertY`, `flipSides`, `controlSize`, `controlOpacity`, `flyWhereILook`, `homeTipSeen`.
   - **Removed keys & helpers**: `controlLab`, `touchScheme`, `trackpadSteering`, `desktopMode`, `trackpadFlying`, `sustainedEdges`, `reverseScroll`, `cruiseSpeed`, `flowIntroSeen`, `aimToggle`, `aimButton`, `tapControls`, `hintProgress`, `coach`, `voteOpen`, `voteNudge`, `controlsOpen`, `ControlFields`, `overrideControlFields`, `saveControlFields`.
4. **`src/config/securityHeaders.ts` & `scripts/check-first-load.mjs`**:
   - Keep `/(.*)` security headers; drop `/api/:path*` and `/results` groups.
   - Keep landing first-load check (`SCENE`, `SHOOTER`, `TOUCH`, `GUIDE` + no-reintroduction guards) and ratchet budget cleanly after `next build`.
5. **Lean test safety net (~18 files instead of 354)**:
   - Keep & update: `motion.test.ts`, `momentum-flight.test.ts`, `navigation.test.ts`, `persistence.test.ts`, `blade-reach.test.ts`, `banish.test.ts`, `sword-string.test.ts`, `warden-attacks.test.ts`, `hit-reaction.test.ts`, `counter.test.ts`, `hermon-relief.test.ts`, `crossing-flight.test.ts`, `crossing-terrain.test.ts`, `crossing-camera.test.ts`.
   - Rename/add: `vote-headers.test.ts` → `security-headers.test.ts`, new `ground-feet.test.ts`, new `smoke.spec.ts`, rewritten `accessibility.spec.ts` covering `/` and `/crossing`.

## 3. Observable Acceptance Checks
1. `pnpm typecheck && pnpm test && pnpm build && node scripts/check-first-load.mjs` all exit 0.
2. Production browser check (`next start` + Chrome + visual screenshot inspection):
   - `/` landing has no vote/controls-demo note.
   - Archangel spawns standing on Mount Hermon stone with both sandals visibly flush on top of the stone (screenshot verified).
   - 360° look (pointer-lock + drag/Arrow fallback), `WASD` walk/fly, `Space` takeoff/climb, `C` descend/land, `Shift` hold-surge, `Left-click`/`F` strike, `Right-click`/`V` guard, `B` brake all work cleanly.
   - `Esc` / Pause opens a menu with working `Resume`, `Restart`, and `Exit to Title` on both `/` and `/crossing`; `Exit to Title` immediately restores the threshold dawn scene behind `Landing`.
   - `/crossing` starts in stable hover, turns 360°, intercepts from any angle, reaches both endings, and supports pause/exit cleanly.
   - `pnpm test:a11y` reports 0 WCAG AA violations on `/` and `/crossing`.
3. Hardware caveat recorded honestly: physical iPhone Safari validation remains untested until played on device.

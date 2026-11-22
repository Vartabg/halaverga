# EGM Design Review Report — Hermon Core Reset

- **Plan**: `docs/plans/2026-11-22-hermon-core-reset.md` (Rev 1 reviewed → resolved in Rev 2)
- **Baseline**: `codex/hermon-oath-pass` (`fbf267f`), with `codex/archangel-design` (`1fe2ae5`) verified clean-mergeable
- **Reviewer**: Independent fresh-context read-only subagent (`8d503bf7-f091-47a5-a301-57c96cca05e9`, `research` type, no parent conversation attached)
- **Completion evidence**: Completed full read of plan + 26 source/config files and reported 7 concrete material blockers + 4 optional improvements + verified clean areas.

## Findings & Dispositions

| # | Finding | Severity | Disposition | Resolution in Rev 2 |
|---|---|---|---|---|
| 1 | `groundFeet` single offset on `toe_l/r` floats sandals ~7 cm; `CLEARANCE.margin` is `0.04` (not `0.06`); running before `followBody(springs)` ignores damped poses; `suitAnimation.ts` legacy `REST_SOLE` conflicts. | Material | **Accepted** | Per-joint local sole offsets (`-0.0865` foot, `-0.0173` toe); run `groundFeet` *after* `followBody` + `updateMatrixWorld`; skip legacy `REST_SOLE` lift on skinned rigs; target `1.025 m` below capsule center on terrace. |
| 2 | Deletion list left ~25 surviving callers broken, dropped `KeyB` brake (`FlightFeel` inside `ControlsHint`) and tablet `Read`/limit cues (`HintSlot`), listed nonexistent `src/lib/voteSwitch.ts`, and proposed replacing 68-line `pointerMode.ts`. | Material | **Accepted** | Added explicit caller-cleanup manifest; moved `KeyB` to `useInput.ts`; added slim `StatusBanner.tsx` for tablet `Read`/cues/toast clock; extracted `screenProject.ts`; kept `pointerMode.ts` & `cannonContract.ts`; dropped `test:pg`. |
| 3 | `KeyC`/`KeyF` collision in `shooterKeys.ts`/`runtime.ts`; `SHIELD.mouse` didn't exist; right-click still triggered ADS; `Space` in air triggered land; `KeyC` lacked `descendUsed` latch; `TouchCluster` lacked `Guard` and collided with `BattleHud` `Strike`. | Material | **Accepted** | Added `SHIELD.mouse = 8`; remapped `shooterKeys.ts` (`KeyF` strike, right-click `SHIELD.mouse`, drop right-click ADS); unified `Space`/`KeyC` with `rise`/`descend`/`descendUsed`; made `Shift` hold-to-surge; updated `TouchCluster` (`Strike` + hold `Guard`) and removed duplicate touch `Strike` in `BattleHud`. |
| 4 | Pointer lock on unmounted play surface fails on `Ascend`/`Take wing`; `/crossing` lacked `pointerlockchange` and `exitPointerLock`, breaking `Esc` under pointer lock. | Material | **Accepted** | Lock synchronously on always-mounted `<main>` during `enter()` and on unlocked surface click; add `pointerlockchange` + `unlockExpected` + `exitPointerLock` to `Crossing.tsx`. |
| 5 | `/crossing` hover-start vs `ARRIVAL = 8.1 s`, `-Z`-locked `w.z <= p.z + 3` reach check, `CrossingActors` face-down hover lean/north-locked yaw, and missing touch fly/climb controls. | Material | **Accepted** | Raised `ARRIVAL` to `11.5 s`; made `withinReach` heading-agnostic (`distance <= REACH && clearApproach`); oriented `CrossingActors` by `flight.yaw` with speed-scaled lean; added touch twin/climb/descend/strike controls on `/crossing` + pass bounds in `course.ts`. |
| 6 | Six persisted `store.ts` keys unclassified; `Exit to title` left `<Physics paused>` background frozen at old combat spot. | Material | **Accepted** | Classified all 6 keys (`controlsVersion`, `lookAccel`, `edgeRest`, `flyWhereILook` kept; `aimToggle`, `aimButton` removed); synchronous runtime/battle reset + `RigidBody` sync on `poseEpoch` while paused. |
| 7 | Nonexistent test filenames in manifest; high `turnG = 85` with `turnCost = 0.3` stalls speed in `momentum-flight.test.ts`; `accessibility.spec.ts` tested deleted controls. | Material | **Accepted** | Corrected exact test filenames; lowered `FLIGHT.turnCost` to `0.12` and updated `momentum-flight.test.ts`; scheduled rewrite of `accessibility.spec.ts` + new `smoke.spec.ts` and `ground-feet.test.ts`. |

## Remaining Limitations
- Physical iPhone Safari touch/orientation feel and VoiceOver checks cannot be automated on macOS and remain for Garo's physical-device check.

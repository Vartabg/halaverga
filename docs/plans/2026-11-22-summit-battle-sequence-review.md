# Independent EGM Design Review — Summit Battle Sequence Plan (Rev 1)

**Reviewer**: Fresh-context read-only subagent (`85efe970-601f-444e-a70e-730476955469`)
**Verdict on Rev 1**: REVISE — all 7 Material Blockers & 5 Optional Improvements incorporated into Rev 2.

## Material Blockers Identified & Resolved
1. **Paused Reset Race on `Exit to title`**: Handle `banish.resetRequested` unconditionally at the top of `Shooter.tsx` `useFrame` (even while `paused === true`), clear `SealedGround.tsx` rings before `if (game.paused) return`, and add `&& epoch.current === runtime.poseEpoch` to `CameraRig.tsx:39`.
2. **Victory Modal Pointer-Lock Trap & `PauseCard` Collision**: Store `victoryDismissed` on `BattleState`, call `pause()` when Victory opens, suppress `PauseCard` in `Experience.tsx` whenever BattleHud's Fallen or Victory modal is open, render Victory `<Modal>` before `if (paused) return null`, advance `bannerT` & `victoryDelay` whenever `!paused` (even while grounded), and pass `onEnter` into `BattleHud` for both Victory and Fallen actions.
3. **Frame Ordering & Dual Victory Writers**: Remove victory trigger from `stepBattle` (`stepWaves` is the sole writer), preserve dying slot during `waveDelay` so `advanceDrones` emits `'burst'`, call `buildTargets(runtime.shooter)` right after `stepWaves` spawns a wave so `EliteGuard.tsx` has fresh coordinates on frame 0, and update wave/banished counts inside `stepWaves`.
4. **Chief Warden 3rd Armor Ring Overlap**: Space `EliteGuard.tsx` torus arcs by `n * (Math.PI * 2 / bands) + .45` with `Math.PI * .56` arc length.
5. **Terrain / Collider Clearance**: Pull Wave 1 flanks inward/north to `(-12, 29, 37)` and `(12, 29, 37)` (`r = (3.5, 1.0, 2.5)`); lift `spawnWaveSlot` start height above `heightAt(x, z) + 12` and verify midpoint terrain clearance.
6. **200-Line Module Limit (`drones.ts`)**: Remove dead `respawn()` from `drones.ts` and keep wave spawning/reset logic inside `src/game/waves.ts`.
7. **Bundle Boundary & Landscape Wave Label**: Enforce strict `waves.ts -> celestialBattle.ts` dependency direction and keep `.chapter` visible under `@media (max-height: 500px)`.

## Optional Improvements Adopted
1. Reset per-slot Warden tactical timers/counters (`cool`, `turns`, `streak`, `fierce`, `navSet`, `navLost`, `relocate`, `engage`, `wounds`) and clear `wardens.bolts` on wave spawn.
2. High-contrast obsidian plate for `[data-testid="wave-banner"]` (WCAG AA compliant, clears `.hint` and `.elite`, no opacity fade under `prefers-reduced-motion`).
3. Rename legacy canyon patrol IDs (`canal-mid`, `viaduct-gap`, etc.) to Hermon summit names and replace legacy `'Return to Earth' / 'ruins of tomorrow'` copy in `src/app/manifest.ts`.
4. Align Fallen `retry()` in `BattleHud.tsx` with Victory's `Fight again` via `onEnter` + `resetFlightToThreshold()`.
5. Cover paused reset, terrain-cleared fly-ins across varied player positions, and grounded `victoryDelay` + `victoryDismissed` in `tests/waves.test.ts`.

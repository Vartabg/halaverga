# Summit Battle Sequence & Legacy Scene Cleanup — Plan (Rev 2)

**Date**: 2026-11-22
**Branch / Worktree**: `codex/hermon-core-reset` (`/Users/vartny/.codex/worktrees/hermon-core-reset/halaverga`)
**Status**: Rev 2 — all 7 EGM design review blockers & 5 optional improvements resolved; ready for execution.

---

## 1. Decision Record (Accepted / Rejected / Open)

- **Accepted (Garo, 2026-10-21 & 2026-11-22)**:
  - Mount Hermon at dawn in the days of Jared (1 Enoch 6): Archangel protagonist vs. fallen Watchers antagonists.
  - Unified Option-A 3rd-person 360° controls, grounded sandals (`groundFeet.ts`), Pause/Restart/Exit to title.
  - **Option A Fighting Sequence — 3-Wave Summit Battle → 1v1 Chief Warden Boss** over the Mount Hermon Oath Stone, keeping the snappy aerial sword dive/3-cut chain + shield guard/parry + slow-mo counter.
  - One clear, focused entry point and scene with zero mystery shepherd NPCs below.
- **Rejected (Garo, 2026-11-22)**:
  - The Cloven Arch two-shepherds / signal-fires escort route (`/crossing`).
  - Dead village/villager files and legacy `'Return to Earth' / 'ruins of tomorrow'` metadata copy.
- **Open / Deferred**:
  - Physical iPhone Safari testing in both orientations.
  - Sequencing landing of `codex/archangel-design` + worktree cleanup to push `codex/hermon-core-reset` to `COMPLETE`.

---

## 2. Deletions & Cleanups

Delete:
- `src/crossing/` (all 24 files)
- `src/app/crossing/` (all 3 files)
- `tests/crossing-flight.test.ts`, `tests/crossing-terrain.test.ts`, `tests/crossing-camera.test.ts`
- `src/world/{Villager.tsx,villagerPose.ts,villageHouses.tsx,villageHouseData.ts,PaintedBlocks.tsx,paintBlocks.ts}`
- `src/ui/mountainEntry.module.css`

Keep:
- `src/world/hermonArch.ts`, `src/world/archData.ts` (actively used by `NearMassif.tsx` and `src/game/obstacles.ts`)
- `src/world/Village.tsx`, `src/world/villageCourt.ts` (Oath Stone terrace on `NearMassif`)

Clean legacy copy & IDs:
- `src/app/manifest.ts`: Replace retired `'Return to Earth'` / `'ruins of tomorrow'` with Mount Hermon at dawn copy.
- `src/game/dronePatrols.ts`: Replace legacy canyon names (`canal-mid`, `viaduct-gap`, `tower-orbit`, `north-avenue`, `east-basin`) with Hermon summit names.
- `src/game/banishState.ts`: `wardenName(5) = 'Chief Warden'`, `wardenName(7) = 'Cinder Cantor'`.
- `src/ui/Landing.tsx`: Single primary CTA (`Ascend Mount Hermon`), crisp 1 Enoch 6 battle premise (never include `GUIDE` markers checked by `scripts/check-first-load.mjs`).
- `src/ui/FieldGuide.tsx`: Remove `/crossing` section, describe the 3-Wave Summit Battle, retain exact USGS SRTM credit (`SRTM data courtesy of the U.S. Geological Survey`).

---

## 3. 3-Wave Summit Battle Design (Rev 2 — Blockers Resolved)

### Wave Roster & Verified Summit Coordinates (`MAX_DRONES = 8`, `ELITES = [5, 7]`)
- **Wave 1 — `WAVE I OF III` · `Break the Vanguard`** (`slots: [0, 1, 2]`, 3 Lesser Watchers):
  - `0` (`summit-center`): `c = (0, 27, 36)`, `r = (4.5, 1.1, 3.0)`
  - `1` (`summit-west`): `c = (-12, 29, 37)`, `r = (3.5, 1.0, 2.5)` (>10 m clear of Gate Stele at `-24, 48`, framed cleanly on mobile & desktop)
  - `2` (`summit-east`): `c = (12, 29, 37)`, `r = (3.5, 1.0, 2.5)` (>10 m clear of Gate Stele at `+24, 48`)
- **Wave 2 — `WAVE II OF III` · `Silence the Cantor`** (`slots: [3, 4, 7]`, 2 Flankers + Ranged Warden `7` **Cinder Cantor**, 2 armor):
  - `3` (`gorge-west`): `c = (-17, 31, 26)`, `r = (4.5, 1.1, 3.5)`
  - `4` (`gorge-east`): `c = (17, 31, 26)`, `r = (4.5, 1.1, 3.5)`
  - `7` (`cantor-crest`): `c = (0, 38, 16)`, `r = (6.0, 1.2, 4.0)`
- **Wave 3 — `FINAL DUEL · WAVE III` · `Cast down the Chief Warden`** (`slots: [5]`, 1v1 Boss **Chief Warden**, 3 armor):
  - `5` (`oath-summit`): `c = (0, 34, 24)`, `r = (6.0, 1.2, 4.5)`
- Slot `6` (`reserve`) remains dormant (`PHASE.dead`, `hp = 0`). Total Watchers = `7` (`BATTLE.goal = 7`).

### Exact State, Frame Order & Reset Guarantees
1. **Strict bundle boundary**: `waves.ts -> celestialBattle.ts` ONLY (`celestialBattle.ts` imports NO `waves.ts`, `drones.ts`, or `massifData.ts`, protecting the landing first-load bundle budget).
2. **`BattleState` (`src/game/celestialBattle.ts`)**:
   - `BATTLE.goal = 7`, `wave: 0`, `waveDelay: 0`, `waveKilled: 0`, `waveTotal: 3`, `waveTitle: 'Break the Vanguard'`, `waveLabel: 'WAVE I OF III'`, `banner: ''`, `bannerT: 0`, `victoryDelay: 0`, `victoryDismissed: false`.
   - Remove premature `b.status = 'victory'` from `stepBattle`; `stepWaves` is the **sole authoritative writer** of `b.status = 'victory'`.
3. **No infinite respawning (`src/game/drones.ts` stays ≤ 185 lines)**:
   - Remove dead `respawn()` from `drones.ts`; set `sim.respawnAt[i] = Infinity` in `PHASE.dying -> PHASE.dead`.
   - `createDroneSim(s)` activates Wave 1 slots `[0, 1, 2]` in `PHASE.patrol` and initializes `[3, 4, 5, 6, 7]` dormant (`PHASE.dead`, `hp = 0`, `respawnAt = Infinity`).
4. **Terrain-safe wave spawning & reset (`src/game/waves.ts`, ≤ 140 lines)**:
   - `resetDroneWaves(s, sim)` resets `[0, 1, 2]` to Wave 1 summit patrol positions and `[3..7]` to dormant `PHASE.dead`.
   - `spawnWaveSlot(s, sim, ban, i, player, clear)`:
     - Computes destination `end = patrolPosition(PATROLS[i], 0)`.
     - Searches candidates `k = 0..7` using `flyInStart(end, player, k, start)`, lifting `start.y = Math.min(95, Math.max(end.y + 18, heightAt(start.x, start.z) + 12))` AND checking midpoint height `(start.y + end.y) * 0.5 > heightAt((start.x + end.x) * 0.5, (start.z + end.z) * 0.5) + 6` AND `clear(start, end)`.
     - Activates slot in `PHASE.arriving` (`flyDur = 1.6 s`), emits `'arrive'`, and resets per-slot Warden tactical fields (`cool = 0.8`, `turns = 0`, `streak = 0`, `fierce = 0`, `navSet = 0`, `navLost = 0`, `relocate = 0`, `engage = 0`, `wounds = 0`, `armor = armorFor(i)`, `mode = MODE.free`).
   - `stepWaves(b, ban, s, sim, player, dt, paused, clear)`:
     - Always ticks `b.bannerT` and (when `b.status === 'victory' && !b.victoryDismissed`) `b.victoryDelay` while `!paused` (independent of `flying`, preventing grounded deadlock).
     - Syncs `b.waveKilled`, `b.waveTotal`, `b.banished` every unpaused frame (counts alive slots in current wave so HUD stays accurate even after landing).
     - Never overwrites a `PHASE.dying` slot during `waveDelay` (`1.8 s` before Wave 2, `2.0 s` before Wave 3), letting `advanceDrones` emit `'burst'` cleanly after `0.08 s`.
     - Restores `+1` Ward (capped at `BATTLE.ward = 3`), clears `b.bolts` & `ban.wardens.bolts`, spawns next wave, and calls `buildTargets(s)` immediately so `EliteGuard.tsx` never reads 1-frame stale coordinates.
     - On Wave 3 clear: sets `b.status = 'victory'`, `b.victoryDelay = 1.6`, `b.banner = 'THE WATCHERS ARE CAST DOWN'`, `b.bannerT = 3.5`.
5. **Paused Reset on `Exit to title` (`Shooter.tsx`, `SealedGround.tsx`, `CameraRig.tsx`)**:
   - At the VERY TOP of `Shooter.tsx` `useFrame` (running even when `game.paused === true`):
     `if (banish.resetRequested) { resetDroneWaves(runtime.shooter, parts.sim); buildTargets(runtime.shooter); resetBattle(runtime.shooter.stats.kills); resetBanish(banish, runtime.shooter); resetSlowMotion(); resetCounter(); }`
   - In `SealedGround.tsx`: clear rings when `battle.clock < state.clock` *before* `if (game.paused) return`.
   - In `CameraRig.tsx:39`: add `&& epoch.current === runtime.poseEpoch` so `Exit to title` snaps the camera back to the Oath Stone immediately.
6. **Boss Armor & Ring Rendering (`encounter.ts`, `eliteCombat.ts`, `EliteGuard.tsx`)**:
   - `armorFor = (i: number) => i === 5 ? 3 : i === 7 ? 2 : 0`.
   - `eliteCombat.ts`: `if (b.armor[i] < armorFor(i) && !counter)` — opener breaks 1st layer; remaining layers require defending an attack and landing a counter.
   - `EliteGuard.tsx`: Torus arc `Math.PI * .56`, rotated by `n * (Math.PI * 2 / bands) + .45` so 3 armor rings sit cleanly at 120° and 2 rings at 180°.
7. **Victory & Fallen Modals + Wave HUD (`Experience.tsx`, `BattleHud.tsx`, `BattleHud.module.css`)**:
   - Pass `onEnter` and `onBattleModalChange` (or read non-persisted `battleModal` flag in `useGame` store, never in `PERSISTED_KEYS`) so `Experience.tsx` suppresses `PauseCard` whenever Fallen or Victory modal is open.
   - In `BattleHud.tsx`:
     - When `status === 'victory' && !victoryDismissed && victoryDelay <= 0`: call `pause()` (releasing pointer lock cleanly!) and render Victory `<Modal>` *before* `if (paused) return null` with **Continue free flight** (`battle.victoryDismissed = true; onEnter()`) and **Fight again** (full reset to Wave 1 + `resetFlightToThreshold()` + `onEnter()`).
     - Fallen `retry()` uses the exact same full reset + `onEnter()`.
     - Render `[data-testid="wave-banner"]` with high-contrast opaque obsidian plate (`#14111df2`, ivory/gold text, `role="status"`), clearing `.hint` above and `.elite` below.
     - Keep `.chapter` (`WAVE I OF III`) visible under `@media (max-height: 500px)` for landscape phones; drop redundant faint desktop `.legend` inside `BattleHud.tsx`.

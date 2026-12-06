# Approved first flight

Fly Mount Hermon at dawn in the days of Jared. First light catches the snow and limestone, stars fade above the summit, and mist lies over the plain. 1 Enoch 6 places the Watchers’ descent and oath here. The playable pass, sanctuaries, tablets and characters are fiction. [Source and design decisions](2026-11-19-hermon-oath-pass.md)

**The Cloven Arch** follows two shepherds carrying a warning from the summit. Fly down the pass, read the snow hollow or exposed shoulder and intercept the Watcher before it reaches the arch. The travelers’ actions and the distant camp show the outcome. Both endings are available through a text account. **Ascend Mount Hermon** opens free flight from the Threshold, through the lower gorge and Cloven Arch, to the high sanctuary. Five tablets quote individually cited passages. The western tablet recounts the binding in Dudael from 1 Enoch 10:4–5.

Free flight supports walking, lift, surge, hover and cancellable assisted landing. The free-cursor trackpad and one-thumb Fly control are the desktop and touch defaults. Keep the keyboard, alternative flight controls and player-controlled heading. Use one camera writer per scene. Preserve settings and the safe landing checkpoint across visits. Provide HTML instructions, a textual route, keyboard access, reduced motion and scene recovery. Pause when hidden and clear touches on rotation.

In both default flights the pilot takes wing into a hover. Held movement controls supply thrust and releasing them flares to a stop. In Cloven Arch, flying forward off the ridge starts the Watcher's pursuit. On a standard gamepad the left stick moves, the right stick looks, the bumpers change altitude and X strikes. [Pilot control decision](2026-12-06-pilot-control.md)

Use Next.js, TypeScript, R3F/Three.js WebGL2, Rapier, CSS Modules and Zustand. The flight surface and its collision geometry come from the same authored terrain. Surveyed regional elevations supply the distant ridges. [Terrain provenance](../art/hermon-sky/PROVENANCE.md)

Target 60 fps on iPhone 15-class Safari with a stable 30 fps fallback. Record the device, five-minute workload, p50 and p95 frame times and stalls. Check landing cancellation, rotation, pause, keyboard, VoiceOver, zoom, reduced motion and contrast. Report physical iPhone and browser-emulation results separately.

## Historical control decisions

The following dated entries preserve the playtests and Garo’s decisions from September 2026. The current controls are described in the in-game Field guide and the [project README](../../README.md).

### User correction · 2026-09-11

The user uses Chrome on their phone. Chrome on iPhone is now the primary mobile review target. The original split controls and Surge button above are superseded by [the one-thumb control revision](thumb-controls.md).

The user subsequently confirmed that the observed phone session was Safari. Safari is the current device-review target; Chrome remains supported.

### Desktop controls · 2026-09-24

Garo reported the desktop controls broken after the suit blaster work and asked for the ones he had before the gun. The desktop default is the free-cursor trackpad from 7945430 again: click the open scene to lift and cruise, move the pointer to steer, hold near an edge to keep turning, two-finger scroll changes speed, click again to brake and hover, drag while hovering to look, aim at a flat surface and click Land; WASD/arrows/R/F/Space/Shift/Escape/E on the keyboard. The one change for shooting, blaster on: while hovering or on the ground a click fires and a drag looks, so W or Space starts flying (Space from the ground). Phone twin-stick controls stayed touch-only until 2026-09-26 (below). Details: [DECISIONS.md](../DECISIONS.md) and [the shooter plan](2026-09-22-shooter.md#controls).

### Turning · 2026-09-25

Garo: "a problem i'm having is doing a 360 deg turn with the character when flying. also there needs to be an easier way to switch between different methods in lab. also is there a way to get feedback from public by putting this out and having a poll or vote?" The 360 was hard in every mode: Phone Standard (one look swipe turned less than half a circle), Desktop Standard (the edge-hold turn faded and stopped), Lab Draw and Conduct (no way to wrap all the way round) and Lab Brush (each stroke carved only part of a turn).

- **Phone Standard** (twin sticks, the default until 2026-09-26; now the opt-in Two thumbs): look acceleration is on by default, so a fast swipe turns further (a 350 px swipe in 200 ms turns about 270°, was 104°) while slow aiming is unchanged. A thumb that arrives fast at the outer edge, or at the other band (a thin strip on the stick-zone line in landscape, the opposite screen edge in portrait), and rests there keeps turning (two bands, so left and right both work); a flick that stops mid-pad never does (review 2026-09-25). On a narrow portrait phone fast swipes turn further again (the extra gain scales with 700 px / width). One-thumb: a thumb near the edge keeps turning (at 3.5 rad/s until 2026-09-26; main's 1.5 rad/s since).
- **Desktop Standard**: the edge hold keeps turning for as long as it is held. Hovering the header keeps the cruise going but holds the view still (the lab bar and the header buttons sit inside the top edge band, review 2026-09-25), a side exit from the window keeps turning for up to 6 s, and a top or bottom exit flies straight after 1 s.
- **Conduct**: a finger in the outer 10% turns at up to 4.2 rad/s (about 1.6 s per 360) and wraps without limit; the centre stays precise.
- **Draw**: draw a circle to turn around; a spring drawn upward climbs as it turns.
- **Brush**: a big loop (radius 70 px or more) is a whirl that spins you round (360 in about 1.3 s), even around drones, and its ink turns pink before release; same-direction swipes stack into one turn (240 px is a full swipe, so four make 360 in any orientation).
- Travel follows fast view turns (carve), so the hero does not skid sideways after a quick turn. The body banks a little more into fast turns.
- Reduced motion: every rate-driven turn stays at 2.5 rad/s or less, bank and the whirl spin are off, and look acceleration is off. Direct drags follow the finger 1:1.
- **Lab switcher**: a one-tap Standard · Draw · Conduct · Brush bar at the top of the screen during play, plus keys 1-4 on a desktop. It never pauses. The pause card and Flight settings keep the full picker and the rating.
- **Public feedback**: an anonymous in-game vote card after trying styles (favorite plus optional 1-5 ratings), with results at `/results`. See [voting.md](../voting.md).
- Measured 360 times (node math on the real modules, `tests/turn-360.test.ts`): twin 0.75 s landscape and about 1.1 s portrait, one thumb 1.80 s (until 2026-09-26; main's 4.19 s from the rest since, 3.5 s after a slide to the edge), desktop 1.47 s, Conduct 1.62 s, Brush whirl 1.30 s and four stacked swipes 2.07 s, Draw 1.70 s once the hero reaches the circle (3.3-3.6 s from pen-down, because the first 150° of the line fly as before). None of this has been felt on the iPhone, a Mac trackpad or a windowed browser yet. Snap turns are not built; they are a follow-up that needs Garo on the device.

### One-finger flight back · 2026-09-26

Garo's post-mortem: the one-finger flight from the start was the part he liked; the shooting and the drones made it "go haywire" and he got "stuck and can't turn back around". His decision: "bring back one-finger flight as the phone default, with shooting as tap-a-drone on top, and remove the friction and speed cap from flight". One change for him to judge on his iPhone:

- **Phone Standard** is main 7945430's one thumb again (controls version 6; Two thumbs is the opt-in): hold to lift and cruise, slide to aim, drag farther for speed, hold near an edge to keep turning at 1.5 rad/s (about 4.2 s per 360), release to hover; a second contact is left move / right look. Verified against 7945430 and the drift restored (edge zone, rate, no slew, no carve, no Fire owner).
- **Tap a drone to blast** (the Lab's pick and aimed 3-shot burst): a quick tap, a second finger's tap while flying; empty space does nothing. No Fire or Aim button, no auto-fire, no crosshair on classic touch.
- **Shooting is out of the flight path on every device**: no look friction (only the ADS zoom gain), no hip-fire speed cap; ADS hover stays for a held Q.
- Desktop is unchanged from the 2026-09-24 restore. Details: [DECISIONS.md](../DECISIONS.md), [touch-controls.md](../touch-controls.md).

### Limits: easier to get away from an edge · 2026-09-28

Garo: "moving around the map needs to be better and easier, especially when I reach certain limits and fail to reverse course." The desktop default is unchanged in what an input does in open air; near a limit:

- **The edge hold turns, and the screen says so.** Desktop (free cursor): EDGE AHEAD · MOVE CURSOR TO SIDE the first time an edge cue ends, then just EDGE AHEAD; slide or arrows profile: EDGE AHEAD · SLIDE OR ARROWS TO TURN. The sky says SKY LIMIT · DIVE OR TURN, the water WATER BELOW · PULL UP, a hill or facade SOLID AHEAD · TURN. The cue starts when a limit is within 2.5 s at the closing speed (about 20 m at cruise, up to 85 m at surge), or under 12 m.
- **A pinned suit turns itself toward open air**, hands-off, at 2 rad/s (2.6 at surge): away from a wall, up out of the water, down out of the sky, away from a hill or facade. It judges where you are trying to go, not where the nose points, so backing away with S or skimming along an edge is left alone. Any turn you make (the cursor at a window edge, the arrows, a held thumb, slide-look) and a held trigger always win. Nothing changes farther than a few metres from a surface.
- **One soft stop** (30 m/s2, was 65): a 34 m/s approach eases to rest over 1.1 s starting 20 m out, at the same stop points as before.
- **The district faces show** as grids that fade in from 30 m (cruise) to 60 m (surge), full inside half of that; the floor and the sky face only while their own cue is on.
- Desktop keys and the cursor are otherwise untouched, and shooting never touches flight. Numbers and the measured before/after are in [DECISIONS.md](../DECISIONS.md); everything here is node math on the real modules plus the desktop browser specs, none of it felt on the iPhone or a trackpad yet.

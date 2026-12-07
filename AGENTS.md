# Halaverga

Browser-first flight playtest. Restart (Garo, 2026-12-07): after the later Hermon builds he said "this game is so trash, I miss what it was back in early/mid October" and chose to restart from this Oct 6 build (a97810ab). The target is what he named: cruise flying (click to cruise, pointer steers, scroll for speed), the dark drowned city and the simpler fight. Later work comes back one piece at a time, only when he names it, one change per phone test. Hero (Garo, 2026-12-07, "Keep the explorer"): the human explorer stays the player; no angel and no Enoch story in the drowned city. Next agent: read docs/HANDOFF.md first. Approved setting: fictional modern hillside city destroyed in 2033, visited in 2113. Since 2026-10-06 (Garo) the city is ruins, not damaged buildings: nothing may look habitable, no sunlight reaches it (ash overcast, no sun disc), the water is poison and plants are dead. See docs/plans/2026-10-06-open-world.md. Prioritize satisfying assisted flight, iPhone Safari in both orientations, stable cameras, minimal accessible interface, and source/fiction distinctions.

Use task-lifecycle linked worktrees. Keep modules under 200 lines. One authoritative camera writer; movement updates stay outside React state. Every Canvas needs an error boundary and context-loss handling. Never load credentials or commit secrets. Run type checks, movement tests, production build, browser and accessibility checks before task-lifecycle finish. Record physical-device checks honestly; emulation is not iPhone validation. Follow the approved plan in docs/plans/first-flight.md.

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

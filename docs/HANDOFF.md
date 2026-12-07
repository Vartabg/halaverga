# Handoff — October restart (2026-12-07)

Read this first if you are picking up Halaverga from here.

## Where things stand

- **This branch** (`codex/october-return`) is the live line of work. It is the Oct 6 drowned-city build (a97810ab) plus a Next.js security bump (16.3.8 → 16.4.5) and the restart note in `AGENTS.md`. Commit a1c6955 records `main` as merged with `-s ours`, so the tree is still the Oct 6 build.
- **Not on `main`, not in production.** `main` is edfb283 (the Hermon fight). Production is unchanged. Nothing goes to `main` or production without Garo's yes in chat.
- **Garo is playing the Oct 6 build now.** Wait for him to name the first thing that bugs him.

## What Garo said and chose

| Question | His answer |
|---|---|
| Later Hermon builds | "this game is so trash, I miss what it was back in early/mid October" |
| What he misses | Cruise flying, the dark drowned city, the simpler fight |
| Which build | "Oct 6 drowned city" (after replaying Oct 6 and Oct 9) |
| Path back | Restart from Oct 6 |
| Hero | "Keep the explorer" (no angel, no Enoch story) |

**Not decided:** whether anything from later work comes back. Ask; do not assume.

## How to work here

1. One change per phone test. Make only the one thing he names, then give him a preview link.
2. Use task-lifecycle: work in this worktree (`~/.codex/worktrees/october-return/halaverga`), finish with `agent-task finish`.
3. If the push is held at Right-of-Way, ask Garo before `--force-precedence`; his yes counts for one push.
4. Phone link: `scripts/hand-deploy.sh preview` (runs both gitleaks scans), then a share link from the Vercel MCP `get_access_to_vercel_url` (team `garo-vartabedians-projects`, links last 23 h).
5. No demo videos: give him a playable link and let him test.
6. Emulation is not iPhone validation; say so honestly.

## Other pushed branches (kept, not active)

| Branch | Commit | What it is |
|---|---|---|
| `codex/pilot-quiet-screen` | 32742fa | Dec 6 build + quiet screen (text removed, vote hidden) |
| `codex/hermon-pilot-control` | 6a36174 | Dec 6 pilot control build |
| `codex/hermon-flight-objectives` | 695c588 | Dec 6 objectives |
| `codex/hermon-core-reset` | f227fa1 | Hermon core reset |

## Preview links (expire)

- Oct 6 replay (this build, before the restart commits): `halaverga-flight-keu9z6omf`, link expires about 12:55 PM on Dec 8.
- Oct 9 replay: `halaverga-flight-9tfx6bal1`.

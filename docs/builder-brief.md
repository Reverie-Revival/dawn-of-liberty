# Builder brief (read first, every chunk)

You are building one chunk of Dawn of Liberty, a free, original, family-friendly turn-based strategy game in the browser
(plain HTML/CSS/JS on canvas, no build step, no frameworks). The owner loves the current look (parchment cards, dark navy
panels with gold trim, hand-drawn map): keep it and make new things match it. Make it playable like a video game / board
game: cards, tokens, buttons, small animations, instant feedback, not walls of text.

Read: `CLAUDE.md`, `docs/decisions/2026-12-29-every-part-matters-plan.md` (what we are making and why),
`docs/decisions/2026-12-29-every-part-matters-chunks.md` (your chunk) and
`docs/decisions/2026-12-29-every-part-matters-contract.md` (the exact shapes: boards, tiles, goods rules). Pictures of the target
look are in the main folder's `scratchpad/plan-pictures/` (1 Treasury board, 2 Frontier board and letter); `mockup.html` there has their CSS.

**Nothing in the game may be removed.** Every law, order, act, good, meter, building, power, card and screen fact that exists today must
still be reachable when you finish. If you move something, say where it went.

Rules:
- Light laptop: no local servers, no long browser sessions. Hidden Chrome only for screenshots:
  `~/Documents/Enterprise/data/tools/headless-chrome --screenshot=/tmp/x.png --window-size=W,H --virtual-time-budget=9000 "file://$PWD/index.html?colony=virginia&seed=7&tutorial=off&years=2&screen=desk-treasury"`
  (see `src/game.js` near line 685 for test parameters). Look at screenshots with the Read tool. Sizes: 1280x800, 2860x1228, 820x1180.
- Tests: `jsc` only (`/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc`), `tools/tests/*.js`.
  Run `tools/stamp-versions.sh` after any script or style edit, then `tools/check.sh` until it passes. Add tests for new rules.
- Deterministic rules: no randomness in `sim.js`; all numbers live in `rules-data.js` with a comment saying why.
- No downloads or installs, no new libraries, no external assets, no network. No secrets, no personal details in files (public repo).
- Hard history (slavery, Native nations): no new text about it. Reuse words already on screen; list any new words you would want in your report.
- Real historical figures are allowed as our own cartoon portraits only; every historical fact needs a source check (mark `[verify]`).
- Old saves must keep working (see `DolSim.upgrade`).
- Only edit the files your chunk owns (named in the plan). If you must touch another, keep it minimal and say so.
- Commit locally with a clear message ending with the line `Co-Authored-By: Claude Sonnet 5.6 <noreply@anthropic.com>`. Do NOT push.
- Finish with a short report: what changed, what you tested (and what you could not), anything left, and files touched.

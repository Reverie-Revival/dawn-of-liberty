# CLAUDE.md - Dawn of Liberty

**Dawn of Liberty: The Thirteen Colonies** is a free, original, family-friendly, turn-based strategy game for the
browser, set in the thirteen American colonies from 1763 to the Declaration of Independence. Each player runs one
colony; everyone decides at once each year, then the year resolves together. History is the default track and
choices bend it. Live at https://reverie-revival.github.io/dawn-of-liberty/ (GitHub Pages serves `main`). The owner
playtests everything and is learning the code, so explain as you go.

This file is committed to a **public** repo: keep it free of personal details. Private notes (family, ages, how the
owner likes to work) live in Claude's memory and in `HANDOFF.md`, which is gitignored.

## Start of every session
1. Read `HANDOFF.md` (live state, what's waiting). In the first reply, say in one or two lines where things are.
2. `git status` and `git fetch`; flag anything unexpected, or HANDOFF claims that don't match what's on disk.
3. If the session's goal isn't clear, ask, then stay in that lane.

## How to talk
Plain language, answer first, define terms the first time. Post a one-line progress update between big steps.
End each task with: what changed, why it matters, what was checked, and one yes/no next step. Say plainly what
failed, was skipped or wasn't tested by hand. Recommend one option rather than listing many.

## How we build
- Design first: `docs/decisions/2026-12-24-game-design.md` is the design, `...-build-plan.md` the plan. Record big
  choices in `docs/decisions/`; park unbuilt ideas in `docs/ideas.md`.
- Plain HTML/CSS/JS on canvas, no build step, no frameworks. `index.html` and `style.css` at the root, scripts in
  `src/`, shared helpers in `shared/`. Settings and data tables at the top of each file, comments say why.
- **Deterministic rules:** `src/sim.js` + `src/rules-data.js` have no randomness except a seeded setup shuffle; same
  seed and same orders give the same game. No dice, little luck: comebacks are earned. No AI or language model.
- Every `<script>`/stylesheet carries a `?v=` fingerprint kept by `tools/stamp-versions.sh`; `tools/check.sh` fails
  if one is stale. `shared/app-update.js` reloads the iPad Home Screen app when it sees new files, so run the stamp
  script after any script or style edit.
- Original and kid-friendly always. **Real historical figures are allowed (1763 to 1776) as our own cartoon
  portraits**, never copied paintings or photos, never living people. No chat, accounts or stored personal data in
  round 1. Hard history (slavery, Native nations) is taught honestly in cards the owner reviews before they ship.
- Every historical fact needs a source check: the design doc's Verify list tracks what is still unchecked.
- Map data is Natural Earth (public domain), see `src/MAP-DATA.md`; rerun with `tools/map-data.js`.

## Testing (this is a light laptop)
`tools/check.sh` (syntax, PeerJS hash, version stamps, privacy scan, rules-engine robot games, map tests), scripted
terminal runs and a few hidden-browser screenshots are fine. No long browser sessions or local servers unless the
owner asks. Hidden Chrome only: `~/Documents/Enterprise/data/tools/headless-chrome` (never normal Chrome, never
`--help`). Open `index.html` in the owner's browser for the real playtest.

## Git
- Commit finished work to `main` locally with a clear message.
- **Pushing `main` publishes the live site**, and the owner tests from the live site: push each finished piece of
  work without asking (standing yes, 2026-12-27), after `tools/stamp-versions.sh` and `tools/check.sh` pass; run a
  code review for bigger changes (right after the push is fine); then check the live site. Never force-push, and
  never push half-built or failing work.

## Security hard rules (no session waives these)
- No secret values in any file, command, log, commit or reply.
- No personal details in committed files; this repo is public.
- Ask by name before downloading or installing anything. Outside code needs a review and goes unchanged into
  `shared/vendor/<name>/` with its license (see the PeerJS README). Outside data needs the same: name, source, check.
- Outward actions (pushing, publishing, posting, new services) need the owner's yes after they see what's changing.
- Any service the project uses goes in the owner's services list (Google Sheet "Services & Subscriptions").

## End of a session
When the owner wraps up: rewrite `HANDOFF.md` to current (replace, don't pile up), commit finished work, and ask
before pushing.

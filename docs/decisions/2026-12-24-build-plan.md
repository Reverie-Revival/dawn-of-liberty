> **Note (2026-12-27):** this plan was written while the game lived in the games repo and was called Thirteen. It now has its own repo as **Dawn of Liberty**; file paths below are the old ones (`thirteen/*.js` is now `src/*.js`, tests are `tools/tests/sim.js` and `map.js`).

# Dawn of Liberty: build plan, round 1

_2026-12-24. Planned by Claude (Opus) as project manager; built by Claude (Sonnet) builders; reviewed before every
commit. Design: [`2026-12-24-colonial-strategy-game-design.md`](2026-12-24-colonial-strategy-game-design.md)._

## Decisions made for round 1

1. **Two tracks at once, kept apart so they never edit the same file.**
   - **Track A, the Map** (what the owner sees first): the whole map, three zoom levels, the first colony and towns
     that visibly grow. Files: `thirteen/index.html`, `style.css`, `game.js`, `data.js`, `geo.js`, `map.js`,
     `town.js`, plus `tools/tests/thirteen-map.js`, the homepage cabinet and `thumbs/thirteen/`.
   - **Track B, the Engine** (the rules, no graphics): `thirteen/sim.js`, `thirteen/rules-data.js`,
     `tools/tests/thirteen-sim.js`. It never touches the page or the drawing code.
   - The project manager wires both tests into `tools/check.sh` and joins the tracks in slice 2.
2. **The paper test is done in code instead of at the kitchen table.** Track B's robot players play hundreds of
   whole games in the terminal in seconds and report which strategies win and how often each ending happens. The
   owner still plays by hand once the map and engine are joined. Reason: faster, and the numbers change in one place.
3. **Plain JavaScript and canvas, no libraries.** A game engine library (Phaser, PixiJS) is not needed for a
   turn-based map and would mean a download and review. Fonts are the serif fonts already on every Mac and iPad
   (Baskerville, Hoefler Text, Georgia), so nothing is downloaded.
4. **The map draws only when something changes** (pan, zoom, a click, an animation), never 60 times a second for
   nothing. Still layers (sea, land, borders) are drawn once per zoom step into hidden canvases and reused. This is
   a light laptop and an iPad.
5. **Geography:** round 1 uses a coastline and colony borders written by hand from known coordinates (marked as a
   placeholder in `geo.js`). If the owner approves Natural Earth (free, public-domain map data), a small one-time
   conversion replaces `geo.js` with accurate coastlines and rivers; nothing else changes.
6. **One human player against twelve computer colonies** for round 1 testing. No chat. Multiplayer comes later
   (4 players to start).

## The map (Track A)

**Look:** an 18th-century hand-coloured map that plays like a modern strategy game. Parchment land with soft
texture, deep blue-green sea with engraved wave lines, each colony a muted colour wash with an inked border, the
Appalachians as little drawn ridges, the 1763 Proclamation Line as a dashed red line, rivers in blue ink, labels in
serif small capitals, a compass rose and a title cartouche. Gold and ink user interface panels.

**Three zoom levels**, smooth zooming between them (mouse wheel, pinch, double-click or tap, `+`/`-`, keys `1` `2`
`3`, and three buttons):

| Level | What you see |
|---|---|
| 1. The Colonies | All thirteen plus their neighbours (Quebec, Nova Scotia, the Floridas, the lands west of the Line and their Native nations). Colony names and capitals. |
| 2. The Colony | One colony fills the screen. Every town shows, sized by population, with roads, rivers and the coast in detail. |
| 3. The Town | Nearly street level: streets, lots, houses, church, meeting house, market, wharves and ships if on the water, fields and orchards around. |

**Starting:** the title screen shows the thirteen colonies as cards; picking one zooms smoothly from the whole map
down to your colony. Clicking any colony or town opens a side panel (name, founded, people, a "did you know").
A colony list jumps to any colony.

**Towns grow:** the town generator is seeded, so a town always looks the same at the same size, and growth only
adds (new houses fill the edges and empty lots; old ones stay). A test button "Grow one year" shows growth until the
engine drives it.

## The engine (Track B), version 0

Colony-level only (towns get wired in slice 2). Deterministic: `newGame(seed, setup)`, then each year
`resolveYear(state, ordersByColony)` returns the next year. A seeded shuffle at setup is the only randomness.

- **Resources:** Coin, Goodwill and six goods: Provisions (food), Cash Crops, Timber and Naval Stores, Furs, Rum and
  Molasses, Imported Goods. Storage caps per good.
- **Colony state:** population, the goods, Coin and Goodwill, sector levels (Farms, Plantations, Fisheries, Lumber,
  Shipyards, Mills and Distilleries, Trading Houses, Schools and Press, Militia), Colony Health (Contentment,
  Defense, Crown Suspicion), Crown Favor, Patriot sentiment, the Legacy tallies.
- **Policies** (set any time, last all year): Taxes (low, normal, high), Land (cheap, normal, strict), Tolerance
  (open, main faith), Stance to Britain (comply, petition, defy), Western land (honour the Line, push west), Trade
  (legal, or smuggle a little or a lot), Boycott (join or not, when one is called).
- **Orders** (4 a year): invest in a sector (costs Coin plus specific goods), recruit a leader, send aid to the
  common cause, muster militia, petition the Crown, a trade deal with another colony, a Mission step.
- **Market:** buy and sell each good on a price track that moves by fixed rules and refills; the West Indies buy and
  sell anything at a fixed, worse price.
- **Britain:** the real Acts on their real years (Sugar 1764, Stamp 1765, Townshend 1767, Tea 1773, Coercive 1774,
  war 1775), each stronger or weaker depending on how the colonies acted. A boycott joined by enough colonies forces
  a repeal (the Stamp Act was repealed in 1766).
- **Unity**, the 1776 vote, the four endings (draft formula in the design doc, section 10.2) and the 1 to 13 ranking.
- **Computer personalities:** Radical, Moderate, Cautious, Merchant and Loyal-leaning, assigned from history.
- **Robot test players:** always boycott, never boycott, all Wealth, all Service, loyalist, smuggler, balanced.

## AI testing

1. **Robot players in the terminal** (Track B): hundreds of games, reports win rates by strategy, ending
   frequencies and runaway leaders. A short version runs inside `tools/check.sh` every time.
2. **Picture checks:** a few hidden-browser screenshots at each zoom level and at iPad size.
3. **A Claude playtester (after slice 2):** a Claude helper plays a few years through a text view of the game and
   reports what was confusing, boring or broken. This uses the normal Claude Code session, not a new paid service.
4. **The owner's own playtest** in his browser is still the real test.

## Slices after round 1

| Slice | What |
|---|---|
| 2 | Join map and engine: the yearly decisions screen, DONE, the simulated year, the "what changed" review, towns growing from real numbers |
| 2b | Growing colonies (design doc section 4.1): faint growth sites on the map, hamlets becoming towns, frontier settlements and treaty land, contested towns, core towns protected |
| 3 | News cards, character cards and the Chronicle (history checked against sources first) |
| 4 | Britain's full rules on screen, the Forecast Bar, the roll-call vote and the four endings |
| 5 | Saving and resuming a multi-day game in the browser |
| 6 | Play Together for 4 players |

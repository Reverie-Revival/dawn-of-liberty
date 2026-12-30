# Contract for the "Every part matters" chunks

What builders share, so the pieces fit. The plan says why; this says what shape.

## 1. Where things live on screen
| Area | Holds | Never holds |
|---|---|---|
| Top bar and goods bar | What you have. Tap a good for its small card: its job, made by, needed by, in store / made / needed | Actions |
| Left: **board** | One of the eight places, or a town. Things you press | History, long text |
| Right: **post** | Edge tabs Letters, News, Almanac, History. One open at a time, each with Close | Orders |
| Right, when no post is open | My goals (chunk 7) | |
| Bottom bar | Order slots, Coin after orders, the eight places, End the year | Anything a board already shows |
| Full screen | Overview, Player mat, end of year | |

Council, rank badge and Player mat button stay on the left when no board is open, and are covered or tucked away when one is.
The player's colony stays visible in the free middle band (existing `freeBand`).

## 2. A board (chunk 2 builds it once, everyone reuses it)
New file `src/board.js` (`DolBoard`) and `board.css`. A board is described by data and drawn by one function, so all eight match:
`{ key, title, question, fills: [pile names], rank, meter, tabs: [{ id, name, tiles | rows | node }], road }`
- **Header:** title, the question in italics, "Fills Wealth", your rank in that pile among the 13 (true, from the current scores; hidden
  facts stay hidden under fog rules that already exist).
- **Meter** (if the place has one): a bar with coloured bands, a marker, and one line saying what is happening to you now.
- **Tabs:** at most four. **Tiles:** at most six a tab, in two columns; more than six become another tab or a page arrow. No long scroll at
  1280x800. On a narrow screen (iPad upright 820x1180) the board is a bottom sheet and may scroll a little.
- **Road:** the three power medals, the next deed and price in one line. Tap for the existing power card. Places whose road is not built yet
  show no medals at all (never a "coming soon").
- Old entry points keep working: `DolPanels.showDecisions(key)`, `showScreen`, the advisor's targets, `?screen=desk-treasury`.

Questions and piles:
| Key | Question | Fills |
|---|---|---|
| treasury | What do we keep, sell and spend? | Wealth |
| trade | What do we build, and where do we ship? | Wealth |
| people | How do we grow and keep folks happy? | People |
| assembly | Do we obey, ask or defy? | Service |
| letters | Who are our friends? | Influence |
| militia | Can we protect ourselves and others? | Service |
| frontier | Peace in the west, or push past the Line? | People, Wealth |
| mission | What is our own path? | Mission |

## 3. A tile: Costs / Now / Toward
Every order, law choice, building and act is a tile with the same three lines, always in this order:
- **Costs** Coin and goods, with a red mark on what you lack; "free" if free. Yearly upkeep goes here ("0.5 Coin a year").
- **Now** what changes this year, as chips with real numbers from the engine, good first, then bad in red.
- **Toward** what it builds toward: next building tier, a power, a Mission step, a plan step or a score pile. Leave the line out if nothing true fits.
A tile you can't press says why in one short line in place of Toward. The words come from `DolActions` (one new function that returns
`{ costs, now, toward, why }` for any entry), so cards, boards and the town card all say the same thing.

**Preview:** choosing (hover, focus or first tap) a tile shows ghost arrows on the goods bar and the board's meter: where they land at year's end.
Use the engine's own forecast or a dry run of the draft, never a guess. It must stay quick (cache per draft; no lag on a light laptop).

## 4. Goods rules (chunks 4 and 5)
Pattern: **a good used for its job must beat selling it.** Rough value: 1 Coin a year is about 1 point for Virginia by 1775. Prefer
"works without it, works clearly better with it" over a hard need, except Timber, which building always needs.

Chunk 4:
- **Timber** for every building: base units farms 2, plantations 2, fisheries 2, lumber 0, shipyards 5, mills 3, trading 3, schools 2,
  militia 2, scaled like today's goods costs.
- **Buying limit**: goods bought for orders, per good per year: (4 + 2 per trading house level) x labour. Never applies to what people eat or
  use, or to swaps. `buyLimit(state, id)` reports limit and used; refusals say what to do instead.
- **Food**: a year of eating in store after the autumn gives a clear growth step ("Full storehouse").
- **Rum**: market days, a muster, inviting a leader and hosting a Congress each take a little Rum if you have it and work clearly better.
- New games keep a reserve of Food, Timber, Rum and Imported Goods by default; Tobacco and Furs sell. Old saves keep their settings.
- `reserveAmount` and `needShortfall` know the new uses. Computers keep and use goods by the same rules.
- `goodUses(state, id)` returns, per good: in store, expected made, needed this year and by whom, so screens can show it.

Chunk 5:
- **Tobacco**: a new order `london` trades cash crops in store for Imported Goods at today's prices with no markup and outside the
  buying limit. It uses no order slot. Shut in a boycott you join and from 1775.
- **Imported Goods**: envoys work better with some; a boycott you join costs less income if your people's needs are covered from store.
- **Furs**: sold honestly in autumn, they raise Crown Favor (capped a year). Favor becomes worth real points in every ending.

Chunk 6, standing: each colony keeps a number from -5 to +5 for each other colony. Swaps, ventures and direct aid raise it; free riding on a
boycott they joined, breaking a venture and hostile powers lower it; it drifts slowly toward 0. Friend from +2, rival from -2. Friends accept
slightly worse swap terms, give more Goodwill and lean toward your boycott; rivals refuse swaps. A good the partner cannot make (no
land for it and no building) counts double for Goodwill and standing. Deterministic, saved, and `upgrade` fills zeros for old saves.

## 5. Balance bars for each rules chunk
Existing tests pass (update a number in a test only with a reason in the commit). Computer-only games: no colony wins more than about 20%;
no colony averages worse than about 10.5; idle Virginia is last. Retune with yardsticks first. Chunk 11 does the big retune.

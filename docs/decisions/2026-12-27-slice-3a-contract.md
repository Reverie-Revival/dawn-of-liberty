# Slice 3a contract: how the four builders' pieces fit together

Read with `2026-12-27-advisor-and-living-map.md` (the plan) and `2026-12-27-dolplay-contract.md` (the existing join).
Plain scripts, no modules; each makes ONE global. Every DOM element is built with `createElement` + `textContent`
(never `innerHTML` with game text). Settings and data tables at the top of each file, comments say why.

## Load order (Builder C writes these tags in `index.html`, without `?v=`; I stamp)
`shared/game-kit.js`, `src/data.js`, `src/ne-geo.js`, `src/geo.js`, `src/town.js`, `src/map.js`, `src/rules-data.js`,
`src/sim.js`, `src/bus.js`, `src/people.js`, `src/play.js`, `src/portraits.js`, `src/cards.js`, `src/markers.js`,
`src/panels.js`, `src/advisor-script.js`, `src/advisor.js`, `src/game.js`. Stylesheets: `style.css`, `cards.css`, `advisor.css`.

## 1. The message bus `DolBus` (`src/bus.js`, written by the project manager, do not edit)
`DolBus.on(name, fn)` returns an `off()` function; `DolBus.emit(name, data)`; `DolBus.once(name, fn)`.
A listener that throws is caught and logged, so one piece can't break another.

**Events (who sends them):**

| Event | Data | Sent by |
|---|---|---|
| `game:start` | `{ colony, loaded }` | C (after start or Continue) |
| `year:start` | `{ year }` | C (after the news card for a year is shown, or at game start) |
| `news:open` / `news:close` | `{ year }` | C |
| `level:change` | `{ level }` (1, 2 or 3) | C |
| `town:select` | `{ id }` | C (town clicked on the map or in a list) |
| `card:open` / `card:close` | `{ kind, id }` | B (`DolCards`) |
| `order:add` / `order:remove` | `{ order }` (with `town` / `person` tags) | C or B (whoever calls `DolPlay.addOrder`, right after it succeeds) |
| `policy:set` | `{ key, value }` | C |
| `screen:open` / `screen:close` | `{ id }`: `"tray"`, `"council"`, `"assembly"`, `"letters"`, `"ledger"` | C |
| `person:select` | `{ id }` | C (Council portrait clicked) |
| `year:done` | `{ result }` (what `DolPlay.done()` returned) | C, after the end-of-year sweep finishes |
| `changed:close` | `{ year }` (the new year) | C |
| `advisor:on` / `advisor:off` | `{}` | A |

## 2. Spotlight targets (Builder C puts these attributes on its elements; A finds them with `[data-tut="..."]`)
`tray`, `tray-slot` (each slot), `mission-slot`, `end-year`, `council`, `assembly-btn`, `letters-btn`, `ledger-btn`,
`coin`, `year`, `zoom-1`, `zoom-2`, `zoom-3`, `news-card`, `changed-card`. Inside cards (Builder B):
`card`, `card-actions`, `card-dyk`. Map things are found through `T13.page` (below), not the DOM.

## 3. Page helpers (Builder C adds to the existing `T13.page` object in `game.js`)
`T13.page.townScreen(id)` -> `{x, y}` screen pixels or null if off screen; `T13.page.goTown(id)`, `goColony(id)`,
`goLevel(n)`; `T13.page.openTown(id)` (select it and open its town card); `T13.page.openScreen(id)` (tray, council,
assembly, letters, ledger); `T13.page.isBusy()` (a card, a sweep or a news card is open).

## 4. People `DolPeople` (`src/people.js`, Builder B)
Data only, no DOM. `DolPeople.list(colonyId)` -> people; `DolPeople.get(id)`; `DolPeople.advisor(colonyId, year)` ->
person or null (only Virginia has one in this slice); `DolPeople.activeIn(colonyId, year)` -> people who could be
invited that year. Each person:
`{ id, name, colony, kind: "real" | "fictional", role, from, to, town, help, bio, dyk, portrait: {...}, checked: false }`
- `help` is one of `"petition"`, `"muster"`, `"trade"`, `"west"`, `"school"`, `"mission"`, `"advice"`: what kind of
  order the person makes better, shown on the card (the engine's bonus is the same for every leader in this slice;
  the word says what they're good at).
- `portrait` is the spec for `DolPortraits` (below). `checked` is true only for facts confirmed in
  `docs/history/virginia-1763.md`.

## 5. Portraits `DolPortraits` (`src/portraits.js`, Builder B)
`DolPortraits.canvas(spec, sizePx)` -> a `<canvas>` with a cartoon head-and-shoulders portrait; `DolPortraits.url(spec,
sizePx)` -> a cached data URL. Deterministic: the same spec always draws the same face. Our own simple cartoon style,
never a copy of any painting.

## 6. Cards `DolCards` (`src/cards.js`, Builder B)
`DolCards.open({ kind, id })`, kinds `"person"`, `"town"`, `"building"` (id is a sector id, with optional `town`),
`"news"` (id is a year), `"law"` (id is a policy key). `DolCards.close()`, `DolCards.isOpen()`. Cards read facts from
`T13`, `DolPeople`, `DolPlay`; action buttons call `DolPlay` (for example "Build a shipyard here" calls
`DolPlay.addOrder({ type: "invest", sector: "shipyards", town: "norfolk" })` and then emits `order:add`). A card sits
in its own layer above the map; on narrow screens it becomes a bottom sheet.

## 7. Additions to the join `DolPlay` (`src/play.js`, Builder D)
- `addOrder(order)` accepts an optional `town` (map town id, invest orders) and `person` (person id, recruit orders);
  both are kept in the draft and the save, and stripped before the engine sees the orders. Engine results must stay
  identical to an untagged run.
- `townActions(townId)` -> `[{ order, label, sector, cost, legal, why, fits }]`: the invest orders that fit this town
  (table at the top of play.js: harbour for shipyards, fisheries and trading houses; river for mills; schools in towns
  of 1,500 people or more or the capital; plantations only in tidewater towns, which for Virginia means every town
  except Winchester; farms, lumber and militia anywhere). Orders that don't fit aren't listed.
- `townBuildings(townId)` -> `{ shipyards: 1, schools: 1, ... }`: how many orders of each sector were built in that
  town so far (whole game). Builder C draws them in the town.
- Growth: when the colony grows, a town where something was built that year gets a bigger share (draft: weight 1.5
  instead of 1), still capped at 15 percent a year, and the colony's total is unchanged.
- `council()` -> person ids in your Council (starts with the advisor plus the colony's starting figures from
  `DolPeople`), `invitable()` -> person ids you could invite this year (`DolPeople.activeIn` minus the Council), and a
  successful `recruit` order with `person` adds that person to the Council when the year resolves.
- `lastResult()` -> the last `done()` result (saved), so a reload can still show "What happened".
- Works without `DolPeople` (tests can pass one with `configure({ people })`).

## 8. Advisor `DolAdvisor` (`src/advisor.js` + `src/advisor-script.js`, Builder A)
`DolAdvisor.init()`, `DolAdvisor.isOn()`, `DolAdvisor.setOn(bool)`, `DolAdvisor.reset()`, `DolAdvisor.jump(stepId)`.
Progress and on/off saved with `GameKit.save` under `"dawn-of-liberty-advisor"`. The script is a table:
`{ id, year, say, target: { tut: "tray" } | { town: "norfolk" } | { card: "town" } | null, wait: "<bus event>"
or "next", match: { ... optional data match }, showMe: { goTown, openTown, openScreen, goLevel } }`.
The bubble shows the advisor's portrait (`DolPortraits`), the words, Next (only for `wait: "next"`), Show me (when
`showMe` exists) and "Turn me off". The spotlight dims the screen except a soft ring around the target and never
blocks clicks on the target itself.

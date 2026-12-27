# DolPlay contract (slice 2): the one seam between the screens and the engine

`src/play.js` makes the global `DolPlay`. Screens (`panels.js`, `game.js`) call ONLY these functions and never touch
`DolSim` directly. Plain script, no modules; works in the browser and in the terminal test (macOS jsc, where `T13` and
`GameKit` may be absent: guard for that; tests can pass fakes with `DolPlay.configure({T13: ..., store: ...})`).
Load order in `index.html`: `rules-data.js`, `sim.js`, (existing data scripts), `play.js`, `panels.js`, `game.js`.

Ids: callers use the MAP's colony ids (`new-hampshire`, `north-carolina`); `play.js` converts to the engine's ids.
Engine ids are the map ids with dashes removed (`newhampshire`); verify against `R.COLONIES`.

## Game life
- `start(mapColonyId, seed?)`: new game (default seed: from the clock), you are that colony; returns `true`.
- `hasSave()`, `load()` (returns `true` if restored), `save()`, `clearSave()`: key `"dawn-of-liberty-game"` via
  `GameKit.save` (`store`/`load`); saves the engine snapshot plus the drafted orders. `done()` saves automatically.
- `player()`: the map colony id; `year()`: 1763 to 1775 while playing, then 1776; `isOver()`: true once 1775 is
  resolved (the vote is next).

## Drafting the year (nothing happens until `done()`)
- `legal()`: the engine's `legalOrders` for you (policies with options and current value, invest/recruit/aid/muster/
  petition/deals/mission lists with `cost`, `legal`, `why`; `slots`, `missionSlot`, `boycottCalled`, `status`, `paths`).
- `draft()`: `{ pol: {key: value}, list: [order, ...], path }`, the same shape `DolSim.validateOrders` accepts.
- `setPolicy(key, value)`; `addOrder(order)` and `removeOrder(index)`; `setPath("shadow"|"loyalist"|null)`;
  `clearDraft()`. The add/set functions return `{ ok, errors }` (the draft is only changed when ok).
- `check()`: `DolSim.validateOrders` on the draft: `{ ok, errors, cost }`. `slotsUsed()`: `{ normal, slots, mission, missionSlot }`.

## Facts for the screens
- `meters()`: `{ coin, goodwill, people (a whole number of people, e.g. 215000), contentment, defense, suspicion, favor, patriot, orders }`.
- `forecast()`: the engine forecast (`endingName`, `yes`, `unity`, `defense`, `strength`, `britain`, `notes[]`).
- `britain()`: `{ headline, lines[] }`, plain words for this year from the rules data (the Act due, repeal chances,
  the boycott call, troops). Build from `rules-data.js`; nothing invented.
- `townPeople(townId)` and `allTownPeople()`: whole numbers on the map's scale. Rule: a town's people = its 1763 map
  `pop` x (colony people now / colony people in 1763), with each town moving at most 15 percent in one year. Works for
  all 13 colonies. (Real town growth replaces this in slice 2b.)

## Resolving
- `done()`: validate the draft (if not ok, return `{ ok:false, errors }` and do nothing), get `computerOrders` for the
  12 other colonies, run `resolveYear`, clear the draft, autosave. Returns
  `{ ok:true, year (the year just played), events: [strings for you], before: {coin, people}, after: {coin, people},
  towns: [{ id, name, before, after }] (only your colony's towns), over }`.
- After `isOver()`: `vote(yourVote?)` (`"yes"|"no"|"abstain"`, default yes) runs `finalVote` and `finalScores` and
  returns `{ endingName, yes, unity, defense, britain, votes: [{ id, name, vote }] (north to south), scores: [{ rank, id,
  name, total, wealth, people, service, influence, mission, human }] }`.

## For the playtester
- `describe()`: the decisions screen as plain text: year, your meters, policies with options, legal orders with costs
  and reasons, the draft, the forecast, `britain()`. Tests and a Claude playtester use this and `done()` to play in the terminal.

## Panels (`src/panels.js`, global `DolPanels`)
- `DolPanels.init({ onYearDone(result), onGameEnd(result) })`, `DolPanels.showDecisions()`, `DolPanels.hide()`,
  `DolPanels.showChanged(result)`, `DolPanels.showEnding()`. All DOM is built with `createElement` and `textContent`
  (never `innerHTML` with game text). `game.js` calls these; panels call only `DolPlay`.

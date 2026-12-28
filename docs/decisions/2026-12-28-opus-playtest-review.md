# Playtest review: opening, advisor, Council, towns, panels, goods, and whether it all makes sense

_2026-12-28. Written by Claude (Opus) after reading the screen code, taking hidden-browser screenshots at three sizes,
and playing more than 60 whole games in the terminal. Research and review only: no game code was changed. It answers the
owner's first-impression notes in `2026-12-28-playtest-feedback.md`._

## One-screen summary

**What is good.** The map is beautiful at every zoom level. The rules engine is honest and exact (the "Next year"
preview really is next year). The town drawings, mood faces, tiers and "Coming soon" lists give the colony a real sense
of place. The advisor's voice is warm and right for a family game. The year loop (decide, End the year, the sweep over
your towns, What happened) already has a good rhythm.

**The 10 biggest problems, worst first.**

1. **Building does not help you win.** In 60+ terminal games, a Virginia that builds every year finishes **13th of 13**,
   exactly like a Virginia that does nothing at all (110 points against 106). Four cheap orders a year (join the boycott,
   invite a leader, take a Mission step, muster the militia) take the same colony to **1st or 2nd** (145 to 152 points).
   Following Randolph's pick on every desk also finishes 13th. So the biggest desk, the tutorial's first lesson and the
   advisor's main advice all point away from winning.
2. **The opening hides the colony.** Objectives card, advisor bubble, Council, rank badge, resource bar, tray and town
   badges all appear at once. On the laptop the tray covers the bottom 208 pixels (the map assumes 138), so Norfolk and
   Virginia's southern border sit under it.
3. **Benefits are invisible.** "Next year if you do this" only shows Coin, Food, People and rank, one year ahead. Every
   building therefore looks like a loss (a fishery shows "Coin 172 to 143, minus 29"). Defense, Influence, Service,
   Patriot feeling and Frontier Peace never appear, so militia, schools, envoys and aid show only their cost.
4. **The Council does nothing.** Washington and Mason start on the Council but count for nothing in the rules. Inviting
   Patrick Henry and inviting a 14-year-old printer's apprentice give exactly the same +1.6 Influence.
5. **The secret Mission is muddled.** Virginia's Mission reads "Host the Congress with the most Influence" but is really
   checked as "have 3 invited leaders". A Mission step is just a Coin payment; on its own it is worth nothing.
6. **Several labels say the opposite of what happens.** "Smuggle a lot: much more Coin" loses about 12 points.
   "Push west: extra Coin, more newcomers" loses people to raids. "Idle Coin earns nothing" (the advisor) is false: idle
   Coin counts in full, buildings at 70 percent. "Heading for: The Olive Branch" was right in 2 of 130 game-years tested.
7. **The goods bar barely moves.** Everything above a small "keep" amount is sold automatically every year, so the bar
   shows almost the same numbers all game (Tobacco 0 every year, though Virginia grows about 21 a year; Furs 0 forever).
   Trade deals are **never offered to anyone** in a whole game, because no colony ever holds a surplus.
8. **Town view is a list, not a place.** Lots are small dashed squares; clicking one opens the whole town list. Building
   levels belong to the whole colony, so the card offers "Build a large plantation in Williamsburg" where none stands.
9. **The desk panel is cramped and repetitive.** On the laptop only about 230 pixels of the desk can scroll; every desk
   repeats the same building once per town (six "Build a militia green" buttons); "End the year" appears twice.
10. **Small bugs that look careless:** "Not now: Not now:" on every greyed button; desk prices show only the Coin part
    (a mill says 31.2 Coin but costs 54.9); the "Coming soon" box on a desk is dark text on a dark panel; three advisor
    "Show me" buttons do nothing; the storehouse is explained twice.

**Recommended build order** (each chunk about a tenth of the owner's usage; one builder owns the files named).

| Chunk | What | Files |
|---|---|---|
| **1. Truth and small bugs** | fix the labels in problem 6, the bugs in problem 10, Show me, the storehouse duplicate, Mission words | `panels.js`, `actions.js`, `advisor-script.js`, `advisor.js` (two text tables), `cards.js` (tips only), `play.js` (one mood line), `rules-data.js` (Mission words only), `style.css` (one rule) |
| **2. Make building matter** | count buildings at full value in Wealth, gentler price growth, trade deals that can happen; robot balance re-run | `rules-data.js`, `sim.js`, `tools/tests/sim.js` |
| **3. The colony in the free band** | measure the real top bars and tray, centre the colony between them, tidy the left column | `game.js`, `map.js` (cartouche), `style.css` |
| **4. One pop-up at a time** | the envelope mailbox on the right, the opening note, letters you open one by one; the advisor waits | new `src/letters.js` + `letters.css`, `cards.js` (open/close animation hooks), `game.js` (start and news flow), `advisor.js`, `advisor-script.js`, `index.html` |
| **5. The Overview** | rank badge becomes the Overview button; tabs: Score and rank, Secret mission, Objectives, How to play | `cards.js`, `cards.css`, `panels.js` (badge only) |
| **6. What you get** | "You get / It costs / Pays back in" on every building, real benefits in the fold-out, per-building rows in the Treasury | `sim.js` (report only, no rule change), `play.js`, `actions.js`, `cards.js` |
| **7. Desk as a side panel** | full-height panel with an Expand button, one entry per building with a town picker, tooltips | `panels.js`, `style.css` |
| **8. Town lots and town flipping** | click a lot for its own pop-up; prev/next arrows on the town card | `game.js`, `cards.js`, `markers.js` or `map.js` |
| **9. Council jobs** | one or two real jobs per member, from rules that already exist | `rules-data.js`, `sim.js`, `play.js`, `actions.js`, `cards.js`, `people.js` |
| **10. Game feel** | build feedback, flying coins, year goals with stars, the boycott tally, a clear "next step" chip | `game.js`, `panels.js`, `style.css`, `cards.js` |

Chunk 2 comes early on purpose: chunks 5 and 6 will show numbers to the player, and those numbers should be worth
showing. Chunks 3 to 5 are the owner's first complaint and can follow straight after.

**Words used here.** A *desk* is one of the seven tray buttons and the panel it opens. A *card* is the parchment panel
that slides in on the right (`aside.dolcard`). The *free band* is the part of the screen between the top bars and the
tray. *Score* means the Legacy points that decide the 1 to 13 ranking. "Measured" numbers come from terminal games
(Virginia, seed 7, otherwise doing nothing) unless another seed is named.

---

## 1. Opening screen and the Objectives card

### What appears at once (new game, Virginia)

Screenshots at 1280x800, 2860x1228 and 820x1180, URL `?colony=virginia&seed=7&opencard=objectives&tutorial=reset`:

| On screen at the first moment | Element | Made by |
|---|---|---|
| Top bar (Year, Your colony, zoom buttons, Colonies, Fog) | `header#topbar`, 54 px | `index.html` |
| Resource bar (Coin, six goods, People) | `nav#resbar.resbar`, 32 px under the top bar | `panels.js` buildResBar (line 618) |
| Council row (three faces) | `nav#council.council`, top left | `panels.js` refreshCouncil (822) |
| Rank badge "10th of 13 / Leader: Georgia / Heading for: The Olive Branch" | `button#standbadge.standbadge` | `panels.js` refreshStandings (698-710) |
| Objectives card, 500 px wide on the right | `aside.dolcard[data-kind="objectives"]` | `cards.js` buildObjectives (696-761), opened by `game.js` announceStart (375) |
| Advisor welcome bubble, bottom left | `#dolAdvisor .adv-bubble` | `advisor-script.js` step "welcome" (46-47) |
| Orders tray, two rows, bottom centre | `section#tray.tray` | `panels.js` refreshTray (755) |
| Six town badges with four icons each | `.badgelayer .tbadge` | `markers.js` |
| "The Thirteen Colonies" cartouche, half under the resource bar | drawn on the canvas | `map.js` drawDecorations (986: `cy = insets.t + 12`) |

**What hides the colony.** On the laptop, the Objectives card covers the right 40 percent of the map (Alexandria to
Norfolk), the advisor bubble covers the south-west, and the tray covers the south. On the iPad the Objectives card does
not become a bottom sheet: `cards.css` line 81 sets `width: min(500px, ...)` for objectives, which beats the narrow-screen
`width: auto`, so a 500 px card sits on the left with the advisor bubble on top of it. On the 2860 monitor the colony is
mostly visible, but its top edge touches the resource bar.

**Why the colony is off-centre even with nothing open.** `game.js` lines 23-24 assume `TOP_BAR_PX = 54` and
`TRAY_INSET_PX = 138`, passed to `map.setInsets` at line 341 and in `setSideInset` (646-650). Reality, measured from the
screenshots: the top bars end at **86 px** (54 + the 32 px resource bar), and the tray covers **208 px** on the laptop
(its "End the year" wraps onto three lines), 173 px on the monitor and 163 px on the iPad. So `colonyTarget` (`map.js`
304-307) centres Virginia 50 to 70 px too low and the southern border ends under the tray.

### The plan: one pop-up at a time

**Rule:** at most one thing that talks to the player is on screen: a note, a letter, a card, or an advisor bubble.
The top bar, resource bar and tray are furniture and stay.

**The opening, step by step.**

1. The map flies to Virginia and settles in the free band (fix below). The Council row, rank badge and town badges are
   hidden during this first moment (`body[data-phase="opening"]`), so the first view is the colony alone.
2. A small **mailbox** appears on the right edge, vertically centred in the free band: a column of envelopes. The first
   envelope (red wax seal) is the opening note. It opens by itself after the fly-in: the note grows out of the envelope
   (about 350 ms), like an unfolded letter.
3. The note is short (text in section 2) and signed by Randolph. It has one button, "Begin", and a close cross.
4. Closing the note shrinks it back into its envelope (reverse animation); the seal turns to "opened". Only then do the
   Council row and rank badge fade in, and only then may the advisor speak.
5. The year's **letters** arrive as more envelopes in the same column (see section 2 and the Letters idea in section 9):
   at least "From London" (today's news card) and, when something has begun, "Trouble". The player opens any unopened
   one; each closes back into its envelope. When all are read, the mailbox folds into a single small envelope icon that
   reopens the year's letters.
6. The advisor's tour offer comes after the last letter is read, never on top of one.

**Smallest safe set of changes.**

| Change | Where | Hook |
|---|---|---|
| Measure the free band instead of guessing it: `t = resbar.getBoundingClientRect().bottom + 8`, `b = innerHeight - tray.getBoundingClientRect().top + 8`, `r = mailbox width` when the mailbox shows, plus the card width when a right-hand card is open on a wide screen | `game.js`: replace `TOP_BAR_PX`, `TRAY_INSET_PX`, `trayInset()` and the two `map.setInsets` calls with one `freeBand()`; call it from `startGame`, the `resize` listener and `refreshAll` (the tray changes height as orders are added) | `#resbar`, `#tray` (ids already exist); `map.setInsets` already keeps the map still when insets change |
| Do not draw the title cartouche in play | `map.js` drawDecorations (around 986): skip it unless `view.titleMode` | `view.titleMode` |
| Hide Council, badge and town badges during the opening | `style.css`: `body[data-phase="opening"] #council, body[data-phase="opening"] #standbadge, body[data-phase="opening"] .badgelayer { opacity: 0; pointer-events: none; }`; `game.js` sets `document.body.dataset.phase` in `announceStart` and clears it when the opening note closes | `card:close` with `kind: "note"` |
| The advisor never speaks over an open note, letter or card | `advisor.js` showCurrent (150-174): if `DolCards.isOpen()` and the step is not a tour step pointing into that card, hide and wait; in onEvent (406-425), on `card:close` with no step showing, call `maybeShow(AFTER_ACTION_MS)` (today it returns early at line 419) | `card:close`, `DolCards.isOpen()` |
| Fold the welcome, goal and news bubbles into the letters themselves | `advisor-script.js`: delete steps "welcome" (46), "goal" (49) and "news" (52); their words become the note's text or a "Mr. Randolph says" line at the foot of the letter. Keep `y64-news` and `y65-news` words the same way. Add aliases so old saves resume | `DolAdvisorScript.aliases` (205) |
| Envelope animation on open and close | `cards.js` open (864-879) takes an optional `{ from: DOMRect }`: set `--fx`, `--fy` on the layer and add class `from-env`; close (880-886) plays the reverse class, then hides, then sends `card:close`. `cards.css`: two keyframes, and `prefers-reduced-motion` makes both instant | `.dolcard.show` already restarts an animation the same way |
| The mailbox and the letter queue | new `src/letters.js` (`DolLetters`: `queue(list)`, `openNext()`, `allRead()`), new `letters.css`; `game.js` announceStart (375) and showNews (385) hand letters to DolLetters instead of opening cards directly | keep `news:open` / `news:close` on the bus so the advisor and `state.newsOpen` still work |
| iPad: notes become bottom sheets | `cards.css` line 81: limit the 500 px objectives width to `min-width: 900px` | |

The What happened card (`#modal`, `panels.js` showChanged 493) can stay a centred card for now: it is the end of the
year, the one moment a big card is right.

---

## 2. A rewritten opening note, and the Overview menu

### The opening note (replaces the Objectives card at the start)

No sub-line, no endings, no manual. About 70 words. For Virginia:

> **Williamsburg, spring of 1763**
>
> Young leader,
>
> Virginia is yours to lead. Twelve other colonies want to be the one history remembers best. So do we.
>
> Grow our towns. Fill the Treasury. Win friends among the colonies. And keep an eye on London: the King's ministers
> are restless.
>
> When 1776 comes, all thirteen colonies will be ranked. Let Virginia stand first.
>
> Your friend, **Peyton Randolph**
>
> _P.S. There is a secret mission, for your eyes only. You will find it in the Overview, with your rank._

[ Begin ]

For a colony with no advisor, sign it "The Assembly of [colony]" and drop "Your friend".

### The Overview (opened from the rank badge, any time)

One card kind, `overview`, with four tabs (the same tab strip as the desks). `objectives`, `goal` and `standings`
become aliases of it (`cards.js` ALIAS, 863), so every old link and the advisor's Show me keep working.

| Tab | What it holds | Where it comes from today |
|---|---|---|
| **Score and rank** | Big "10th of 13" with "up 2 since last year"; five bars (Wealth, People, Service, Influence, Mission) each with one true line on how to raise it; the table of all thirteen (fog can hide rows later) | `buildObjectives` sections 1-2 (`cards.js` 705-731) |
| **Secret mission** | The mission in words, four step stamps, and what really finishes it with progress ("Leaders invited to your Council: 0 of 3"); what it is worth (8 points, plus half a point a step) | section 4 (742-749); `rules-data.js` missions (416-419) |
| **Objectives** | The main objective in one line; "This year's goals" (three small goals, see section 9); side objectives (coming soon) | section 5 (751-753) |
| **How to play** | The year in four lines; what each good is for (section 7); "Replay the tour" | HOW_TO_PLAY (689-695), the Replay button (757-759) |

Drop from it: the "America's fate" section and the endings table (734-740), and every "(counts x1.5)" (724). They name
the endings, and the multiplier they show follows the forecast, which was wrong 98 percent of the time (section 3). If a
hint is wanted, one honest line in How to play is enough: "What counts most can change with how the vote of 1776 goes."

Fix two tips while moving them (`cards.js` PART_TIPS, 345-351): Influence says "Keep Britain's goodwill", but the score
counts the other colonies' Goodwill, not Crown Favor (`sim.js` legacyOf, 1184). Service should name the boycott and the
Congress first, since joining the boycott is worth about 14 points for no Coin (section 8).

---

## 3. The advisor

### The storehouse explained twice

`advisor-script.js` step "resources" (60-61) already says what each good is for and rings the resource bar. Step
"storehouse" (66-67) then says it again, and because its target falls back to the same bar (`or: { tut: "resources" }`)
the same strip is ringed twice. **Fix:** delete the "storehouse" step; give "resources" `showMe: { openCard: "storehouse" }`
and end its words with "Press Show me to open the Storehouse." Add `storehouse: "resources"` to the aliases (205).

### "Show me" steps that cannot show anything

`advisor.js` line 197 shows the button whenever a step has `showMe`. What each one does (runShowMe, 428-441):

| Step | showMe | What happens | Verdict |
|---|---|---|---|
| treasury, storehouse, standings | openCard | opens the Treasury / Storehouse / Objectives card | works |
| zoom | goLevel 1 | flies out to all thirteen, then back | works |
| **council** (72-73) | openScreen "council" | `game.js` openScreen (785) only adds a 1.2 s glow (`.flash`) to the Council row, which is already inside the spotlight ring | **does nothing visible** |
| **tour-badges** (78-79) | goLevel 2 | the player is already at colony level, so the camera stays where it is | **does nothing** |
| **tour-tray** (84-85) | openScreen "tray" | the same glow on the tray, already ringed | **does nothing visible** |
| tour-mood, tour-procon, click-norfolk, first-order | openTown / goTown | opens Norfolk's card | works |
| desk-treasury, desk-trade, assembly, letters, pick-law, y64-letters, y65-boycott | openScreen desk | opens that desk | works |

**Fix:** remove `showMe` from council, tour-badges and tour-tray, so the button hides (the owner's rule). To stop this
coming back, a test can assert that no step uses `openScreen: "tray"` or `openScreen: "council"`, and no `goLevel` equals
the level the tour is already on.

### Other advisor words that are wrong today

- Tip for 1768 (187): "A person you invited last year is working for you now." Nobody works for you: invited people
  only add Influence (section 4).
- SCORE_HINT service (`advisor.js` 476): "Look in the Ledger." The Ledger no longer exists (it became Trade and Works and
  Letters).
- The "hoard" rule (550-554): "idle Coin earns nothing. Invest some in a town." In the score, idle Coin counts in full and
  buildings at 70 percent (`sim.js` wealthValue, line 91). A player who follows this advice every year spent 1,196 Coin
  and finished with 1.4 points **fewer** than one who did nothing.
- First order (124): "Fisheries is a good start." Of the buildings Virginia can afford in 1763, fishing boats pay back
  the slowest but one (about 7 years; a grist mill or a woodcutters' camp pays back in about 5, section 6).

### "Heading for: ..." and "Leader: ..." on the rank badge

- **"Leader: Georgia"** is the colony that would be 1st if the game were scored today (`play.js` standings, 565-582). In
  1763, before anyone has played, Georgia leads with 71 points and Virginia is 10th with 43. That order is a side effect
  of the scoring formula (Wealth is judged against a yardstick built from each colony's size, and tiny colonies hit the
  floor of that yardstick), not of anything anyone did. It tells a new player "you are losing" before the first move.
- **"Heading for: The Olive Branch"** is the ending the vote would produce if it were held today
  (`DolPlay.standings().endingName`). Over 10 seeds it was right in **2 of 130** game-years: it says Olive Branch or
  King's Peace for ten years, then Patriot feeling jumps in 1774-75 and the vote passes (House Divided or Declaration Day
  in all 10 seeds).

Showing either is not right while the other colonies are meant to be hidden, and the second one is simply misleading.

**Better label (one option):** the badge becomes the Overview button.

```
10th of 13   ▲2
Overview ▸
```

The arrow is the change since last year (green up, red down). Before the first year is played it reads "Not ranked
yet: end your first year". The leader and the points gap live inside the Overview's Score tab. The advisor names the
rank in his yearly advice: "You stand 10th of 13, up two places. Maryland is just ahead."

---

## 4. The Council

### What each member does in the code today

| Who | Start | In the rules |
|---|---|---|
| Peyton Randolph (advisor) | on the Council from 1763 (`play.js` startingCouncil, 541-549) | none; he is the advisor bubble and his picks |
| George Washington, George Mason | `start: true` (`people.js` 39, 67) | **none**: the engine's leader count `c.ldr` starts at 0 (`sim.js` 198) and is never raised for them |
| Patrick Henry (1765), Richard Henry Lee, Thomas Jefferson (1769), six fictional townspeople | invitable (`people.js` activeIn) | an invitation is the order `{ type: "recruit", person }`. The engine ignores the person: it raises `c.ldr` by 1 (at most 4, one a year), takes 1 Goodwill and about 15 Coin, adds 1.6 Influence, and each leader adds 0.3 Patriot feeling a year (`sim.js` 768-772; `rules-data.js` 198-202) |
| Francis Fauquier | `crown: true` | a card only |

The "help" field on each person ("Knows the western frontier", "Good at writing to Britain") is shown on the card
(`cards.js` 213) and used nowhere else. A Council member's card ends at "George Washington is already on your Council"
with nothing to do (screenshot `person-wash`): a dead end. Inviting all four leaders is worth about +4.5 points; it
matters mainly because Virginia's Mission secretly needs three of them.

**What is missing, plainly:** there is no job system. No order type names a person's work, no rule changes with who is
on the Council, and the starting members are decoration.

### Proposed roles and jobs (from rules that already exist)

One new order, `{ type: "job", person, job }`, one job per person per year. Each job runs an existing order's effect
with a small, published bonus from a new table `R.JOBS` in `rules-data.js`. No new meters.

| Member | Role | Job 1 | Job 2 |
|---|---|---|---|
| Peyton Randolph | Law and the Crown | **Draft the petition**: Petition the Crown, Suspicion falls 8 instead of 4 | **Advise you**: his pick and yearly advice (exists, no order) |
| George Washington | Frontier and soldiers | **Drill the militia**: Muster at half the Coin | **Survey the west**: +6 Frontier Peace, no Coin (the envoys' Frontier effect, no gifts) |
| George Mason | Rights and laws | **Draft resolves** (from 1764): Pass resolves with half the Crown Suspicion | (none yet: a "mind the accounts" discount would be a new rule) |
| Patrick Henry (1765) | Fiery speaker | **Rally the boycott**: in a boycott year you join, +2 Patriot feeling and +1 Service | **Speak for resolves**: resolves give half again as much Patriot feeling |
| Richard Henry Lee | Letters to other colonies | **Raise aid**: aid to the common cause earns half again as much Service | **Write to the colonies**: +1 Goodwill and +0.5 Unity |
| Thomas Jefferson (1769) | Writer | **Write a pamphlet**: the printer's yearly effect once more (+0.6 Patriot, +0.25 Influence) | |
| Fictional townspeople (Captain Sprowle in Norfolk, Jacob Ammon in Richmond, Thomas Dunlap in Alexandria, Hannah Brooke in Fredericksburg, Mercy Hollins in Williamsburg, Ezekiel Crane in Winchester) | Their trade and their town | **Work in my town**: the next building in their own town costs 10 percent less (a small new rule) | Hannah Brooke only: **Hear the news**: her town's mood one step better this year |

Also: make the Mission check say what it counts ("3 leaders invited to your Council"), and let the Council row show
each member's job for the year as a small icon under the face.

---

## 5. The three zoom levels

### What you can do at each level today

| Level | You see | You can do |
|---|---|---|
| **The Colonies** | all thirteen | click a colony: it flies there and opens the old side panel (facts only). The desks still work |
| **Colony** | your colony with a badge over each town (four icons of what it could build, `markers.js`) | click a town or badge: the town card with every build button; the desks; double-click to go closer |
| **Town** | the street plan; your buildings drawn by tier; up to 7 empty lots as small dashed squares with a "+" (`town.js` lots, 529-543) | hover a lot: "Empty lot: build here"; **click a lot: the whole town card opens** (`game.js` activateStreetThing, 200-204); click a built building: that building's card |

Findings from the Norfolk screenshots: the lots are hard to find (a few faint squares at the town's edge); buildings
you have built appear at the lower-left shore, partly under the advisor's round button and the tray; the town card on
the laptop shows only one build button before it has to scroll (`--card-tray-clear: 200px`, `cards.css` line 3).
Building levels belong to the whole colony, so a town card offers the next colony level: "Build a large plantation in
Williamsburg" (tier 2), with tier pips showing an empty first pip even though the colony already has farms.

### Design: click a lot or building, get a pop-up for that one thing

**Smallest change:** in `game.js` activateStreetThing, open the building card for a lot instead of the town card:
`if (h.type === "lot") select({ type: "building", sector: h.sector, town: h.town, id: h.id })`. `showSelection` then
opens `DolCards.open({ kind: "building", id: sector, town })`, which already exists (`cards.js` buildBuilding, 276-303)
and already holds that sector's build button and its tiers.

**Then make it readable at a glance** (a compact layout for `buildBuilding` when opened from a lot):

```
[fish icon]  Fishing boats · Norfolk         ●○○  tier 1 of 3
You get:   +2.4 Food and +1.9 Coin a year  (about +4 Coin a year)
It costs:  27.7 Coin and 2 Timber now · 0.4 Coin a year
Pays for itself in about 7 years
+ Food and Coin every year        − Slow to pay back
[ Build it · 27.7 Coin ]
Next: Fishing fleet and drying racks (needs a lumber camp, a town of 1,500)
```

On wide screens the pop-up floats beside the lot with a small pointer (game feel); on narrow screens it stays a bottom
sheet. It needs one new map helper, `map.lotsOnScreen(townId)` returning `{ sector, x, y }`, which can also drive bigger,
labelled lot pins (a building icon with a "+") drawn by `markers.js` at street level, so lots are easy to see and tap.

### Colony view: flip between towns

The town card gets "◀ Richmond · Norfolk · Alexandria ▶" in its header (`cards.js` render, for kind "town"). The arrows
call `T13.page.openTown(nextId)`, which selects and highlights the town without flying at colony level. Building from
the Colony view and from the Town view then use exactly the same catalogue buttons; the Town view adds the lot pop-ups.

On the desks, list each building **once** with a town picker ("Build a fishery in [Norfolk ▾]", only towns that fit,
Randolph's choice first) instead of once per town (`panels.js` 348-358). The Militia desk today shows six identical
"Build a militia green in ..." buttons.

---

## 6. Treasury and panels

### Where tooltips are missing

`grep` finds tooltips (`title`) only on: desk tab icons, tray desk buttons, End the year, the Coin box, empty slots,
Council faces, town badges, the rank badge, touches icons and the resource bar's own tags. **Missing:**

- inside every desk (`#decide`): the four boxes Coin / Cost / Left over / People, every law choice button, every order
  button, the Prices and Frontier Peace bars, Randolph's pick, the Letters meter list;
- the Treasury card: every ledger line ("Goods sold at market" is 87 of Virginia's 107 Coin of income and is never
  explained) and both column heads;
- the Storehouse columns; the tray's Year box and each order card in the tray;
- the advisor's round button always says "Bring the advisor back", even when it is giving advice (`advisor.js` 115).

**Fix:** reuse the resource bar's tag (`panels.js` showTag, 654-665: hover on a mouse, first tap on touch) as one shared
`DolPanels.tip(element, lines)`, and give each of the items above one or two plain lines.

### Should the desk become a taller side panel with an expand button?

**Yes.** Today `#decide` runs from 160 px to 150 px above the bottom (`style.css` 146-150). On the laptop that leaves
about **230 px** of scrolling content once the header, money strip, tabs and footer are drawn, and it overlaps the left
end of the tray. On the 2860 monitor it is a 400 px column in a sea of empty map.

Recommended: a **full-height left panel**, from the bottom of the resource bar to 8 px above the screen bottom, with:
- an **Expand** button in its header that widens it to `min(760px, 50vw)` and lays the desk out in two columns;
- the duplicate "End the year" removed from its footer (the tray keeps the one button);
- while a desk is open, the tray slides right to start beside it (`body.desk-open .tray { left: calc(var(--decide-w) + 24px); transform: none; }`) and the map's left inset grows by the panel width, so the colony stays visible;
- on the iPad, a taller bottom sheet (about 85 percent) with the advisor's round button moved clear of it (today it
  sits on "Follow the rules").

### Where the ledger fails to show benefits

The Treasury ledger is a colony-wide sum (`sim.js` finishReport, 1127-1157). A new fishery appears only as
"Orders −27.7". Its fish is hidden inside "Goods sold at market" and its Coin inside "Income from buildings". The fold-out
"Next year if you do this" (`cards.js` impactRows, 498-536; `actions.js` preview, 300-330) compares one year only, and the
year a building is bought it has barely started paying, so every building looks like a loss.

Fixes, in order of value:
1. **Report each building's yield** (report only, no rule change): in `resolveYear`, record per sector the Coin and
   goods it made; `finishReport` adds `bySector`. The Treasury card gets a section "What your buildings earn", one row
   per kind: "Fisheries (level 1): +1.9 Coin, +2.4 Food sold for about 4: about +4 a year after upkeep".
2. **Show "each year after", not only next year**, with a payback line. A small pure helper in `sim.js`,
   `sectorYield(state, colony, sector, level)`, using the same production formula and today's market prices, gives the
   yearly worth without playing extra years.
3. **Show every benefit in the fold-out**, not only Coin, Food, People and rank: add Defense, Patriot feeling, Influence,
   Service, Goodwill and Frontier Peace to `DolPlay` buildPreview (`play.js` 763-794) and `DolActions.preview`. Today the
   Militia desk's pick reads "Coin 172 to 114 (−58), Imported Goods used +3" and never mentions Defense.

### A "what you get" line per building (Virginia, 1763 prices)

"Makes" comes from `R.SECTORS` and `R.TIERS`; "net a year" was measured by building it once in 1765 and comparing every
following year with a game where nothing was built.

| Building (Virginia's next level) | Costs now | Makes a year (rules) | Net Coin a year, measured | Pays back | Proposed "You get" line |
|---|---|---|---|---|---|
| Family farms (level 2) | 37.6 | 3.8 Food | +3.3 | about 11 years | "3.8 Food a year. What your people don't eat is sold: about +3 Coin a year." |
| Fishing boats (level 1) | 27.7 + 2 Timber | 2.4 Food, 1.9 Coin | +3.9 | about 7 years | "+2.4 Food and +1.9 Coin a year: about +4 Coin a year." |
| Woodcutters' camp (level 2) | 37.6 | 3.8 Timber | +7.1 | about 5 years | "3.8 Timber a year, for ships and fisheries; the rest is sold: about +7 a year." |
| Grist mill (level 1) | 54.9 (31.2 + 8 Rum, 6 of it bought) | 4.1 Rum, 1 Coin | +10.7 | about 5 years | "+4 Rum and +1 Coin a year: about +11 a year. Rum also builds the next mill." |
| Large plantation (level 4) | about 110 | 2.5 Tobacco | +7.2 | about 16 years | "+2.5 Tobacco a year, sold overseas after Britain's share: about +7 a year." |
| Boatyard (level 2) | about 83 (with 8 Timber bought) | 4.4 Coin, burns Timber | +1.3 | about 60 years | "+4.4 Coin a year, but it burns Timber you could sell: about +1 a year." |
| Store (trading, level 2) | about 69 to 90 | 3.4 Coin, 1.3 Imported Goods | +12 | about 7 years | "+3.4 Coin and +1.3 Imported Goods a year, so you buy fewer: about +12 a year." |
| Dame school (level 2) | about 73 to 94 | no goods | −0.3 | never in Coin | "People grow a little faster, Patriot feeling +0.2 a year; counts for People and Influence in your score." |
| Militia green (level 2) | about 43 to 64 | no goods | −0.8 | never in Coin | "+1.6 Defense a year. Matters when fighting begins in 1775, and in your score." |

Two wrong labels show up here: the shipyard says "A good Coin earner" (`actions.js` 74) and earns almost nothing at this
level; the store under-sells itself (it is the best building in the game).

The desk buttons show only the Coin part of a price (`panels.js` costWord, 249-250 uses `cost.coin`, not `cost.total`):
the mill reads 31.2 but costs 54.9, the boatyard reads 59 but the greyed reason says "you need 83 Coin in all".

---

## 7. The six goods

What the rules really do with each (`rules-data.js` GOODS 31-38, `sim.js` 897-917). Every year, anything above a small
"keep" amount is **sold automatically**; that is why the bar hardly moves (Virginia's stock at the start of every year from
1764 to 1775: Food 5-7, Tobacco 0, Timber 6, Furs 0, Rum 2, Imported Goods 0).

| Good | Made by | Used for | Kept | What the bar tag should say (Virginia) |
|---|---|---|---|---|
| **Food** | farms, fisheries, the land | eaten: 0.02 per 1,000 people a year (7.4 now); a shortfall is bought with Coin and the towns grumble | 70% of a year's need | "Your people eat about 7 a year, more as they grow. What is left is sold for Coin. If you run short, Coin buys more and towns grumble." |
| **Tobacco** (cash crop) | plantations, the land | nothing but selling; Britain takes a share as duty (it is "enumerated") | none | "Virginia's cash crop: about 21 a year, all of it shipped and sold each year (Britain takes about a tenth). That is why the store shows 0." |
| **Timber** | lumber camps, the land | building fisheries and shipyards; shipyards burn it every year | 6 | "Builds fisheries and shipyards, and shipyards burn it every year. Six are kept; the rest is sold." |
| **Furs** | the land only (no building) | selling | none | Virginia's land makes none and no building can: **hide the icon** for a colony that can never have any. |
| **Rum** | mills, the land | building new mills (4 a level); selling (taxed from 1764) | 4 | "Made by mills. A new mill needs Rum to build, so keep some. The rest is sold." |
| **Imported Goods** | trading houses, the land | your people use 0.012 per 1,000 a year (4.4 now), bought if short; building trading houses, schools and militia; in a boycott you join they cannot be bought and Contentment falls | 4 | "Cloth, tools and glass from Britain. Your people use about 4 a year; trading houses bring some, the rest is bought. Schools, militia and trading houses need them to build. In a boycott you cannot buy them." |

**Where to explain it:** the first line of each resource-bar tag (`panels.js` tagLines, 633-653, and `cards.js`
GOOD_DEFS tips, 393-400) is the purpose line above; the Storehouse card adds a "What it is for" column; the How to play
tab lists all six. Also show the yearly flow on the bar, not only the stock: "Tobacco 0 (+21 a year, all sold)".

Longer term, the catalogue's "sell or hold each good" (phase 3) is what will make goods a real decision.

---

## 8. Rhyme and reason audit

### How I played

Whole games through `DolPlay` and `DolActions` exactly as the screens use them (scripts kept outside the project, in a
temporary folder). One lever at a time, repeated every year where the rules allow, otherwise doing nothing; Virginia,
seed 7; final score and rank after the vote. Baseline (do nothing): **105.7 points, 13th**. Computer colonies finish
between 132 and 150. Then mixed strategies over seeds 1 to 11.

| Strategy | Final points | Rank |
|---|---|---|
| Do nothing | 105.7 | 13 |
| Builder (every spare Coin into buildings, 1,489 Coin) | 109.9 | 13 |
| Randolph's pick on every desk, every year | 111.4 | 13 |
| Follow the advisor's "invest your idle Coin" | 104.3 | 13 |
| Boycott + invite + Mission step + muster (264 Coin in 13 years) | 145.1 | 2 |
| The same + two aid orders a year | 151.8 | 1 (seeds 1-5: 1st, 5th, 2nd, 3rd, 13th) |
| Patriot (defy, boycott, resolves, printer, invites, Mission, aid, schools) | 153.1 | 1 |

The fifth seed shows the other swing: when the vote fails (The Olive Branch), Service counts half and Wealth half again,
so the same plan falls to 13th. The player could not have seen that coming (the forecast is almost always wrong).

### Every desk, law and act: do you know why, and what you get?

Points are the change against doing nothing (seed 7).

| Desk | Choice | Measured | Verdict |
|---|---|---|---|
| Treasury | Taxes high / low | +1.2 / −4.2 | Clear, but small: taxes are 11 of Virginia's 107 Coin a year. Say so. |
| Treasury | Issue paper money (yearly) | +0.8 | Unclear: the button says "Free", it actually gives about +21 Coin now. Never vetoed in any Virginia game (Suspicion stays low). Neutral lever; label it "+21 Coin now". |
| Treasury | Open a loan office | +0.7 | Fine but slow; say "about +1.5 Coin a year". |
| Treasury | Prices meter | | Only paper money moves it. Shown on the Treasury desk; fine. |
| Trade and Works | Smuggle a little / a lot | **−13 / −12** | **Trap.** The words say "more Coin"; customs seize more each year and Suspicion climbs. Either fix the rule or say "usually loses goods to customs". |
| Trade and Works | Buildings | +1 to +5 each, built early | Understandable but nearly pointless for the score (problem 1). Shipyards at level 2: never worth it. |
| Trade and Works | Open a public granary | | Pointless for Virginia: a poor harvest never starts in the South (it comes from northern and middle news cards, or deep debt). |
| Trade and Works | Trade deals (Letters) | | **Dead.** Offered 0 times to any colony in a whole game: goods are sold before anyone has a surplus (`sim.js` 379-393 looks at stock above "keep"). |
| The People | Land cheap / strict | −3.5 / +3.2 | Clear, but "strict" always wins; People points are weak. |
| The People | Open to other faiths | −0.5 | Pointless for Virginia. |
| The People | Poor relief / inoculation / printer | +0.8 / −0.1 / +2.1 | Inoculation only matters if smallpox comes; it never did for a do-nothing Virginia in 10 seeds. The printer is worth it and opens grammar schools, but nothing on the People desk links the two. |
| The People | Schools | +0.7 for 94 Coin | Never worth it in points; its gains (growth, Patriot, Influence) are not shown. |
| The Assembly | Obey / Ask politely / Defy | −6 / 0 / −0.2 | Obey loses the Congress (Service). Defy earns almost nothing for its risk. |
| The Assembly | **Join the boycott** | **+14, free** | **Dominant.** The best single choice in the game, explained only as a dilemma. |
| The Assembly | Pass resolves (yearly) | +3.2 for 75 Coin | Fine. |
| The Assembly | Mission step | 0 alone; +12.5 with three invites | **Unclear.** The words ("Host the Congress") do not match the check (3 leaders). |
| The Assembly | Invite people | +4.5 for four | Unclear: every person is identical (section 4). |
| Letters | Send aid (20 a year) | +1.5 for 260 Coin | Weak unless the vote passes; four separate buttons (5, 10, 15, 20) for one choice. |
| Letters | Petition the Crown | 0 | **Pointless** for Virginia (free, lowers a Suspicion that is already low). |
| Militia | Muster yearly | +12.7 for 162 Coin | Strong (Defense counts at the end and in the 1775 fighting), but the preview never shows Defense. |
| Militia | Militia buildings | −1 for 523 Coin | Never worth it. |
| Frontier | Push west | −5.6, raids every time | **Trap.** Words say "extra Coin, more newcomers". |
| Frontier | Rangers / envoys yearly | +0.6 / −2.1 | Pointless unless you push west: Frontier Peace sits at 47, above the raid line of 40, all game. |

### Events and meters that connect to nothing visible

- **Troubles:** a do-nothing Virginia never had one in 10 seeds; a builder got smallpox in 6 of 10 (big trading houses);
  poor harvest never (wrong region); frontier raids only when pushing west. Most of chunks C and D will not be seen in a
  normal Virginia game.
- **Frontier Peace** moves only with "push west". **Crown Favor** only counts in the King's Peace, which robots almost
  never reach, and quietly costs Contentment. **Unity** decides the ending but is never shown as a number. **Goodwill**
  gates invitations and adds a little Influence, shown only in the Letters list. **Defense** matters only in 1775 and at
  the end, with no warning before.
- The yearly news card is applied during the year and only reported afterwards; it could be announced at the start of
  the year (it is already fixed by the seed), which would give players something to react to (section 9).

### Dead ends and confusing states

- Washington's and Mason's cards end with nothing to do. The Mission slot opens the Assembly, whose Mission button
  promises the wrong thing.
- "Build a large plantation in Williamsburg" when none stands there; tier pips that ignore what the colony has.
- "Not now: Not now: open a public granary: needs farms at level 2." (`panels.js` 437 adds "Not now:" to a reason that
  already has it, from `play.js` canAdd.)
- Desk shows "42.9 Coin" with "you need 73 Coin in all"; a person card shows "16 Coin" and "15.8 Coin now".
- The "Coming soon" box on a desk is dark ink on a dark panel (`style.css` 398 sets ink colour inside `.dbody`).
- Norfolk's mood says "crowded, and prices are rising" while Prices are exactly normal (`play.js` 711).
- Coin appears three times (resource bar, desk strip, tray) with two different meanings ("left after orders" and
  "in the chest").

---

## 9. Game feel and fun: small, concrete ideas

All are visual (no sound), original and kid-friendly, and stay away from hard history.

1. **Build feedback right away.** Adding a building order puts scaffolding on its lot at street level and a small hammer
   on the town's badge; at year's end the sweep shows the building rising (a quick grow-in) with the existing sparkle
   and a floating "+2.4 Food a year". Removing the order takes the scaffold away.
2. **Coins that fly.** Adding an order sends a few coins from the tray's Coin box into the new order card (400 ms, CSS
   only). On What happened, coins fly from the towns into the chest while the number counts up.
3. **The rank badge flips.** When the rank changes, the old number slides up and the new one slides in, green or red.
4. **Three goals for the year, with stars.** Small goals made by fixed rules from your colony ("Open your first trading
   house", "Join this year's boycott", "Keep every town content"). Each one met earns a gold star on the year's page in
   the Overview. No points at first, just the reward of ticking them.
5. **A "next step" chip** on the tray: "1 Read your letters (2) · 2 Give your orders · 3 End the year", each ticked as
   it is done. It answers "what should I do now" without the advisor.
6. **The boycott tally.** In a boycott year, show "4 of 13 have joined, 7 needed" with a row of thirteen little flags.
   The computers' choices are already fixed when the year begins, so the game can truthfully say "If you join, it will
   be 7: the boycott works." That is real tension, earned by information, with no dice.
7. **Letters that warn.** Open the year's news card at the start of the year as a letter ("A dry summer is coming to the
   southern colonies"), so the player can prepare. It is already chosen by the seed.
8. **Town milestones.** When a town passes 1,500 or 6,000 people, a ribbon: "Richmond is now a town!", and its drawing
   steps up.
9. **Trouble on the map.** A pulsing red marker over the town with smallpox or the frontier with raids, which opens the
   trouble card.
10. **Mission stamps.** Each Mission step stamps a wax seal on a small scroll in the Overview; the fourth seal glows when
    the real condition is met.

---

## Things I could not verify, and why

- **Touch and the iPad by hand:** only screenshots at 820x1180; no taps, swipes or the Home Screen app.
- **Animations and the sweep:** screenshots freeze a moment; I did not watch the fly-in, the sweep or card slides.
- **The live site:** not opened; I reviewed the local files at commit f4d69d6, which is what `main` publishes.
- **Other colonies:** all terminal games played Virginia (the only colony with an advisor); the balance findings may
  differ for small colonies.
- **The what-if balance change** in chunk 2 was tried only on a temporary copy of the rules, with the computer colonies'
  personalities unchanged (investments counted at full value and price growth 0.35 instead of 0.55: a builder rose
  from 110 to 140 points, and building plus the four core orders beat the core orders alone by 22 points). It needs the
  real robot balance run before anyone relies on it. Note that the 0.7 used for buildings in Wealth is typed inside
  `sim.js` (line 91), not in `rules-data.js` where every number is meant to live.
- **Historical claims** in the proposed notes and letters (for example a Stamp Act rumour in 1764) need the usual source
  check before they ship.

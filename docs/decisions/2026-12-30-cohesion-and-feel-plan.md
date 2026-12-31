# One game, not many parts: the cohesion and feel plan (2026-12-30)

Status: **proposal, nothing built**. Answers `2026-12-30-playtest-notes.md`. Twelve chunks, built one at a time.
Nothing is cut or merged: every good, building, place, meter, law, power and mission stays, and each one gets a job.

Words used here: a **part** is one of the eight buttons at the bottom. A **move** is the one big thing a part does in a year.
A **pile** is one of the seven things that make up your score.

---

## 1. The game in one page

**You run one colony from 1763 to the vote in 1776. The best-ranked colony of the thirteen wins.**

Each year is one turn:

1. **Look.** What did last year do? What does Britain want? What is running short?
2. **Decide.** Go through the eight parts. In each, make this year's move or carry on as you are. The button turns green.
3. **End the Year.** All thirteen colonies act together. Ships sail, buildings rise, prices shift, ranks change.

**The loop that ties it together:**

```
  towns and buildings  -->  GOODS  -->  pay for moves in the eight parts  -->  the seven SCORE piles  -->  your RANK
          ^                   ^                        |
          |                   |                        +--> changes prices, families, friends and Britain's mood
          +--- better buildings, swaps with friends <--+        for the other twelve, who do the same to you
```

Goods are the fuel. If you cannot make a good, you build for it, swap for it, or pay the market price that everyone's
selling and buying has set. That one rule connects buildings, neighbors, Britain and missions.

### How every part ties in

| Part | Uses | Makes | Score piles it moves | What it does to other colonies | What you see on the map |
|---|---|---|---|---|---|
| **Treasury** | taxes, paper money, loans | Coin | Wealth up; People down if taxes are high | rich, low-tax colonies draw families away from others | Coin flying to the bar, happy or grumbling towns |
| **Trade and Works** | Coin + Timber to build; crates to ship | all six goods | Wealth; People (Food) | your crates lower that good's price for everyone; swaps make friends | buildings growing, wagons on roads, ships at sea |
| **The People** | Coin + **Food** | families, health, schools | People, Influence | families move to the more appealing colony | towns filling out, families walking in |
| **The Assembly** | Coin + **Rum** | Patriot feeling, resolves, boycotts | Service, Influence; Crown down | a boycott needs 7 of 13; everyone's defiance sets how hard Britain hits | flags on colonies that joined |
| **Diplomacy** (today "Letters") | Coin + **Imported Goods** | petitions, aid, joint ventures | Crown, Service, Influence | friends swap fairly, rivals refuse; aid helps the colony you send it to | a rider to a neighbor, a ship to London |
| **Militia** | Coin + **Food** | Defense, safety | Defense, Service; Crown down | a strong neighbor steadies your frontier, and you steady theirs | drill square, companies marching |
| **Frontier** | Coin + **Imported Goods** | Furs, land, frontier peace | People, Wealth | trouble in the west spreads to neighbors | a party going west, forts, fur wagons |
| **Secret Mission** | Coin + **Timber** | mission steps, extra hands | Mission | some steps need friends, a swap or a boycott | your secret marker, seen only by you |

**All six goods have a reason:** Food feeds people, moves families and drills militia. Timber builds everything and pays for
missions. Rum opens the Assembly's doors and welcomes Council members. Imported Goods pay for diplomacy and the west, and
a boycott cuts them off, so you must choose. Tobacco is the best Coin and buys from London. Furs please the Crown and
sell high. Rum is still never used in dealings with Native nations.

**The boycott is now a real dilemma.** Join, and you gain Service and Influence but cannot buy Imported Goods, which your
letters and western parties need. Stocking up first, or having a friend, starts to matter.

---

## 2. The answers, one recommendation each

### 2.1 Eight parts turned green, instead of a handful of orders

**Do it. One main move per part per year replaces order slots.**

- Each button is **grey** (not looked at), **gold** (something picked, not settled) or **green** (settled).
- A part goes green with **Settle** or **Carry on as we are** (free). "Settle and next" walks to the next part. Any green
  part can be reopened and changed until End the Year.
- Ending early is allowed. The button says "3 parts carry on as they are". No nagging pop-up.
- **Free, as many as you like:** taxes, laws and stance, buildings (they cost Coin and Timber), shipping, answers to trouble,
  and welcoming a Council member.
- **One a year in that part:**

| Part | Its moves |
|---|---|
| Treasury | paper money, loan |
| Trade and Works | swap, granary |
| The People | relief, inoculation, printer, market day |
| The Assembly | resolves, committee |
| Diplomacy | petition, aid, joint venture, grant |
| Militia | muster |
| Frontier | survey, envoys, treaty, fort, rangers |
| Secret Mission | one step |

**What replaces scarcity: every move is paid in Coin plus that part's own good.** Starting numbers, multiplied by colony
size: People 2 Food, Assembly 0.5 Rum, Diplomacy 1 Imported Goods, Militia 2 Food, Frontier 0.5 Imported Goods, Mission
1.5 Timber. Missing goods are bought at the market price automatically, and the price shows first, so nobody is locked
out. In a boycott, missing Imported Goods are replaced by homemade ones at twice the Coin.

**The bought order slots become "Extra hands."** Same Secret Mission deeds and prices, but each gives one extra move a year in
any part. Nothing the owner earned is deleted.

**This was tested, not guessed.** On a throwaway copy of the engine, robot players played full games against twelve
computer colonies. "Everything" is a robot that does a bit of everything, the style most likely to break this:

| Version | "Everything" wins | What happened |
|---|---|---|
| Today, order slots | 15% | fair |
| No limit at all | 38% | too strong |
| One move per part, Coin only | 38% | the limit alone does not help |
| **One move per part, paid in goods** | **25%** | under the 35% bar, tied with the best focused plan |
| Same, with moves made stronger | 25% | computers got stronger too, focused plans fell. Do not do this |

Two problems it found, which chunk 2 must fix: the Patriot plan fell to 4% (Rum and Imported Goods cost it too much, which is
why those numbers are halved above; the halved numbers are **not yet tested**), and colonies drifted apart (Massachusetts
won most, Georgia sank to last), so all thirteen need a retune. Samples were small: 39 to 60 games a version.

### 2.2 The Council starts with only the advisor

**Yes. Members are earned, and each one makes a part better. Members do not unlock the part itself.**

- Year one: only the advisor (Peyton Randolph in Virginia). All eight parts work at a basic level from the start.
- **To earn a member: use that part's move in two different years.** (For Trade, building counts.) Its expert then
  offers to join. The button shows two small dots that fill, so progress is visible.
- You welcome **one member a year**, for Coin and a little Rum. Eight seats, one per part.
- **A seated member gives the part two things:** their own job as a second move each year, and that part's Powers.
- Every colony follows the same rule. The other twelve get plain seat titles ("Keeper of the books") and small jobs.
- Virginia's existing people and all 15 of their jobs stay. If two people suit one seat, you choose who sits, and
  you can swap them. One person holds one seat. People still arrive in the years they do today.

| Part | Virginia's people |
|---|---|
| Treasury | Thomas Dunlap (keeps his flour job, plus a small new one: careful books, a little Coin) |
| Trade and Works | Archibald Sprowle, Jacob Ammon |
| The People | Mercy Hollins |
| The Assembly | George Mason; Patrick Henry from 1765 |
| Diplomacy | Hannah Brooke, Richard Henry Lee |
| Militia | George Washington |
| Frontier | Ezekiel Crane, George Washington |
| Secret Mission | Richard Henry Lee; Thomas Jefferson from 1769 |

*Why not lock the parts behind members?* A new player's first year would be a row of padlocks, and an early mistake
could shut a door for years. Making parts better still gives the thrill of opening something. Only the first four
members add yearly Influence and Patriot feeling, as today, so a full Council is not a runaway.

### 2.3 Sell / Keep / Hold becomes a cellar and a ship

**One slider per good: crates left in the store, crates on the ship.**

```
   TOBACCO     In the store [####......] 4      On the ship [######] 6  -->  +18 Coin
                          (-)  ======|======  (+)            [ Auto ]
```

Auto keeps exactly what next year needs and ships the rest. Drag, or tap − and +, to change it. The Coin updates live, and
the ship on the map gets fuller. "Keep" as a word disappears. Old settings carry over: sell = store 0, keep = Auto,
hold = store as many as fit.

### 2.4 Goods you can read at a glance

Each good is a card with a **picture**, four numbers and buttons. No paragraphs.

```
  [grain sack]  FOOD        HAVE 9    NEED 12    NEXT YEAR 14     SHORT 3 (red)
  Used by:  [towns] 8  [drill] 2  [relief] 2
  Get more: [ + Farm in Norfolk  +4 ]  [ Swap with Maryland ]  [ Buy 3 for 7 Coin ]
```

- **Hover (or tap on iPad) any good, anywhere:** towns that make it glow on the map with "+4", the rest dim, and roads and
  ships carrying it light up.
- Costs on every choice are pictures with numbers. A good you lack is red and tapping it opens its card.
- The top bar shows each good with an up or down arrow for next year.

### 2.5 The score ties to everything

- **Seven piles, seven icons, always on screen:** Wealth, People, Service, Influence, Mission, Crown, Defense. Each has a
  small bar showing where you sit between the last and first colony, and your rank.
- **Defense must count.** Today it scores in only one of the four endings. Give it a small weight in all of them (0.1 point per
  Defense, about 6 points of roughly 200). In the test, larger weights went with weaker focused plans, so keep it small.
- **Every choice shows what it does, using those icons.** "Now" is an exact number. "By 1776" is one to three arrows,
  because it assumes nothing else changes and should not look more certain than it is.

```
   [ Hold a muster ]      Cost: 6 Coin, 2 Food
   Now:      Defense +0.7   Service +0.3   Crown -0.2
   By 1776:  Defense ^      Service ^^     Crown v
```

  These are real: the rules engine plays the years ahead with and without the choice. One year takes about 8 thousandths
  of a second, so an option takes about a tenth of a second or less. Done on hover and remembered.
- **Three goals a year, beside the score, with ticks:** one from your weakest pile, one from your way to play, one from this
  year's events. Today a robot that meets nearly every yearly goal still finishes last, so goals must be picked by what
  gains the most points. That is part of chunk 3.

### 2.6 How colonies affect each other

Much of this exists in the rules but is invisible. **Show it first, then add three small things.**

*Already real, to be shown:* shipping a good lowers its price for all; families leave for more appealing colonies; seven
colonies make a boycott; everyone's average defiance sets how hard Britain hits; friends and rivals; sickness spreads.

*New, small and predictable (no dice):*
1. **One letter a year with a real request.** "Maryland is short of Food. Send 3 for 7 Coin?" Yes warms them to you. No cools them.
2. **Neighbors lean on each other.** A neighbor with strong Defense steadies your frontier. A troubled one unsettles it.
3. **An "Others" line** on choices that touch rivals: "Tobacco price falls for Maryland and North Carolina."

At year end, **"What the others did"** shows three things that changed *your* game, each with a map highlight.

### 2.7 Scouts and movers

- **Every move sends something across the map:** a petition is a ship to London, aid is a rider, a swap is a wagon or sloop,
  a survey is a party going west. It sets off when you settle the part and arrives when the year ends.
- **A scout you assign.** Pick a colony; the scout walks there and next year you see what it lacks, its way to play and its
  likely next move. Information only, no score, one scout at a time. Free.

### 2.8 Layout

- **Left: the main panel,** full height from the top strip to the bottom of the screen. With no part open it shows **This Year**:
  the eight-part checklist and the three goals. It folds away with one button.
- **Bottom: one small centered bar,** about 62 pixels tall (today about 170): eight parts and End the Year. Nothing else.
  The order tray goes, since the green parts now show it.
- **Top: two thin rows.** Row 1: year, colony, zoom, Coin and goods. Row 2: seven score icons with bars, your rank, three goals.
- **Right edge tabs, in this order: Playbook, Overview, Letters, Almanac, History.** News joins Letters as "Last year."
- **"Player Mat" becomes "Playbook":** one word, and it says what it is for, how you plan to win.
- The bottom "Letters" part becomes **"Diplomacy"**, because two things called Letters (one to write, one to read) confuse.
- The right card runs full height only when the window is about 1720 wide or more. Below that it stops above the bar.

**The owner's own window is about 1437 x 670, shorter than any size we tested.** There an open board gets about 390 pixels of
height and is cut off. It becomes the first size every chunk is checked at.

### 2.9 Overview

- **A range chart per pile:** a line from last to first colony, a box around the middle half, a tick at the middle, your marker
  and your rank. That is the box-and-whisker idea, drawn so a child can read it.
- **A line chart** of your score and rank by year, with the leader's.
- Tap a pile for all thirteen as bars and three buttons: "What raises this."
- Colonies you have not met stay unnamed.

### 2.10 Pictures drawn by our own code

- One new file, `src/art.js`. No downloads. Six goods (sack, leaf bundle, logs, pelt, barrel, crate) plus Coin, and side-view
  buildings for all nine kinds at every stage (about 29).
- **Colony level:** each town shows its best few buildings beside it as little pictures that grow by stage. A fishery goes from a
  drying rack to a wharf to a full harbor.
- **Town level:** the same building, large, standing on its lot, with labels moved off it. Ships on the stocks grow with the shipyard.
- **On the choice itself:** now, and a ghost of the next stage beside it.

### 2.11 Movement that stays light

- A second, see-through canvas over the map. **The painted map is never redrawn for an animation.**
- At most 40 movers and about 20 frames a second. It pauses when the page is hidden or the map is being dragged, slows itself if
  frames run long, stops for people who ask their device for less motion, and has an on/off switch.
- Routes come from real trade: more crates means more and bigger ships, wider roads, busier wagons.
- Sea lanes are hand-placed points, and a test proves none crosses land.

### 2.12 Almanac and advisor

- **The Almanac never names what is coming.** It keeps this year, rumors already heard (next year's price news is one), and a
  growing log of the past. "Opens in 1774" becomes "Not yet." A test scans the screen words for later years and titles.
- **"Ask Mr. Randolph":** about 24 prepared questions grouped by part ("Why am I short of Food?", "How do I catch the
  leader?"). Answers fill in from your real game and end in a "Show me" button. No AI.

---

## 3. What the main screen looks like

**1437 x 670 (the owner's window) and 1280 x 800, a part open:**

```
+-------------------------------------------------------------------------------------------------------------+
| 1766  Virginia   [Colony|Town|Lot]    (coin)84  (food)9^  (tob)14v  (tim)6  (fur)3  (rum)2  (imp)1   [Menu] |
| W ==|==4th  P ===|3rd  S =|==7th  I ==|=5th  M |===9th  C ==|=6th  D =|==8th    RANK 5   Goals [x] [ ] [ ]  |
+---------------------------+---------------------------------------------------------------------------+-----+
| THE MILITIA           [-] |                                                                           | Play|
| Is Virginia safe?         |                    ~ ~ ~                                                  | book|
|                           |        o Fredericksburg        ~ ship ~                                   |-----|
| [picture] Hold a muster   |         \ . wagon                                                         | Over|
|  6 Coin  2 Food           |          \                          ~ ~                                   | view|
|  Now  D+0.7 S+0.3 C-0.2   |           o Williamsburg ---- o Norfolk                                   |-----|
|  1776 D^    S^^   C v     |          [farm][shop]        [shipyard][wharf]                            | Let-|
|                           |                                                                           | ters|
| [picture] Raise company   |     scout . . . .                                                         |-----|
|  ...                      |                                                                           | Alma|
|                           |                                                                           | nac |
|---------------------------|    +-----------------------------------------------------------+          |-----|
| [Carry on] [Settle, next] |    |[Tr][Wk][Pe][As][Di][Mi][Fr][Se]      [ END THE YEAR ]     |          | Hist|
+---------------------------+----+-----------------------------------------------------------+----------+-----+
                                   green = settled   gold = picked   grey = not yet
```

**No part open: This Year.** Same frame; the left panel becomes:

```
| THIS YEAR, 1766           |
| Britain: the Stamp Act... |
| [x] Treasury   carry on   |
| [x] Works      Farm +4    |
| [ ] People                |
| [ ] Assembly              |   ...and so on, tap any line to open it
| GOALS                     |
| [x] Food for winter   P   |
| [ ] Join the boycott  S   |
```

**820 x 1180 (iPad upright):**

```
+--------------------------------------------+
| 1766 Virginia   coin 84  food 9  tob 14 ...|
| W P S I M C D bars     RANK 5   goals x o o|
| [Playbook][Overview][Letters][Almanac][His]|
+--------------------------------------------+
|                    MAP                     |
+--------------------------------------------+
| main panel, as a sheet, drag up or down    |
| [Carry on]                [Settle, next]   |
+--------------------------------------------+
| [Tr][Wk][Pe][As][Di][Mi][Fr][Se] [END YEAR]|
+--------------------------------------------+
```

---

## 4. The twelve chunks, in order

Each chunk leaves a working game that can be published. **1 to 4 make it make sense. 5 and 6 make it alive. 7 and 8 finish the
cohesion. 9 to 12 polish.** If usage runs out after 6, the owner still gets the heart of what they asked for.

**Times are rough guesses.** The last build's 15 chunks landed 10 to 40 minutes apart, some built side by side; these are
bigger. Total: about 7 hours, maybe 5 to 9.

**Every chunk, always:** read `docs/builder-brief.md` first (this plan replaces the plan, chunks and contract files it names).
Work only on the chunk's files. Update the computer colonies in the same chunk as any rule. Update `upgrade()` so
old saves load. Run `tools/stamp-versions.sh`, then `tools/check.sh` until it passes. Take hidden-Chrome screenshots at **1437x670,
1280x800, 1180x820 and 820x1180** and look at them. Commit. Publish only if everything passes, then check the live site.

### Chunk 1. The new frame (about 45 min)
- **Goal:** every panel where the owner asked for it, and an Almanac that keeps secrets.
- **Files:** `index.html`, `style.css`, `panels.js`, `board.js`, `cards.js`, `mat.js`, `game.js`, `advisor-script.js`; tests `board`,
  `desk`, `mat`, `advisor`, `letters`.
- **Rules:** none. The order tray's list moves into This Year for now; order slots still work and show as a count there.
- **Owner sees:** full-height left panel, slim centered bar, two top strips with seven score icons, five right tabs, Playbook and
  Overview as tabs, no future in the Almanac or on any "Opens in" label.
- **Checked:** new test that no later year or Act title is on screen in 1763, 1766 and 1770; every old screen id still opens; the
  advisor's introduction finds every target; no board cut off at 1437x670.
- **Risk: high for breakage.** The advisor points at `data-tut` names and old ids (`ledger`, `assembly`, `letters`): keep them all.

### Chunk 2. Eight parts, turned green (about 45 min)
- **Goal:** the new turn. One move per part, paid in goods.
- **Files:** `rules-data.js`, `sim.js`, `play.js`, `panels.js`, `actions.js`, `juice.js`, `advisor-script.js`; tests `sim`, `slots`, `play`, `jobs`,
  `powers`, `juice`.
- **Rules:** section 2.1. Council jobs count as an extra hand until chunk 7. Computers follow the same limits.
- **Owner sees:** grey, gold and green buttons; Settle, Carry on, Settle and next; costs in goods; "Extra hands" in place of slots.
- **Checked:** the balance bars in section 6 with the existing robot table (`tools/tests/sim.js`, mode `plans7`); a test that a colony with no
  goods and little Coin can still end every year.
- **Risk: highest for balance.** At most six tuning runs. If the bars are still missed, keep the best numbers, write them in the
  report and go on: chunk 12 retunes everything anyway.

### Chunk 3. Seven piles, and what every choice does (about 30 min)
- **Goal:** nobody ever asks "why would I do this?"
- **Files:** `rules-data.js`, `sim.js`, `play.js`, `plans.js`, `board.js`, `panels.js`, `markers.js` (icons); tests `play`, `sim`, `mat`.
- **Rules:** Defense counts a little in every ending. Yearly goals are chosen by points gained. Save each year's scores (needed by chunk 9).
- **Owner sees:** Now and By 1776 icons on every choice, goals beside the score, ticks when met.
- **Checked:** "Now" matches the engine exactly for every kind of choice; a robot that follows the goals must finish in the top half on average.
- **Risk:** speed. Work it out on hover, remember it, and show the choice first if it takes over 100 ms.

### Chunk 4. Goods you can see (about 35 min)
- **Goal:** the storehouse makes sense in five seconds.
- **Files:** new `art.js` (goods only), `panels.js`, `board.js`, `sim.js`, `rules-data.js`, `map.js` (highlight), `mat.js`; tests `goods`, `prices`, `tiles`.
- **Rules:** store-or-ship number per good, replacing Sell, Keep, Hold (section 2.3).
- **Owner sees:** real pictures of goods everywhere, Have / Need / Next year / Short, "Get more" buttons, the slider, towns glowing on hover.
- **Checked:** Have + harvest = used + stored + shipped for every good in 13-year games; old laws convert; tap works as well as hover.
- **Risk:** medium. Computers keep today's settings inside the engine.

### Chunk 5. The living map (about 35 min)
- **Goal:** trade you can watch.
- **Files:** new `life.js`, `map.js` (keep which towns each road joins), `game.js`, `style.css`; tests `map`, new `life`.
- **Rules:** none.
- **Owner sees:** tiny ships and wagons moving all year, growing in number and size with trade; roads that widen; ships setting out
  when you choose to ship.
- **Checked:** sea lanes stay on water; never more than 40 movers; no map repaint during animation; a frozen test switch
  (`&life=still&t=0.4`) for screenshots; drawing time printed.
- **Risk:** the light laptop. Real smoothness cannot be judged from screenshots, so the owner should watch it in the morning.

### Chunk 6. Buildings that grow (about 30 min)
- **Goal:** build a fishery, see a fishery.
- **Files:** `art.js`, `town.js`, `markers.js`, `map.js`, `board.js`; tests `town`, `lots`, `map`.
- **Rules:** none.
- **Owner sees:** pictures beside towns at Colony level, large buildings in town, now and next stage on each choice, bigger ships in the yard,
  scaffolding while building.
- **Checked:** screenshots of every kind at stage 1 and at its top stage, both zooms; labels never cover a building or a town name.
- **Risk:** crowding. At Colony level show at most three per town and "+2".

### Chunk 7. An earned Council, and Ask Mr. Randolph (about 45 min)
- **Goal:** members feel like rewards, and help is one tap away.
- **Files:** `rules-data.js`, `sim.js`, `people.js`, `play.js`, `panels.js`, `cards.js`, `advisor.js`, `advisor-script.js`; tests `jobs`, `powers`, `advisor`, `sim`.
- **Rules:** section 2.2, for all thirteen colonies. Old saves keep the members they have.
- **Owner sees:** one face at the start, dots filling, an expert offering to join, then a second move and Powers in that part. The question list.
- **Checked:** the balance bars; every "gather three leaders" mission can still be met; all 15 Virginia jobs reachable; every answer
  matches the game's real numbers.
- **Risk:** Powers arriving too late. If the robots show harm, open the first Power without a member.

### Chunk 8. Thirteen colonies that touch each other (about 30 min)
- **Goal:** feel the other twelve.
- **Files:** `rules-data.js`, `sim.js`, `play.js`, `panels.js`, `letters.js`, `letter-words.js`, `life.js`; tests `friends`, `sim`, `letter-words`.
- **Rules:** one request a year, neighbors leaning on each other. Small numbers.
- **Owner sees:** a request with Yes and No, "Others" lines, "What the others did" with map highlights, scouts and movers crossing the map.
- **Checked:** same seed and same choices give the same game; the scout's report matches what the colony then does, or says "likely".
- **Risk:** low to medium.

### Chunk 9. Overview charts (about 25 min)
- **Files:** `cards.js` (or new `overview.js`), `style.css`; test `overview`. **Rules:** none.
- **Owner sees:** range charts, the score line by year, all thirteen for any pile, "What raises this."
- **Checked:** chart numbers equal the engine's; readable at 820 wide; unmet colonies unnamed. **Risk:** low.

### Chunk 10. The Playbook (about 25 min)
- **Files:** `mat.js`, `plans.js`, `style.css`; test `mat`. **Rules:** none.
- **Owner sees:** six ways to play as six cards: a picture, one sentence, the piles it feeds, the goods and parts it uses, a good first
  move and how far along you are. Pick one and those parts and goals are marked. Tooltips everywhere. Better pieces.
- **Checked:** each card's claims match the rules; nothing from today's mat is missing. **Risk:** low.

### Chunk 11. Letters, History and the end of the year (about 25 min)
- **Files:** `letters.js`, `cards.js`, `letter-words.js`, `juice.js`, `game.js`; tests `letters`, `letter-words`, `juice`. **Rules:** none.
- **Owner sees:** shorter, tidier letters and history. A 10-second, skippable year end: ships arrive, buildings rise, Coin lands, score bars
  slide, rank flips.
- **Checked:** no fact or button lost; Skip always works; no new history claims. **Risk:** low.

### Chunk 12. Balance, review and a full look (about 40 min)
- **Files:** `rules-data.js` and small fixes anywhere. **Rules:** numbers only.
- **Do:** at least 100 games per plan; retune all thirteen colonies; an independent code review; play one full game by script; screenshots of
  every part at all four sizes.
- **Checked:** every bar in section 6. **Risk:** low.

---

## 5. What the owner decides before the night starts

| # | Question | Recommended, and what the builder does if there is no answer |
|---|---|---|
| 1 | One move a year in each of the eight parts, paid in Coin and goods, in place of order slots? | **Yes.** |
| 2 | All eight parts work from year one, and Council members make them better rather than unlock them? | **Yes.** No padlocks in the first year. |
| 3 | Virginia starts with only Peyton Randolph, so Washington and Mason must be earned? | **Yes.** |
| 4 | New names: "Player Mat" becomes "Playbook", and the bottom "Letters" becomes "Diplomacy"? | **Yes.** Easy to change later. |

---

## 6. Where this departs from the owner's ideas, and the risks

**Departures**
- **There is still a limit.** Going through all eight freely, with no limit, let "do everything" win 38% of games. One move each,
  paid in goods, keeps the feeling and the fairness.
- **Council members improve parts, they do not unlock them.** See 2.2.
- **The right card is not full height on the owner's current window,** because it would cover End the Year. On a wider one it is.
- **"By 1776" shows arrows, not numbers.** It is a forecast.
- **Missions and Powers are only connected, not redesigned.** The owner wants to revise those later.

**Balance bars (chunks 2, 7 and 12)**
- No plan wins more than about 35%, and every focused plan wins at least 5%. (Today the builder wins 5% and the merchant 3%.)
- "Everything" does not beat the best focused plan by more than 5 points of win rate.
- With computers in every seat, no colony wins more than about 20%, and none averages worse than 9th. (Today Maryland wins
  about 22% and New York averages 9.1. In the goods-paid test Georgia averaged 11.3.)
- Doing nothing finishes last.

**Risks**

| Risk | What we do |
|---|---|
| Balance drifts with three rules chunks | same bars each time, six runs at most, full retune in 12 |
| Tests describe the old rules (slots, jobs, desks, tray) | rewrite a test only when this plan changes the rule it guards, and list each one in the report |
| 18,000 lines, and layout touches many | chunk 1 moves and restyles; it does not rewrite. Keep old ids |
| Same seed must give the same game | no clocks or chance in `sim.js`; animation only reads the game, never changes it |
| Old saves | `upgrade()` in every rules chunk; if one cannot be carried fairly, say so and offer a new game |
| Light laptop | limits in 2.11; no long browser sessions |
| Hard history | no new words about slavery or Native nations; wanted words go on a list for the owner |
| Unattended publishing | note the starting commit; undo with a normal revert, never a force-push; stop the night if `check.sh` cannot pass |

**Not known yet:** how the motion feels, how dragging and tapping feel on a real iPad, and whether the halved goods prices fix the
Patriot plan. Screenshots and robots cannot answer the first two.

---

## 7. Shapes for the builder

Names to agree on, so chunks fit together. All numbers live in `rules-data.js` with a comment saying why.

```
R.PLACES      [{ id:"people", name:"The People", good:"provisions", units:2 }, ...]   eight, in bar order
              ids: treasury trade people assembly letters militia frontier mission   (keep "letters"; only its name changes)
R.PLACE_OF    { relief:"people", petition:"letters", muster:"militia", ... }          every one-a-year move
              trouble answers (kind "response"), recruit, invest, slot, power, london: not moves
DolSim.placeOf(order), DolSim.moveCost(state, i, order) -> { coin, goods, bought }, DolSim.movesLeft(state, i, orders)
c.sl          stays: now counts extra hands
c.kp          per good: null = Auto, or crates to store. Overrides the old hold_ laws for that good
c.pu          per part: how many different years its move was used
c.seat        per part: person id, or null
G.settled     { people:true, ... } screen only, cleared each year, never sent to the engine
G.hist        [{ year, rows:[{ id, rank, total, wealth, people, service, influence, mission, favor, defenseBonus }] }]
DolPlay.effect(draft, choice) -> { now:{ pile:number }, later:{ pile:-3..3 }, others:[...] }     exact now, forecast later
              forecast: play a baseline to 1775 once a year in idle time, reuse the computers' choices from it, change only yours
DolArt.good(id, size), DolArt.building(sector, stage, size)    drawn once, then kept as pictures
DolLife       start(), stop(), sync(G), setOn(bool); reads the game, never writes to it
R.LEGACY.defenseAlways = 0.1
```

Move goods are taken at the start of the year's orders step, before the harvest, so they come from what you HAVE. Units are multiplied
by colony size and rounded to the nearest half, with a half as the least.

New screen test switches to add beside the ones in `game.js`: `settled=all`, `life=still&t=0.4`, `seats=militia,trade`, `hover=provisions`.

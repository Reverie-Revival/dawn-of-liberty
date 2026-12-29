# Fun Tester: chunks F to H (2026-12-28)

Fresh Fun Tester pass after chunks F (make building matter), G (colony in the free band) and H (what you get). No game code
was changed. Evidence: hidden-Chrome screenshots at 1280x800 and 820x1180 (plus a few tall 1280-wide shots so whole cards
show), a 3-year family run through DolPlay in jsc, and 36 terminal games per plan (seeds 1 to 6, six seats: Virginia,
Massachusetts, Pennsylvania, New York, Georgia, South Carolina). `tools/check.sh` passes.

Screenshots are in `/tmp/dolfun/shots/` (temporary, not in the repo). The robot scripts are `/tmp/dolfun/plans6.js` and
`/tmp/dolfun/family.js`.

## Verdict: fix first

Chunk H did its job on paper: every card has the four slots, the Treasury shows what each building earns, and the Storehouse
gives every good a purpose line. Building now beats doing nothing by 31 points, so F's main target passes. But a family
player still feels nothing after three years of building, a few labels are wrong or broken, and the Patriot plan wins most
games. The small fixes below belong to H. The balance items are for J and K, but they are listed so they are not lost.

## Scores (1 to 5)

| | Score | Evidence |
|---|---|---|
| **Clear** | 3 | The four slots (You get / It costs / It makes worse / Good for) and the payback line read well (`desk-trade-tall.png`). But the building card's Tiers list shows "✗ undefined" five times (`card-fishery-tall.png`), one price shows as three numbers (28 / 27.7 / -29), and the Mission shows two counters that disagree ("step 3 of 4" and "leaders 0 of 3"). |
| **Choice** | 2 | Patriot wins 72% of seats, and Grower, Frontiersman and Merchant all finish below plain Builder. Aid, envoys, defy and a Mission step on their own all lose points or gain nothing. |
| **Feedback** | 2 | Build the fishery Randolph picks and the Food bar drops from 12 to 5.2 with a red arrow (`y1-changed-L.png`). "What happened" lists the building's cost but not what it made. |
| **Tension** | 2 | The goods bar stays at Food 5, Timber 6, Rum 2, Imported Goods 0 for three years either way. The chest piles up to 326 Coin by 1766. The Assembly, Letters and Frontier desks all say "Nothing here stands out this year". |
| **Progress** | 2 | The rank badge says "10th of 13" for all three years whether you build or not. Points after three years: 71.8 for building, 70.9 for doing nothing. Building pays back only in the second half of the game, and nothing shows the player that. |

## The 3 most boring or confusing moments

1. **"I built a fishery and my Food went down."** At the end of 1763 the bar shows Food 5.2 ▼ and Imported Goods 0.1 ▼
   (`/tmp/dolfun/shots/y1-changed-L.png`). Food falls the same way with no orders at all, because surplus is sold. The
   "What happened" card says "Fisheries grew to level 1 (cost 27.7 Coin)" and never says "+2.4 Food, +1.9 Coin".
2. **Three years of building and nothing changes.** The badge stays at 10th, the goods stay frozen, and the chest is lower
   than if you had done nothing (118 against 348 Coin). The building value is in Wealth, but nothing on screen says so
   (`y3-map-L.png`, `y3-treasury-L.png`).
3. **The Mission looks broken.** "Mission step 3 of 4: Invite three leaders" arrives while the progress line says "Leaders
   invited: 0 of 3". The Mission card also says "Good for Statesman" and "it works for Goodwill and Service"
   (`desk-assembly-y3.png`). In the robot games, Mission steps alone are worth 0.2 points: a Coin sink unless you also invite
   leaders.

Runner-up: on the building card, the Tiers list reads "✗ undefined" under every tier (`card-fishery-tall.png`). The cause is in
`src/cards.js` near line 296: it prints the raw rule needs (objects like `{harbour:true}`), which have no `.text`, and marks each
one unmet.

## Dominant, pointless and trap choices (robot evidence, 36 games each)

| Choice | Points vs do-nothing (123.1) | Note |
|---|---|---|
| Send 10 Coin a year to the common cause | -1.5 (15 Coin: -2.2) | **Trap.** +10 Service costs -18 Wealth. With building it is still -4.3. |
| Envoys every year | -2.0 | **Trap** on its own. "once" orders can be repeated every year. |
| Defy | -2.9 | Pointless on its own. |
| Mission step only | +0.2 | Pointless without the leaders (see moment 3). |
| Pass resolves (every year, about 6 Coin) | +2.9, and +1.5 on top of Builder | Cheap and repeatable. Part of the Patriot engine. |
| Invite a leader | +7.0 | The strongest single order. In the Council, not on a desk. |
| Patriot combination (defy, boycott, invite, resolves, printer, Mission) | +46 | **Dominant**: average rank 2.6, wins 72%; 75% without the aid. |

Randolph's pick never suggests the winning moves. It leaves out anything that worries Britain, so in 1766 the Assembly says
"Nothing here stands out" while resolves and invites are the best things to do.

## The six plans (plus baselines)

One human-like seat against twelve computers. "Top 6" means finishing in the top half.

| Plan | Points | Avg rank | Top 6 | Wins | Works? |
|---|---|---|---|---|---|
| do-nothing | 123.1 | 12.8 | 0% | 0% | baseline |
| builder | 156.7 | 8.1 | 25% | 22% | yes, but swings by seat: Georgia 1st, Massachusetts 13th |
| **Merchant** (trading, shipyards, mills, deals, invite, Mission) | 151.1 | 9.4 | 25% | 11% | **no**: below Builder. Boatyard nets +0.8 Coin a year on 72 Coin; deals give about +2 Influence and nothing else |
| Merchant with smuggling | 149.0 | 10.5 | 19% | 8% | no |
| **Grower** (low tax, cheap land, tolerance, relief, inoculation, granary, farms, schools) | 131.4 | 11.0 | 17% | 14% | **no**: worst plan. +7 People costs -34 Wealth; still 135 with normal tax |
| **Courtier** (comply, petition, no boycott, loyalist path) | 161.6 | 8.1 | 36% | 31% | **only as Builder**: Crown Favor scored 0 in every game (it counts only in the King's Peace, which never came) |
| **Patriot** | 169.0 | 2.6 | 89% | 72% | **too strong** |
| **Statesman** (deals, aid, sympathy, boycott, invite, Mission) | 165.8 | 4.9 | 67% | 44% | yes, through Service and Influence at 1.5x in Declaration Day |
| **Frontiersman** (push west, cheap land, rangers, envoys, muster, militia) | 139.5 | 10.9 | 17% | 17% | **no**: envoys and muster every year drain Coin; push west adds no People score. "Push west + build" alone gives 161 |

Section 6 targets: Builder beats do-nothing by 31 (target 20 or more): **pass**. Builder plus the four cheap orders beats the
four alone by 23.7: **pass**. No single order above 8 (boycott 7.3, invite 7.0): **pass**. No colony wins more than 14%:
**fail**, Massachusetts wins 29% of default computer games (`measure 30`) yet is last as a human seat. Ending mix: Declaration
64%, Divided 32%, Olive 4%, **King's Peace 0%** with computers. Patriot is beyond "competitive". Courtier, Grower and
Frontiersman are J and K work as planned.

## Does every good and every desk have a visible purpose?

- **Goods:** yes in words. The Storehouse has a "What it is for" line for all six goods. In play they still have no job:
  - Rum stays at 2 all game for Virginia.
  - Furs is always 0 and still sits in the top bar.
  - Imported Goods sits at 0 while the colony buys what it is short.
  - The Storehouse says "keep some Rum", but everything is sold automatically (chunk I).
  - The flow line "12 (+10.5 a year, 7.4 eaten, 9.9 sold)" does not add up for a reader.
  - On iPad the bar shows icons only, no names.
- **Desks:** every desk has a blurb, a pick box and four-slot cards. Letters has no real choice besides aid (a trap), and it
  shows "If the game ended now: The Olive Branch", which names an ending (the owner asked not to). Frontier and Assembly
  picks are empty. Militia offers only Defense, which pays only at the very end.

## Look and consistency

Still handsome and consistent: parchment cards, navy panels with gold trim, green, red and gold chips in one style on every
desk and card. Weak spots:

- Under each card there is a row of unlabelled icon-and-arrow chips that repeats the slots.
- The dashed "Pros · Cons · Next year" box looks like a placeholder.
- On iPad the card's top picture is cropped to a giant sail or roof (`card-fishery-P.png`, `storehouse-P.png`).
- Randolph's portrait sits over desk text on iPad (`desk-trade-P.png`, `y3-assembly-P.png`).
- At the opening, his speech bubble covers the Coin card in the tray (`open-L.png`, `open-P.png`).
- At 1280x800 the building card shows only the story and the button; the four slots are below the fold (`card-fishery-L.png`).

## Fix first (smallest first)

1. `src/cards.js` near line 296: build the Tiers list from `DolSim.needText` (or the needs that come with the entry), with real
   met or unmet ticks. No more "✗ undefined".
2. `src/actions.js` TOUCH_WORDS and goodFor: make the words match the real effects.
   - Resolves: "Patriot feeling, Unity and Influence", not "Goodwill and Service".
   - Mission card: "Mission points at the end", with a plan tag that matches the colony's Mission.
3. One price everywhere: the chip, the button and the preview should show the same rounded number (28, not 27.7 and -29).
   The pick preview should lead with the yearly gain ("+5.8 a year, pays back in 5"), not only "Coin 172 to 143".
4. The "What happened" card: one line per new building with what it made ("Fishing boats: +2.4 Food, +1.9 Coin"). When Food
   falls, add one line on why ("people ate 7.4, 9.9 sold"). Make the Storehouse flow add up as made − eaten − sold = change.
5. Progress you can see: the rank badge or "What happened" shows points and the change ("71.8 points, +8.9 this year, 2.1
   behind 9th"), plus "your buildings are worth X in Wealth". Then building feels like progress before the rank moves.
6. Mission: one counter. Either the step order only counts when its condition is met, or the progress line explains both.
7. iPad: fit the card's top picture to its height (no crop), and keep Randolph's portrait and speech bubble off the tray and
   desk text.
8. For J and K (balance, not H):
   - Limit resolves to once per Act, or let it fade when repeated.
   - Make aid pay back, for example with a Goodwill or Influence return, or cheaper aid.
   - Make Crown Favor score outside the King's Peace.
   - Have push west add People.
   - Raise the trading house and shipyard yield.
   - Retune the Massachusetts seat.
   - Let Randolph suggest invites and resolves when they are the best move.

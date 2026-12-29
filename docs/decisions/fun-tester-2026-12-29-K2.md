# Fun Tester: chunk K2, the player mat (2026-12-29)

**Evidence.** Hidden-Chrome screenshots, Virginia seed 7, at 1280x800 and 820x1180: the mat in 1763 and 1766, the map, and "What
happened". Whole games in jsc: robots playing each plan with each focus, and a robot that chases every goal. **Not tested:** real
clicking, the tutorial step, the monitor size, `tools/check.sh`. No game code was changed; trial numbers were run on a copy.

## Verdict: fix first

The mat is the best screen so far for a first-timer: it says what to do and has a button to go there. Three things mislead. The
building goal picks poor buildings, so chasing stars loses the game. The focus that fits your plan is usually not the best one. And
a track can be well past its first dot while saying "0 of 5". All three are small fixes.

## Scores (1 to 5)

| | Score | Why |
|---|---|---|
| **Clear** | 4 | "Next: Build or improve a lumber camp" with a button beside it. Loses a point for "0 of 5" and the slot boxes. |
| **Choice** | 2 | Six focuses, but Patriot or Frontiersman is a strong pick for almost any plan. |
| **Feedback** | 4 | Goals show "On track" as you order, a faint marker shows next year, stars are judged in "What happened". |
| **Tension** | 3 | Three goals a year give a reason to care about this year. A missed star costs nothing, which is fine for a family game. |
| **Progress** | 3 | Tracks move every year, but two of them move with no orders at all. |

## The 3 worst moments

1. **"I won nearly every star and came nowhere."** Same Builder robot, 39 games each, spare Coin spent the same way:

   | What it chases | Points | Wins | Stars (of 39) |
   |---|---|---|---|
   | Nothing | 180.2 | 41% | not counted |
   | Every goal | 163.9 | 3% | 33.3 |
   | Building goals only | 170.3 | 3% | 13.1 |
   | Law goals only (taxes, land, obey or defy) | 178.0 | 23% | 6.5 |
   | Plan goals only (envoys, relief, leader...) | 181.9 | 46% | 12.1 |

   The building goal is the trap. It rotates through the five **cheapest** buildings, not good ones, and it is the first thing "Next:" tells you to do.
2. **"I am a Frontiersman, so I chose Frontiersman, and it did nothing."** See the focus table below.
3. **"The marker is past the first dot, but it says 0 of 5."** By 1766, with no orders ever given, Merchant sits well past dot 1 and Grower
   just past it. The marker averages five part-filled bars; the dots look like finished steps. It reads as a bug. The same
   idle colony ends the game with 2 of 5 Merchant steps, because Wealth grows by itself.

## Are the goals achievable and worth chasing?

Achievable, yes: the chaser won 33 of 39 stars, and every goal type can be met. They are not too easy: doing nothing earns almost none (0.3 of
39), and plan robots that ignore the goals earn about 4 to 6. So stars do feel earned. Once the building goal is fixed they are nearly worth chasing too.

## Is "set your focus" a real choice?

Points / share of games won, 78 games each. "Own" is the focus with the same name as the plan.

| Plan played | None | Own | Patriot | Statesman | Frontiersman |
|---|---|---|---|---|---|
| Merchant | 184.6 / 51% | 185.1 / 50% | 188.1 / 60% | 186.8 / 55% | 188.2 / 68% |
| Grower | 189.7 / 53% | 189.2 / 44% | 189.4 / 68% | 193.5 / 60% | 188.8 / 68% |
| Patriot | 179.3 / 23% | 180.7 / 32% | (own) | 180.5 / 31% | 182.8 / 49% |
| Statesman | 187.2 / 50% | 188.6 / 55% | 190.5 / 72% | (own) | 190.1 / 79% |
| Frontiersman | 184.3 / 47% | 184.2 / 38% | 187.4 / 68% | 187.8 / 69% | (own) |

- **Near-dominant:** Patriot and Frontiersman win more games than no focus in every row where they are not the plan's own focus.
  The chunk's own table tested each focus only with its own plan, so it could not show this.
- **Patriot's** gain comes from the 0.15 Service a year. Patriot feeling alone is worth nothing.
- **Mild trap:** Grower and Frontiersman focus on their own plans win fewer games than no focus. Courtier focus lowers the points of every plan
  tried except Courtier (39 games each), which is reasonable, since it is a specialist choice.
- A gap of 1 to 2 points is within the noise.

## Do order slots make sense to a first-timer?

In the tray, yes: "Slot 3, Open for 60 Coin" and "Slot 4, Needs 436,600 people" explain themselves. On the mat, no: it shows only dashed
boxes marked 3, 4, 5, and the reason is a hover tip, which an iPad does not have. In 1766 slot 3 could be bought, but the mat looked the
same as in 1763. An idle colony can buy slot 3 from 1765, so growth is no real test for it; the price is.

## Fix first (most important first)

1. **Make the building goal a good building.** `src/plans.js`, `candidates`, the `works` branch (near line 107): sort by yearly return for the
   cost instead of by cost, and rotate through the best three instead of the cheapest five. Return = (sector Coin + goods at base price) x
   `R.DIMINISHING` ^ level, minus upkeep, divided by cost. **Tried on a copy:** building goals only went from 170.3 to 179.7
   (33% wins, level with Builder), and chasing everything from 163.9 to 175.9. Done when the building-goal chaser is within 1 point of
   Builder; add that robot to `tools/tests/mat.js` or `sim.js`.
2. **Take the edge off the two strong focuses.** `R.FOCUS` in `src/rules-data.js` (near line 167). **Tried on a copy:** Patriot `svc` 0.08
   (was 0.15); Frontiersman `def` 0.5 and no `inf` (was 1 and 0.1), `fav` -0.25; Merchant `sales` 0.04 (was 0.03); Grower `growth` 0.007
   (was 0.005); Statesman `inf` 0.4 (was 0.5). Merchant and Grower then gain about 2 points from their own focus, and Patriot and Frontiersman no
   longer stand out in points. Three limits: do not go to 0.06 on Merchant sales, because it then becomes the best focus for every plan; at 0.04 it still
   helps the Patriot plan most (+3.6); and Frontiersman still does not suit its own plan (181.8 against 184.3), so give it something that plan uses,
   such as more from western land, rather than more Defense. Measure every focus with every plan, not only its own.
3. **Make the track agree with its count.** `src/mat.js` `trackRow` (near line 103) and `mat.css` (near line 57): draw five separate segments, one per step,
   each filled by that step's own bar (`t.steps[k].frac`), with a tick when done. "0 of 5" beside five part-filled segments is then true
   and shows which steps are close. Drop the single marker, or put it on the next step. Also draw "after this year" per segment.
4. **Do not send players to a closed boycott.** The 1766 mat offers "Join a boycott" with an Assembly button, but boycotts are called only in
   1765, 1767 to 1769, 1774 and 1775 (`R.BOYCOTT_YEARS`). In other years say "Next one: 1767" and hide the button (`tracks` in `src/plans.js`).
5. **Say what opens a slot, on the mat.** `storesBox` in `src/mat.js` (near line 169): under the boxes, print one line for the next shut slot: "Slot 3:
   open it for 60 Coin" as a button when it can be bought, or "Slot 4 opens at 436,600 people".

Items 3 to 5 are screen work. Only item 2 needs the plans table run again. Leave the goal texts, star rules and tray slots alone.

## What is good and should stay

- "Next:" with a button. The mat answers "what do I do now?" in one line.
- Opening a plan: five steps, what each gives, where to do it. The Courtier and Frontiersman ladders are especially clear.
- Focus cards say "You get" and "It costs" in one line each, and it can be changed any year.
- The mat on iPad: goals first, big buttons, handsome.

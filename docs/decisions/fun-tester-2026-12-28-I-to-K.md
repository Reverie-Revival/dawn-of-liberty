# Fun Tester: chunks I to K (2026-12-28)

Fresh pass after chunks I (sell or hold), J (Crown and colonies) and K (growth and the frontier). No game code was changed.

**Evidence.** Hidden-Chrome screenshots at 1280x800 (plus taller windows to read whole desks), Virginia seed 7. Three years played
through DolPlay in jsc (building, Courtier, Frontier, Grower, Statesman, and doing nothing). The `plans 6` table. An extra test of each lever added on
top of the plain Builder robot (3 seeds x 13 seats = 39 games each). Screenshot names below are in a temporary folder, not the repo.
**Not tested:** iPad and monitor sizes, real clicking (all by test links and scripts), and `tools/check.sh` was not run.

## Verdict: fix first

The three chunks gave every plan real cards, and a first-timer who builds now climbs from 10th to 8th in three years. Two things
stop a "ship". The game's own advice loses games: following the market hints costs 18 points and finishes about last. And the
six plans are not a choice yet, because a player can do the best part of all of them at once and win almost every game.

## Scores (1 to 5)

| | Score | F to H | Why |
|---|---|---|---|
| **Clear** | 3 | 3 | Cards read well, and the growth and milestone lines are the best new thing. But Favor "counts 0 point each in your score", goods have two names, and most levers are far below the fold. |
| **Choice** | 2 | 2 | The six named plans are close to each other. One stack of free laws and cheap orders beats them all (97% wins). |
| **Feedback** | 4 | 2 | "What happened" now says what each building made and why Food fell. Long-term acts still preview only as a loss. |
| **Tension** | 2 | 2 | The chest reaches 861 Coin by 1772 with no orders. Raids stay away (Frontier Peace 47). Prices hardly move: Food read "cheap" in 36 of 39 years checked. |
| **Progress** | 3 | 2 | Badge shows points gained, "3.2 behind 9th", building worth and town bars. The badge is hidden whenever a desk is open. |

## The 3 worst moments

1. **"The game told me to hold my goods, and I lost."** (`s-market.png`) Food wears a green "hold" chip and the line "Hold some?".
   Timber, Rum and Tobacco say "hold a little". A Builder who does what the chips say scores 162.6 instead of 180.6: average rank
   12.9, no wins in 39 games. Food alone costs 7.0 points, Rum 5.8, Timber 3.0. This is worse than the recorded "only a small prize".
2. **"Crown Favor counts 0 point each in your score."** (`crop-assembly.png`) The real number is 0.04; it is rounded away. The same
   card says Contentment cools "by 0" (really 0.04). It also shows a Favor 40 step that ordinary play cannot reach: obeying and petitioning
   every year peaks at 31.6, at the very end. The royal grant (Favor 30) first opens in 1774, with one year left.
3. **"Where is the thing I am meant to press?"** (`frontier-y2.png`, `s-chain.png`, `s-vent.png`) At 1280x800 a desk shows about 250
   pixels of content between a fixed header and a second "End the year" button. The western chain looks like five steps to tap, but it is only text; the
   real buttons are much further down. Joint ventures sit below the vote panel, ten meters, the grant and four nearly identical aid cards. On Assembly, Letters
   and Frontier, Randolph says "Nothing here stands out this year", so nobody is pointed there.

## The six ways to play

`plans 6`: 78 games per plan, one human-like seat against twelve computers.

| Plan | Points | Avg rank | Top half | Wins | Visible lever at 1280x800? |
|---|---|---|---|---|---|
| do-nothing | 141.0 | 13.0 | 0% | 0% | |
| builder | 186.3 | 6.3 | 49% | 33% | |
| Merchant | 186.9 | 3.8 | 79% | 45% | Yes: Randolph's swap is first on the Trade desk. Market and goods need a scroll |
| Courtier | 198.5 | 5.5 | 62% | 45% | Partly: the Favor card is first, but "Obey" is a long scroll below it |
| Patriot | 181.4 | 5.3 | 64% | 42% | Weak: no Patriot card like the Favor card; Defy, Boycott and resolves are all below the fold |
| Statesman | 186.5 | 4.4 | 71% | 49% | Weak: ventures are near the bottom of Letters |
| Grower | 190.6 | 5.2 | 67% | 45% | Yes: Growth card first, clear tips. Its acts need a scroll |
| Frontiersman | 189.6 | 5.4 | 63% | 40% | Partly: the chain is visible but cannot be pressed |

All six have a lever on screen somewhere, and no **named** plan dominates (win shares 40 to 49%, average ranks 3.8 to 5.5). All six are over the 35% win
target, as already recorded. That table hides the real problem, which is stacking.

### The dominant choice: do everything at once

Builder, plus: strict land, push west, open tolerance, invite, Mission, muster, two swaps, paper money.

| What the player does | Points | Avg rank | Wins |
|---|---|---|---|
| builder | 180.6 | 6.6 | 31% |
| builder + the three laws (they cost nothing) | 192.0 | 3.1 | 69% |
| builder + invite, Mission, muster, swaps | 195.6 | 1.7 | 77% |
| **builder + all eight** | **210.1** | **1.1** | **97%** |
| builder + all eight + obey, petition, grant | 220.1 | 1.0 | 100% |
| all eight, no building | 174.4 | 8.7 | 18% |

Removing any one of the eight still wins 90 to 97%, so no single number is to blame. There is no order limit and nothing excludes
anything else: a colony can obey the Crown and push west past the Crown's Line in the same year. It even beats the seat effect.

### Traps and pointless choices (points on top of Builder)

| Choice | Effect | Note |
|---|---|---|
| Follow the market hints | -18.0 | **Trap**, and it is the game's own advice |
| Keep every good / hold Food / hold cash crop | -14.2 / -9.7 / -6.5 | **Trap** as an every-year law |
| Smuggle a lot | -8.9 | **Trap**: the preview promises +3.3 points next year |
| Two joint ventures | -5.8 | **Trap** (-1.5 alone): about 16 Coin and 6 Timber each for +0.2 Coin a year |
| Envoys + survey + treaty, no settling | -6.4 | **Trap** |
| Full western chain / push west alone | +5.6 / +5.9 | **Pointless chain**: envoys, survey, treaty and fort add nothing to the free law |
| Common cause, 10 Coin a year | -1.4 (-0.7 alone) | The card says it "earns more points than the Wealth it costs". No longer true after K's trim; misses chunk J's own target |
| Granary / light taxes | -3.0 / -1.9 | Grower levers that lose points on their own |
| Resolves / join the boycott | -3.3 / -2.7 | Fine inside the Patriot plan, poor alone; the boycott also changes the ending |
| Push west, on its own | +8.2 | Just over the "no single order above 8" target |

These are averages from one robot style; a gap of about 2 points or less is within the noise of 39 games.

## Bugs

1. Favor card rounds 0.04 to 0, twice (moment 2).
2. Joint venture price: in 1763 the card text says 15 Coin and 6 Timber, but the cost chip says 21 Coin **and** 6 Timber, so the missing
   Timber is counted twice. The chest ends the year 32 Coin lower.
3. Two names for the same good: the top bar and swap cards say Food and Tobacco; the market and goods strips say Provisions and Cash Crops.
4. Raw rule words in labels: Randolph says "Your answer to Britain: comply", while the button says "Obey".
5. The chain says "about 0.0 Furs (0.0 Coin) a year" at trust 0, which reads as "this does nothing".

## Fix first (in order of importance)

1. **Make the market hint honest.** `src/sim.js` `marketReport` (near line 502). Never say "hold" just because a good is cheap or
   crowded: Food nearly always is. Say "sell" by default, "keep some for your next mill" only when a building the player can afford needs
   it, and "sell now" when dear. Drop "Hold some?" from the crowd note (line 504), and soften the "Hold goods for a better price" help text in `src/panels.js` `goodsStrip`.
   Done when a new "follow hints" robot in `tools/tests/sim.js` scores no worse than 1 point below Builder.
2. **Stop the do-everything stack.** Add it to `PLAN_NAMES` in `tools/tests/sim.js` as "everything" so it is always measured. Then:
   - Make opposites exclude or hurt each other in `src/sim.js` and `src/rules-data.js`: pushing west should stop Favor from rising and
     cancel the Suspicion relief of obeying; strict land with push west should lose the newcomers; muster should cost Favor.
   - Limit colony-wide orders (invite, Mission, muster, swaps, paper money, petition, aid) to about three a year. Buildings stay unlimited. The tray already has room to show slots.
     The owner should approve this one, since "no limit on orders" is today's rule. K2's "set your focus" could do the same job if its drawback is real.
   - Done when "everything" wins no more than about 50% and does not beat the best named plan by more than 5 points.
3. **Fix the Favor card.** `src/actions.js` `favorCard` (near lines 541 to 545): show small numbers with two decimals, or better "Every 25 Favor is
   worth 1 point". Then make the steps reachable in `src/rules-data.js` `R.CROWN` and `R.FAVOR_TIERS`: try 12, 16, 20 and 25 in
   place of 20, 25, 30 and 40, plus the grant act's own Favor need. An obeying colony would reach them about 1765, 1766, 1768 and 1770. Rerun `plans`, since Courtier will rise.
4. **Make the western chain worth doing, and pressable.** `src/panels.js` `frontierPanel` (near line 405): put each step's own button and price on its
   row. `src/rules-data.js`: raise what survey, treaty and fort pay (`R.SURVEY`, `R.NATIVE.furs`, `R.FORT`), or make settling west pay
   well only after the survey and treaty. Done when the full chain beats push west alone by at least 3 points. Show "At trust 20: about X Furs a year" instead of 0.0.
5. **Joint ventures and the common cause must not be traps.** `R.VENTURE` in `src/rules-data.js` (near line 603): cut the price or raise the yearly
   Coin until two ventures are worth 0 to +3 on top of Builder. Common cause: put Service back up a little, or remove the "earns more points
   than the Wealth it costs" line in `src/actions.js` line 94. Fix the double-counted Timber in the venture's cost chip (`src/actions.js` near line 428).
6. **Lift the levers up the desk.** `src/panels.js` `renderDesk` (near line 430): laws and orders before reference panels; fold the
   ten meters on Letters and the Favor "what it costs you" box; one common-cause card with a 5/10/15/20 picker instead of four cards;
   ventures above aid. Hide the tray's "End the year" while a desk is open. (Chunk N does the full-height panel; this is the cheap part.)
7. **One set of names.** Use `DolPlay.goodName` in `marketStrip` and `goodsStrip` (`src/panels.js` near lines 530 to 575) and in the crowd note. Use `POLICY_LABELS`
   option words in the law entries' labels in `src/actions.js`, so Randolph says "Obey".
8. **Show the long view on slow cards.** Relief, market days, envoys, survey and treaty all preview as "points down next year", which
   teaches players to skip them. Hide the points line for these and say "Pays off over the years" (`src/actions.js` `preview`). For "Smuggle a lot", add "usually loses points over the game".

Items 1, 3 (wording), 5 (wording) and 7 are small. Items 2 and 4 are the real design work. After item 2, run the whole table again before the
owner plays.

## What is good and should stay

- "Richmond 635 / 1,500: a fishing fleet with drying racks and a grammar school open": clear, close, and worth wanting.
- The Growth card: one number, its parts, and what would lift it.
- Swaps with the other colony's answer shown first ("New Jersey would accept"). Worth +3.2 and easy to understand.
- "What happened" explains a year in plain words. The look is still handsome and consistent.

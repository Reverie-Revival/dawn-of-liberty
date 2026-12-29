# Chunk K2: the player mat (2026-12-29)

## What it is
A "Player mat" button under the rank badge (beside it on narrow screens) opens one board for your colony: a "Next:" line,
this year's three goals with stars, the six plans as tracks, Coin and goods as token stacks, rank and order slots.
Code: `src/mat.js` + `mat.css` (screen), `src/plans.js` (track and goal rules), tables in `src/rules-data.js`
(`R.FOCUS`, `R.PLAN_TRACKS`, `R.GOALS`). Test: `tools/tests/mat.js`. Screenshot link: `&screen=mat&plan=patriot&focus_plan=patriot`.

## Choices made
- **Tracks** are five steps each, all things the rules already do, read from the state. The marker is the average of the
  five bars; "0 of 5" counts finished steps only. A step can slip back (Contentment, Favor): the track shows today.
- **Goals** are fixed at the start of the year. Each is offered only when a set of orders played through the real engine
  meets it together with the other two, so all three can be done in the same year. Judged after the year; a star each;
  **no points**. A later order of your own can still spoil one (the card then shows an empty star).
- **Set your focus** is a free law (`pol.focus`, default none) set on the mat. Computers never set it. It marks that
  plan's "Good for" chip on every card.
- **Power medals:** each track has an empty `.mt-medals` box with its road names; nothing shows until Powers are built.
- Stars and goals live in the save beside the game (not in the engine state). Old saves open with 0 stars.
- The goods tokens use `DolCards.economy()`, so they show what is left after this year's orders.

## Focus numbers and robot check
Yearly, one seat against twelve computers, 6 seeds x 13 seats (points / share of games won):

| Focus | You get | It costs | Without | With |
|---|---|---|---|---|
| Merchant | goods sell for +3% | Contentment settles 3 lower | 184.6 / 51% | 185.1 / 50% |
| Grower | growth +0.5% a year | goods sell for -3% | 189.7 / 53% | 189.2 / 44% |
| Courtier | Favor +0.5 a year | Patriot -1.5, about 2 Coin x size | 192.4 / 58% | 195.4 / 56% |
| Patriot | Patriot +1, Service +0.15 | Suspicion +2 | 179.3 / 23% | 180.7 / 32% |
| Statesman | Influence +0.5 | about 3 Coin x size | 187.2 / 50% | 188.6 / 55% |
| Frontiersman | trust +2, Defense +1, Influence +0.1 | Favor -0.5 | 184.3 / 47% | 184.2 / 38% |

Computer games are unchanged (they stay on "none"), so no yardstick moved. Larger first guesses swung the Patriot plan
from 23% to 71% of games won, which is why the numbers are this small.

## Open
- Goals lean easy in some years (growth). Fun Tester should say whether stars feel earned.
- The mat is not yet the Overview (chunk M), and the rank badge still opens Objectives.

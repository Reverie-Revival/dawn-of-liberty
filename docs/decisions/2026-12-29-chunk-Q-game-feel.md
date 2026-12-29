# Chunk Q: game feel (2026-12-29)

Decoration only, except the petition number. New file `src/juice.js`; movement is skipped under reduced motion.

## What is new
- Adding an order: coins fly from the Coin box to the order cards and the new card bounces; taking it back sends them home.
- A building order: scaffolding on its lot (street view) and a hammer on the town badge.
- What happened: coins fly from the towns to the Coin line while the number counts.
- The rank badge flips (green up, red down) once it can be seen again.
- Tray chip: Read your letters, Give your orders, End the year. Hidden while the advisor speaks or the mat or a desk is open.
- Boycott years: thirteen flags and the true tally (`DolPlay.boycottTally`; a test checks it against what then happens).
- Trouble: a pulsing "!" on one town badge (raids on the westernmost town, others on the biggest); tap opens the desk.

## Petition balance
`R.PETITION_FAVOR` 1 to 0.66 (Suspicion and Unity unchanged). Robot, Virginia, 24 seeds, points added to a builder:
petition +15.4 before, +5.4 after; Randolph's draft-petition +15.3 before, +5.6 after. The value is stepped by the Crown
Favor thresholds: 0.67 already gives +8.6, so there is no setting near +7. Settings with Suspicion at -2 failed two existing tests.

Plans table (52 games each), points and win share, before to after:

| plan | points | wins |
|---|---|---|
| builder | 180.2 to 180.3 | 38% to 42% |
| merchant | 184.5 to 184.3 | 44% to 42% |
| courtier | 186.1 to 183.5 | 54% to 42% |
| patriot | 178.7 to 178.6 (rank 6.5 to 6.7) | 17% to 17% |
| statesman | 186.7 to 186.4 | 40% to 38% |
| grower | 185.6 to 185.6 | 44% to 44% |
| frontiersman | 184.2 to 183.8 | 38% to 38% |
| everything | 182.7 to 182.7 | 48% to 46% |

Courtier is no longer the standout. Patriot's average rank is now just outside the top-half target (6.7 against 6.5).

## Not done
Goals with stars already existed (player mat). No building grow-in animation and no "+2 Food a year" float.

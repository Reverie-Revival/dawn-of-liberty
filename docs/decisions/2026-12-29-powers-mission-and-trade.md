# Powers, first two roads: Secret Mission and Trade (2026-12-29)

Steps 3 to 5 of the build order in `2026-12-28-powers-design.md`. The plans, score, vote and endings are unchanged.
Computers do not buy Powers yet.

## Order slots come from the Mission (replaces the population gate in `2026-12-28-order-slots.md`)

| Slot | Deed | Price (times colony size) |
|---|---|---|
| 3 | two Mission steps | 30 |
| 4 | all four Mission steps | 60 |
| 5 | the Mission's goal met at that moment | 110 |

Slots already open in a save stay open. A player who takes a Mission step every year can buy slot 3 from 1765 and
slot 4 from 1767. The goal is met between 1767 and 1771 by a player who works at it (all 13 colonies, both Missions,
six seeds each). Retuned goals: Service Virginia 28 to 8, Massachusetts 30 to 9, Delaware 28 to 18 (the first two were
never met); Rhode Island trading 3 to 4; Georgia growth 60% to 50%. Still easy: Connecticut's farms and New York's
trading are met by 1767-1768 by a player who just builds.

## Prices move

Each year every good has a usual rung, from the game's seed and the year only. From 1764 one good a year has a big swing
(up 3 rungs or down 2), announced a year ahead on the market tile and in What happened. Other goods move at most one
rung, which only Price Letters shows early. What colonies sell still pushes a price for a year. The market says "hold for
next year" when the known price is at least 25% higher (Food 40%). Computers hold a good that is news. Numbers:
`R.PRICE_NEWS`.

## The Powers engine

`R.ROADS` in `src/rules-data.js`: each rung has a deed (parts the engine counts), a price and effect flags (`sight`,
`sellFirst`, `routes`, `mult`, `load`). A new road is a table entry plus any new deed kind or effect. Buying is an order
of type `power` (the Mission road uses `slot`), uses no order slot, has no limit, and works the same year. State:
`c.pw`, `c.rt`, `c.ru`, `c.sw`; old saves get zeros. Screen: `src/powers.js`.

## The Trade road

| Rung | Deed | Price | Power |
|---|---|---|---|
| I Price Letters | 2 swaps (a joint venture counts as 2) and a trading house | 25 | next year's prices; sell before the others |
| II Named route | trading house level 3 | 40 | one shipload (4 units times size) a year sells at double |
| III Great route | 3 years' shipping on the route, shipyard level 3 | 70 | 1.5 shiploads; first route triple, a second double |

Changed from the first guesses, after robot games: prices 25/50/90 to 25/40/70, shipload 3 to 4, and rung III carries
half as much again (without that it did not pay for its buildings). A venture counts as two swaps because Georgia has
nothing to swap. Routes are one per good: Britain (cash crop, furs; shut in a boycott you join and from 1775), the West
Indies (Food, Timber), the coast (Rum, Imported Goods).

## Robot results (13 seats x 6 seeds, one robot seat against 12 computers)

| Player | points | wins |
|---|---|---|
| builder / with all three Trade rungs | 185 / 196 | 40% / 55% |
| merchant / with rungs | 189 / 195 | 41% / 50% |
| everything / everything plus Powers | 187 / 198 | 53% / 60% |

Rung by rung on the builder (measured before the last yardstick change): doing the deeds without buying -2, then I +5,
II +6, III's buildings -6, III +8. A typical Virginia route earns about 250 Coin over 9 years for 82 paid.
Robots reach I in 1764, II in 1767, III in 1771.

Powers add 6 to 11 points to builder, merchant and everything alike, so no one path runs away with them. Every player
who buys them is stronger than the computers, which is expected until computers buy Powers.

## Order slots are still a weak buy (the Mission road does not pay for itself)

The same do-everything robot, with and without buying slots (13 seats x 6 seeds):

| Slot prices | buys slots | never buys |
|---|---|---|
| 30 / 60 / 110 (kept) | 187 points, 53% wins | 194 points, 76% wins |
| 20 / 40 / 70 | 188, 69% | 194, 81% |
| 15 / 30 / 55 | 190, 76% | 192, 86% |

Price alone does not fix it: the extra one-off orders are worth less than the buildings the Coin would have bought.
This was true under the population gate too. To decide: make one-off orders stronger, or make slots nearly free once
the deed is done. The robot averages 1.8 extra slots, so the fifth is rarely bought.

## Balance, before and after

| Measure | before | after |
|---|---|---|
| builder average, plan table (39 games) | 180 | 183 |
| everything wins, plan table | 49% | 56% |
| computers only: top colony's share of wins | New York 17.5% | Massachusetts 18.5% |
| computers only, personalities shuffled: Merchant wins per seat | 23% | 21% |
| New York seat finishes last (shuffled) | 23% | 31% |
| Declaration ending, computers only | 76% | 81% |

Yardsticks changed: New York 1.067 to 1.11, Virginia 1.014 to 1.045.

## Open

- Named route on Imported Goods or Timber earns little (New Hampshire and New Jersey barely earn it back).
- Following the market's hold advice alone is worth about nothing to a player who spends every Coin on buildings; it
  pays with spare Coin or with Price Letters.
- Most one-plan players already won more than the 35% target before this; prices moving did not help.

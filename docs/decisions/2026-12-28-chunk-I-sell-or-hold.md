# Chunk I: Sell or hold, and trade (2026-12-28)

**What was built.** Six new laws, one per good, `hold_<good>`: `sell` (today's rule, the default, so old saves play the same),
`keep` (hold back a reserve: R.RESERVE_YEARS of what buildings burn, the next building's need, a small floor; Food a year of eating)
and `hold` (sell nothing until the storehouse cap). `DolSim.upgrade` pads old saves. The price of holding: held Food rots
(R.SPOIL_FOOD), any held goods lose R.RAID_LOSS a year while Frontier Peace is under 40, and held goods count in Wealth at
market price less R.STORAGE_DISCOUNT. Market strip (`marketReport`), Goods strip (`goodsReport`), deal cards with the other
colony's honest answer (`dealAnswer`, the same fixed rule computers use). Computers keep what a building needs, hold cheap
non-food goods, only offer swaps the other side would accept, and may order one building beyond their slots (`extraBuilds`).
Yardsticks were retuned (all numbers in `rules-data.js`).

**Finding.** Holding is a real trade-off and not a free win. A naive "keep everything" plan (merchant + keep) scores about 11
points below the same merchant plan; "hold only" is worth about -0.1. The gain comes from swaps for what a building needs and
from not dumping a good at a crowded price; today prices rarely sit cheap for long, so price timing is a small prize.
Idea for later: price swings from news cards so timing pays more.

## Balance, before (HEAD 58acb20) and after

| Measure | Before | After |
|---|---|---|
| random-legal robot wins (150 games) | 23% (100 games) | 5.3% |
| balanced robot wins | 7% | 8.7% |
| default computers-only, most wins by one colony | massachusetts 30.5% | massachusetts 11.7% |
| shuffled computers-only, most wins by one colony | newhampshire 10% (massachusetts 9.7%) | massachusetts 13.1% |
| builder minus do-nothing (plans) | +31.4 | +31.2 |
| builder+four minus four-cheap | +23.1 | +24.0 |
| single orders worth (boycott, invite, muster, west, smuggle, deals) | 6.6, 6.6, 5.1, 5.4, 2.1, 2.5 | 6.5, 5.9, 8.0, 5.3, 2.1, 2.2 |
| hold only / merchant+hold | not available | -0.1 / -11 vs merchant |

`tools/tests/sim.js` takes an optional 4th argument: a script run after the rules load that changes DolRules numbers
(for balance experiments).

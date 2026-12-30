# Chunk 5: overseas goods (rules)

2026-12-29. Gives Tobacco, Imported Goods and Furs their jobs. Numbers are in `src/rules-data.js`.

| Good | Job | Setting |
|---|---|---|
| Cash crop | `london` order: trades stored crop for Imported Goods at today's prices, no markup, no order slot, once a year. Shut in a boycott you join and from 1775 | `R.LONDON` |
| Imported Goods | Envoys carry 1 to 2 and work better; a stocked storehouse halves the Coin a boycott joiner loses | `R.GIFTS`, `R.BOYCOTT_STORED_CUT` |
| Furs | Sold honestly at market, they raise Crown Favor (capped a year) | `R.FURS_FAVOR` |
| Crown Favor | Now worth 0.42 points a point in every ending (was 0.04), so the Crown's road can win | `R.LEGACY.favorAlways` |

Also: Fisheries and Shipyards take 1 less Timber; all 13 yardsticks retuned; leader, market-day and aid Influence trimmed; the
player mat's building goal now counts the goods a building costs.

## Balance
Plan table (52 games a plan): courtier 35% wins (was 12%), builder 10% (was 2%), patriot 29%, grower 27%, merchant 19%,
statesman 42%, frontiersman 46%. The last two are above the 35% aim; chunk 11 does the big retune.
Computers only (100 games): most wins 15% (South Carolina), worst average rank 9.3 (North Carolina). Wealth is 54% of the
average score (was 61% at the start of the project).

## Not measured
The job-against-selling table asked for in the brief was not finished (the builder was stopped). Chunk 11 should check it.

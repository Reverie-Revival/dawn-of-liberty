# Chunk 4: home goods (Food, Timber, Rum)

Rules built as in `2026-12-29-every-part-matters-contract.md` section 4. All numbers are in `src/rules-data.js`.

## What changed
- **Timber** in every building but the lumber camp (farms, plantations, fisheries, schools, militia 2; mills, trading 3; shipyards 5).
- **Mills take 2 Rum, not 4**: with the limit, a big colony could not have bought 4 x its size in a year.
- **Buying limit**, per good, for orders only: (4 + 2 x trading level) x size.
- **Full storehouse**: a year of Food in store after the autumn, +0.6% growth.
- **Rum** (units x size, buildings take it first, never a block): market days +1.6 Contentment and +0.45 Influence a year; muster +3 Defense,
  +0.85 Service; leader +0.9 Influence; hosting a Congress +1.5 Influence.
- New games keep Food, Timber, Rum and Imported Goods. "Keep" now holds enough for one building of ordinary size, not the dearest one.
- Yardsticks retuned.

## Is using a good better than selling it?
Robot probe, 10 seeds. "Job" = points the job adds for the units it takes; "sale" = points from selling those same units. Aim 1.3 to 2.5.

| Job | Virginia | Massachusetts | Pennsylvania | Rhode Island | Delaware |
|---|---|---|---|---|---|
| Rum: market days | 2.2 | 1.6 | 1.5 | 2.0 | 1.35 |
| Rum: muster | 2.4 | 1.4 | 1.4 | 1.8 | 1.3 |
| Rum: leader | 2.3 | 5.6 | 1.6 | 2.8 | 0.95 |
| Rum: hosting | never hosted | 1.8 | 0.8 | 1.5 | 2.2 |
| Timber, kept against sold and bought back | 2.0 | 1.4 | 1.2 | 1.0 | 1.1 |
| Full storehouse (job points) | 3.4 | 2.9 | 3.7 | 4.6 | 4.4 |

- Leader and hosting use so few units that their ratios are noisy.
- The full storehouse costs almost nothing extra to hold (sale value about zero), so it has no meaningful ratio: it is a small, cheap reward for
  making enough Food.
- Timber is needed to build at all; keeping it is about as good as selling and buying back, a little better for big colonies.

## Balance, computers only (150 games, history line-up / shuffled)
- Most wins by one colony: 17% / 21% (North Carolina, shuffled). Worst average rank: 8.4 / 9.2. Idle Virginia: last every time.
- Building levels per colony: 26 before, 23 now.

## Plan robots (52 games each against computers)
All can still win: merchant 21%, courtier 12%, patriot 35%, statesman 44%, grower 35%, frontiersman 33%, everything 48%. The plain builder wins 2%
and the courtier averages rank 9: neither ever uses Rum, while the computers do. Chunk 5 (Favor worth real points) should be checked against the
courtier.

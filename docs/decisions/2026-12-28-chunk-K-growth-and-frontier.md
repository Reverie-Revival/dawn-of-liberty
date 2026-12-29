# Chunk K: Ways to win, part 2: growth and the frontier (2026-12-28)

Rules in `rules-data.js` / `sim.js`, join in `play.js`, cards in `actions.js` / `cards.js`, panels in `panels.js`, bar on `markers.js`, test `tools/tests/growth.js` (step 11 of `check.sh`).

**The Grower.**
- Growth is one visible sum (`growthParts` in `sim.js`, shown as the Growth card on the People desk): families 1.9%, Contentment, happy towns (each Contentment point above 62 adds 0.06%), plenty of Food (up to +0.8%), schools, light taxes (+0.4%) or heavy (-0.3%), open tolerance (+0.2%), open land west (+0.2%), hunger (negative), rebuilding help, and the standing acts (relief, inoculation, market days, granary). The card says what lifts it and what holds it back, with tips.
- New act "Hold fair market days" (People desk): Contentment +1 a year, +0.1% growth, small net Coin (stall fees less upkeep).
- Town milestones (`R.TOWN_MILESTONES`, 1,500 and 6,000): bar and words ("Richmond 635 / 1,500: a fishing fleet with drying racks and a grammar school open") on the town card, a thin bar on the town badge, a line in Randolph's advice when a town is within 20%, and a star note in What happened when one is crossed. Grammar schools now need a town of 1,500; academies and merchant houses 6,000 (read from `R.TIERS`, so bar and build buttons agree). Milestones are about a human's towns (towns live in `play.js`), so computers are not gated.

**The Frontiersman.** Chain on the Frontier desk: envoys (trust) -> survey -> treaty (needs survey and trust 20) -> fort (needs Militia 2 and Timber, used up) -> settle west (the existing law). Native trust (`c.nt`, 0 to 100, starts at 0) rises with envoys and a treaty, decays 7% a year and falls 3 a year while settling west. Trust adds up to 14 to the Frontier Peace target (fewer raids) and brings a yearly furs trade where the colony has a frontier (1.0 x trust x exposure x labour units of Furs). A survey makes frontier land sell for 30% more; a fort halves the Defense that settling west costs. Settling west also adds +0.2% growth and still costs Suspicion and Frontier Peace. All words are neutral: treaty, trust, furs trade. `R.HELD_TEXT` is empty on purpose.

**Rebalance.** The growth changes lifted every colony's people, so all thirteen yardsticks were retuned (tuner run, computers only, default and shuffled line-ups). Merchant lowered: trading-house price margin cap 8% to 4.5%, Influence 0.025 to 0.01 a step. Statesman lowered: common cause Service 0.09 to 0.08, ventures and committees a little softer.

## Robot table (plans mode, all thirteen seats, 6 seeds = 78 games per plan)
| Plan | points / avg rank / wins |
|---|---|
| merchant | 186.9 / 3.8 / 45% |
| courtier | 198.5 / 5.5 / 45% |
| patriot | 181.4 / 5.3 / 42% |
| statesman | 186.5 / 4.4 / 49% |
| grower | 190.6 / 5.2 / 45% |
| frontiersman | 189.6 / 5.4 / 40% |

Grower people points 35.2 against the builder's 27.7. The Grower plan in the harness uses light taxes, open tolerance, relief, inoculation, granary, market days, the Mission and a broad build order; the Frontiersman survey, envoys, treaty, fort, settle west, keeps Timber. Measure (150 games per robot): most wins default Delaware 13.7%, random-legal 4.7%. Win share is still above the old 35% target for most plans (a seat effect, see chunk J); both new plans are in the top half.

## Not done / ideas
Computers do not use the new acts; Randolph's pick still ignores the chain; Washington's job for the survey is later. The town badge bar is thin on small badges. No story text is shipped for the western chain.

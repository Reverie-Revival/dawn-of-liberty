# Chunk J: Ways to win, part 1: Crown and colonies (2026-12-28)

**What was built.** Rules in `rules-data.js` / `sim.js`, cards in `actions.js`, desk panels in `panels.js`, tests in `tools/tests/crown.js` (new, step 10 of `check.sh`) and `play.js` block 22.

**The Courtier: Crown Favor pays (all from visible thresholds, `R.CROWN` and `R.FAVOR_TIERS`; the Assembly desk shows them on a Crown Favor card).**
- Favor 20: a Crown bounty in Coin on every unit of Timber a colony makes (naval stores). Favor 30: the same on the cash crop, only in the Carolinas and Georgia (indigo) [verify].
- Favor 25 and 40: Britain forgives 15% and 30% of the duty on enumerated goods.
- Favor 40: British troops on the frontier: Frontier Peace +6 target, Defense +1 a year, Patriot feeling -0.6 a year.
- Favor 30 plus 3 Goodwill: the act "Ask for a royal land grant" (Letters desk): pays Coin now and rents each year, spends 8 Favor, opens a new top tier (royal estates for plantations, Crown timber reserve for lumber). The Crown can veto it above Suspicion 40.
- Crown Favor now counts 0.04 points per point in EVERY ending (the King's Peace still adds its own bonus).
- The costs stay and are printed on the card: Patriot feeling and Contentment cool with Favor, no Congress seat while obeying, a skipped boycott that works costs Goodwill.

**The Statesman.**
- Joint ventures (`type: "venture"`, Letters desk): a road and bridge with a neighbour that shares a border (`R.NEIGHBOURS`), each side puts in Coin and Timber; both gain Goodwill, Influence and Unity once, and Coin, Influence and Unity every year. Two at a time. A computer accepts by the published rule `DolSim.ventureAnswer` (shown on the card before you commit: it must have room, a charter, and enough Coin to pay its share and keep 10 spare); a person must send the same order.
- Committees of Correspondence from 1772 (Assembly desk): Influence, Patriot feeling and Unity; each other colony with one makes yours worth more. A visible tally (thirteen flags) sits on the Assembly desk. The keen computers (Radical, Moderate) form them.
- Sending Coin to the common cause is no longer a trap: Service per Coin up from 0.07 to 0.09 plus Unity and a little Influence. Robot test: 10 Coin a year is worth about +2 points over the game (was -2.4). The card says what it earns in numbers.

**The Patriot, tuned down.** Resolves land 30% softer each time they are passed (`R.RESOLVE_FADE`, state `c.rv`); above Crown Suspicion 30 each point cuts the Service and Influence a colony gains by 1% (`R.SUSPICION_DRAG`, floor 50%).

**The Merchant, lifted.** Trading Houses add 2% a step to what the colony's goods sell for (cap 8%) and 0.025 Influence a step a year.

**Scores moved, on purpose.** Wealth points 9.6 to 11.2 per ratio so a plain builder, who spends every Coin, finishes in the top half; Relief grant 25 to 32 so a ruined colony still climbs; all thirteen yardsticks retuned by a tuner run (computers only, default and shuffled line-ups).

**Old saves.** `DolSim.upgrade` pads the longer act list and adds `c.jv` and `c.rv`; tested in `crown.js` (block 9).

## Robot table (plans mode, all thirteen seats, 6 seeds = 78 games per plan, one human-like seat against twelve computers)

Before (HEAD 088c18b, the same harness, new merchant definition) and after:

| Plan | Before: points / avg rank / wins | After: points / avg rank / wins |
|---|---|---|
| do-nothing | 122.4 / 12.9 / 0% | 138.0 / 12.9 / 0% |
| builder | 158.7 / 8.9 / 18% | 181.9 / 6.0 / 32% |
| merchant | 159.2 / 6.2 / 26% | 181.8 / 3.8 / 49% |
| courtier | 162.9 / 9.0 / 23% | 195.4 / 5.9 / 40% |
| patriot | 168.3 / 2.5 / 74% | 178.2 / 5.2 / 40% |
| statesman | 164.5 / 4.2 / 46% | 184.5 / 3.6 / 51% |
| grower | 130.7 / 11.8 / 5% | 144.5 / 12.2 / 1% (chunk K) |
| frontiersman | 141.1 / 11.6 / 8% | 155.9 / 11.7 / 8% (chunk K) |

Singles (target none above 8): boycott 7.5, invite 4.5, muster 2.1, west 6.8, deals 2.6, aid 2.3 (was -2.4), venture -0.1. Builder minus do-nothing 39.5; builder+four minus four-cheap 29.8.

**Not met.** Win share per plan is far above the 35% target for Merchant, Statesman, Courtier and Patriot. Win share is mostly a matter of seat (a human in Georgia or New York wins with almost any sensible plan, a human in Massachusetts or New Hampshire rarely does), so it moves in big steps; average rank is the steadier number and all five plans are in the top half on it. Statesman (3.6) and Merchant (3.8) are still the strongest and could lose another 2 points each. Merchant ties Builder on points (181.8 against 181.9) but ranks higher because the computers score less when the human does not boycott. Grower and Frontiersman are chunk K.

## Measure (150 games per robot; default 300, shuffled 450)
Most wins by one colony: default Delaware 14.0%, shuffled Rhode Island 12.4% (no colony over 14%); random-legal 3.3% (under 12%). The only flag is "peace never happened" in 150 games a robot (HEAD had 1 peace in 1200 robot games): the King's Peace stays a very rare ending; it is still reached in the all-loyalist scenario of the quick test.

## Ideas left
Randolph's pick still ignores Favor steps and ventures; computers do not use the royal grant; the Merchant has no price-swing news cards yet (chunk I idea); Statesman and Merchant want a few points trimmed.

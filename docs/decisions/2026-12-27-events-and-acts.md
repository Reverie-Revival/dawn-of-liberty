# Events, acts and the new meters (chunks C and D)

Built 2026-12-27. The rules live in `src/rules-data.js` (R.EVENTS, R.EVENT_FX, R.FRONTIER, R.ACTS) and `src/sim.js`.

## Trouble (events)
Three kinds, each with a **stage 1 to 3**. No dice: every trigger is a visible rule.
| Trouble | Starts when | Does (per stage) | Answers |
|---|---|---|---|
| Smallpox | the smallpox news card (the two busiest ports), or a big trading house in a fast-growing colony; an ignored stage 3 reaches the neighbours | people and Contentment fall, trade income falls | inoculation (also a standing law that cuts all later smallpox to 40%), quarantine |
| Poor harvest | the hard-winter or blight news card in that region, or real hunger | less Food grown, Contentment falls | buy grain, ration, a public granary (halves it for good) |
| Frontier raids | Frontier Peace below 40 | Defense, people, Coin and Contentment fall | rangers (standing), envoys, pull settlers back |

An answered trouble shrinks (or ends and rests 4 years). An ignored one grows a stage a year and burns out after 4 years.
The desk that owns the trouble shows a red card: what it does this year, what happens if ignored, and the answers.
A red "!" marks that desk's button on the tray. Randolph's advice names the worst trouble first.

## Meters
- **Frontier Peace** (0 to 100): moves 35% a year toward a target: 78, minus the colony's frontier exposure, minus 26 for settling west of the Line, plus Defense and rangers.
- **Prices** (100 = normal): paper money adds 14; it falls 3 a year. Above 100, upkeep and imports cost more.

## Acts (chunk D)
Paper money, loan office, poor relief, inoculation, resolves, public printer, frontier rangers, envoys, plus the trouble responses
(quarantine, buy grain, granary, ration, pull back). `once` acts can be done each year; `standing` acts are done once and last, with a yearly cost or gain.
The **public printer** now opens the grammar school (it used to need a trading house).

## The Crown's veto (visible, never random)
Paper money after 1764 and the loan office after 1766 are struck down when Crown Suspicion is above 30 (paper) or 40 (loans). The card says so before you choose.
A vetoed law costs the order and 1.5 Goodwill, nothing else.

## Also fixed
- The engine no longer lets a computer build plantations where cash crops do not grow (the screens already blocked it for players).
- Balance: South Carolina's and Delaware's yardsticks raised and others nudged; no colony wins more than about 11% of shuffled games (fair is 7.7%).
- King's Peace still almost never happens with robot players; a human on the Loyalist path can reach it. Left alone on purpose.

## Not done yet
- Fire in a town, tobacco crash, crowd protests, the Robinson affair (the later events in the catalogue).
- Computers do not use the standing acts except to answer trouble and to appoint a printer for schools.

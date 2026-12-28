# The next phase: make it a real game, then make it feel like one

Planned 2026-12-28 from the owner's first playtest (`2026-12-28-playtest-feedback.md`) and the Opus playtest review
(`2026-12-28-opus-playtest-review.md`). Nothing here is built yet. The owner asked for a plan first.

## 1. What we found, in plain words

The game looks and sounds like a game, but the choices inside it do not yet add up. In over 60 whole games played in the
terminal:

- Building every year finished **13th of 13**, the same as doing nothing.
- Four cheap orders (join the boycott, invite a leader, take a Mission step, muster the militia) took the same colony to **1st or 2nd**.
- Randolph's advice on every desk also finished 13th.

So the main thing the player does (build) does not win, and some labels promise the opposite of what happens (smuggling
"more Coin" loses points; pushing west "newcomers" brings raids). The goods bar barely moves because every good is sold
automatically each year, trade deals are never possible, the Council does nothing, and most troubles never appear in a
normal Virginia game. A player cannot answer "why would I do this?" because, today, often there is no good answer.

**Design rule from now on:** every choice must pass four questions. (1) What do I get, in words and numbers I can see?
(2) What does it cost, including goods, not only Coin? (3) What does it make worse? (4) Which way of winning does it serve?
If a choice fails any of the four, it is reworked or removed.

## 2. How a turn should feel: the six ways to play

A board game is fun when there are several different plans that can all win, each needing different things, each with a
real risk, and when rivals can block you. Today there is mostly one plan (do the four cheap orders). The aim is **six
plans**, each tied to a part of the final score (Wealth, People, Service, Influence, Mission) and to the resources it eats:

| Plan | The idea | What you build and do | What it needs | What it risks | Pays off in the score |
|---|---|---|---|---|---|
| **The Merchant** | Get rich by trade | trading houses, shipyards, mills; sell high, keep goods back until prices are good; trade with other colonies | Timber, Rum, Imported Goods; a good harbour | prices fall if you flood the market; a boycott cuts your trade income | Wealth |
| **The Grower** | Fill the land with happy people | farms, schools, poor relief, inoculation, tolerance; keep towns content so they grow past 1,500 and 6,000 people | Food, Contentment, Coin for relief | slow start; smallpox in crowded towns; taxes stay low | People, and unlocks (bigger towns open better buildings) |
| **The Courtier** | Work with the Crown | stay loyal, petition, keep Suspicion low; earn Crown Favor | patience; no boycott | Patriot feeling falls; the colony is left out of the Congress; Britain's grip tightens if the vote passes | Favor bonuses, steady Coin, the King's Peace |
| **The Patriot** | Lead the cause | boycott, resolves, printer, Committees, defy the Acts | Coin, Imported Goods to replace British ones, Unity | Suspicion up, troops come, charter may be suspended | Service, Influence |
| **The Statesman** | Make friends among the colonies | trade deals, joint projects, aid, host the Congress | surplus goods to trade, Goodwill | helping rivals; free-riders; slow reward | Influence, Service, Unity (and everyone's ending) |
| **The Frontiersman** | Expand west | survey, treaties, rangers, forts, settle past the Line | Coin, Defense, Furs, gifts | Crown Suspicion; raids; Native nations' trust | People, Wealth from land |

These are not locked classes. A player mixes them. Each plan must be **about equally strong** in the robot balance test
(target below), and each one must show on screen what it is doing for you.

### The resource web: every good has a job, and every desk needs something

| Good | Made by | Needed by (new rules marked **new**) | What a player decides |
|---|---|---|---|
| **Food** | farms, fisheries, land | people eat it; **new:** poor relief spends it; the granary stores it; rations | grow enough, or buy and be at the market's mercy |
| **Cash crop** (Tobacco, Rice, Furs by colony) | plantations, land, trading posts | sold overseas; **new:** the Crown pays a bounty on some (naval stores, indigo, from the Courtier plan); gifts to Native nations (Furs) | ship it now or hold for a better price |
| **Timber** | lumber camps, land | fisheries, shipyards, **new:** forts and bridges (Militia, Frontier), the Crown's naval stores bounty | sell, or keep for the next building |
| **Rum and Molasses** | mills | new mills, **new:** trade deals with other colonies (a good swapping good), tavern fees | sell, or trade |
| **Imported Goods** | trading houses, purchase | people use some; schools, militia and trading houses need them; **new:** envoys' gifts; replace them in a boycott | keep stock, or buy; boycott blocks buying |
| **Coin** | taxes, land, buildings, selling | everything | the master trade-off |

The big new idea is **holding goods**. Today everything above a small amount is sold at once, so there is nothing to
decide and nothing to trade. We add a law, **Sell or hold** (per good, three states: sell all, keep a reserve, hold),
with storehouse limits. Holding is what makes trade deals, price timing, and "keep Timber for the next shipyard" real.

### Why you would want X instead of Y: examples the player can read

- *Farms vs fishery:* farms feed more people and keep towns content (Grower); a fishery brings Coin and Food but needs a harbour and Timber.
- *Mill vs trading house:* the mill's Rum builds more mills and pays in deals with other colonies (Statesman); the trading house earns the most Coin and cuts what you pay for Imported Goods (Merchant) but a boycott hurts it.
- *Schools vs militia:* schools grow people, Patriot feeling and Influence; militia gives Defense, needed when fighting starts in 1775 and for frontier peace.
- *Taxes:* more Coin now, a less happy town, slower growth, fewer newcomers.
- *Loyal vs patriot:* the Crown's bounties and troops (Courtier) against the Congress, Service and Unity (Patriot).

Each of those lines will appear on the card itself as "You get / It costs / It makes worse / Good for the ... plan".

## 3. Competitiveness: it must be a race

- **A real scoreboard.** The rank badge becomes the Overview button; it shows your rank, the change since last year, and
  the one colony just ahead of you (names appear as you meet colonies, per the fog rules).
- **Shared markets.** Prices are already one shared ladder: when Maryland sells Tobacco, your price falls. We show it
  ("Three colonies are selling Tobacco: prices low. Hold some?").
- **Firsts.** Once-only prizes: first printing press, first college, first to end a boycott in 1766. The prize is
  Influence; a rival who gets it first closes it. News tells you who won.
- **The boycott as a visible standoff.** "4 of 13 have joined, 7 are needed." Computers' choices are fixed at the start of
  the year, so the game can truthfully say "If you join, it works." Free-riding stays tempting and costs Goodwill.
- **Yearly goals with stars** (three small goals, fixed rules, no points at first) so every year has a "what now".
- **Rivals' news** from the colonies you can see: "Pennsylvania opened a college."

## 4. The plan in chunks

Each chunk is about a tenth of the owner's usage. A chunk ends with `tools/stamp-versions.sh`, `tools/check.sh`, a push, a
live check, and a short "what changed, what to try" note. Letters continue from chunks A to D (already live).

| Chunk | Name | What it does | Files | Done when |
|---|---|---|---|---|
| **E** | Truth and small bugs | words say what really happens; the visible bugs go; "Show me" only when it can show | `panels.js`, `actions.js`, `advisor-script.js`, `advisor.js`, `cards.js` (tips), `play.js`, `rules-data.js` (Mission words), `style.css` | the list in section 5 passes |
| **F** | Make building matter | buildings count in the score; costs grow gently; deals can happen; boycott and smuggling become honest trade-offs; robot balance re-run | `rules-data.js`, `sim.js`, `tools/tests/sim.js` | the balance targets in section 6 pass |
| **G** | The colony in the free band | measure the top bars and tray, centre the colony between them, hide the cartouche in play | `game.js`, `map.js`, `style.css` | Virginia fully visible at 1280x800, monitor and iPad, nothing open |
| **H** | What you get | "You get / It costs / Pays back in" on every building; real benefits in the fold-out; "what your buildings earn" in the Treasury; purpose line for each good | `sim.js` (report only), `play.js`, `actions.js`, `cards.js`, `panels.js` | the fishery shows its Coin and Food; every good has a purpose line |
| **I** | Sell or hold, and trade | per-good sell-or-hold law, storehouse limits, trade deals offered from real surplus, price warnings | `rules-data.js`, `sim.js`, `play.js`, `actions.js`, `panels.js` | goods bar moves; deals appear in games |
| **J** | Ways to win, part 1: Crown and colonies | Crown Favor pays (bounties, duty relief, troops on the frontier); joint projects with a neighbour; Committees from 1772 | `rules-data.js`, `sim.js`, `actions.js`, `panels.js` | the Courtier and Statesman plans each reach the top 4 in the robot test |
| **K** | Ways to win, part 2: growth and the frontier | town milestones (1,500 and 6,000) shown and unlocking; western land claims with survey, treaty, fort, raid chain | `rules-data.js`, `sim.js`, `play.js`, `actions.js`, `cards.js` | the Grower and Frontiersman plans each reach the top 4; milestones show in the town card |
| **L** | One pop-up at a time | the mailbox on the right, the opening note, letters opened one by one, the advisor waits its turn | new `letters.js` + `letters.css`, `cards.js`, `game.js`, `advisor.js`, `advisor-script.js`, `index.html` | nothing speaks over anything else |
| **M** | The Overview | rank badge becomes the Overview button; tabs Score and rank, Secret mission, Objectives, How to play | `cards.js`, `cards.css`, `panels.js` | no endings named anywhere on the opening note |
| **N** | Side panel and tooltips | full-height desk panel with Expand, one entry per building with a town picker, tooltips everywhere | `panels.js`, `style.css` | readable at 1280x800 |
| **O** | Towns you can click | lots with their own pop-ups, "build here" pins, flip between towns | `game.js`, `cards.js`, `markers.js` | click a lot, see one clear card |
| **P** | Council jobs | each member gets one or two real jobs from existing rules | `rules-data.js`, `sim.js`, `play.js`, `actions.js`, `cards.js`, `people.js` | every Council card ends with something to do |
| **Q** | Game feel | build feedback, flying coins, flipping rank badge, boycott tally, "next step" chip, trouble markers | `game.js`, `panels.js`, `style.css`, `cards.js` | feels alive on a quick play |
| Later | Phase 3 onward | a colony of real towns, letters to colonies, scouts, saves, Play Together, talking advisor | as in the roadmap | |

**Recommended order:** E, F, G, then H, I, J, K (the rhyme-and-reason chunks), then L to Q (the feel). G comes early because
the hidden colony was the owner's first complaint and it is a small, safe fix. After F and again after K the owner plays
before we go on.

## 5. Chunk E in detail (truth and small bugs)

1. "Not now: Not now:" on greyed buttons (`panels.js` near line 437): add the prefix once.
2. Desk buttons show the whole price, not only the Coin part (a mill says 31.2 but costs 54.9) (`panels.js` costWord uses `cost.total`).
3. The "Coming soon" box on a desk: dark text on a dark panel (`style.css`).
4. Advisor: remove "Show me" from the council, tour-badges and tour-tray steps; add a test so none comes back.
5. Advisor: delete the duplicate storehouse step; "Show me" on the goods step opens the Storehouse.
6. Advisor words that are wrong today: "idle Coin earns nothing", "A person you invited last year is working for you", "Look in the Ledger", "Fisheries is a good start". Replace with true lines (the hoard rule is rewritten again in F).
7. Labels that say the opposite of what happens: smuggling (say "usually loses goods to customs" until F fixes the rule), push west ("raids wear down Defense and people"), paper money button ("+21 Coin now" instead of "Free"), shipyard "good Coin earner".
8. Virginia's Mission words match what is checked ("Invite three leaders to your Council"), plus an honest progress line.
9. Rank badge: stop showing "Heading for" and "Leader" (forecast right 2 times in 130); show "10th of 13" and the Overview link. Full Overview comes in M.
10. Tooltips for the money strip (Coin, Cost, Left over, People) as a first pass.

## 6. Chunk F in detail (make building matter)

**Why it fails today:** coin in the chest counts in full, buildings count at 70% (a number typed inside `sim.js`), each level costs
55% more and makes 20% less. Spending Coin therefore loses points.

**Changes (all numbers move to `rules-data.js`):**
1. `R.BUILDING_VALUE`: buildings count at full value in Wealth (was 0.7, hidden in `sim.js` line 91).
2. `R.COST_GROWTH`: gentler price growth per level (try 0.35; the Opus test used it).
3. Trade deals: offered from this year's expected surplus (what a colony will make beyond what it needs), not only from stock after selling. (Fuller fix in chunk I.)
4. Boycott: joining is +14 points for free, the best single choice. Make it a real trade-off: bigger trade-income loss for colonies with trading houses, and Goodwill pressure on those who stay out stays as is. Target: joining is good, not dominant.
5. Smuggling: either make it earn what it promises when Suspicion is low, or keep the cost and the new honest label. Decide with the numbers.
6. Push west: keep the raids but pay something real (more people and land Coin) so it is a choice, not a trap.
7. Muster: keep strong, but show Defense in the preview (done in H).
8. The advisor's "invest idle Coin" rule becomes true (because buildings now pay).

**Balance targets (the robot test becomes the judge).** A new measure command in `tools/tests/sim.js` prints a table of
strategies. Passing means:
- "Builder" beats "do nothing" by at least 20 points.
- "Builder plus the four cheap orders" beats the four cheap orders alone.
- Each of the six plans (Merchant, Grower, Courtier, Patriot, Statesman, Frontiersman) finishes in the top half on average once chunks J and K are in; in F we only require Builder and Patriot to be competitive.
- No single order is worth more than 8 points on its own.
- No colony wins more than 14% of shuffled games (fair is 7.7%); the computer colonies keep their personalities.
- The vote ending mix stays reasonable (Declaration Day most often; the others still happen).

Risk: raising building value also lifts the computers (they build). The re-run tunes the yardsticks again, as before.

## 7. How the history fits

The game rules come first, then history rides on them. Real events (Parsons' Cause, the Robinson affair, Pontiac's War,
the Stamp Act Congress, Committees of Correspondence, the naval stores bounty) arrive as letters with choices that move
the same meters, in the Frontier, Treasury and Assembly desks. Hard history (slavery, Native nations) stays text-free
until the owner has reviewed the words. Every historical fact keeps its source check.

## 8. What we will not do in this phase

- No new maps, no audio, no accounts, no AI advisor (later).
- No changes to the vote or the four endings (they stay a surprise that comes from play).
- No new frameworks or downloads.

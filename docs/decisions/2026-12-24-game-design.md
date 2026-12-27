# Dawn of Liberty: The Thirteen Colonies, game design (draft)

## Status and how to read this

- **Status:** design draft, dated 2026-12-24. **Nothing is built.** No folder, no code, no art.
- **What this is:** the owner's rulings plus a design review, written down in one place so the paper prototype and
  the first code slice start from the same picture.
- **Name:** **Dawn of Liberty** (box title "Dawn of Liberty: The Thirteen Colonies", tagline "The Road to 1776"). Chosen 2026-12-27 after web searches for conflicts (not a legal trademark clearance: a professional search is still needed before selling). Earlier working title "Thirteen" was dropped (the PBS station THIRTEEN and its Revolution history game). Rejected: Thirteen Colonies, Thirteen Fires, Dawn of Freedom, Dawn of Independence.
- **How to read it:** sections 1 to 3 are the big picture. Sections 4 to 20 are the rules and systems. Section 22
  lists the open questions, and section 23 lists every historical claim that still needs a source check. Anything
  marked **(verify)** has not been checked against a source yet. All numbers are first guesses, to be tuned by
  playtests and simulation runs.

## 1. Pitch

You run one of the thirteen American colonies from 1763 to July 1776. Each year you read the news, set your
colony's policies, make deals with the other colonies, and press DONE. When everyone is done, the year plays out
all at once and your towns visibly grow, shrink or change. Britain watches, taxes and cracks down by rules you can
see. History arrives on schedule as news cards, but your choices bend it: the game ends with a roll-call vote on
independence, and how that vote goes, and how strong the colonies are, decides which of four endings happens and
which kind of play scores best. It should feel like a campaign map in a strategy video game, where clicking a
person, a card or a town teaches you something, with board-game bones: everyone decides at once like Diplomacy,
costs and tradeoffs like Power Grid, routes like Ticket to Ride, a map of territory like Risk. Simple on the
surface, deep underneath, and decided by player choices rather than luck.

## 2. Goals

| Goal | What it means in practice |
|---|---|
| Learn history by playing | Facts live on cards and character portraits you click because they help you, not in lessons. |
| Simple to look at, deep to play | A small number of choices per year, but they interact. |
| Skill, not luck | No dice. The only randomness is setup and the order of a shuffled news deck. |
| Nobody is knocked out | No elimination, no absorbing another player, no death spiral. Everyone has a rank to the end. |
| Endlessly replayable | Different seats, deals, endings and secret Missions make each game different. |
| Plain and portable | Plain HTML/CSS/JS in `src/`, Play Together for 2 to 6 people, computers play the rest. No AI or language model: every computer move comes from written rules. |
| Kid-friendly and fair to hard history | Slavery, Native nations and religion are handled with care and reviewed by the owner before shipping. |

Target length (updated 2026-12-24, owner's ruling): a **longer, deeper game is welcome, even one played over several
days**, so the design should not squeeze itself to fit one sitting. The game is 13 yearly turns (1763 to 1775, with the
vote in 1776) and must be **saveable and resumable** between sessions. A short mode with two-year turns (7 turns) stays
as an optional quick game. Multi-day play is also a reason the game will eventually want its own repo and a small
database for saved games (see section 22, question 5).

## 3. The turn

**A turn is one year. All players act at the same time. There are no dice.**

### 3.1 During the year (everyone at once)

1. **Read the News.** The year's event cards appear (real history plus a few small variations). Each card says
   what it changes and, if it has a choice, what each option costs.
2. **Make decisions.** Spend your **Orders** (a limited number of actions per year) on choices from four
   categories:

   | Category | Examples |
   |---|---|
   | Grow | More plantations or more small farms, shipbuilding, schools, a meeting house, militia drill, roads, frontier land |
   | Trade and Negotiate | Open or use a trade route, sell from your stockpile, propose a deal, smuggle, join or break a boycott |
   | Politics | Set taxes, send a petition to Britain, defy an Act, host a committee or the Congress, back a leader |
   | Mission | Work on your secret or public goals |

   You start with **4 Orders** a year and earn more as your colony grows (draft: +1 at a set People level and +1 at
   a set Influence level, up to 6). **The Mission slot is always extra**, so secret goals never get crowded out.
3. **Buy goods** you need at the posted price tracks (section 5). No auctions, no sealed bids.
4. **Talk and deal** with other players, all at the same time (section 18 and 19).
5. **Press DONE.** An optional turn timer can be switched on for online games.

**Players never click to "build" a building.** They set policies and choices, and the simulation grows the towns.
"More shipbuilding" this year means next year's port town looks busier and has a shipyard.

### 3.2 When everyone is done

The year is simulated in one go, in a **fixed published order** so nothing depends on who clicked first:

1. Britain's moves for the year (already visible as warnings, see section 12).
2. Deals and trades that both sides confirmed.
3. Production, upkeep and goods spending.
4. Smuggling against customs.
5. Population moves (immigrants and settlers go toward the highest Appeal).
6. Border disputes and town transfers.
7. Colony Health and Legacy updates, Crown Favor, the Forecast Bar.

**Ties** are broken by a fixed priority order printed in the rules (draft: the colony with fewer towns wins the
tie, then lower total Legacy, then north-to-south map order). This order favours the underdog on purpose.

### 3.3 Year n+1 opens

A **"What changed"** summary shows each player their net changes: towns that grew, people who arrived or left,
Coin up or down, which Acts landed, which deals went through. Players should feel they are watching their colony
grow.

## 4. The map and towns

- Each player has a map of their own colony with **real towns and cities** (for example Boston, Salem, Springfield
  for Massachusetts; Williamsburg, Norfolk for Virginia). A shared overview map shows all thirteen and the trade
  routes between them.
- Every colony starts with **a similar number of towns, not necessarily identical** (draft: 4 to 6). The exact
  number is an open question (section 22).
- Towns have a size step (village, town, city) and a few visible features (wharf, shipyard, print shop, meeting
  house, militia green). They are drawn to look bigger and busier as they grow.
- **Towns can change hands** through a deal or a border dispute. Losing a town never knocks a player out (section 11).
- Real border disputes provide the contest spots:

  | Dispute | Colonies | Note |
  |---|---|---|
  | The Mason-Dixon survey, 1763-1767 (verify) | Pennsylvania and Maryland | Settled by survey: a good "negotiate or wait" card |
  | The New Hampshire Grants (later Vermont) (verify) | New York and New Hampshire | Settlers holding grants from both sides |
  | The Wyoming Valley (verify) | Connecticut and Pennsylvania | Settlers from Connecticut in land Pennsylvania claimed |

- **Frontier land** to the west is cheap, which helps small colonies. Settling past the Proclamation Line angers
  Britain and Native nations (section 17).

### 4.1 Growing your colony: new towns, the frontier and contested towns (owner's ruling, 2026-12-24)

Colonies start with 4 to 6 towns but can gain more during the game. **No made-up towns:** every town that can join a
colony is a real place, already on the map (shown faintly) or appearing in the year it really began. The map stops just
past Kentucky and east Tennessee because that is about as far as settlers really got by 1776.

| Kind | How you get it | What it costs | Real examples (verify) |
|---|---|---|---|
| **Hamlets that grow** | Your decisions (roads, cheap land, trade, population) push a small real place in your colony past a size line, and it becomes a town | Coin and goods for roads and settlers; people move from your other towns | Places that really grew in the 1760s and 1770s |
| **Frontier settlements** | "Push west" policy plus a settlement order, or a Mission | Crown Suspicion (it breaks the 1763 Proclamation), Native nations' trust, a defence cost, and risk of frontier war events | Fort Pitt and the upper Ohio, Wheeling (1769), the Watauga settlements (1772), Harrodsburg (1774), Boonesborough (1775) |
| **Land opened by treaty** | After the real treaties move the line west, some frontier sites become legal (cheaper, no Suspicion) | Diplomacy with the Native nations and the Crown | Treaty of Fort Stanwix and Treaty of Hard Labor (1768), Lochaber (1770), Augusta (1773) |
| **Contested towns** | Towns two colonies really both claimed. Won by Influence, Appeal, deals or a petition, never by fighting another player's core towns | Goodwill and Influence; the rival can push back the same way | Bennington and the New Hampshire Grants (NY vs NH), Wyoming Valley and Wilkes-Barre (CT vs PA), Pittsburgh (VA vs PA), the Mason-Dixon border towns (PA vs MD) |

**Rules that keep it fair:**
- A colony's **core towns** (its starting towns and capital) can never be taken by another player. People can still
  move away from them if a rival's Appeal is higher, which is how you "pull" from a rival.
- Every colony gets a **similar number of growth chances** (hamlets, frontier sites, contested towns), drawn from its
  own real history, so no colony is boxed in. New England looks north (Maine, the Grants), the Middle colonies west
  (Wyoming Valley, the Ohio), and the South west and south-west (Watauga, Kentucky, Georgia's ceded lands).
- Frontier growth is a real trade-off: more land and Wealth now, but more Crown Suspicion, worse Native relations and
  frontier events (for example Lord Dunmore's War, 1774, verify).
- Missions can point at specific towns (for example "Hold Pittsburgh by 1775").

**On the map:** towns a colony could still gain are drawn faintly (or appear in their real founding year) so players
can see what is up for grabs at all three zoom levels. A contested town shows both claimants' colours. The visible map
reaches just past Kentucky and east Tennessee in the west, Quebec in the north and both Floridas in the south.

**Status:** designed, not built. The round 1 engine only counts towns (for the tie-break); the map shows only the
starting towns. Growth sites, the size line for hamlets, frontier and treaty rules and contested towns come with the
slice that joins the map and the engine (see the build plan).

**Open:** how many growth chances each colony gets (draft: about 3 to 5), the exact size line for a hamlet to become a
town, and which real places make each colony's list (all to be checked against sources).

### 4.2 What you can see: fog of the map (owner's idea, 2026-12-27)

Like many strategy games, you do not see everything. Colonists knew the general shape of the colonies, but not how a
rival colony was doing this year, so:

| Level | What you see | How you get it |
|---|---|---|
| **Known** | Coastline, colony outlines and colours (greyed), colony names, capitals | Everyone, always |
| **Rumoured** | Town names and rough size (small, middling, large), no numbers | Neighbours you share a border with; colonies you trade with; newspapers spread news of big towns |
| **Seen** | Full detail: exact towns and people, growth, buildings, the street-level view | Your own colony; colonies that share with you |

- **Sharing is a deal.** A colony can agree to share its map and news with you (a two-way Diplomacy deal), and can
  stop sharing later. Real history gives us the hook: the **Committees of Correspondence** (Boston 1772, Virginia
  1773, verify) were exactly colonies trading news by letter. Joining a committee could reveal its members to each
  other.
- **Exploring** a neighbour (a traveller or trade mission order) lifts it to Rumoured or Seen for a while.
- Hidden colonies show greyed colours with their outlines, so the map still reads as a map.
- **The engine must hide what you can't see**, not just the drawing: in multiplayer, each player only gets the numbers
  they are allowed to see, so nobody can peek.
- **Round 1:** the drawing is built with a test switch; the owner's view defaults to everything visible while we
  build. Real visibility rules come with the engine join (slice 2).

## 5. Resources, goods and trade

### 5.1 Resources

| Resource | Notes |
|---|---|
| **Coin** | Money. **Debt** is simply negative Coin, with interest each year. |
| **Food** | Feeds people. A shortfall lowers Contentment and slows growth. |
| **Goodwill** | Earned by keeping deals and helping others; spent to call in favours. |
| **Goods** | About six groups, below. |

| Goods group | Examples | Typical sources |
|---|---|---|
| Cash Crops | tobacco, rice, indigo | Southern colonies |
| Timber and Naval Stores | lumber, tar, pitch, masts | New England, the Carolinas |
| Food goods | fish, grain | New England fish, Middle Colonies grain |
| Furs | beaver, deerskin | Frontier, New York, Georgia |
| Rum and Molasses | molasses in, rum out | West Indies trade, New England distilleries |
| Imported Goods | cloth, tea, paper, glass, iron tools | Britain (or smuggling) |

### 5.2 How the economy runs

- Farms, wharves, shops and the rest **produce automatically each year.** The screen shows only the **net change**.
- **Fixed price tracks.** Each good has a posted price ladder. Buying moves the price up a step; the track refills
  toward its starting price at a set rate each year. No free-floating prices.
- **The West Indies** will always buy or sell any good at a fixed, worse price. This stops anyone cornering a good.
- **Storage caps** stop hoarding. **Upkeep** and **diminishing returns** (each extra plantation or shipyard adds a
  little less) stop early snowballing. **Britain taxes the richest colony hardest** (section 12).
- **Some choices need specific goods, not just Coin**, even where that is not perfectly logical, because it makes
  trade matter:

  | Choice | Needs |
  |---|---|
  | Print shop | Imported paper |
  | Distillery | Molasses from the West Indies |
  | Hosting a gathering | Tobacco or wine |
  | Shipyard | Lumber and iron |

### 5.3 Where goods come from

1. Your own land.
2. **Trade routes**, Ticket to Ride style: land roads, coastal lanes, the West Indies lane, and the Atlantic lane to
   Britain. Routes cost Orders and goods to open and then carry a set amount each year.
3. **Deals** with other colonies.
4. **Buying from another colony's stockpile.** A colony with a good route can hold a large stockpile of a good it
   does not grow and sell it on, becoming a trading hub.

### 5.4 The Navigation Acts and smuggling

- **Enumerated goods** (tobacco, rice, indigo, furs, naval stores) must be shipped through Britain, where duties
  are paid, unless they are smuggled (verify the list for 1763-1776).
- **Smuggling is deterministic:** your smuggling amount is compared to **Britain's customs strength** in your ports,
  both shown on screen. If you smuggle more than customs can stop, the extra gets through; the rest is seized and
  raises Crown Suspicion. No luck involved.

### 5.5 Non-importation boycotts: the signature dilemma

From 1765 to 1770 (verify), colonies agreed to stop importing British goods to pressure Parliament. In the game, a
**Boycott** is an Order any colony can join. Joining hurts: no Imported Goods, lower Wealth. But it **only works
if enough colonies join** (draft: 7 or more of 13, or colonies holding most of the import trade). If it works,
Parliament repeals the Act and every joiner gains Service and Influence. Everyone is tempted to free-ride: stay out,
keep trading, and enjoy the repeal anyway. Free-riders gain Wealth but lose Goodwill and Unity, and their name shows
on the published list. This is the dilemma the whole game is built around.

## 6. Population and Appeal

- Every town and colony has an **Appeal** score made of: land (cheap and available), wages, safety, freedom, and
  tolerance.
- Each year **immigrants arrive and settlers move toward the highest Appeal**, so players can lure colonists from
  rivals. Historical echo: German and Scots-Irish settlers heading for cheap, tolerant land, and Pennsylvania's
  reputation for religious freedom (verify).
- **Every lure has a cost elsewhere.** Lower taxes raise Appeal but cut income. Cheap frontier land angers Native
  nations and Britain. More tolerance raises Appeal but can cause friction with the main faith.
- **Religion:** each colony has a main faith and minorities. A meeting house raises Contentment for the main faith.
  Tolerance raises Appeal. **The game never rates a faith as good or bad.**
- Event idea: the 1760s argument over sending an Anglican bishop to America (verify), which many colonists saw as a
  threat to their own churches.

## 7. Colony Health

Three **meters** that do not score directly but change what you can do:

| Meter | Goes up with | Goes down with | Why it matters |
|---|---|---|---|
| **Contentment** | Food, fair taxes, meeting houses, sentiment matching your policies | Hunger, heavy taxes, crackdowns, policies people dislike | Low Contentment cuts production and Appeal; very low costs an Order |
| **Defense** | Militia, forts, powder and arms | Neglect, troops quartered on you | Counts toward the colonies' total Defense in the ending formula; protects towns in disputes |
| **Crown Suspicion** | Defying Acts, seized smuggling, riots, committees | Obeying, paying duties, petitions | Britain's rules target the most suspected colonies (section 12) |

## 8. Legacy scoring

**Every colony, human or computer, always gets a final rank from 1 to 13 and a score**, in every ending. Scores can
be saved to Top Scores with `GameKit.scores.add("dawn-of-liberty", ...)`.

The score is **Legacy**, in five categories:

| Category | What earns it |
|---|---|
| **Wealth** | Coin (minus Debt), goods, towns' value |
| **People** | Population, town sizes, schools |
| **Service** | What you gave the common cause: boycotts joined, militia sent, Sympathy Aid given, Congress delegates |
| **Influence** | Leaders, committees, favours owed to you, hosting the Congress |
| **Mission** | Secret and public goals completed |

**Missions** are dealt at setup: each colony gets one secret Mission (for example "host the Congress", "be the
leading trade hub", "settle the Wyoming Valley") and there are a few public Missions anyone can race for.

The ending multiplies some categories (section 10). The final score is the sum after multipliers, plus Crown Favor
in one ending.

## 9. Crown Favor

**Crown Favor** is earned by siding with Britain: obeying Acts, paying duties, hosting troops, informing on
smugglers. Every point of it **costs standing with your own people**: lower Contentment, and lower Influence among
patriot colonies. It only scores in the King's Peace ending (x2) and in the Loyalist Turn comeback (section 11).
Draft default: **Crown Favor is visible to everyone**, so the table can see a loyalist plan coming and push back.
Whether it should be hidden instead is an open question (section 22).

## 10. The Independence Ladder

The game always ends with an **independence vote** in 1776 and one of four endings. There is always a winner and
a full ranking from 1 to 13. Nobody "loses everything"; the ending only changes **which kind of play scores best**.

### 10.1 The four endings

| Ending | When it happens | Scoring change | Who it favours |
|---|---|---|---|
| **Declaration Day** | The vote passes with room to spare: 9 or more yes, and colonial Unity and Defense are solid | Service x1.5, Influence x1.5 | Patriots |
| **A House Divided** | The vote passes narrowly, or passes while the colonies are weak | Service x2, plus a Defense bonus | The reliable win: whoever gave most to the cause |
| **The Olive Branch** | The vote fails, but Parliament backs down | Wealth x1.5, People x1.5, Service x0.5 | Moderates and builders |
| **The King's Peace** | The vote fails and Britain wins | Crown Favor x2 | Loyalists. The "bad guy" path, deliberately hard because everyone can see it coming |

A card explains the history: the real vote on the Lee Resolution on 2 July 1776 was 12 yes, 0 no, with New York
abstaining (verify). The game uses **9 of 13** so the vote can actually be in doubt.

### 10.2 The ending formula (draft, to be tuned by simulation)

Four public numbers, each 0 to 100 except the vote:

| Measure | Built from (draft) |
|---|---|
| **Yes votes (Y)** | Each colony's vote, 0 to 13 (section 10.4) |
| **Colonial Unity (U)** | Boycott turnout, Congress attendance, Sympathy Aid given, deals kept; minus open border disputes and free-riding |
| **Colonial Defense (D)** | Sum of all colonies' Defense, scaled to 0-100 |
| **Britain's Strength (B)** | Troops in America, customs strength, total Crown Favor across colonies; drops with failed crackdowns |

Colonial Strength **S = (U + D) / 2**.

| Check, in this order | Ending |
|---|---|
| Y ≥ 9 and U ≥ 60 and D ≥ 50 and S ≥ B + 10 | Declaration Day |
| Y ≥ 9 (any other case) | A House Divided |
| Y ≤ 8 and B ≥ S + 15 | The King's Peace |
| Y ≤ 8 (any other case) | The Olive Branch |

All thresholds (9, 60, 50, +10, +15) are first guesses. Simulation runs (section 21) should tune them so each
ending happens in a reasonable share of games, with the King's Peace rarest.

### 10.3 The Forecast Bar

A **Forecast Bar** across the top of the screen always shows which ending the game leans toward right now, using
the same formula with today's numbers and each colony's current leaning. It shows the margins too ("2 more yes votes
for Declaration Day", "Britain is 6 points from the King's Peace"), so players can plan around it.

### 10.4 The roll-call vote

At the end, the vote is revealed **colony by colony, north to south, like a roll call**, with each colony's yes, no
or abstain shown in turn. Human players choose their vote in the final year. Computer colonies vote by their
personality and leaning (section 13). After the roll call, the ending is announced, multipliers are applied, and
all thirteen colonies are ranked.

## 11. Charter Suspended, Assembly in the Field and comebacks

**No elimination, no merging, no death spiral.**

- **A human player can never absorb another human player.** Towns can change hands; players cannot.
- **Gifting abuse is blocked:** every trade must have something going each way.

### 11.1 Assembly in the Field

A colony that loses **all** its towns survives as an **Assembly in the Field**: it keeps its player, has fewer
Orders (draft: 2 plus Mission), can found a frontier settlement, can receive Sympathy Aid, and can rebuild.
Historical echo: Massachusetts' Provincial Congress meeting away from Boston, in Salem, Concord and other towns, in
1774-75 (verify).

### 11.2 Charter Suspended

Britain can suspend a colony's charter (its founding grant of self-government). Real precedents: the Massachusetts
Government Act of 1774 (verify) and the New York Restraining Act of 1767 (verify; New York may have complied before
the suspension took effect). In the game it is **a setback, not a death sentence:**

- The player stays independent, with their own score.
- Extra taxes, and one forced **Royal Order** each turn (Britain spends one of your Orders).
- Other colonies may send **Sympathy Aid**: it costs the donor, but earns the donor Service, so helping is a good play.
- The player picks one of two comeback paths:

  | Path | What it does |
  |---|---|
  | **Shadow Assembly** | An underground government. Fewer Orders, but better Influence and Service gains. |
  | **Loyalist Turn** | Make peace with the Crown. Crown Favor comes faster; pushes the colony (and the Forecast Bar) toward the King's Peace. |

### 11.3 Safeguards so nobody fails on purpose

- Each comeback path can be used **once per player per game.**
- Comeback scoring is **capped below a healthy colony's** (draft: gains while in a comeback count at most 80% of
  what the same choice would earn a healthy colony).
- **Underdog help:** small colonies get cheap frontier land, and tie-breaks favour the colony with fewer towns.

## 12. Britain's rules

Britain is a computer player whose rules are **predictable and visible.** A "Parliament" panel lists every trigger,
so players can see what will set off each crackdown, tax or troop move, and a warning appears a year ahead where
the rules allow.

**History sets the schedule** of the big Acts; **player behaviour sets how hard they land and on whom.**

| Year | Real event (verify all) | In the game |
|---|---|---|
| 1763 | Proclamation Line; Pontiac's War | No settling west of the line without angering Britain and Native nations |
| 1765 | Stamp Act | A tax on paper; triggers the first boycott choice and the Stamp Act Congress |
| 1766 | Stamp Act repealed | Repeal if the boycott worked (section 5.5) |
| 1767 | Townshend duties; New York Restraining Act | Duties on imported goods; the first possible Charter Suspended |
| 1770 | Townshend duties mostly repealed (tea kept) | Repeal if enough colonies joined the boycott |
| 1773 | Tea Act; Boston Tea Party | Cheap legal tea vs smugglers; a defiance choice |
| 1774 | Intolerable Acts, including the Massachusetts Government Act | Punishment aimed at the most defiant colony |
| 1774 | First Continental Congress | Who hosts and who attends (Influence) |
| 1775 | Fighting begins; Second Continental Congress | Defense matters; troop moves |

**Standing rules (draft):**

- **Tax the richest:** the colony with the most Wealth pays the highest duty rate.
- **Punish the most suspected:** the highest Crown Suspicion is the target of the next crackdown. Ties use the
  published priority order.
- **Customs follow the money:** customs strength goes up in the ports that smuggled most last year.
- **Troops follow trouble:** troops are sent to colonies whose Crown Suspicion passes a set line; quartered troops
  lower Contentment.
- **Back down under pressure:** if a boycott works or Colonial Strength is well above Britain's, Parliament repeals.

## 13. Computer colonies

Computer players fill every empty seat. They run on **personality scripts**: plain written rules, no AI or language
model.

- Each colony starts with a **historical leaning** (for example Massachusetts defiant, Georgia cautious and close to
  the Crown (verify), Pennsylvania split between Quakers and others (verify)).
- Events and players shift the leaning: a crackdown on a neighbour pushes it toward defiance; a successful deal
  with a human player raises its trust of that player.
- Each script is a short priority list ("feed people first, then join a boycott if 5 or more have joined, then
  build shipyards"). They make and accept deals by simple fixed rules, and they keep or break promises by their
  leaning, which players can see on the colony's card.
- Computer colonies are ranked and scored like everyone else.

## 14. The history track and the Chronicle

- **History is the default track.** Real events arrive as News cards on schedule.
- **History can bend only at 3 or 4 marked turning points**, not an open branching tree. Draft turning points:
  1. The Stamp Act crisis (does the boycott work, and how fast is the repeal?).
  2. The Townshend boycott (does it hold, or collapse early?).
  3. The response to the Tea Act (who defies, and does Britain punish one colony or several?).
  4. Who leads the Congress and whether it unites.
  Each card shows "what really happened" next to "what happened in your game".
- **The Chronicle** is a collection page that unlocks an entry each time you meet an event or a person: a short
  "what really happened", with a date and a note on what is uncertain. It is remembered between games with
  `GameKit.save` (key `dawn-of-liberty-chronicle`).

## 15. Characters

### 15.1 Real figures

- Real governors and leaders as they stood in 1763, with others arriving in the years they really rose.
- **Fairness rule:** every colony starts with the **same number of real figures** (a governor plus two) and ends
  with the **same total** by 1776, just on different schedules.
- Each is a clickable card: a short bio, a "did you know", and what they can do for you (for example a lawyer
  improves petitions; a merchant improves a trade route).
- **All portraits are our own cartoon drawings.** Never copied paintings or photographs. Any outside image needs
  the owner's named approval first.
- **Game standards say "No real people"** (section 10 of `docs/game-standards.md`). This game deliberately uses real
  historical figures, so that file will need a one-line amendment for this game. This draft does not edit it.

Draft list, every date and role to be checked:

| Colony | Figures (all verify) |
|---|---|
| Massachusetts | Gov. Francis Bernard (to 1769); Thomas Hutchinson; James Otis Jr.; Samuel Adams (rising 1764-65); John Hancock; John Adams |
| Virginia | Lt. Gov. Francis Fauquier (died 1768; later Botetourt, then Dunmore); Patrick Henry (from 1763-65); Richard Henry Lee; George Washington; Peyton Randolph; Thomas Jefferson (from 1769) |
| Pennsylvania | Gov. John Penn; Benjamin Franklin (home 1762-64, then London to 1775); John Dickinson; Joseph Galloway |
| New York | Cadwallader Colden (acting), then Gov. Sir Henry Moore (1765); the DeLancey and Livingston families; Isaac Sears; Alexander McDougall |
| South Carolina | Henry Laurens; Christopher Gadsden; John Rutledge; Eliza Lucas Pinckney |
| Georgia | Gov. James Wright |
| Rhode Island | Stephen Hopkins; Samuel Ward (elected governors who took turns) |
| Connecticut | Gov. Thomas Fitch (1763, voted out 1766); Jonathan Trumbull (later); Roger Sherman (later) |
| New Hampshire | Gov. Benning Wentworth, then John Wentworth (1767); John Langdon and Josiah Bartlett (later) |
| New Jersey | Gov. William Franklin; Richard Stockton |
| Delaware | Shared Pennsylvania's governor; Caesar Rodney; Thomas McKean; George Read |
| Maryland | Gov. Horatio Sharpe (to 1769); Daniel Dulany; Charles Carroll of Carrollton; Samuel Chase |
| North Carolina | Gov. Arthur Dobbs, then William Tryon (1765); Cornelius Harnett |

Notes: Delaware shares Pennsylvania's governor, so it needs a different "governor" card (for example its assembly
speaker) to meet the fairness rule. Governors who changed (Virginia, New York, North Carolina, New Hampshire,
Massachusetts) can be handled as one governor slot whose card changes, so the count stays equal.

### 15.2 Fictional local characters

Fictional local people (a ship captain, a printer, a frontier surveyor, a farmer's wife running a market stall)
with names styled to the region. They **grow in influence from what they do** in your colony, so the same seat
produces different characters each game. Every fictional card is clearly labelled **"fictional"**.

## 16. Sentiment and hard history

Each colony has regional **Leanings**: attitude toward slavery, trust of Native nations, loyalty to Britain, and
others. Decisions shift them, and they shift Contentment when your policies match or clash with them.

### 16.1 Slavery

- **These are policy choices, not purchases.** There is no "buy enslaved people" or "build a plantation" button
  that treats people as goods. Enslaved people appear in the village art and on teaching cards, **never as a dial
  to optimise.** Plantation output is a land-use policy; the cards make clear who did the work.
- Real policy handles: colonial duties on the slave trade that the Crown overruled (verify, for example Virginia's
  1772 petition (verify)); petitions; the Somerset case in England, 1772 (verify); Dunmore's Proclamation, 1775
  (verify), which offered freedom to enslaved people who joined the British side.
- **Every region has a version of the issue**, northern colonies too (for example enslaved people in New York and
  Rhode Island's part in the slave trade (verify)). No region is let off.

### 16.2 Native nations

- Native nations are not "obstacles" on the map. They are nations with their own interests, shown through event
  cards with real choices: **honour the Proclamation Line, push west, or negotiate a treaty** (for example the Treaty
  of Fort Stanwix, 1768 (verify)).
- Pushing west raises frontier Appeal but lowers trust and Defense on the frontier.

### 16.3 Writing guidelines for these cards

1. Plain, calm, true. Say what happened and to whom. No jokes about suffering.
2. Name people as people: "enslaved people", not "slaves" as a resource; name Native nations by their own names.
3. Show that people at the time disagreed, including those who were harmed and spoke for themselves.
4. Never make a cruel choice the best-scoring choice. Never make a faith or a people "better".
5. Short: two or three sentences, plus one "did you know".
6. Mark what historians still debate.
7. **The owner reviews the actual wording of every card in this group before it ships.**

## 17. Diplomacy (version 1)

- Talk and deal freely with other colonies. Petition or defy Britain.
- **Promises are not binding.** Only deals confirmed in the deal screen by both sides are carried out, and every
  confirmed deal must have something going each way.
- All orders are **revealed together** when the year resolves.
- Native nations, France, Spain and the Dutch appear as **event cards with one real choice each.** (The French
  alliance came in 1778, after the game ends (verify), so France is a trading and smuggling partner, not an ally.)
- Religion stays inside Contentment; it is not its own diplomacy track.

## 18. Multiplayer and chat

- **Play Together:** 1 to 4 humans for now (owner's ruling: 4 is fine; all 13 human seats is a someday goal), using `shared/multiplayer.js` and `shared/game-link.js`. Computers take the
  other colonies.
- **This game is turn-based, so it fits the host model well:** the host runs the simulation; clients send their
  orders for the year as one small message when they press DONE; the host sends one snapshot when the year resolves.
  No 20-times-a-second updates are needed.
- **Limits from the shared code:** `shared/multiplayer.js` currently allows `MAX_PLAYERS = 4`, so 4 players works as is. Going
  beyond 4 (the someday goal of up to 13) needs that number raised and the lobby tested. Player messages are capped at 2,000 characters (`MAX_CLIENT_MESSAGE`) and
  host messages at 15,500 (`MAX_SEND`), so a year's orders and the per-year snapshot must stay compact (section 20).
- **Chat is not settled, and is skipped for the first build** (owner's ruling: round 1 is one human testing against
  computer colonies). See section 22, question 1.

## 19. Replayability

Thirteen different seats (each with its own goods, towns, leanings, figures and disputes), a secret Mission per
colony, a shuffled news deck, 3 or 4 turning points, four endings that reward different play, and different mixes of
humans and computers. Because decisions, not luck, drive outcomes, learning the game keeps paying off.

## 20. Technical notes

- **Layout (own repo since 2026-12-27):** `index.html` and `style.css` at the repo root, scripts in `src/`, shared helpers in `shared/` (see `CLAUDE.md`), following
  `docs/game-standards.md`. Settings and data tables (colonies, towns, goods, price tracks, Acts, cards, characters,
  ending thresholds) at the top of `game.js`, so new content is a new line. The game will be large, so the data
  tables may need their own file (for example `src/data.js`); keep it plain JS with no build step.
- **Deterministic simulation:** one function takes last year's state plus everyone's orders and returns next year's
  state, with no hidden randomness. A seeded shuffle at setup is the only random step. Same seed plus same orders
  gives the same game, which makes testing and multiplayer easy.
- **Compact state:** numbers in short arrays, towns as indexes, cards as ids. Budget the per-year snapshot well under
  15,500 characters for 13 colonies; check its size in the tests.
- **Check every message** from other devices (shape, ranges, allowed order types), as the standards require.
- **Mouse and touch first:** this is a clicking game, so it can handle pointer events directly (like Sizzle Street)
  rather than the touch controller's buttons. Test at phone and iPad sizes.
- **Shared code that looks reusable** (from listing `shared/`):

  `shared/multiplayer.js` and `shared/game-link.js` (rooms, codes, message checks), `shared/game-kit.js` (saving,
  sound, Top Scores), `shared/app-update.js` (every page), and `tools/tests/fake-browser.js` for test runs. Add the
  game to `GAMES` in `records/records.js` and `play-together/lobby.js`. `shared/touch-controls.js` is probably not
  needed.

## 21. Build plan

1. **Paper prototype first.** Cards and a spreadsheet at a table, 3 or 4 sessions, to test the economy, the boycott
   dilemma and the Independence Ladder before any code. Change numbers in the spreadsheet, not in code.
2. **Then thin vertical slices in code**, each playable and tested before the next:

   | Slice | Contents |
   |---|---|
   | (a) | Economy and one colony: resources, goods, price tracks, Orders, the yearly loop, "What changed" |
   | (b) | Towns, population and Appeal; towns that visibly grow |
   | (c) | Britain's rules, Unity, Legacy scoring, the four endings, the Forecast Bar and roll call |
   | (d) | All 13 colonies and computer personalities |
   | (e) | Play Together multiplayer, 2 to 6 players |
   | (f) | The full news and character deck, Chronicle, polish |

3. **Testing by simulation runs.** Scripted terminal runs in `tools/tests/` with fixed seeds, run by `tools/check.sh`,
   like the existing game tests. Write bot players with simple strategies (always boycott, never boycott, all
   Wealth, all Service, loyalist, smuggler) and play hundreds of games to find **dominant strategies** (one plan that
   always wins), runaway leaders, and how often each ending happens. Make each new test fail on the problem it guards
   against.
4. **Then a real playtest** with the owner, saying plainly what was not tested by hand.

## 22. Open questions

1. **Chat. DEFERRED:** the first build has one human and computer colonies, so no chat is needed. The owner wants colonies to talk to each other while deciding. But this repo's standing hard rule is
   that multiplayer never adds chat, accounts or stored personal data. Options:
   - **Same-room play only:** people talk out loud; nothing typed.
   - **Preset message cards:** pick from a fixed list ("Will you join the boycott?", "I offer 3 fish for 2 lumber",
     "Yes", "No", "Not this year"), sent to one colony or all. Nothing typed, nothing stored.
   - **Typed messages inside private invite-code rooms:** nothing stored, no names beyond colony names. This would
     change the hard rule, so it needs the owner's decision first.

   **Recommendation: preset message cards first.** They keep the rule, fit the 2,000-character message cap easily,
   and can be tested before deciding anything bigger.
2. **Exact ladder formula and thresholds.** Section 10.2 is a draft. Tune it with the paper prototype and simulation.
   Also decide exactly how Unity, Defense and Britain's Strength are added up.
3. **Number of towns per colony.** Draft 4 to 6. Real colonies differed hugely in size (Virginia vs Delaware); how
   much should the game even it out?
4. **The "No real people" rule. DONE:** the game's `CLAUDE.md` allows real historical figures from 1763 to 1776 as our
   own cartoon portraits (never copied paintings or photos, never living people).
5. **Own repo. DONE 2026-12-27:** the game moved out of the games repo into `Reverie-Revival/dawn-of-liberty` for a
   fresh start: it is much bigger than the shelf games, will need multi-day saves in a small database later, and
   should be published on its own schedule.
6. **Crown Favor visible or hidden?** Visible (draft default) lets the table see and block the King's Peace. Hidden
   makes loyalist play sneakier but less fair.
7. **Card wording review.** The owner reviews every card about slavery, Native nations and religion before it
   ships, and should probably skim the rest.
8. **Player count. DECIDED:** 4 humans for now; raising it toward 13 is a someday option, not part of round 1.
9. **Delaware's governor** and other fairness-rule edge cases (section 15.1).
10. **Short mode.** Two-year turns: which events merge, and do Orders per turn go up?

## 23. Verify list

Every historical claim in this document still needs a source check:

| # | Claim |
|---|---|
| 1 | Royal Proclamation of 1763 and its line; Pontiac's War began 1763 |
| 2 | Stamp Act 1765; repealed 1766; Stamp Act Congress 1765 |
| 3 | Townshend duties 1767; mostly repealed 1770, tea duty kept |
| 4 | New York Restraining Act 1767, and whether the suspension actually took effect |
| 5 | Tea Act (May 1773) and Boston Tea Party (December 1773) |
| 6 | Intolerable (Coercive) Acts 1774, including the Massachusetts Government Act |
| 7 | First Continental Congress 1774; fighting began and Second Continental Congress met 1775 |
| 8 | Non-importation boycotts roughly 1765-1770 |
| 9 | The list of enumerated goods under the Navigation Acts for this period |
| 10 | Lee Resolution vote, 2 July 1776: 12-0 with New York abstaining |
| 11 | Massachusetts Provincial Congress meeting outside Boston (Salem, Concord and others) 1774-75 |
| 12 | Mason-Dixon survey 1763-1767 (Pennsylvania-Maryland) |
| 13 | New Hampshire Grants dispute (New York-New Hampshire), later Vermont |
| 14 | Wyoming Valley dispute (Connecticut-Pennsylvania) |
| 15 | German and Scots-Irish settlers drawn to cheap, tolerant land; Pennsylvania's religious freedom |
| 16 | The 1760s controversy over an Anglican bishop for America |
| 17 | Colonial duties on the slave trade overruled by the Crown; Virginia's 1772 petition |
| 18 | Somerset case 1772 |
| 19 | Dunmore's Proclamation, November 1775 |
| 20 | Treaty of Fort Stanwix 1768 |
| 21 | Slavery in the northern colonies, and Rhode Island's part in the slave trade |
| 22 | French alliance 1778 |
| 23 | Each colony's starting leaning (for example Georgia close to the Crown, Pennsylvania split) |
| 24 | Every name, role and date in the character table (section 15.1), including governors' start and end years and when each leader rose |
| 25 | Every News card, Chronicle entry and "did you know" written later |
| 26 | Frontier settlement dates: Fort Pitt, Wheeling (1769), the Watauga settlements (1772), Harrodsburg (1774), Boonesborough (1775) |
| 27 | Treaties that moved the line: Fort Stanwix and Hard Labor (1768), Lochaber (1770), Augusta (1773) |
| 28 | Contested towns and claims: the New Hampshire Grants and Bennington, the Wyoming Valley and Wilkes-Barre, Pittsburgh (Virginia vs Pennsylvania), the Mason-Dixon border |
| 29 | Lord Dunmore's War (1774); which small places in each colony really grew into towns between 1763 and 1776 |
| 30 | Committees of Correspondence: Boston 1772, Virginia 1773 and who joined when |

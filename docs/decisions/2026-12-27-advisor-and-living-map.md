# Slice 3a plan: the Advisor and the living map (Virginia first)

_2026-12-27. Planned by Claude (Opus) as project manager; built by Claude (Sonnet) builders. Owner's request: "I don't
really understand what to do." The game must teach itself, Rome: Total War style: click the board, pick towns, people
and the things you do this year, at colony, town and person level, with cards that tell you more. Start with one colony
and make one turn feel right before building the rest._

## The goal in one sentence

A new player picks **Virginia**, and their colony's leader appears as an advisor who walks them through the first
year thing by thing (read the news, look at your towns, choose where to build, meet your people, set the laws, end the
year, watch it happen), then steps back to tips, and can be switched off at any time.

## Why Virginia

It already has the most tested map view (six towns, a coast, rivers, the frontier at Winchester and the Proclamation
Line right on screen), and its people are some of the best known of the period, which makes the character cards fun
from the first turn. The other twelve colonies stay playable without an advisor until Virginia feels right.

## What a year looks like (the new turn flow)

| Step | What you see | What the advisor teaches (first year) |
|---|---|---|
| 1. News of the year | A big news card: "1763: The Royal Proclamation" with what it changes | "Each year begins with news. Read it: it tells you what Britain wants this year." |
| 2. Your colony | The map of Virginia. Each town wears a small badge for what it could do this year (a ship for a shipyard, a sheaf for farms, a book for a school) | "These are your towns. Click one to see what it can do." |
| 3. A town | The town card: people, work, a "did you know", and **"Do this year"** actions that fit this town (Norfolk: shipyard, fisheries, trading house; Winchester: militia, farms) | "Norfolk is your biggest port. A shipyard here costs 81 Coin. Try it." |
| 4. Your orders | An **Orders tray** along the bottom: 4 slots like cards, plus the Mission slot. Your choice drops into a slot | "You have 4 orders a year. Each one is a card in this tray." |
| 5. Your people | A **Council** row of portraits (your advisor and the leaders who work with you). Click a face for their card and what they can do | "These are the people who help you. Mr. Washington knows the frontier." |
| 6. The Assembly | The laws for the year (taxes, land, trade, how you answer Britain) as simple choices, each with what it does | "Laws cost nothing, but every choice has a price somewhere else." |
| 7. Letters from London | Britain's mood, what Parliament plans, and where the colonies are heading (the Forecast) | "Watch this: it shows whether the colonies are heading for independence." |
| 8. End the year | The camera sweeps over your towns; numbers rise from each one ("+51 people"); new buildings appear where you built | "Now the year plays out for all thirteen colonies at once." |
| 9. What happened | The year's results, with the advisor's own comment | "Norfolk grew because of your shipyard. Next year, Britain wants money." |

**Years 1764 and 1765** teach one new thing each (the Sugar Act and Letters from London; the Stamp Act and the boycott,
the game's big dilemma). **From 1766** the advisor only gives a short tip at the start of each year, and you can click
the portrait for more.

## The three zoom levels, Total War style

- **The Colonies (level 1):** the thirteen colonies, Britain and the big picture.
- **Your colony (level 2):** towns with badges; click to choose. This is where most decisions happen.
- **The town (level 3):** street level. **What you build appears here**: after a shipyard order at Norfolk, Norfolk's
  waterfront gets a shipyard. Click any building for its card.
- **People:** the Council row and character cards, real figures (our own cartoon portraits, drawn by the game's code)
  plus fictional local characters, clearly labelled.
- Troops and individual jobs (a militia company, a ship's crew) are parked in `docs/ideas.md` for a later slice.

## How the choices work underneath (no rule changes)

The rules engine stays the same. A "shipyard at Norfolk" is the engine's colony-wide "invest in Shipyards" order,
**tagged with the town you picked**. The join (`src/play.js`) uses the tag to (a) put the new building in that town and
(b) send a bigger share of the colony's growth to that town. So where you build matters on the map, the robot tests
still match the engine exactly, and slice 2b (towns that grow for real, new towns) builds on the same tags.

Each town only offers what fits it (a table, easy to change): shipyards, fisheries and trading houses need a harbour,
mills need a river, a school needs a larger town, plantations need tidewater land, militia and farms go anywhere.

"Recruit a leader" becomes "**Invite a person to your Council**": you pick a real person who is active that year
(Patrick Henry from 1765, for example), and their card says what they help with.

## The Advisor

- **Who:** a real leader of Virginia in 1763, chosen from the history check now running
  (`docs/history/virginia-1763.md`). Drawn as our own cartoon portrait in code, never copied from a painting.
- **How it teaches:** a speech bubble with the portrait, a soft spotlight on the thing to look at (a town, a button, a
  card), and three buttons: **Next**, **Show me** (it does the step for you: flies to the town, opens the card) and
  **Turn me off**. Steps that ask you to do something wait until you do it.
- **Switching it off and on:** "Turn me off" in any bubble; the advisor's portrait stays at the bottom-left as a button
  to switch it back on or ask for a tip. Progress is remembered between visits.
- **For testing:** `?tutorial=reset` starts the advisor from the beginning, `?tut=<step id>` jumps to one step.

## Cards

One card design for everything: a picture at the top (a portrait, a building or the town), the name and a one-line
role, two or three plain sentences, a **"Did you know?"**, **"What this can do for you"** with action buttons, and a
small line "Facts still being checked" until the source check is done. Kinds: person, town, building (a sector), news,
law (policy). Fictional people are labelled **Fictional** on the card.

## Builders (Sonnet), each owning its own files

| Builder | Builds | Owns (may edit) |
|---|---|---|
| **A: Advisor** | the advisor bubble, spotlight, the step engine, Virginia's script for 1763 to 1765 and tips after | `src/advisor.js`, `src/advisor-script.js`, `advisor.css` |
| **B: People and cards** | cartoon portrait generator, Virginia's people (real and fictional), the card design for all kinds | `src/portraits.js`, `src/people.js`, `src/cards.js`, `cards.css` |
| **C: Living map and turn flow** | town badges, the Orders tray, Council row, news at year start, the end-of-year sweep, new buildings in towns, Assembly and Letters screens | `src/game.js`, `src/panels.js`, `src/markers.js`, `src/map.js`, `src/town.js`, `index.html`, `style.css` |
| **D: The join** | town tags on orders, what each town can do, buildings per town, growth toward where you built, Council and invite-a-person, tests | `src/play.js`, `tools/tests/play.js` |
| **Opus (me)** | this plan, the contract, the tiny message bus `src/bus.js`, history check, integration review, screenshots, check.sh | the rest |

The builders meet only through the contract (`2026-12-27-slice-3a-contract.md`) and the message bus, so they can
build at the same time.

## Order of work

1. History check for Virginia 1763-1766 (Opus researcher) and this plan plus the contract (me), at the same time.
2. Builders A to D in parallel. Text that states history uses the research file; anything not yet checked says so.
3. Integration: I wire the advisor script to the real screens, take screenshots of every tutorial step at laptop,
   wide-monitor and iPad sizes, and fix.
4. `tools/check.sh`, code review, push, check the live site. The owner plays the first year with the advisor.

## Rules kept

- No rule changes; the robot tests must still match the engine exactly.
- Hard history (slavery, Native nations): the research file holds **drafts for the owner's review**. Nothing on those
  subjects goes on screen until the owner has read the words. Until then, the plantation card says only that its full
  story is being written, and the owner gets the drafts to review in this slice's summary.
- No outside images, fonts or code: portraits and icons are drawn by our own code.
- Light on the laptop: the map still draws only when something changes; the end-of-year sweep runs a few seconds and
  can be skipped.

## Not in this slice

The other twelve colonies' advisors and people (copied from the Virginia pattern once it feels right), troops and jobs
as their own pieces, deals between colonies on the map, real town growth and new towns (2b), multiplayer.

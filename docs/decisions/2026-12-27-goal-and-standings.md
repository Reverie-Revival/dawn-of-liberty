# Make the goal obvious: the race, the shared fate, and your secret Mission

_2026-12-27. Owner, before his first full playtest: "How am I competing with the other colonies? How am I working
towards a goal? Do I know right away what the game part and my end goal is?" Today the answer is no: the 1 to 13
ranking only appears on the final screen and the Forecast is buried in Letters from London. This fixes that. No rule
changes: everything below is read from the engine's own numbers._

## The goal, in the words the player sees first

> **Your goal: make Virginia the colony history remembers best.**
> In July 1776 all thirteen colonies are ranked 1 to 13 by their **Legacy**: Wealth, People, Service to the common
> cause, Influence, and your secret Mission. Every colony is racing you, and they all decide at the same time you do.
>
> **But you also decide America's fate.** In 1776 the colonies vote on independence. How that vote goes picks one of
> four endings, and **each ending changes what counts most**: if the colonies declare boldly, Service and Influence
> count extra; if they stay with Britain in peace, Wealth and People do. So you race the others while steering where
> all thirteen are heading.
>
> **Your secret Mission:** (the colony's dealt Mission). Only you know it.

## What changes on screen

1. **"Your goal" card** right after you pick a colony and before the 1763 news (also reachable any time from the
   Standings). Three parts as above, in plain words, with the four endings as a small table: name, what makes it
   happen, what counts extra.
2. **Standings badge** at the top-left under the Council: "Virginia: 5th of 13", the leader's name, and "Heading for:
   The Olive Branch". Click it for the **Standings card**: all 13 colonies ranked "if the game ended today" (the
   engine's own scoring under the ending the Forecast leans to), your Legacy split into its five parts, and one plain
   tip per part ("Service: give to the common cause or join a boycott").
3. **What happened** card adds a line: "You rose from 7th to 5th" (or fell), and who leads now.
4. **Advisor**: the welcome now says what you are trying to win, and a new 1763 step points at the Standings badge;
   later tips refer to your rank.
5. **Ending screen** says how you finished against the goal you were shown at the start.

## Notes

- Ranking mid-game uses `DolSim.finalScores` on a copy of the current state (the vote counted as the Forecast
  predicts). It is a forecast, labelled "if the game ended today", so it can move a lot early on.
- Fog of war (design 4.2) would hide rivals' exact scores; for now all 13 ranks are visible, and the Standings card
  says so. Revisit when fog rules arrive (slice 2b).

# Order slots (2026-12-28)

Replaces "no limit on orders". The owner's ruling, during the Fun Tester fixes (chunks I to K).

## The rule
- One-off orders use a slot for the year: invite, Mission step, muster, swaps, petition, aid, ventures and every act
  (paper money, resolves, envoys, the answers to trouble, and so on).
- Buildings use no slot and have no limit. Standing laws use no slot.
- A colony starts with 2 slots and can have 5. An extra slot needs the colony to have grown, then a one-time Coin price.
  It is permanent, buying it uses no slot, and it works the same year.

| Slot | Growth above the colony's own 1763 people | Price (times the colony's size, like every order) |
|---|---|---|
| 3 | +5% | 30 (Virginia about 58) |
| 4 | +18% | 60 (Virginia about 115) |
| 5 | +30% | 110 (Virginia about 212) |

Numbers: `R.SLOTS` in `src/rules-data.js`. State: `c.sl` (slots bought); old saves get 0, and a crowded old draft is
trimmed to the orders that fit.

## Changes from the starting guesses
- Slot 3 is +5%, not +8%: every colony grows about 3% a year whatever it does, so +5% means "can open in 1765" (year 3).
- The separate Mission slot is gone: a Mission step is now one of the orders.
- Computers follow the same rule, but open a slot only when spare Coin is three times the price (`computerSpare`).
  Opening whenever they could cost them about 16 points each.

## What the robot games show
- Growth reaches slot 3 in 1765, slot 4 about 1769 and slot 5 about 1772.
- Robot players who want more orders open slot 3 in 1765, slot 4 in 1771-75 (a third to three quarters of games) and
  never slot 5. Computers open slot 3 late (1773, under half of them).
- "Everything at once" wins 53% (was 97%).

## Balance that had to move with it
With fewer one-off orders, Unity and Defense fell and two colonies won a third of computer-only games each. Changed:
`R.DECLARATION_DEFENSE` 46 to 45, `R.DECLARATION_MARGIN` 8 to 0, and all thirteen yardsticks retuned.

## Open
- **A slot is a weak buy.** Coin put into buildings early is worth more than the extra orders. A robot that holds back
  building Coin to save for slots loses 10 points or more. Lower prices help only a little; the extra orders need to
  be worth more, or slot prices much lower.
- Growth hardly differs between plans, so the growth gate works more like a date than a choice.
- A trouble (smallpox, raids, a poor harvest) now competes with other orders for a slot.
- A suspended colony loses no slots (computers used to plan fewer orders when suspended).

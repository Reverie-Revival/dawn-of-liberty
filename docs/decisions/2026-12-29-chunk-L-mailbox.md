# Chunk L: one pop-up at a time

- A new game shows the colony alone (council, rank badge, town badges and mat button hidden), then the opening note
  unfolds from an envelope on the right. Closing it posts the year's letters: "From London", and "Trouble" if any has begun.
- Letters are opened one at a time (`src/letters.js`, `letters.css`). Once all are read the mailbox folds to one envelope.
- The advisor waits: not during the opening or the yearly sweep, not while letters are unread, and not over a card,
  "What happened" or the player mat unless his step is about it (`DolLetters.mayAdvise`).
- His welcome, goal-card and news bubbles are gone; his words are in the note and at the foot of the 1763 to 1765 news.
- The Objectives card no longer opens by itself; the rank badge still opens it (chunk M turns it into the Overview).
- Test links: `&opening=1` (the note), `&post=1` (sealed news), `&news=1` (news open).
- Open choice: an unread letter keeps the advisor quiet. A player who ignores the envelopes hears nothing that year.

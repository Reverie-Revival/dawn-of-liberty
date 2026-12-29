# Fun Tester: chunks L and M, the mailbox and the Overview (2026-12-29)

**Evidence.** A scripted click-through in hidden Chrome, starting from the title screen (Virginia, advisor on): once reading
everything, once ignoring the letter and ending the year. Pictures at 1280x800 and 820x1180, plus the four Overview tabs
(1766, fog on, at 1280x800; two of the tabs on iPad). **Not tested:** a real hand, real animation timing (the hidden
browser fakes the clock), a "Trouble" letter, other colonies, the monitor size, `tools/check.sh`. No game code was changed; fix 1
was tried on a copy.

## Verdict: fix first

The first two minutes are far better: one voice at a time, and a short note with one button. But from the second year a
panel nobody asked for opens on top of the mailbox and hides the letter, while the advisor stays silent because that letter is
unread. Two fixes, both small, then ship. The Overview is ready apart from that panel.

## Scores (1 to 5)

| | Score | Why |
|---|---|---|
| **Clear** | 3 | 1763 is a 4: note, Begin, one envelope with a red seal, then Randolph. 1764 is a 2: the envelope is covered. |
| **Choice** | 3 | Not what these chunks are about. The mission and goals each have a button to the place where you act. |
| **Feedback** | 4 | Read envelopes fade, then fold into one "Letters" envelope. The rank badge changes after year one. |
| **Tension** | 3 | "Just ahead: New York, 9th, by 4.4 points" is the best line in the Overview. |
| **Progress** | 4 | The parts of the score have bars and a tip each. The table of colonies is a long scroll down. |

## The 3 worst moments

1. **"Where did my letter go?"** End 1763 and press Continue: the Virginia fact panel ("Founded 1607...") opens by itself and, at
   1280x800, covers the "From London" envelope completely. Nothing says a letter is there. On iPad the envelope shows, but the
   panel still opens uninvited, and it stayed up beside the Overview in the 1766 test picture: two pop-ups at once.
2. **"I pressed End the year and nobody ever spoke."** Ignore the one envelope in 1763 and the advisor says nothing all
   year. The player is not stuck (End the year works), but the big gold button is the loudest thing on screen, so a child will press it.
3. **"I did not ask for a tour."** That same player reads a letter in 1764, gets three pieces of advice, and then the tour
   starts with "These are your goods", without the question "Shall I show you around?". The offer was dropped as out of date.

## Fix first

1. **Stop the colony panel opening by itself.** `src/game.js`, `syncFromGame` (line 510) and `refreshAfterFog` (line 554) call
   `openPanel(state.selected)` even when the panel is closed. Only refresh it when it is already open: add `!ui.panel.hidden &&` on line 510, and
   `else if (!ui.panel.hidden)` on line 554. **Tried on a copy:** in 1764 the panel stays shut and the envelope is clear at both sizes. Also
   call `closePanel()` in `postLetters` (line 399), so a panel the player opened earlier cannot hide new post (this part was not tried).
2. **Do not let an ignored letter silence the game.** Two parts:
   - While a letter is unread and nothing else is open, after about 10 seconds let the advisor say one line, once a year: "A letter from
     London is waiting for you, on the right." with a ring around the envelope. It belongs in `src/advisor.js` (`otherUp`, line 152) as a
     one-off tip that `mayAdvise` in `src/letters.js` lets through. Everything else he says still waits.
   - In `settle()` (`src/advisor.js`, line 140) do not skip `tour-offer`, so the question is still asked in a later year. Check that
     "Skip the tour" still goes on to that year's own steps.

   Done when a player who ignores the 1763 letter gets the nudge that year, and is asked about the tour before any tour step.

## Worth doing if someone is in there anyway

- On the score tab, put "All 13 colonies" straight after "Just ahead" and the parts below it (`scoreTab`, `src/cards.js`, line 804). "Who is
  winning?" comes before "why?", and today at 1280x800 only four parts fit on the first screen, with the table somewhere below.
- Remove "Side objectives: Coming soon" (`objectivesTab`, `src/cards.js`) until it exists. It is an empty promise on a clean page.

## Checked and fine

- **Overlaps in 1763:** none at either size. The colony and its town badges stay in view beside the note, letter and advisor.
- **Opening a desk with a letter unread** (1280x800): the desk sits on the left, the envelope stays visible on the right.
- **The note** fits without scrolling at both sizes and names no endings. "Begin" is unmissable.
- **The Overview** is readable at both sizes: four plain tabs, the current one gold. Mission and Objectives fit on one screen at
  1280x800; Score and How to play scroll. "Not ranked yet" before year one is honest.
- **Letters** are short, and Randolph's line in each says why the news matters.

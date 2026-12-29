# Fun Tester: chunks P and Q, Council jobs and game feel (2026-12-29)

**Evidence.** Hidden Chrome at 1280x800 and 820x1180, on a scratch copy with scripted clicks. Virginia from the title screen: once with the
advisor on (tour skipped) through 1763 to the start of 1766, once with him off, and the whole tour read through. Georgia for one year plus its
first trouble. In the terminal: the boycott tally for 24 seeds each in Virginia and Georgia, ordering nothing. **Not tested:** a real hand or
iPad; anything in motion (the hidden browser freezes style animations, so the bounce, rank flip and flying coins were checked in the code or not
at all); years after 1766 on screen; the smallpox marker; `tools/check.sh`.

## Verdict: fix first (five small fixes, no rethink)

**Nothing crashed or got stuck.** The game can be playtested as it stands. The fixes are mostly words. Fixes 1 and 2 matter most: 1 is
why the jobs exist, and 2 blocks buttons on an iPad.

## Scores (1 to 5)

| | Score | Why |
|---|---|---|
| **Clear** | 4 | The chip always names the next step, and the advisor carries on through each year. Job cards are easy to read. |
| **Choice** | 3 | Randolph, Washington and Mason compete for two slots, which is good. Nobody tells you what a new member would do. |
| **Feedback** | 4 | The order card, tick, planks, hammer, goal star and Coin line all respond. The job card then sounds like a refusal. |
| **Tension** | 3 | Flags and the red "!" are the right idea. In Virginia the first boycott is announced as lost before you choose. |
| **Progress** | 3 | Rank, points and stars are clear at year's end. Virginia sat at 10th in all three years I played. |

## The 3 worst moments

1. **"Why would I invite Patrick Henry?"** His card says only "raises your Influence" and "They can advise you". His two jobs appear after you
   have paid 16 Coin and a year has passed. The best reason to invite anyone is hidden.
2. **"Did I do it wrong?"** Press "Draft the petition" and the button turns grey over red words: "Not now: each Council member can do one job a
   year." The green note above says it worked. The tray card is no help: it reads "Council..." and "Peyton Ran...", never the job.
3. **"It fails this year, even with you."** The advisor calls 1765 "the real puzzle" while the flags say it is hopeless. In Virginia, 23 of 24
   seeds had 2 to 5 others joining, so your flag could not win it; one had 6. The tally is true, but it hides why you might still join: when
   Virginia joined every time, later boycotts worked more often (1768: 12 of 24
   seeds, against 7 when it stayed out; 1769: 16 against 11).

## Fix first

Only fix 2 was tried on a copy.

1. **Show the jobs before the invitation.** `src/cards.js`, the `invitable` branch (about line 221): add a note such as "On your Council, Patrick
   Henry can: Speak for resolves, Rally the boycott." Build it from `DolRules.JOBS` filtered by `person`, with `DolActions.jobName`.
2. **iPad: the tray covers the + and - buttons.** In portrait, one building order widens the tray over them, and the tray takes the tap. `style.css`,
   after the `.tray` rule: `body:not(.desk-open) .tray { max-width: calc(100vw - 124px); }`. **Tried at 820x1180:** the + button is clear and
   tappable, and the tray still fits. No change at 1180x820.
3. **After a job is ordered, say so.**
   - `src/actions.js`, `jobEntries` (about line 389): if this job is in the draft, `why` becomes "Ordered for this year. Take it back in the tray."
   - `src/panels.js`, `slotEl` (line 1071): for a job, use `DolActions.jobName(o.job)` as the title in place of "Council job".
   - Same line 389: a reason that already ends in a full stop gets a second one ("No order slots left this year..").
4. **Rally the boycott promises double.** The card says "Service +1"; the rule gives 0.5 (`R.JOBS`, `svc: 0.5`). Correct the words in `JOB_TEXT.rally`,
   `src/actions.js`.
5. **Two lines that mislead.**
   - `src/juice.js`, `tallyWords`: replace "It fails this year, even with you." with "Too few this year, but joining can bring in more next time."
     The test in `tools/tests/juice.js` may need the new words.
   - `src/cards.js` line 372: the opening note says the mission is "under your Council". Only Virginia has a Council box. For the others, stop at
     "You will find it in your Overview."

## Worth doing if someone is in there anyway

- **The bounce is probably cut off at the top.** The new card starts 22px up, but `.tslots` hides anything more than 8px above it. Start it at
  -7px in `@keyframes thunk` (`style.css`). Not seen moving.
- **Jobs are easy to miss.** They live only behind the Council faces. A small gold dot on a face with a job still to give would point to them.
- **The boycott letter says** `your policy "boycott" chooses whether you join`. Better: "Choose at The Assembly."
- **iPad, street view:** the Council box covers the left edge of the Norfolk sign. The name can still be read.
- **Year-end card at 1280x800:** the bottom edge of the "Continue" button is cut off. It still works.

## For the owner to think about, not a fix

- **Coin piles up.** With one fishery in 1763 and nothing after, Virginia reached 246 Coin by 1765, and the empty year scored about the same as
  the building year (+10.7 against +10). Nothing says "you have Coin to spend". One pair of years only, so treat it as a hint.
- **Should the 1765 boycott be winnable for Virginia?** Today it almost never is, and it is the first big shared decision a new player meets.

## Checked and fine

- **Two years from the title:** letters, orders, laws, year-end card, next year's letters and advice all followed on.
- **Council jobs:** one job a year per member holds, slots count correctly, and Mason's job says it opens in 1764. Henry joined and showed his jobs.
- **The chip** moved from letters to orders to end, and hid while the advisor spoke or a desk was open.
- **Flags** changed when I joined, and tapping them opened The Assembly. The year-end card gave the same count.
- **Scaffolding and hammer** show, though the Norfolk fishery's planks are half hidden under the top bar.
- **Georgia** plays without a Council. The gap where the box would be looks a little empty but nothing breaks. Its trouble showed as one red "!" on
  Augusta, and tapping it opened the Frontier desk with the answers at the top.

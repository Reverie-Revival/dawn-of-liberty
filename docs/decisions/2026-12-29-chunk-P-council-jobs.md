# Chunk P: Council jobs (2026-12-29)

Every Council member now has one or two real jobs on their card. Numbers are in `R.JOBS` (`src/rules-data.js`).

## Rules
- A job is a one-off order: **it uses an order slot**. Each member does one job a year.
- A job that runs an existing order (petition, muster, resolves, aid) counts as that order for the year.
- Only people on your Council have jobs (`play.js` checks this; the engine has no list of members). Invite first.
- Only Virginia has people, so only Virginia has jobs. Computers do not use them. Old saves need no change.

## Differences from the review's proposal
- The townspeople's "next building in my town costs 10% less" was dropped: the engine does not know which town a
  building is in. Each townsperson has a small job from their trade instead.
- Peyton Randolph's petition takes Suspicion down 6, not 8. "Advise you" stays as the advisor, with no order.

## Robot table (Virginia, 24 seeds; final points, change against the same player without the job)
"Alone" is against doing nothing; "with builder" is against the builder (188.4 points). The robot is not made to invite
anyone first, so invited members' jobs look a little better than in play. Run: `jsc tools/tests/sim.js -- "$PWD" jobs 24`.

| Member | Job | What it does | Alone | With builder |
|---|---|---|---|---|
| Randolph | draft-petition | petition; Suspicion falls 6, not 4 | +11.4 | +15.3 |
| Washington | drill | muster at half the Coin | +7.3 | +5.9 |
| Washington | scout | Frontier Peace +6 | +0.8 | +1.1 |
| Mason | mason-resolves | resolves with half the Crown Suspicion | -2.8 | -4.4 |
| Henry | speak | resolves with half as much again Patriot feeling | -2.9 | -4.4 |
| Henry | rally | boycott years you join: Patriot +2, Service +0.5 | +14.3 | +3.3 |
| Lee | raise-aid | 10 Coin to the common cause, 1.5x Service | +8.8 | +5.6 |
| Lee | write | Goodwill +1, Unity +0.5 | +4.0 | +3.8 |
| Jefferson | pamphlet | Patriot +2, Influence +0.5, Suspicion +1 | +7.9 | +8.0 |
| Captain Sprowle | cargo | Coin +3 (times colony size), Suspicion +1 | +5.2 | +7.0 |
| Jacob Ammon | haul | Coin +1.5 (times size), Contentment +1 | +4.0 | +5.3 |
| Thomas Dunlap | flour | Food +3 (times size) | +4.8 | +6.2 |
| Hannah Brooke | news | Contentment +2.5 | +3.5 | +5.9 |
| Mercy Hollins | handbill | Patriot +1.5, Influence +0.3 | +4.2 | +4.3 |
| Ezekiel Crane | chain-land | Frontier Peace +4, Coin +2 (times size) | +4.2 | +6.6 |

For comparison, plain orders with the builder: petition +15.3, muster -2.4, 10 Coin of aid +0.6, resolves -4.4, boycott -1.3.
The rally row joins the boycott too, so compare it with builder+boycott, and its "alone" figure includes the boycott.

- **Everything** player: 177.6 before; with Randolph's and Washington's jobs taking the slots first, 174.5.
  Doing it all does not get stronger. The `plans` table is identical before and after (computers and old plans use no jobs).

## Open
- **The petition is the strongest one-off order for a builder** (+15), and was before this chunk. Randolph's job is the
  same thing with a slightly bigger drop and measures the same. Worth a balance look of its own.
- Resolves (plain, Mason's or Henry's) cost a builder about 4 points. They are for the Patriot road, not for points.
- Washington's drill is better than a plain muster by design (his bonus).
- Gift jobs are each worth about 1 to 8 points if used every year; none beats the petition.

# Chunk M: the Overview (2026-12-29)

- The rank badge opens one card, the Overview, with four tabs: Score and rank, Secret mission, Objectives, How to play.
  The old names (`objectives`, `goal`, `standings`) still open it. Test link: `&opencard=overview` or `overview:mission`,
  `overview:objectives`, `overview:how`.
- No place is shown until a year has been played (badge, Overview and mat): before that the order only reflects where
  each colony starts. The first ranking has no "up/down"; later years do.
- "What the points are made of" shows each part as it counts today, so the parts add up to the total and no multiplier
  is named. None of the ways 1776 can end is named; one line in How to play says what counts most can change.
- Fog: a colony the map has not shown you is "not met yet" (with fog off, all are met). There is no separate
  "met" rule in the engine yet.
- One pop-up: opening the Overview closes the mat or a desk. The mat and the Overview link to each other; the goals are
  listed briefly on the Objectives tab, with the how-to and Go buttons staying on the mat.
- Dropped from the old card: the "Your colony" four lines, the "America's fate" section and the x1.5 notes.
- Rules: `DolPlay.scoreboard(met)`; test `tools/tests/overview.js`.

# Fun Tester: chunks N and O, the desk panel and the towns you can click (2026-12-29)

**Evidence.** Hidden Chrome at 1280x800 and 820x1180, Virginia in 1765 with the advisor off. Scripted clicks on a scratch copy: click a
town, close its card, click a pin, order, use the arrows, click a town with a desk open. Plus a count of missing lots in every town, and one
look at Pennsylvania. The copy had its animation clock replaced, because the hidden browser stalls the camera flight. **Not tested:** a
real hand or iPad, tap tooltips, pins on finished buildings, years played through, the monitor size, the robot table, `tools/check.sh`.

## Verdict: fix first

Clicking a town and seeing "+ Fishery" and "+ School" is the best thing added so far, and the desks read well. But many towns leave out
things you can build, so the map quietly misleads. Fixes 1 and 2 matter most; 3 and 4 are tidying. No rethink needed.

## Scores (1 to 5)

| | Score | Why |
|---|---|---|
| **Clear** | 4 | Town, pin, card, "Build it: 29 Coin": three clicks, no hunting. |
| **Choice** | 3 | Pins invite choosing, but some choices are missing and no pin shows a price. |
| **Feedback** | 4 | The pin gets a tick and green edge, the order lands in the tray, the Coin drops. The card then muddles it (moment 2). |
| **Tension** | 2 | Not what these chunks are about. "Pays for itself in about 5 years" helps a little. |
| **Progress** | 3 | Tier dots and "Next: Fishing fleet" show a path. |

## The 3 worst moments

1. **"Where is the plantation?"** In Virginia, the tobacco colony, five of six towns have no Plantation pin, though the desk offers it in all
   six. Norfolk also lacks Lumber. Philadelphia lacks Farms and Militia. Two causes: a cap of 7 lots, and big lots that find no free ground.
   Across the 13 colonies the ground search finds no farm spot in 34 towns and no militia spot in 39.
2. **"Did it work? It still says Build it."** After ordering the fishery, the card says both "Ordered for this year" and "An empty lot: nothing
   built yet", over a button now reading "Build it: 38 Coin", tier 1 of 3. That is a second, dearer, weaker fishery. A child will press it again.
3. **"What town is this?"** In Norfolk, the first town many will click, the Fishery pin sits on the name sign at both sizes. On
   iPad with a card open it covers the last letter of the name.

## Fix first

1. **Give every allowed building a lot.** `src/town.js`:
   - `MAX_LOTS` (line 529): 7 to 9, one for each kind.
   - `placeBuiltSlots`, the inland branch (the `ring` loop): if no spot is found, search again with the footprint at 80%, up to three more
     times. `bw` and `bd` become `let`.

   **Tried on a copy:** no town is left without a farm, plantation, lumber, school or militia spot, and Norfolk shows all nine pins at
   1280x800 without overlapping. Spots can move, so look at a few towns afterwards. Add a test: every sector in `townActions` has a lot.
2. **Say what the second press does.** `src/cards.js`, `buildBuilding` (about lines 317 to 324): when `ordered` is true, the role line should
   read "Being built in Norfolk this year" and the button "Order another level: 38 Coin". Drop one of the two green notes. (Not tried.)
3. **Keep pins off the name sign.** `src/markers.js`, `updatePins`: add the sign to the blocked list passed to `spreadPins`. It is drawn in
   `src/map.js` (about line 970): centred in the free band, 22px below its top, 56px tall, text width plus 56px and 12px points. (Not tried.)
4. **Zoom buttons under the tray.** With a desk open at 1280x800 the tray covers most of the + and - buttons. `style.css`,
   `body.desk-open .tray`: take 56px more off `max-width` and 28px off `left`. (Not tried.)

## Worth doing if someone is in there anyway

- Philadelphia's School cannot be built yet ("Needs a public printer") but its pin looks like the others. Grey it, as the town badges already do
  (`makePin` in `src/markers.js`; the action's `legal` is in `townInfo`).
- Put the price on the pin ("+ Fishery 29"), so a player can compare without opening seven cards.

## Checked and fine

- **Clicking a town** flies to the street and opens its card; no pin is hidden behind the card at either size.
- **One pop-up at a time:** clicking a town with a desk open closes the desk.
- **The lot card** shows button, gains and costs without scrolling for a fishery at both sizes. A school's last lines need a small scroll.
- **The arrows** on a lot card move the camera and the card together, and pins refresh for the new town.
- **Desks:** readable at both sizes. Build is one card per building, and Expand puts three side by side at 1280x800. The Treasury's
  tax choices leave empty space when expanded, which is harmless.

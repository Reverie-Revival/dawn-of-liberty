// The desk panel's "one card per building" grouping (chunk N): pure data, no page needed.
//   jsc tools/tests/desk.js -- "$PWD"
const ROOT = arguments[0] || ".";
var window = globalThis, document = {};
load(ROOT + "/src/panels.js");
let problems = 0;
function check(ok, msg) { if (!ok) { problems++; print("  BUG: " + msg); } }
const e = (sector, town, legal) => ({ id: "build:" + town + ":" + sector, legal: legal, order: { type: "invest", sector: sector } });
const groups = DolPanels._groupBuilds([
  { id: "a", name: "A", entries: [e("farms", "a", true), e("mills", "a", false)] },
  { id: "b", name: "B", entries: [e("farms", "b", true), e("mills", "b", true)] },
]);
check(groups.length === 2 && groups[0].sector === "farms" && groups[1].sector === "mills", "one card per building, in first-seen order");
check(groups.every((g) => g.picks.length === 2), "every town that fits is on the card");
check(DolPanels._pickTown(groups[0]).town.id === "a", "default: the first town where it can be built");
check(DolPanels._pickTown(groups[1]).town.id === "b", "default: skip a town where it cannot be built yet");
check(DolPanels._pickTown(groups[1], "a").town.id === "a", "the player's choice is kept, even to read why not");
check(DolPanels._pickTown(groups[0], "zzz").town.id === "a", "an unknown choice falls back");
print(problems ? problems + " problem(s)" : "  ok: desk panel grouping");

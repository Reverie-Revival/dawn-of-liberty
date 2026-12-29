// The Overview's score page (chunk M): no place before a year is played, parts add up, unmet colonies stay unnamed, old saves.
//   jsc tools/tests/overview.js -- "$PWD"
const ROOT = arguments[0] || ".";
["rules-data", "sim", "plans", "data", "play", "actions"].forEach((f) => load(ROOT + "/src/" + f + ".js"));
const P = DolPlay;
let problems = 0;
function check(ok, msg) { if (!ok) { problems++; print("  BUG: " + msg); } }
const sum = (b) => b.parts.reduce((t, p) => t + p.points, 0);

P.start("virginia", 7);
let b = P.scoreboard();
check(!b.ranked && b.rank === null && b.ahead === null && b.rows.length === 0, "a place was shown before the first year was played");
check(Math.abs(sum(b) - b.total) < 0.1, "parts should add up to the total at the start: " + sum(b) + " / " + b.total);
P.done();
b = P.scoreboard();
check(b.ranked && b.rank >= 1 && b.rows.length === 13 && b.change === null, "after the first year: ranked, all thirteen, nothing to compare with yet");
for (let y = 0; y < 6; y++) {
  const r = P.done(); b = P.scoreboard();
  check(b.change === r.rankBefore - r.rankAfter, "change should be the places gained last year");
  check(Math.abs(sum(b) - b.total) < 0.1, "parts should add up to the total: " + sum(b) + " / " + b.total);
  check(b.rank === 1 ? b.ahead === null : b.ahead.rank === b.rank - 1 && b.ahead.points >= 0, "the colony just ahead is wrong");
}
const fog = P.scoreboard(() => false);
check(fog.rows.every((r) => (r.you ? r.name === "Virginia" : r.name === null)), "unmet colonies must not be named in the table");
check(!fog.ahead || fog.ahead.name === null, "an unmet colony just ahead must not be named");
print(problems ? problems + " problem(s)" : "  ok: overview score page");

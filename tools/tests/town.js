// Where the player's buildings stand, for every town in all 13 colonies:
//   jsc tools/tests/town.js -- "$PWD"
const ROOT = arguments[0] || ".";
["data", "ne-geo", "geo", "town"].forEach((f) => load(ROOT + "/src/" + f + ".js"));
const T13 = globalThis.T13, Town = T13.Town;
let problems = 0;
function check(ok, msg) { if (!ok) { problems++; print("  BUG: " + msg); } }
const SOUTH = ["maryland", "virginia", "north-carolina", "south-carolina", "georgia"];
const HARBOUR = ["shipyards", "fisheries", "trading"];
let waterGap = 0, farthest = 0;
T13.TOWNS.forEach((t) => {
  const plan = Town.planFor(t, T13.colonyById[t.colony]), s = plan.builtSlots;
  const need = ["farms", "lumber", "militia", "schools"].concat(t.coastal ? HARBOUR : [], t.river ? ["mills"] : [], SOUTH.indexOf(t.colony) >= 0 ? ["plantations"] : []);
  need.forEach((k) => check(s[k] && s[k].length, t.id + ": no lot for " + k));
  const all = Object.keys(s).map((k) => s[k][0]);
  all.forEach((a, i) => {
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map((c) => [a.u + c[0] * a.w / 2, a.v + c[1] * a.d / 2]);
    check(corners.every((c) => plan.landOK(c[0], c[1], 0)), t.id + ": " + a.sector + " stands in the water");
    all.forEach((b, j) => check(j <= i || Math.abs(a.u - b.u) >= (a.w + b.w) / 2 || Math.abs(a.v - b.v) >= (a.d + b.d) / 2, t.id + ": " + a.sector + " and " + b.sector + " overlap"));
  });
  const dist = (k) => Math.hypot(s[k][0].u, s[k][0].v);
  // on the water: the front edge of the building is a few metres from the shore
  const gapToSea = (a) => Math.min(plan.shoreV(a.u - a.w / 2), plan.shoreV(a.u), plan.shoreV(a.u + a.w / 2)) - (a.v + a.d / 2);
  if (t.coastal) HARBOUR.forEach((k) => { if (!s[k]) return; const g = gapToSea(s[k][0]); waterGap = Math.max(waterGap, g);
    check(g >= 0 && g <= 12, t.id + ": " + k + " is " + Math.round(g) + " m from the water"); check(dist(k) <= 280, t.id + ": " + k + " is " + Math.round(dist(k)) + " m out, off the screen"); });
  if (s.mills && (t.coastal || t.river)) {
    const a = s.mills[0], g = t.coastal ? gapToSea(a) : Math.abs(a.v - plan.riverC(a.u)) - plan.riverHalf - a.d / 2;
    check(g >= -1 && g <= 25, t.id + ": the mill is " + Math.round(g) + " m from the water"); check(dist("mills") <= 280, t.id + ": the mill is off the screen");
  }
  const houses = Town.radiusFor(t.pop);
  ["schools", "militia"].forEach((k) => s[k] && check(dist(k) <= Math.min(310, houses + 110), t.id + ": " + k + " is " + Math.round(dist(k)) + " m out, not in town (houses " + Math.round(houses) + ")"));
  const rim = Math.max(120, Math.min(houses - 10, 180));
  ["farms", "lumber", "plantations"].forEach((k) => { if (!s[k]) return; farthest = Math.max(farthest, dist(k));
    check(dist(k) >= rim, t.id + ": " + k + " is " + Math.round(dist(k)) + " m out, among the houses (rim " + Math.round(rim) + ")"); check(dist(k) <= 330, t.id + ": " + k + " is " + Math.round(dist(k)) + " m out, off the screen"); });
});
print(problems ? problems + " problem(s)" : "  ok: " + T13.TOWNS.length + " towns, lots in sensible places (widest beach " + Math.round(waterGap) + " m, farthest field " + Math.round(farthest) + " m)");

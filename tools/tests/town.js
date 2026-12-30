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
const shoreside = [];   // lots with water within 35 m (harbour) or 12 m: only a town squeezed by water may have one
const dryBoxAt = (plan, a, m) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].every((c) => plan.landOK(a.u + c[0] * (a.w / 2 + m), a.v + c[1] * (a.d / 2 + m), 0));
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
  ["farms", "lumber", "plantations"].forEach((k) => { if (!s[k]) return; farthest = Math.max(farthest, dist(k));
    check(dist(k) >= 110, t.id + ": " + k + " is " + Math.round(dist(k)) + " m out, in the middle of town"); check(dist(k) <= 330, t.id + ": " + k + " is " + Math.round(dist(k)) + " m out, off the screen"); });
  // Farms, plantations and lumber stand past the last houses: none behind them (away from town) or beside them, at the
  // 1763 size, grown four times over, and as big as a town can ever be. Count the houses on each side of the lot.
  [t.pop, t.pop * 4, 1e6].forEach((pop) => {
    const houses = Town.slice(plan, pop).houses;
    ["farms", "lumber", "plantations"].forEach((k) => {
      if (!s[k]) return;
      const a = s[k][0], out = Math.hypot(a.u, a.v), du = a.u / out, dv = a.v / out, r = Math.max(a.w, a.d) / 2;
      const n = { behind: 0, left: 0, right: 0 };
      houses.forEach((h) => {
        const x = h.u - a.u, y = h.v - a.v, along = x * du + y * dv, across = y * du - x * dv;
        if (along > r && along < r + 250 && Math.abs(across) < r + 25) n.behind++;
        if (Math.abs(along) <= r && Math.abs(across) < r + 35) n[across < 0 ? "left" : "right"]++;
      });
      check(!n.behind && !n.left && !n.right, t.id + " (" + Math.round(pop) + " people): houses round the " + k + " lot: " + n.behind + " behind, " + n.left + " left, " + n.right + " right");
    });
  });
  ["farms", "lumber", "plantations"].forEach((k) => { if (!s[k]) return; const a = s[k][0];
    const wet = !dryBoxAt(plan, a, t.coastal ? 35 : 12); if (wet) shoreside.push(t.id + " " + k); });
  if (s.lumber) { const a = s.lumber[0], near = Town.slice(plan, t.pop).trees.filter((tr) => Math.hypot(tr.u - a.u, tr.v - a.v) < 110).length;
    check(near >= 12, t.id + ": only " + near + " trees by the lumber yard"); }
});
check(!shoreside.length, "on the water's edge: " + shoreside.join(", "));
print(problems ? problems + " problem(s)" : "  ok: " + T13.TOWNS.length + " towns, lots in sensible places (widest beach " + Math.round(waterGap) + " m, farthest field " + Math.round(farthest) + " m)");

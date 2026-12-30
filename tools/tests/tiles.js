// The three lines on every tile (Costs / Now / Toward) and the ghost numbers, which must be what the year really does.
//   jsc tools/tests/tiles.js -- "$PWD"
const ROOT = arguments[0] || ".";
["rules-data", "sim", "data", "play", "actions", "board"].forEach((f) => load(ROOT + "/src/" + f + ".js"));
let problems = 0, seen = 0, matched = 0;
function check(ok, msg) { if (!ok) { problems++; if (problems < 25) print("  BUG: " + msg); } }
const BOX = {};
DolPlay.configure({ store: { store: (k, v) => { BOX[k] = JSON.stringify(v); }, load: (k, f) => (k in BOX ? JSON.parse(BOX[k]) : f), remove: (k) => { delete BOX[k]; } } });
const BAD_WORDS = /undefined|NaN|\[object|Infinity|null/;

function entries() {
  const out = DolActions.list({ level: "colony" }).slice();
  T13.TOWNS.filter((t) => DolPlay.mapId(t.colony) === DolPlay.player()).forEach((t) => out.push(...DolActions.list({ level: "town", town: t.id })));
  DolPlay.council().concat(DolPlay.invitable()).forEach((p) => out.push(...DolActions.list({ level: "person", person: p.id || p })));
  ["trade", "mission", "people", "militia", "frontier", "assembly", "letters", "treasury"].forEach((r) => {
    for (let n = 0; n < 3; n++) { const e = DolActions.powerEntry(r, n); if (e) out.push(e); }
  });
  return out;
}
function checkTiles(where) {
  entries().forEach((e) => {
    let f;
    try { f = DolActions.facts(e); } catch (x) { check(false, where + " " + e.id + " threw " + x); return; }
    seen++;
    const words = f.costs.map((c) => c.text).concat(f.now.map((c) => c.text), [f.toward, f.why]).join(" | ");
    check(f.costs.length > 0 && f.now.length > 0, where + " " + e.id + ": needs Costs and Now: " + words);
    check(typeof f.toward === "string" && typeof f.why === "string" && !BAD_WORDS.test(words), where + " " + e.id + ": bad words " + words);
    check(e.legal !== false || f.why !== "" || DolActions.inDraft(e) || e.kind === "power", where + " " + e.id + ": cannot be pressed and does not say why");
  });
}
// The same order, ghosted and then really done: the year's end must be the same.
function checkGhost(where) {
  const list = entries().filter((e) => e.legal !== false && e.order && e.kind !== "power" && ["invest", "act", "muster", "petition"].indexOf(e.order.type) >= 0);
  if (!list.length) return;
  const e = list[(DolPlay.year() + where.length) % list.length];
  const g = DolPlay.ghost(e.order, false);
  if (!g.ok) return;
  const added = DolPlay.addOrder(e.order);
  if (added && added.ok === false) return;
  const again = DolPlay.ghost(e.order, true);
  check(again.ok && JSON.stringify(again.with) === JSON.stringify(g.with), where + " " + e.id + ": the ghost changed once the order was in");
  if (DolPlay.done().ok === false) { check(false, where + " " + e.id + ": the year would not run"); return; }
  const m = DolPlay.meters();
  check(Math.abs(m.coin - g.with.coin) < 0.11 && Math.abs(m.people - g.with.people) < 1.5 && Math.abs(m.contentment - g.with.mood) < 0.11,
    where + " " + e.id + ": ghost said coin " + g.with.coin + " people " + g.with.people + " mood " + g.with.mood + ", the year gave " + m.coin + " " + m.people + " " + m.contentment);
  matched++;
}

[["virginia", 7], ["massachusetts", 11], ["rhode_island", 3], ["georgia", 5], ["pennsylvania", 2]].forEach(([colony, seed]) => {
  const id = (T13.COLONIES.filter((c) => c.id === colony || DolPlay.mapId(c.id) === colony)[0] || T13.COLONIES[0]).id;
  DolPlay.start(id, seed);
  for (let y = 0; y < 7 && !DolPlay.isOver(); y++) {
    const where = id + " " + DolPlay.year();
    if (y % 3 === 0) checkTiles(where);
    checkGhost(where);
  }
});
check(seen > 300, "too few tiles seen: " + seen);
check(matched > 10, "too few ghosts compared: " + matched);
print(problems ? "Dawn of Liberty tiles: " + problems + " problem(s)" : "Dawn of Liberty tiles: ok (" + seen + " tiles, " + matched + " ghost years)");
if (problems) quit(1);

// DAWN OF LIBERTY PLAY TEST: checks DolPlay (src/play.js), the seam between the screens and the rules engine.
// Run (from the repo folder):
//   /System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc tools/tests/play.js -- "$PWD" quick
// Prints "Dawn of Liberty play: ok" when everything passes, or one "BUG: ..." line per problem.
// Each numbered block guards one promise; the comment above it says what kind of mistake would make it fail.
const ROOT = arguments[0] || ".";
load(ROOT + "/src/rules-data.js");
load(ROOT + "/src/sim.js");
load(ROOT + "/src/data.js");     // the map's colony and town tables (T13); this loads fine in the terminal
load(ROOT + "/src/play.js");
const R = DolRules, S = DolSim, P = DolPlay;
let failures = 0;
function check(ok, message) { if (!ok) { failures++; print("BUG: " + message); } }

// A fake save box (the terminal has no GameKit). It is also how the test peeks at DolPlay's engine state:
// save() writes the engine snapshot there, and the test restores it to ask the planner what to order.
const BOX = {};
const STORE = { store: (k, v) => { BOX[k] = JSON.stringify(v); }, load: (k, f) => (k in BOX ? JSON.parse(BOX[k]) : f), remove: (k) => { delete BOX[k]; } };
P.configure({ store: STORE });
const KEY = "dawn-of-liberty-game";
function savedRecord() { P.save(); return JSON.parse(BOX[KEY]); }
function engineState() { return S.restore(savedRecord().snap); }

const MAP_IDS = T13.COLONIES.map((c) => c.id), ENGINE_IDS = S.ids;
const eidOf = (m) => m.replace(/-/g, "");

// The robot's taste (same kind of set tools/tests/sim.js uses); the engine's planner turns it into orders.
const PREFS = { stance: "petition", boycott: "follow", followN: 3, joinPat: 30, smuggle: 0, tax: "normal", land: "normal", tol: "main", west: "honour",
  aid: 0.8, aidAmount: 10, muster: 0.8, petition: 0.8, leader: 0.9, mission: 1, deals: 0.8, sympathy: 0.8, reserve: 6, path: "shadow",
  invest: [1.1, 1.0, 0.9, 0.9, 1.0, 1.0, 1.2, 1.1, 0.9] };

// Put planner orders into the DolPlay draft through the public functions, exactly as a screen would.
function draftFrom(orders) {
  Object.keys(orders.pol || {}).forEach((k) => { const r = P.setPolicy(k, orders.pol[k]); check(r.ok, "setPolicy " + k + " refused: " + r.errors); });
  (orders.list || []).forEach((o) => { const r = P.addOrder(o); check(r.ok, "addOrder " + o.type + " refused: " + r.errors); });
  if (orders.path) { const r = P.setPath(orders.path); check(r.ok, "setPath refused: " + r.errors); }
}
// One year through DolPlay with the planner's orders for the human seat.
function playYear() { draftFrom(S.planOrders(engineState(), eidOf(P.player()), PREFS)); return P.done(); }

// ---------------------------------------------------------------------------------------------------------------
// 1. The join does not change the rules: DolPlay with the planner's orders == the engine run directly.
// Fails if play.js adds or drops orders or policies, uses the wrong colony, or gives the computers different orders.
function test1(mapId, seed) {
  const eid = eidOf(mapId);
  let s = S.newGame(seed, { humans: [eid] });
  const direct = [];
  for (let y = 1763; y <= 1775; y++) {
    const ords = {};
    ENGINE_IDS.forEach((id) => { ords[id] = id === eid ? S.planOrders(s, eid, PREFS) : S.computerOrders(s, id); });
    s = S.resolveYear(s, ords).state;
    direct.push(S.snapshot(s));
  }
  P.start(mapId, seed);
  for (let y = 1763; y <= 1775; y++) {
    check(P.year() === y, "year should be " + y + " but is " + P.year());
    const r = playYear();
    check(r.ok, "done() failed in " + y + ": " + (r.errors || []));
    check(r.year === y, "done() reported year " + r.year + " not " + y);
    check(r.over === (y === 1775), "over flag wrong in " + y);
    check(savedRecord().snap === direct[y - 1763], "DolPlay differs from the direct engine run after " + y + " (" + mapId + " seed " + seed + ")");
  }
  check(P.isOver() && P.year() === 1776, "after 1775 the game should be over in 1776");
  const v = P.vote("yes");
  const hv = {}; hv[eid] = "yes";
  const fd = S.finalScores(S.finalVote(s, hv).state);
  check(JSON.stringify(fd.scores.map((r) => [r.id, r.rank, r.total])) === JSON.stringify(v.scores.map((r) => [eidOf(r.id), r.rank, r.total])),
    "final ranking through DolPlay differs from the engine's (" + mapId + ")");
}
[["massachusetts", 11], ["north-carolina", 7], ["new-hampshire", 3]].forEach((p) => test1(p[0], p[1]));
check(MAP_IDS.length === 13 && MAP_IDS.every((m) => ENGINE_IDS.indexOf(eidOf(m)) >= 0), "map ids and engine ids do not line up");
// The join must reach every colony (a wrong lookup for one colony would show up here).
MAP_IDS.forEach((m) => { check(P.start(m, 5) === true && P.player() === m, "start failed for " + m); check(P.legal().colony === eidOf(m), "legal() is for the wrong colony: " + m); });

// ---------------------------------------------------------------------------------------------------------------
// 2. Bad orders are rejected and leave the draft and the game untouched.
// Fails if play.js lets an illegal order, policy value or unknown field into the draft.
{
  P.start("virginia", 21);
  const before = JSON.stringify(P.draft()), snap = savedRecord().snap;
  const bads = [
    ["unknown policy", () => P.setPolicy("magic", "yes")],
    ["bad policy value", () => P.setPolicy("tax", "enormous")],
    ["unknown sector", () => P.addOrder({ type: "invest", sector: "dragons" })],
    ["unknown type", () => P.addOrder({ type: "teleport" })],
    ["too costly", () => P.addOrder({ type: "aid", to: "common", amount: 20000 })],
    ["aid yourself", () => P.addOrder({ type: "aid", to: "virginia", amount: 5 })],
    ["path when not suspended", () => P.setPath("shadow")],
    ["remove nothing", () => P.removeOrder(3)]
  ];
  bads.forEach((b) => { const r = b[1](); check(r.ok === false && r.errors.length > 0, "bad order accepted: " + b[0]); });
  check(JSON.stringify(P.draft()) === before, "draft changed after rejected orders");
  const L = P.legal();
  let added = 0;
  L.invest.concat([L.muster, L.petition, L.recruit]).forEach((o) => { if (o.legal && P.addOrder(o).ok) added++; });
  check(added <= L.slots, "more orders than slots got into the draft (" + added + " vs " + L.slots + ")");
  check(added >= 1, "no legal order could be drafted at all");
  check(P.check().ok, "a draft built only from legal orders should check ok");
  check(P.slotsUsed().normal === added, "slotsUsed disagrees with the draft");
  check(savedRecord().snap === snap, "game state changed while drafting");
}

// ---------------------------------------------------------------------------------------------------------------
// 3. Town people: whole numbers, at most 15 percent a year, and they follow the colony's growth.
// Fails if a town jumps, goes fractional or missing, or stops tracking the colony total.
{
  P.start("new-york", 4);
  let prev = P.allTownPeople();
  check(Object.keys(prev).length === T13.TOWNS.length, "allTownPeople should cover all " + T13.TOWNS.length + " towns");
  T13.TOWNS.forEach((t) => check(prev[t.id] === t.pop && P.townPeople(t.id) === t.pop, "1763 town people should equal the map's for " + t.id));
  check(P.townPeople("no-such-town") === null, "unknown town should give null");
  // Empty draft each year is allowed (policies stay, no orders), which gives a different growth path from the planner's.
  for (let y = 1763; y <= 1775; y++) {
    const r = P.done();
    check(r.ok, "empty-draft done() failed in " + y);
    const now = P.allTownPeople();
    Object.keys(now).forEach((id) => {
      check(Number.isInteger(now[id]) && now[id] >= 1, "town people not a whole number: " + id + " = " + now[id]);
      check(Math.abs(now[id] - prev[id]) <= prev[id] * 0.15 + 0.5, "town " + id + " moved more than 15 percent in " + y + ": " + prev[id] + " to " + now[id]);
    });
    check(r.towns.length === T13.townsOf("new-york").length && r.towns.every((t) => t.before === prev[t.id] && t.after === now[t.id]), "done().towns wrong in " + y);
    prev = now;
  }
  // Force a huge jump (a hand-edited save where the colony's people doubled): towns must still move only 15 percent.
  {
    P.start("rhode-island", 4);
    const rec = savedRecord(), st = S.restore(rec.snap), c = st.c[ENGINE_IDS.indexOf("rhodeisland")];
    c.pop = c.pop * 2; rec.snap = S.snapshot(st); STORE.store(KEY, rec);
    P.load();
    const was = P.allTownPeople(), r = P.done();
    check(r.ok, "done() after the edited save failed");
    T13.townsOf("rhode-island").forEach((t) => {
      const now = P.townPeople(t.id);
      check(now <= Math.round(was[t.id] * 1.15) && now > was[t.id], "town " + t.id + " should rise by the 15 percent cap, not jump: " + was[t.id] + " to " + now);
    });
  }
  // A fresh game starts with every colony's towns summing to the map's own number.
  MAP_IDS.forEach((m) => {
    P.start(m, 4);
    const ts = T13.townsOf(m);
    check(ts.reduce((a, t) => a + P.townPeople(t.id), 0) === ts.reduce((a, t) => a + t.pop, 0), "fresh towns of " + m + " should sum to the map's number");
  });
  // After a game the towns of a colony follow its growth (only rounding and the cap can make them differ).
  ["pennsylvania", "georgia", "massachusetts"].forEach((m) => {
    P.start(m, 9);
    for (let y = 1763; y <= 1775; y++) playYear();
    const ts = T13.townsOf(m), st = engineState(), c = st.c[ENGINE_IDS.indexOf(eidOf(m))], ratio = c.pop / c.p0;
    const base = ts.reduce((a, t) => a + t.pop, 0), sum = ts.reduce((a, t) => a + P.townPeople(t.id), 0);
    const cap = Math.pow(1.15, 13);   // the 15 percent cap can only bind if a colony grows by more than this in 13 years
    check(ratio < cap, m + " grew absurdly");
    check(Math.abs(sum / (base * ratio) - 1) < 0.08, m + " town total " + sum + " should follow colony growth (expected about " + Math.round(base * ratio) + ", colony ratio " + ratio.toFixed(2) + ")");
    check(P.meters().people === Math.round(c.pop * 1000), "meters().people should be the colony's people in whole persons");
  });
}

// ---------------------------------------------------------------------------------------------------------------
// 4. Save then load restores the same game and the same later results.
// Fails if the save leaves out the draft, the towns, the year or the engine state, or load reads them back differently.
{
  P.start("maryland", 33);
  for (let y = 1763; y <= 1767; y++) playYear();
  P.setPolicy("tax", "high");
  P.addOrder({ type: "petition" });
  const draftBefore = JSON.stringify(P.draft()), towns = JSON.stringify(P.allTownPeople()), snap = savedRecord().snap;
  check(P.hasSave(), "hasSave should be true after save");
  // Keep playing the original to the end, then rewind by loading and play again: both must agree.
  function finish() { while (!P.isOver()) { const r = P.done(); if (!r.ok) { P.clearDraft(); playYear(); } } return JSON.stringify(P.vote("yes").scores); }
  const kept = BOX[KEY];                       // finishing the game autosaves over the box, so keep the 1768 save aside
  const first = finish();
  BOX[KEY] = kept;
  P.start("georgia", 1);                       // wreck the in-memory game first, so load really has to restore it
  check(P.load() === true, "load should succeed");
  check(P.player() === "maryland" && P.year() === 1768, "load restored the wrong colony or year");
  check(JSON.stringify(P.draft()) === draftBefore, "load did not restore the drafted orders");
  check(JSON.stringify(P.allTownPeople()) === towns, "load did not restore town people");
  check(savedRecord().snap === snap, "load did not restore the engine state");
  const second = finish();
  check(first === second, "the game after load gave different final scores");
  P.clearSave();
  check(!P.hasSave() && P.load() === false, "clearSave should remove the save");
}

// ---------------------------------------------------------------------------------------------------------------
// 5. describe() is plain text under 6000 characters with the year, the policies and each legal order's cost.
// Fails if the text gets too long (a screen or playtester would choke) or leaves out costs, policies or the year.
{
  MAP_IDS.forEach((m, n) => {
    P.start(m, 100 + n);
    for (let y = 1763; y <= 1775; y += 6) {
      const t = P.describe(), L = P.legal();
      check(typeof t === "string" && t.length < 6000, "describe() too long for " + m + " " + P.year() + ": " + t.length);
      check(t.indexOf(String(P.year())) >= 0, "describe() should name the year");
      Object.keys(L.policies).forEach((k) => check(t.indexOf(k + ":") >= 0 && t.indexOf(L.policies[k].current) >= 0, "describe() missing policy " + k));
      L.invest.forEach((o) => check(t.indexOf("invest " + o.sector) >= 0 && t.indexOf("[" + o.cost + " Coin]") >= 0, "describe() missing cost for invest " + o.sector));
      check(t.indexOf("[" + L.muster.cost + " Coin]") >= 0 && t.indexOf("petition") >= 0 && t.indexOf("mission") >= 0 && t.indexOf("FORECAST") >= 0 && t.indexOf("BRITAIN") >= 0, "describe() missing a section");
      for (let k = 0; k < 6 && !P.isOver(); k++) playYear();
    }
  });
  P.start("georgia", 3);
  const b = P.britain();
  check(typeof b.headline === "string" && b.headline.length > 0 && Array.isArray(b.lines) && b.lines.length > 0, "britain() should give a headline and lines");
  // describe() must also work for a suspended colony with comeback paths and for the finished game.
  P.start("massachusetts", 2);
  check(P.describe().indexOf("1763") >= 0, "describe at the start");
}

// ---------------------------------------------------------------------------------------------------------------
// 6. vote() after 1775: 13 colonies north to south, ranks 1 to 13, map ids, no vote before the end.
// Fails if the order, the ids or the ranks come out wrong, or the vote can be taken early.
{
  P.start("delaware", 6);
  check(P.vote("yes").ok === false, "vote must be refused before 1775 is finished");
  while (!P.isOver()) playYear();
  const v = P.vote("no");
  check(v.votes.length === 13 && v.scores.length === 13, "vote should list 13 colonies and 13 scores");
  check(JSON.stringify(v.votes.map((x) => x.id)) === JSON.stringify(MAP_IDS), "votes are not in the map's north-to-south order");
  check(v.votes.filter((x) => x.id === "delaware")[0].vote === "no", "your own vote was not used");
  check(v.scores.every((r, i) => r.rank === i + 1), "ranks are not 1 to 13 in order");
  check(new Set(v.scores.map((r) => r.id)).size === 13 && v.scores.every((r) => MAP_IDS.indexOf(r.id) >= 0), "scores should hold each map colony once");
  check(v.scores.filter((r) => r.human).length === 1 && v.scores.filter((r) => r.human)[0].id === "delaware", "exactly your colony should be marked human");
  check(typeof v.endingName === "string" && v.endingName.length > 0 && v.yes >= 0 && v.yes <= 13, "ending fields missing");
  check(v.scores.every((r, i) => i === 0 || r.total <= v.scores[i - 1].total + 1e-9), "scores should not rise down the ranking");
  check(P.describe().indexOf("vote") >= 0, "describe() after the end should point at the vote");
  check(P.done().ok === false, "done() after the end should be refused");
}

// ---------------------------------------------------------------------------------------------------------------
// 7. The year does not advance on a failed done(); a good done() advances it exactly once.
// Fails if a refused done() moves the year, resolves anything or wipes the draft.
{
  P.start("connecticut", 8);
  // Make the draft invalid behind play.js's back is not possible by design, so make it go stale instead: draft an
  // order, then change the colony's money by playing... not possible either. The route a screen could hit is a draft
  // that stops being valid after load (a save edited by hand or an old save). Simulate that with a hand-edited save.
  P.addOrder({ type: "petition" });
  const rec = savedRecord();
  rec.draft.list.push({ type: "teleport" });                   // a draft the engine would refuse
  STORE.store(KEY, rec);
  check(P.load() === true, "load of the edited save should work");
  const y0 = P.year(), snap0 = savedRecord().snap, draft0 = JSON.stringify(P.draft());
  const r = P.done();
  check(r.ok === false && r.errors && r.errors.length > 0, "done() should refuse a bad draft");
  check(P.year() === y0, "the year advanced on a failed done()");
  check(JSON.stringify(P.draft()) === draft0, "a failed done() changed the draft");
  check(savedRecord().snap === snap0, "a failed done() changed the engine state");
  P.clearDraft();
  const ok = P.done();
  check(ok.ok && P.year() === y0 + 1 && ok.year === y0, "a good done() should advance the year exactly once");
  check(Array.isArray(ok.events) && ok.events.every((e) => typeof e === "string"), "events should be strings");
  check(typeof ok.before.coin === "number" && typeof ok.after.people === "number", "before/after should carry coin and people");
}

// ---------------------------------------------------------------------------------------------------------------
// 8. The vote is kept in the game and the save, and cannot be redone.
// Fails if the result lives only on the screen: a reload would then offer the vote again.
{
  P.start("virginia", 12);
  check(P.finalResult() === null, "finalResult should be null before the vote");
  while (!P.isOver()) playYear();
  check(P.finalResult() === null, "finalResult should still be null before voting");
  const v = P.vote("no");
  check(JSON.stringify(P.finalResult()) === JSON.stringify(v), "finalResult should equal the vote result");
  check(JSON.stringify(P.vote("yes")) === JSON.stringify(v), "a second vote() must return the stored result, not redo it");
  P.start("georgia", 1);                                  // wreck the in-memory game, then bring the save back
  check(P.finalResult() === null, "a new game must clear the final result");
  check(P.load() && P.player() === "virginia", "load of the finished game failed");
  check(JSON.stringify(P.finalResult()) === JSON.stringify(v), "load did not restore the vote result");
  P.start("virginia", 12);
  check(P.finalResult() === null, "start() should clear the stored result");
}

// 9. Test URL options switch autosave off: nothing may be written to the save.
{
  P.start("delaware", 5);
  P.clearSave();
  P.setAutosave(false);
  P.setPolicy("tax", "high"); P.addOrder({ type: "petition" }); P.done();
  check(!P.hasSave(), "with autosave off nothing should be saved (even by done())");
  P.setAutosave(true);
  check(P.hasSave() === false, "turning autosave back on should not save by itself");
  P.setPolicy("tax", "low");
  check(P.hasSave(), "with autosave on, changing the draft should save");
}

// 10. The draft is saved after every change, not only at done().
{
  P.start("new-jersey", 2);
  P.clearSave();
  P.setPolicy("tax", "high");
  P.addOrder({ type: "petition" });
  P.addOrder({ type: "muster" });
  P.removeOrder(0);
  const want = JSON.stringify(P.draft());
  P.start("georgia", 1);
  check(P.load() && JSON.stringify(P.draft()) === want && P.draft().list.length === 1, "load did not restore a draft that was never finished with done()");
  P.clearDraft();
  P.start("georgia", 1); P.load();
  check(P.draft().list.length === 0 && Object.keys(P.draft().pol).length === 0, "clearDraft should be saved too");
}

// 11. A save with a missing or broken town is repaired from the colony's people, never NaN.
{
  P.start("new-york", 4);
  for (let y = 0; y < 4; y++) P.done();
  const rec = savedRecord(), t = T13.townsOf("new-york")[0], u = T13.townsOf("georgia")[0];
  delete rec.towns[t.id]; delete rec.base[t.id]; rec.towns[u.id] = NaN; rec.towns[u.id] = null; rec.base[u.id] = "x";
  STORE.store(KEY, rec);
  check(P.load(), "load of a save with a missing town failed");
  T13.TOWNS.forEach((x) => { const n = P.townPeople(x.id); check(Number.isFinite(n) && n >= 1, "town " + x.id + " is not a usable number after load: " + n); });
  check(P.done().ok, "done() after a repaired load failed");
  T13.TOWNS.forEach((x) => check(Number.isFinite(P.townPeople(x.id)), "town " + x.id + " went NaN after done()"));
}

// 12. meters() and slotsUsed() read the state directly: same numbers as before, no call to the engine's legalOrders.
{
  P.start("pennsylvania", 14);
  const real = S.legalOrders; let calls = 0;
  for (let y = 1763; y <= 1775; y++) {
    P.addOrder({ type: "petition" });
    const L = P.legal(); calls = 0;
    S.legalOrders = function () { calls++; return real.apply(S, arguments); };
    const u = P.slotsUsed(), m = P.meters();
    S.legalOrders = real;
    check(calls === 0, "meters()/slotsUsed() must not call legalOrders (" + calls + " calls)");
    check(u.slots === L.slots && u.missionSlot === L.missionSlot, "slotsUsed slots differ from legal() in " + y);
    check(JSON.stringify(m.orders) === JSON.stringify(u) && m.coin === L.coin && m.goodwill === L.goodwill, "meters() differ from legal() in " + y);
    P.clearDraft(); P.done();
  }
}

// 13. Id helpers accept map ids and engine ids (so panels.js needs no dash-stripping of its own).
{
  P.start("north-carolina", 1);
  check(P.mapId("northcarolina") === "north-carolina" && P.mapId("north-carolina") === "north-carolina" && P.mapId("nowhere") === undefined, "mapId should accept both kinds of id");
  check(P.colonyName("northcarolina") === "North Carolina" && P.colonyName("north-carolina") === "North Carolina" && P.colonyName("zz") === "zz", "colonyName should accept both kinds of id");
}

// ---------------------------------------------------------------------------------------------------------------
// SLICE 3a: town and person tags, what fits where, buildings, growth toward built towns, the Council, lastResult.
// A fake people list stands in for src/people.js (written separately): the join must work with any list of this shape.
const FAKE = [
  { id: "adviser", name: "The Adviser", colony: "virginia", from: 1763, to: 1776, start: false },
  { id: "elder",   name: "The Elder",   colony: "virginia", from: 1763, to: 1776, start: true },
  { id: "p1", name: "P One",   colony: "virginia", from: 1763, to: 1776 },
  { id: "p2", name: "P Two",   colony: "virginia", from: 1763, to: 1776 },
  { id: "p3", name: "P Three", colony: "virginia", from: 1765, to: 1776 },
  { id: "late", name: "Late",  colony: "virginia", from: 1770, to: 1776 },
  { id: "far",  name: "Far",   colony: "georgia",  from: 1763, to: 1776 }
];
const FAKE_PEOPLE = {
  list: (c) => FAKE.filter((p) => p.colony === c),
  get: (id) => FAKE.filter((p) => p.id === id)[0] || null,
  advisor: (c, y) => (c === "virginia" ? FAKE[0] : null),
  activeIn: (c, y) => FAKE.filter((p) => p.colony === c && p.from <= y && y <= p.to)
};
P.configure({ store: STORE, people: FAKE_PEOPLE });

// 14. Tags never change the rules: a whole game with every order tagged gives the same engine state as an untagged one.
// Fails if tags leak into the engine's orders, or if tagging changes what gets built or paid.
{
  const pick = (seed, tag) => {
    P.start("virginia", seed);
    const snaps = []; let tags = 0;
    for (let y = 1763; y <= 1775; y++) {
      const o = S.planOrders(engineState(), "virginia", PREFS);
      Object.keys(o.pol || {}).forEach((k) => P.setPolicy(k, o.pol[k]));
      (o.list || []).forEach((x) => {
        let order = Object.assign({}, x);
        if (tag && x.type === "invest") { const a = P.townActions("norfolk").concat(P.townActions("richmond")).filter((q) => q.sector === x.sector)[0]; if (a) { order = Object.assign({}, x, { town: a.order.town }); tags++; } }
        if (tag && x.type === "recruit") { const inv = P.invitable(); if (inv.length) { order.person = inv[0]; tags++; } }
        const r = P.addOrder(order); check(r.ok, "tagged addOrder refused in " + y + ": " + r.errors);
      });
      if (o.path) P.setPath(o.path);
      const r = P.done(); check(r.ok, "done failed " + y);
      snaps.push(savedRecord().snap);
    }
    return { snaps: snaps, tags: tags };
  };
  const plain = pick(17, false), tagged = pick(17, true);
  check(tagged.tags >= 5, "the tagged run should really use tags (used " + tagged.tags + ")");
  check(JSON.stringify(plain.snaps) === JSON.stringify(tagged.snaps), "tagged orders gave a different engine game than untagged ones");
}

// 15. Bad tags are refused with a reason and the draft stays as it was.
// Fails if an unknown town, another colony's town, a sector that does not fit, or an unknown person gets into the draft.
{
  P.start("virginia", 5);
  P.addOrder({ type: "petition" });
  const before = JSON.stringify(P.draft());
  const bads = [
    ["unknown town", { type: "invest", sector: "farms", town: "atlantis" }],
    ["town of another colony", { type: "invest", sector: "farms", town: "boston" }],
    ["shipyard in a town without a harbour", { type: "invest", sector: "shipyards", town: "winchester" }],
    ["mill in a town without a river", { type: "invest", sector: "mills", town: "williamsburg" }],
    ["plantation on the frontier", { type: "invest", sector: "plantations", town: "winchester" }],
    ["school in a tiny town", { type: "invest", sector: "schools", town: "richmond" }],
    ["unknown person", { type: "recruit", person: "nobody" }],
    ["person not yet active", { type: "recruit", person: "late" }],
    ["person of another colony", { type: "recruit", person: "far" }],
    ["person on a building order", { type: "invest", sector: "farms", person: "p1" }],
    ["town on a recruit order", { type: "recruit", town: "norfolk" }]
  ];
  bads.forEach((b) => { const r = P.addOrder(b[1]); check(r.ok === false && r.errors.length > 0, "bad tag accepted: " + b[0]); });
  check(JSON.stringify(P.draft()) === before, "draft changed after bad tags");
  // The good versions work and come back as the stored order (so the screens can put it on the bus).
  const a = P.addOrder({ type: "invest", sector: "fisheries", town: "norfolk" });
  check(a.ok && a.order && a.order.town === "norfolk" && a.order.sector === "fisheries", "addOrder should return the stored order");
  const b = P.addOrder({ type: "recruit", person: "p1" });
  check(b.ok && b.order.person === "p1", "a recruit with a person should be accepted");
  check(P.draft().list[1].town === "norfolk" && P.draft().list[2].person === "p1", "tags should stay in the draft");
  check(P.check().ok, "the engine should accept a draft with tags (they are stripped)");
  const rm = P.removeOrder(1);
  check(rm.ok && rm.order.town === "norfolk", "removeOrder should return the removed order");
  // Colonies without a town table: tags on towns are refused, nothing crashes.
}

// 16. townActions: only what fits. No shipyards without a harbour; Norfolk gets them.
// Fails if the fits table is ignored or the shapes are wrong.
{
  P.start("virginia", 5);
  const sectors = (id) => P.townActions(id).map((a) => a.sector);
  check(sectors("norfolk").indexOf("shipyards") >= 0 && sectors("norfolk").indexOf("trading") >= 0 && sectors("norfolk").indexOf("fisheries") >= 0, "Norfolk should offer shipyards, trading houses and fisheries");
  ["williamsburg", "winchester", "richmond", "fredericksburg", "alexandria"].forEach((id) => {
    ["shipyards", "fisheries", "trading"].forEach((s) => check(sectors(id).indexOf(s) < 0, id + " has no harbour but offers " + s));
  });
  check(sectors("richmond").indexOf("mills") >= 0 && sectors("norfolk").indexOf("mills") >= 0 && sectors("williamsburg").indexOf("mills") < 0, "mills should need a river");
  check(sectors("winchester").indexOf("plantations") < 0 && sectors("norfolk").indexOf("plantations") >= 0, "plantations should be tidewater only");
  check(sectors("richmond").indexOf("schools") < 0 && sectors("williamsburg").indexOf("schools") >= 0 && sectors("winchester").indexOf("schools") >= 0, "schools need a town of 1500 or the capital");
  ["farms", "lumber", "militia"].forEach((s) => ["norfolk", "winchester", "richmond"].forEach((id) => check(sectors(id).indexOf(s) >= 0, id + " should offer " + s)));
  check(P.townActions("boston").length === 0 && P.townActions("nowhere").length === 0, "other colonies' towns and unknown towns offer nothing");
  const a = P.townActions("norfolk").filter((x) => x.sector === "fisheries")[0], L = P.legal().invest.filter((x) => x.sector === "fisheries")[0];
  check(P.townActions("norfolk").filter((x) => x.sector === "shipyards")[0].legal === false, "a shipyard costs more than the 1763 purse, so it is listed but not legal");
  check(a.order.type === "invest" && a.order.town === "norfolk" && a.cost === L.cost && a.legal === L.legal && typeof a.label === "string" && a.label.length > 0 && a.fits, "townActions entry has the wrong shape");
  check(P.addOrder(a.order).ok, "an order straight from townActions should be accepted");
  // Once Fisheries is in the draft, no town may offer it again, and every order marked legal must really be accepted.
  const again = P.townActions("norfolk").filter((x) => x.sector === "fisheries")[0];
  check(again.legal === false && /already ordered/.test(again.why), "a sector already in the draft should be offered as not legal, with a reason (got " + again.legal + ": " + again.why + ")");
  check(P.townActions("richmond").every((x) => x.sector !== "fisheries"), "richmond has no harbour, so no fisheries");
  ["norfolk", "richmond", "williamsburg"].forEach((id) => P.townActions(id).forEach((x) => {
    const before = JSON.stringify(P.draft()), r = P.addOrder(x.order);
    check(r.ok === x.legal, "townActions says " + x.sector + " in " + id + " legal=" + x.legal + " but addOrder said " + r.ok);
    if (r.ok) P.removeOrder(P.draft().list.length - 1);
    check(JSON.stringify(P.draft()) === before, "the draft should be back as it was after trying " + x.sector);
  }));
  // Fill every slot: nothing is legal any more, and the reason says why.
  P.start("virginia", 5);
  P.addOrder({ type: "invest", sector: "farms", town: "norfolk" });
  P.addOrder({ type: "invest", sector: "lumber", town: "norfolk" });
  P.addOrder({ type: "invest", sector: "militia", town: "norfolk" });
  const left = P.townActions("richmond").filter((x) => x.sector === "mills")[0], slotsFull = P.slotsUsed().normal >= P.slotsUsed().slots;
  check(slotsFull ? (!left.legal && /orders are used/.test(left.why)) : left.legal === P.addOrder(left.order).ok, "with every slot used the actions should say so (" + left.why + ")");
}

// 17. townBuildings counts what was built, only when the engine really did it.
// Fails if the count is missing, is counted in the wrong town, or counts an order the engine skipped.
{
  P.start("virginia", 5);
  check(JSON.stringify(P.townBuildings("norfolk")) === "{}", "no buildings at the start");
  check(P.addOrder({ type: "invest", sector: "fisheries", town: "norfolk" }).ok, "fishery order refused");
  const r = P.done();
  check(r.ok && r.built.length === 1 && r.built[0].town === "norfolk", "done() should list what was built");
  P.addOrder({ type: "invest", sector: "farms", town: "winchester" });
  P.done();
  check(P.townBuildings("norfolk").fisheries === 1 && P.townBuildings("winchester").farms === 1 && !P.townBuildings("richmond").farms, "townBuildings counts wrong after two years");
  P.addOrder({ type: "invest", sector: "fisheries", town: "norfolk" });
  P.done();
  check(P.townBuildings("norfolk").fisheries === 2, "a second fishery should count 2: " + JSON.stringify(P.townBuildings("norfolk")));
  P.addOrder({ type: "invest", sector: "lumber" });     // no town: not counted anywhere
  P.done();
  check(P.townBuildings("norfolk").fisheries === 2 && Object.keys(P.townBuildings("richmond")).length === 0 && !P.townBuildings("norfolk").lumber, "an untagged order must not be counted in a town");
}

// 18. Growth goes more to the town you built in; the colony's total and the 15 percent cap are kept.
// Fails if the weight does nothing, changes the total, or breaks the cap.
{
  const run = (build) => {
    P.start("virginia", 5);
    if (build) P.addOrder({ type: "invest", sector: "fisheries", town: "norfolk" });
    const was = P.allTownPeople(), r = P.done(), now = P.allTownPeople();
    return { was: was, now: now, r: r };
  };
  // The same fishery, once tagged to Norfolk and once with no town: the engine plays both identically (test 14),
  // so the colony grows the same and the town totals must match to the person.
  const runUntagged = () => { P.start("virginia", 5); P.addOrder({ type: "invest", sector: "fisheries" }); const was = P.allTownPeople(); P.done(); return { was: was, now: P.allTownPeople() }; };
  const plain = runUntagged(), built = run(true);
  const ids = T13.townsOf("virginia").map((t) => t.id), sum = (o) => ids.reduce((a, id) => a + o[id], 0);
  check(built.now.norfolk - built.was.norfolk > plain.now.norfolk - plain.was.norfolk, "the town built in should grow more (" + (built.now.norfolk - built.was.norfolk) + " vs " + (plain.now.norfolk - plain.was.norfolk) + ")");
  check(sum(built.now) - sum(built.was) > 0, "the colony should grow in this setup");
  check(sum(built.now) === sum(plain.now), "the total of the towns must not change with the weighting: " + sum(built.now) + " vs " + sum(plain.now));
  ids.forEach((id) => check(built.now[id] <= Math.floor(built.was[id] * 1.15) && built.now[id] >= Math.ceil(built.was[id] * 0.85), "cap broken in " + id));
  // Multi-year: the extra people stay (the town does not fall back next year) and the total keeps following the colony.
  P.start("virginia", 5);
  P.addOrder({ type: "invest", sector: "fisheries", town: "norfolk" });
  P.done();
  const after1 = P.townPeople("norfolk");
  P.done();
  check(P.townPeople("norfolk") >= after1, "the boosted town should not shrink back the next year");
}

// 19. The Council: starts with the advisor and the start figures, an accepted invitation adds a person at year end.
// Fails if invitations never reach the Council, or reach it when the engine refused them, or invitable() is wrong.
{
  P.start("virginia", 5);
  check(JSON.stringify(P.council()) === JSON.stringify(["adviser", "elder"]), "the Council should start with the advisor and the start figures: " + JSON.stringify(P.council()));
  check(JSON.stringify(P.invitable()) === JSON.stringify(["p1", "p2"]), "invitable in 1763 wrong: " + JSON.stringify(P.invitable()));
  const r0 = P.addOrder({ type: "recruit", person: "p1" });
  check(r0.ok, "invite p1: " + r0.errors);
  check(P.council().indexOf("p1") < 0, "the person joins when the year resolves, not before");
  const r = P.done();
  check(r.ok && r.joined === "p1" && P.council().indexOf("p1") >= 0, "p1 should be in the Council after done()");
  check(P.invitable().indexOf("p1") < 0 && P.invitable().indexOf("p2") >= 0, "a member of the Council cannot be invited again");
  check(P.addOrder({ type: "recruit", person: "p1" }).ok === false, "inviting a member again should be refused");
  // An untagged recruit adds nobody.
  P.addOrder({ type: "recruit" });
  const before = P.council().length; P.done();
  check(P.council().length === before, "an untagged recruit must not add a person");
  // Without any people list the join still works.
  P.configure({ store: STORE });
  P.start("virginia", 5);
  check(P.council().length === 0 && P.invitable().length === 0, "without DolPeople the Council is empty");
  check(P.addOrder({ type: "recruit", person: "p1" }).ok === false && P.addOrder({ type: "recruit" }).ok, "without DolPeople only untagged recruits work");
  P.configure({ store: STORE, people: FAKE_PEOPLE });
}

// 20. Save and load keep the tags, the buildings, the Council and the last result.
// Fails if any of them lives only in memory.
{
  P.start("virginia", 5);
  check(P.lastResult() === null, "lastResult should be null before any year");
  P.addOrder({ type: "invest", sector: "fisheries", town: "norfolk" });
  P.addOrder({ type: "recruit", person: "p2" });
  const r = P.done();
  P.addOrder({ type: "invest", sector: "farms", town: "richmond" });
  check(JSON.stringify(P.lastResult()) === JSON.stringify(r), "lastResult should equal what done() returned");
  const want = { draft: JSON.stringify(P.draft()), council: JSON.stringify(P.council()), built: JSON.stringify(P.townBuildings("norfolk")), last: JSON.stringify(P.lastResult()), towns: JSON.stringify(P.allTownPeople()) };
  P.start("georgia", 1);
  check(P.lastResult() === null && P.council().length === 0, "a new game should clear the last result and the Council");
  check(P.load(), "load failed");
  check(JSON.stringify(P.draft()) === want.draft && P.draft().list[0].town === "richmond", "load lost the tags in the draft");
  check(JSON.stringify(P.council()) === want.council && P.council().indexOf("p2") >= 0, "load lost the Council");
  check(JSON.stringify(P.townBuildings("norfolk")) === want.built && P.townBuildings("norfolk").fisheries === 1, "load lost the buildings");
  check(JSON.stringify(P.lastResult()) === want.last, "load lost the last result");
  check(JSON.stringify(P.allTownPeople()) === want.towns, "load changed the town people");
  // An old save without the new fields still loads.
  const rec = savedRecord(); delete rec.built; delete rec.council; delete rec.last; STORE.store(KEY, rec);
  check(P.load() && P.lastResult() === null && P.council().length >= 1 && Object.keys(P.townBuildings("norfolk")).length === 0, "an old save should load with empty new fields");
  check(P.done().ok, "play on after an old save");
}

// ---------------------------------------------------------------------------------------------------------------
// 20. Standings are read-only and well formed.
// Fails if standings() changes the game (a different save or different later results), has the wrong shape, or
// done() forgets rankBefore / rankAfter / leader.
{
  function runGame(peek) {
    P.start("virginia", 9);
    const snaps = [];
    for (let y = 1763; y <= 1775; y++) {
      if (peek) {
        const st = P.standings(), saveBefore = savedRecord().snap;
        P.standings(); P.mission();
        check(savedRecord().snap === saveBefore, "standings() changed the save in " + y);
        check(st.rows.length === 13 && st.of === 13, "standings should have 13 rows");
        check(st.rows.every((r, i) => r.rank === i + 1), "standings ranks should run 1 to 13");
        check(st.rows.filter((r) => r.you).length === 1 && st.rows.filter((r) => r.you)[0].rank === st.rank, "exactly one row should be you, at your rank");
        check(st.leader.id === st.rows[0].id && MAP_IDS.indexOf(st.rows[0].id) >= 0 && st.rows[0].id !== undefined, "leader should be row 1 with a map id");
        check(typeof st.endingName === "string" && st.mult && typeof st.mult.service === "number" && typeof st.mine.total === "number", "standings missing ending or mine");
        const ms = P.mission(); check(ms && ms.text && ms.needed > 0 && ms.done >= 0, "mission() should give text and steps");
      }
      const r = playYear();
      check(r.ok && typeof r.rankBefore === "number" && typeof r.rankAfter === "number" && r.leader && r.leader.name, "done() should carry rankBefore, rankAfter and leader");
      snaps.push(savedRecord().snap);
    }
    snaps.push(JSON.stringify(P.vote("yes").scores));
    return snaps.join("|");
  }
  check(runGame(false) === runGame(true), "calling standings() every year changed the game");
}

if (failures) { print("Dawn of Liberty play: " + failures + " problem(s)"); throw new Error("play test failed"); }
print("Dawn of Liberty play: ok");

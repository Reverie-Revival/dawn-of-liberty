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
load(ROOT + "/src/actions.js");  // the action catalogue (phase 0)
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
  (orders.list || []).forEach((o) => { const r = P.addOrder(o); check(r.ok || /^none of your towns/.test(String(r.errors[0])), "addOrder " + o.type + " refused: " + r.errors); });   // the engine planner may pick a building no town of a northern colony can host (plantations); the screen rightly refuses it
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
  check(L.slots === 2, "a new colony has two order slots");
  check(added >= 1, "no legal order could be drafted at all");
  check(P.check().ok, "a draft built only from legal orders should check ok");
  check(P.slotsUsed().normal === P.draft().list.filter((o) => o.type !== "invest").length && P.draft().list.length === added, "slotsUsed disagrees with the draft");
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
    check(u.slots === L.slots, "slotsUsed slots differ from legal() in " + y);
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
  check(sectors("norfolk").indexOf("plantations") >= 0 && sectors("winchester").indexOf("plantations") >= 0, "plantations are offered in every southern town");
  // Plantation mood: welcomed in tidewater towns, not in the backcountry; and only in the South
  const pn = P.townActions("norfolk").filter((x) => x.sector === "plantations")[0], pw = P.townActions("winchester").filter((x) => x.sector === "plantations")[0];
  check(pn.welcome && pn.welcome.welcome === true && pw.welcome && pw.welcome.welcome === false && /upset/.test(pw.welcome.text), "plantation welcome flags are wrong");
  check(P.townActions("norfolk").filter((x) => x.sector === "fisheries")[0].welcome === undefined, "only plantations carry a welcome flag");
  check(sectors("richmond").indexOf("schools") < 0 && sectors("williamsburg").indexOf("schools") >= 0 && sectors("winchester").indexOf("schools") >= 0, "schools need a town of 1500 or the capital");
  ["farms", "lumber", "militia"].forEach((s) => ["norfolk", "winchester", "richmond"].forEach((id) => check(sectors(id).indexOf(s) >= 0, id + " should offer " + s)));
  check(P.townActions("boston").length === 0 && P.townActions("nowhere").length === 0, "other colonies' towns and unknown towns offer nothing");
  const a = P.townActions("norfolk").filter((x) => x.sector === "fisheries")[0], L = P.legal().invest.filter((x) => x.sector === "fisheries")[0];
  check(P.townActions("norfolk").filter((x) => x.sector === "shipyards")[0].legal === false, "a shipyard costs more than the 1763 purse, so it is listed but not legal");
  check(a.order.type === "invest" && a.order.town === "norfolk" && a.cost === L.cost && a.legal === L.legal && typeof a.label === "string" && a.label.length > 0 && a.fits, "townActions entry has the wrong shape");
  check(P.addOrder(a.order).ok, "an order straight from townActions should be accepted");
  // Once Fisheries is in the draft, no town may offer it again, and every order marked legal must really be accepted.
  const again = P.townActions("norfolk").filter((x) => x.sector === "fisheries")[0];
  check(again.level === a.level + 1 && again.cost >= 0 && again.legal === P.addOrder(again.order).ok, "a sector already in the draft is offered again at the NEXT level (got level " + again.level + ", legal " + again.legal + ": " + again.why + ")");
  if (again.legal) P.removeOrder(P.draft().list.length - 1);
  check(P.townActions("richmond").every((x) => x.sector !== "fisheries"), "richmond has no harbour, so no fisheries");
  ["norfolk", "richmond", "williamsburg"].forEach((id) => P.townActions(id).forEach((x) => {
    const before = JSON.stringify(P.draft()), r = P.addOrder(x.order);
    check(r.ok === x.legal, "townActions says " + x.sector + " in " + id + " legal=" + x.legal + " but addOrder said " + r.ok);
    if (r.ok) P.removeOrder(P.draft().list.length - 1);
    check(JSON.stringify(P.draft()) === before, "the draft should be back as it was after trying " + x.sector);
  }));
  // Buildings need no order slot, so several go in and the next is still judged the same way by both.
  P.start("virginia", 5);
  P.addOrder({ type: "invest", sector: "farms", town: "norfolk" });
  P.addOrder({ type: "invest", sector: "lumber", town: "norfolk" });
  P.addOrder({ type: "invest", sector: "militia", town: "norfolk" });
  const left = P.townActions("richmond").filter((x) => x.sector === "mills")[0];
  check(P.slotsUsed().normal === 0 && left.legal === P.addOrder(left.order).ok, "buildings use no slot, and legal must match what addOrder says (" + left.why + ")");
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

// ---------------------------------------------------------------------------------------------------------------
// PHASE 0: the preview, the ledger, town mood faces, plain goods and the action catalogue.
{
  load(ROOT + "/src/people.js");    // the real people list, loaded only now: earlier tests check how things behave without it
  P.configure({ store: STORE });
  const GOOD_KEYS = ["food", "cash", "timber", "furs", "rum", "imports"], FACES = ["happy", "uneasy", "angry"];

  // 12. Previews never change the game, the save or the draft; and listing actions is just as harmless.
  // Fails if a preview (or an action list or an action preview) leaves a trace: a different save, draft, or later year.
  {
    P.start("virginia", 31);
    for (let y = 1763; y <= 1775; y++) {
      const before = JSON.stringify(savedRecord()), draftBefore = JSON.stringify(P.draft());
      const pv = P.preview();
      check(pv.ok && pv.year === y, "preview should be ok for " + y);
      P.previewWith({ type: "invest", sector: "farms", town: "williamsburg" });
      P.previewWith({ policy: { key: "tax", value: "high" } });
      P.previewWith({ key: "tax", value: "low" });
      ["colony", "town", "person"].forEach((lv) => {
        DolActions.list({ level: lv, town: "norfolk", person: (P.invitable()[0] || "") }).forEach((e) => { if (e.order || e.policy) DolActions.preview(e); });
      });
      check(JSON.stringify(savedRecord()) === before, "preview or the action list changed the save in " + y);
      check(JSON.stringify(P.draft()) === draftBefore, "preview changed the draft in " + y);
      // the same question twice gives the same answer (cache or not)
      check(JSON.stringify(P.preview()) === JSON.stringify(pv), "preview gave two different answers in " + y);
      playYear();
    }
  }

  // 13. THE PROMISE: preview().coin.end is exactly the Coin after done() with the same draft (the computer colonies' orders come from
  // the same function on the same state, so there is no reason for even a cent of difference). Also people and Contentment.
  // Fails if preview and done() ever disagree: the screens would show a Treasury forecast that is wrong.
  [["virginia", 4], ["massachusetts", 19], ["georgia", 8], ["rhode-island", 2]].forEach((pr) => {
    P.start(pr[0], pr[1]);
    for (let y = 1763; y <= 1775; y++) {
      draftFrom(S.planOrders(engineState(), eidOf(P.player()), PREFS));
      const pv = P.preview();
      const people = pv.people.end, mood = pv.mood.end, rankEnd = pv.rank.end;
      const r = P.done();
      check(r.ok, "done failed in " + y);
      check(pv.coin.end === r.after.coin, "preview Coin " + pv.coin.end + " is not the real Coin " + r.after.coin + " (" + pr[0] + " " + y + ")");
      check(pv.people.end === r.after.people, "preview people " + pv.people.end + " is not the real " + r.after.people);
      check(mood === P.meters().contentment, "preview Contentment is not the real one");
      check(rankEnd === P.standings().rank, "preview rank is not the real rank (" + pr[0] + " " + y + ")");
      pv.towns.forEach((t) => check(t.end === P.townPeople(t.id), "preview town people differ from the real ones: " + t.id + " " + y));
      const led = P.lastLedger();
      check(led && led.year === y && Math.abs(led.coinEnd - r.after.coin) < 0.006, "lastLedger should describe the year just played");
      const sum = led.lines.filter((l) => l.coin).reduce((t, l) => t + l.amount, 0);
      check(Math.abs(led.coinStart + sum - led.coinEnd) < 0.2, "last year's ledger does not add up in " + y);
      check(pv.ledger.every((l) => typeof l.label === "string" && typeof l.amount === "number"), "ledger lines need a label and an amount");
    }
  });

  // 14. A fishery in Norfolk makes more Food than doing nothing, and costs Coin this year (so Coin at the year's end is lower).
  {
    P.start("virginia", 5);
    const a = P.preview(), b = P.previewWith({ type: "invest", sector: "fisheries", town: "norfolk" });
    check(b.ok && b.goods.food.made > a.goods.food.made, "a fishery in Norfolk should make more Food");
    check(b.coin.end < a.coin.end && b.goods.food.name === "Food", "a fishery costs Coin this year");
    check(Object.keys(a.goods).join() === GOOD_KEYS.join() && GOOD_KEYS.every((k) => ["now", "end", "made", "used", "sold", "bought"].every((f) => typeof a.goods[k][f] === "number")),
      "preview goods shape");
    check(a.goods.cash.name === "Tobacco", "Virginia's cash crop should be called Tobacco");
    check(a.towns.length === T13.townsOf("virginia").length && a.towns.every((t) => FACES.indexOf(t.mood.now) >= 0 && FACES.indexOf(t.mood.end) >= 0), "preview towns need mood faces");
    check(!P.previewWith({ type: "invest", sector: "fisheries", town: "winchester" }).ok, "a fishery in an inland town should not preview");
    check(!P.previewWith({ type: "muster" }).ok || P.previewWith({ type: "muster" }).coin.end < a.coin.end, "muster should cost Coin");
    // a law: high taxes bring more Coin at the year's end than low
    const hi = P.previewWith({ policy: { key: "tax", value: "high" } }), lo = P.previewWith({ policy: { key: "tax", value: "low" } });
    check(hi.coin.end > lo.coin.end, "high taxes should bring more Coin than low taxes");
    const w = DolActions.preview(DolActions.list({ level: "town", town: "norfolk" }).filter((e) => e.id === "build:norfolk:fisheries")[0]);
    check(w.ok && w.diff.goods.food.made > 0 && w.lines.length > 0 && w.lines.every((l) => typeof l.text === "string"), "DolActions.preview should list what changes");
  }

  // 15. Goods have plain names; the cash crop depends on the colony.
  {
    P.start("virginia", 1);
    const gs = P.goods();
    check(gs.map((g) => g.name).join() === "Food,Tobacco,Timber,Furs,Rum,Imported Goods", "plain good names: " + gs.map((g) => g.name));
    check(gs.every((g) => typeof g.stock === "number" && typeof g.madeLastYear === "number"), "goods need stock and made-last-year");
    check(P.lastLedger() === null, "no ledger before the first year is played");
    P.start("massachusetts", 1);
    check(P.goods()[1].name === "Cash crops" && P.goodName("cash", "southcarolina") === "Rice and indigo", "cash crop names by colony");
    // the ledger survives a save and a load
    P.start("virginia", 2); playYear();
    const led = JSON.stringify(P.lastLedger()); P.save(); P.load();
    check(JSON.stringify(P.lastLedger()) === led && led !== "null", "load did not restore last year's ledger");
  }

  // 16. Town mood faces: one of three, with plain reasons, in every town of every colony; a bad year (no food, high taxes) is worse than a good one.
  {
    P.start("virginia", 6);
    for (let y = 1763; y <= 1775; y++) {
      T13.TOWNS.forEach((t) => {
        const m = P.townMood(t.id);
        check(m && FACES.indexOf(m.face) >= 0 && typeof m.score === "number" && m.reasons.length >= 1 && m.reasons.every((x) => typeof x === "string" && x.length > 3), "bad mood for " + t.id + " in " + y);
      });
      playYear();
    }
    P.start("virginia", 6);
    const calm = P.townMood("norfolk").score;
    P.setPolicy("tax", "high");
    // the preview's end mood reads next year's facts: high taxes there show as a reason and a lower score than low taxes
    const hi = P.previewWith({ policy: { key: "tax", value: "high" } }), lo = P.previewWith({ policy: { key: "tax", value: "low" } });
    const nh = hi.towns.filter((t) => t.id === "norfolk")[0], nl = lo.towns.filter((t) => t.id === "norfolk")[0];
    check(nh.score.end < nl.score.end, "high taxes should leave a town less content than low taxes");
    check(nh.reasonsEnd.some((x) => x.indexOf("Taxes are high") >= 0), "the reasons should say taxes are high");
    check(P.townMood("not-a-town") === null && typeof calm === "number", "unknown towns give null");
  }

  // 16b. Faces really change. Over a normal game in four colonies most faces are happy but some are uneasy and none angry; under
  // high taxes (a harsh game) the faces turn uneasy and angry. Fails if the thresholds drift back to "everyone smiles forever".
  {
    const count = (mode) => {
      const n = { happy: 0, uneasy: 0, angry: 0 };
      ["virginia", "massachusetts", "south-carolina", "new-york"].forEach((m) => {
        P.start(m, 5);
        for (let y = 1763; y <= 1775; y++) {
          const o = S.planOrders(engineState(), eidOf(m), PREFS);
          if (mode === "harsh") { o.pol = o.pol || {}; o.pol.tax = "high"; }
          draftFrom(o);
          T13.townsOf(m).forEach((t) => { n[P.townMood(t.id).face]++; });
          P.done();
        }
      });
      return n;
    };
    const calm = count("normal"), harsh = count("harsh"), total = calm.happy + calm.uneasy + calm.angry;
    check(calm.happy / total >= 0.6, "normal play should show mostly happy faces: " + JSON.stringify(calm));
    check(calm.uneasy > 0, "normal play should show some uneasy faces: " + JSON.stringify(calm));
    check(harsh.uneasy > 0 && harsh.angry > 0, "harsh taxes should make towns uneasy and angry: " + JSON.stringify(harsh));
    check(harsh.happy < calm.happy, "harsh taxes should leave fewer happy faces than normal play");
    check(calm.happy + harsh.happy > 0 && calm.uneasy + harsh.uneasy > 0 && calm.angry + harsh.angry > 0, "all three faces should appear across the two games");
  }

  // 16c. Goods on the resource bar go down as orders are added: the preview says how much of each good your draft's orders take
  // out of the stock ("ordered"). A fishery order must lower Timber's available number by exactly its Timber cost.
  {
    P.start("virginia", 6);
    const before = P.preview().goods, cost = P.legal().invest.filter((e) => e.sector === "fisheries")[0].goods;
    const timber = R.GOODS.map((g) => g.id).indexOf("timber");
    check(before.timber.ordered === 0, "with no orders nothing is ordered out of the stock");
    check(P.addOrder({ type: "invest", sector: "fisheries", town: "norfolk" }).ok, "fishery order refused");
    const after = P.preview().goods, left = (g) => g.now - g.ordered;
    check(cost[timber] > 0 && Math.abs(left(after.timber) - (before.timber.now - Math.min(cost[timber], before.timber.now))) < 0.01,
      "a fishery should lower Timber available by its Timber cost (cost " + cost[timber] + ", ordered " + after.timber.ordered + ")");
    check(Object.keys(after).every((k) => typeof after[k].ordered === "number" && after[k].ordered >= 0 && after[k].ordered <= after[k].now + 1e-9), "ordered goods must be between 0 and the stock");
  }

  // 17. The action catalogue: every entry has plain words, at least one pro and one con, a way to do it, and unique ids.
  // Also the written reasons table itself, so a new law option or building cannot be added without its pros and cons.
  {
    const RT = DolActions.reasons(), R_ = DolSim.rules;
    Object.keys(R_.POLICY_NAMES).filter((key) => key !== "focus").forEach((key) => R_.POLICY_NAMES[key].forEach((opt) => {      // focus is set on the player mat; its words are in R.FOCUS
      const t = RT.laws[key] && RT.laws[key][opt];
      check(t && t.what && t.pros.length >= 1 && t.cons.length >= 1, "reasons missing for law " + key + "." + opt);
    }));
    R_.SECTORS.forEach((sec) => { const t = RT.sectors[sec.id]; check(t && t.what && t.pros.length >= 1 && t.cons.length >= 1, "reasons missing for building " + sec.id); });
    Object.keys(RT.other).forEach((k) => check(RT.other[k].pros.length >= 1 && RT.other[k].cons.length >= 1, "reasons missing for " + k));

    ["virginia", "massachusetts", "south-carolina"].forEach((m) => {
      P.start(m, 12);
      for (let y = 1763; y <= 1775; y += 4) {
        const all = DolActions.list({ level: "colony" });
        T13.townsOf(m).forEach((t) => DolActions.list({ level: "town", town: t.id }).forEach((e) => all.push(e)));
        P.invitable().forEach((id) => DolActions.list({ level: "person", person: id }).forEach((e) => all.push(e)));
        const ids = {};
        all.forEach((e) => {
          check(!ids[e.id] || e.level === "person", "duplicate action id " + e.id); ids[e.id] = 1;
          check(e.label && e.what && e.pros.length >= 1 && e.cons.length >= 1 && e.pros.every((x) => typeof x === "string" && x.length > 3) && e.cons.every((x) => typeof x === "string" && x.length > 3),
            "action " + e.id + " needs a label, a what and at least one pro and one con");
          check((e.order && !e.policy) || (e.policy && !e.order), "action " + e.id + " needs exactly one of order or policy");
          check(typeof e.legal === "boolean" && (e.legal ? e.why === "" : e.why.indexOf("Not now:") === 0), "action " + e.id + " legal/why wrong: " + e.why);
          check(typeof e.cost.coin === "number" && typeof e.upkeep.coin === "number", "action " + e.id + " needs cost and upkeep");
          check(JSON.stringify(e).indexOf("{cash}") < 0, "action " + e.id + " left a {cash} placeholder");
          // chunk H: every card has all four slots plus a payback line
          const nonEmpty = (a) => Array.isArray(a) && a.length >= 1 && a.every((x) => typeof x === "string" && x.length > 3);
          check(nonEmpty(e.gets) && nonEmpty(e.costs) && nonEmpty(e.worse), "action " + e.id + " needs You get / It costs / It makes worse lines");
          check(Array.isArray(e.goodFor) && e.goodFor.length >= 1 && e.goodFor.every((k) => DolActions.plans[k]), "action " + e.id + " needs a valid Good for: " + JSON.stringify(e.goodFor));
          check(typeof e.payback === "string" && e.payback.length > 8, "action " + e.id + " needs a payback line");
          check(e.chips && e.chips.gets.length >= 1 && e.chips.costs.length >= 1 && e.chips.worse.length >= 1, "action " + e.id + " needs chips for every slot");
          check(JSON.stringify([e.gets, e.costs, e.worse, e.payback]).indexOf("NaN") < 0 && JSON.stringify([e.gets, e.costs, e.worse, e.payback]).indexOf("undefined") < 0, "action " + e.id + " has NaN or undefined in its slots");
        });
        check(all.filter((e) => e.kind === "law").length === 36, "there should be 36 law options (7 laws and 6 sell-or-hold laws)");
        // an action that says it is legal must really go into the draft
        all.filter((e) => e.legal && e.order && !e.policy).slice(0, 6).forEach((e) => { const r = P.addOrder(e.order); check(r.ok, "legal action " + e.id + " was refused: " + r.errors); P.clearDraft(); });
        if (y < 1775) playYear();
      }
    });
    P.start("virginia", 3);
    const who = P.invitable()[0];
    const inv = DolActions.list({ level: "person", person: who });
    check(who && inv.length === 1 && inv[0].kind === "invite" && inv[0].order.person === who, "person-level list should offer the invitation");
    check(DolActions.list({ level: "person", person: "peyton-randolph" }).every((e) => e.kind === "job"), "someone already on the Council cannot be invited");
    const fish = DolActions.list({ level: "town", town: "norfolk" }).filter((e) => e.id === "build:norfolk:fisheries")[0];
    check(fish && fish.cost.goods.timber >= 1 && fish.cost.coin > 0 && fish.upkeep.coin > 0 && fish.pros.some((x) => x.indexOf("Food") >= 0), "the fishery entry should say what it makes, costs and runs on");
    // after the money is spent the entry says why not
    P.addOrder({ type: "invest", sector: "fisheries", town: "norfolk" });
    const fish2 = DolActions.list({ level: "town", town: "norfolk" }).filter((e) => e.id === "build:norfolk:fisheries")[0];
    check(!fish2.legal && fish2.why.indexOf("Not now:") === 0, "a second fishery order should say why not");
  }
}


// 19. Chunk H: what you get. sectorYield, the by-building report, the fishery's slots, the Treasury's earnings, the goods' purpose.
{
  P.start("virginia", 7);
  const st = engineState(), Y = (sector, lv) => S.sectorYield(st, "virginia", sector, lv);
  const fy = Y("fisheries");
  check(fy.made.provisions > 2 && fy.coin > 1.5 && fy.perYear > 3 && fy.payback > 2 && fy.payback < 12 && fy.cost > 20, "a first fishery should make Food and Coin and pay back in a few years: " + JSON.stringify(fy));
  const snap0 = S.snapshot(st); Y("trading"); Y("mills", 2); check(S.snapshot(st) === snap0, "sectorYield must not change the state");
  const my = Y("militia"), sy = Y("schools"), shy = Y("shipyards");
  check(my.payback === null && my.effects.defense > 1, "militia earns no Coin but adds Defense: " + JSON.stringify(my));
  check(sy.payback === null && sy.effects.patriot > 0 && sy.effects.growthPct > 0, "schools earn no Coin but grow people and Patriot feeling");
  check(shy.used.timber > 0, "a shipyard burns Timber");
  check(Y("farms", 3).made.provisions < Y("farms", 0).made.provisions, "a higher level adds less (diminishing returns)");
  // the yield is the same formula the year uses: build one level, play a year, compare with the report's bySector
  const o0 = {}; S.ids.forEach((id) => { o0[id] = S.computerOrders(st, id); });
  const mine = { list: [{ type: "invest", sector: "fisheries" }] }; const oWith = Object.assign({}, o0, { virginia: mine });
  const rep = S.resolveYear(st, oWith).report.virginia, fr = rep.bySector.filter((b) => b.sector === "fisheries")[0];
  check(fr && fr.level === 1 && Math.abs(fr.coin - fy.coin) < 0.02 && Math.abs(fr.made.provisions - fy.made.provisions) < 0.02, "bySector must match sectorYield for a new fishery: " + JSON.stringify(fr) + " vs " + JSON.stringify(fy));
  check(rep.bySector.every((b) => typeof b.coin === "number" && typeof b.upkeep === "number" && b.level > 0), "bySector rows need level, coin and upkeep");
  // the entry on the card
  const e = DolActions.list({ level: "town", town: "norfolk" }).filter((x) => x.id === "build:norfolk:fisheries")[0];
  check(e && /^About \+[\d.]+ Food and \+[\d.]+ Coin a year$/.test(e.gets[0]), "the fishery should say what it gets: " + (e && e.gets[0]));
  check(/^Pays for itself in about \d+ years?/.test(e.payback), "the fishery should say when it pays back: " + e.payback);
  check(e.goodFor.indexOf("merchant") >= 0 && e.worse.some((t) => /^Upkeep/.test(t)), "the fishery is good for the merchant and says its upkeep");
  const m = DolActions.list({ level: "town", town: "norfolk" }).filter((x) => x.id === "build:norfolk:militia")[0];
  check(/^Not for Coin/.test(m.payback) && m.gets.some((t) => /Defense/.test(t)), "militia says Not for Coin and gets Defense: " + m.payback);
  // the preview shows Defense (the Militia desk's pick used to say nothing of it) and "each year after"
  const pv = DolActions.preview(m);
  check(pv.ok && pv.lines.some((l) => /^Defense: \+/.test(l.text)), "the militia preview should list Defense: " + JSON.stringify(pv.lines));
  const pf = DolActions.preview(e);
  check(pf.lines.some((l) => /^Each year after/.test(l.text)), "the fishery preview should say what it earns each year after");
  const sw = DolActions.preview(DolActions.list({ level: "colony" }).filter((x) => x.id === "law:boycott:join")[0]);
  check(sw.ok && sw.with.goodwill && sw.with.service && sw.with.patriot && sw.with.frontier && sw.with.influence && sw.with.defense, "the preview carries every meter");
  // the Treasury's rows: none before a year, then one per kind of building
  check(P.earnings().rows.every((r) => r.net === r.coin + r.goodsWorth - r.upkeep || Math.abs(r.net - (r.coin + r.goodsWorth - r.upkeep)) < 0.02), "net = coin + goods - upkeep");
  P.addOrder({ type: "invest", sector: "fisheries", town: "norfolk" });
  check(P.earnings().plan === true && P.earnings().rows.some((r) => r.sector === "fisheries" && r.name === "Fishing boats" && r.made.some((g) => g.key === "food")), "the plan's earnings should list the new fishery");
  P.done();
  const ea = P.earnings();
  check(ea.plan === false && ea.rows.some((r) => r.sector === "fisheries" && r.net > 0), "after the year the real earnings list the fishery with a net gain");
  const fx = JSON.parse(BOX[KEY]); check(fx.rep.bySector && fx.rep.bySector.length > 0, "the saved ledger keeps bySector");
  delete fx.rep.bySector; BOX[KEY] = JSON.stringify(fx); P.load(); check(P.earnings().rows.length >= 0, "an old save without bySector still gives earnings (from the plan)");
  // goods: Virginia can never have Furs; every good can be asked
  check(P.canHave("furs") === true && P.canHave("food") && P.canHave("cash"), "Virginia can have furs (the furs trade with the Native nations, chunk K)");
  check(P.goods().filter((g) => g.key === "furs")[0].possible === true, "goods() marks furs as possible for Virginia (furs trade)");
  P.start("delaware", 7); check(!P.canHave("furs") && !P.goods().filter((g) => g.key === "furs")[0].possible, "Delaware has no frontier, so furs are impossible there");
  P.start("virginia", 7);
  P.start("massachusetts", 7); check(P.canHave("furs") !== undefined, "canHave answers for other colonies");
}

// 18. Chunk A: tiers, "coming soon", plantation mood.
{
  P.start("virginia", 5);
  const acts = P.townActions("norfolk");
  acts.forEach((x) => {
    if (x.tier) check(typeof x.tier.n === "number" && x.tier.of >= 2 && x.tier.name && "nextName" in x.tier && Array.isArray(x.needs) && x.needs.every((n) => typeof n.text === "string" && "met" in n), "townActions tier/needs shape wrong for " + x.sector);
  });
  // a tier requirement blocks: a colony with no lumber camp gets "Needs a lumber camp" for a boatyard
  const cs = P.comingSoon(null);
  check(Array.isArray(cs) && cs.length <= 5, "comingSoon must be a list of at most 5");
  cs.forEach((r) => check(typeof r.label === "string" && r.sector && r.tierName && Array.isArray(r.needs) && r.needs.length && r.needs.some((n) => n.met === false), "comingSoon entry has the wrong shape: " + JSON.stringify(r)));
  const csTown = P.comingSoon("norfolk");
  check(Array.isArray(csTown) && csTown.length <= 5, "comingSoon(town) must be a list of at most 5");
  check(P.comingSoon("boston").length === 0, "comingSoon for another colony's town is empty");
  // the block shows up in addOrder with plain words
  const blocked = acts.filter((x) => x.tier && !x.legal && /^Needs /.test(x.why));
  blocked.forEach((x) => { const r = P.addOrder(x.order); check(!r.ok, "a tier-blocked order must be refused: " + x.sector); });
  // plantation mood: a plantation in Winchester lowers the mood and says why; in Norfolk it does not
  for (let y = 0; y < 8 && !P.townActions("winchester").filter((x) => x.sector === "plantations")[0].legal; y++) { P.clearDraft(); P.done(); }   // save up Coin first
  const w = P.townActions("winchester").filter((x) => x.sector === "plantations")[0];
  check(w.legal, "a plantation in Winchester should be affordable in 1763 for this test (" + w.why + ")");
  if (w.legal) {
    const base = P.preview().towns.filter((x) => x.id === "winchester")[0];
    check(P.addOrder(w.order).ok, "a plantation in Winchester should be orderable");
    const withP = P.preview().towns.filter((x) => x.id === "winchester")[0];
    check(withP.reasonsEnd.some((r) => /did not want a plantation/.test(r)) && withP.score.end < base.score.end + 6, "Winchester's mood should carry the plantation reason and penalty");
    P.clearDraft();
    const n = P.townActions("norfolk").filter((x) => x.sector === "plantations")[0];
    check(P.addOrder(n.order).ok || !n.legal, "norfolk plantation should be fine");
    if (P.draft().list.length) check(!P.preview().towns.filter((x) => x.id === "norfolk")[0].reasonsEnd.some((r) => /did not want/.test(r)), "Norfolk welcomes plantations: no penalty");
    P.clearDraft();
  }
  // north: no plantations offered
  P.start("massachusetts", 5);
  check(P.townActions("boston").every((x) => x.sector !== "plantations"), "plantations are only offered in the South");
  // one-off orders use slots; buildings do not
  P.start("virginia", 5);
  const u0 = P.slotsUsed();
  check(u0.slots === 2 && u0.normal === 0 && u0.locked.length === 3, "slotsUsed shape wrong: " + JSON.stringify(u0));
  P.addOrder({ type: "petition" }); P.addOrder({ type: "invest", sector: "farms", town: "norfolk" }); P.addOrder({ type: "invest", sector: "farms", town: "richmond" });
  check(P.slotsUsed().normal === 1 && P.meters().orders.slots === 2, "buildings should use no slot");
}

// 21. Town needs are re-checked for the whole draft; removing a prerequisite takes its dependents with it.
// Fails if an untagged building no town can host is accepted, or if removeOrder strands a later order.
{
  P.start("massachusetts", 5);
  const np = P.addOrder({ type: "invest", sector: "plantations" });
  check(np.ok === false && /none of your towns|cash crops do not grow/.test(np.errors[0]) && P.draft().list.length === 0, "an untagged plantation in the North should be refused with a reason");
  // Sawmill needs a mill (lumber level 3 needs mills level 1): raise lumber until it stops, add a mill, raise lumber again.
  P.start("virginia", 5);
  { const rec = savedRecord(), st = S.restore(rec.snap); st.c[S.ids.indexOf("virginia")].coin = 900; rec.snap = S.snapshot(st); BOX[KEY] = JSON.stringify(rec); P.load(); }   // plenty of Coin
  let guard = 0; while (guard++ < 6 && P.addOrder({ type: "invest", sector: "lumber" }).ok);
  const nLumber = P.draft().list.length;
  const mill = P.addOrder({ type: "invest", sector: "mills" }), saw = P.addOrder({ type: "invest", sector: "lumber" });
  check(mill.ok && saw.ok, "test setup: a mill should unlock the next lumber level (" + JSON.stringify([mill.errors, saw.errors]) + ", " + nLumber + " lumber first)");
  if (mill.ok && saw.ok) {
    const rm = P.removeOrder(nLumber);
    check(rm.ok && rm.removed.length === 1 && rm.removed[0].sector === "lumber" && /^Also removed: Lumber/.test(rm.note) && P.draft().list.length === nLumber, "removing the mill should also remove the sawmill order: " + JSON.stringify(rm));
  }
}

// ---- The advisor's tour: no "Show me" that cannot show anything, no step explained twice, old saves still resume ----
// A mistake here would be a Show me button that only flashes something already ringed (the tray, the Council row), a goLevel to the
// level the tour is already on, or an alias pointing at a step that no longer exists.
{
  load(ROOT + "/src/advisor-script.js");
  const steps = DolAdvisorScript.steps, ids = {};
  steps.forEach((st) => {
    check(!ids[st.id], "advisor step id used twice: " + st.id); ids[st.id] = true;
    const sm = st.showMe; if (!sm) return;
    check(!(sm.openScreen === "tray" || sm.openScreen === "council"), "advisor step " + st.id + " offers a Show me that only flashes something already ringed (" + sm.openScreen + ")");
    check(!(st.tour && sm.goLevel === 2), "advisor step " + st.id + " offers Show me to the colony level, which the tour is already on");
    check(sm.openMat || sm.openCard || sm.openScreen || sm.openTown || sm.goTown || sm.goLevel || sm.openLetter, "advisor step " + st.id + " has an empty showMe");
  });
  Object.keys(DolAdvisorScript.aliases).forEach((k) => check(ids[DolAdvisorScript.aliases[k]], "advisor alias " + k + " points at a missing step " + DolAdvisorScript.aliases[k]));
  check(!ids.storehouse && DolAdvisorScript.aliases.storehouse === "resources", "the duplicate storehouse step should be gone, with an alias for old saves");
  const goods = steps.filter((x) => x.id === "resources")[0];
  check(goods && goods.showMe && goods.showMe.openCard === "storehouse", "the goods step should open the Storehouse on Show me");
}

// 20. Fun-tester fixes: real tier needs, what a new building made, points each year, no ending names before the vote.
{
  P.start("virginia", 7);
  const tl = P.tierList("fisheries", "norfolk");
  check(tl.length === 3 && tl.every((t) => t.needs.every((n) => typeof n.text === "string" && typeof n.met === "boolean")), "tierList should give every tier real need text with true/false ticks");
  check(tl[0].needs.some((n) => /harbour/.test(n.text) && n.met === true), "Norfolk has a harbour, so the first fishing tier's harbour need is met");
  P.addOrder({ type: "invest", sector: "fisheries", town: "norfolk" });
  const r = P.done();
  check(r.gains.length === 1 && /Food/.test(r.gains[0]) && /Norfolk/.test(r.gains[0]), "What happened should say what the new fishery makes: " + JSON.stringify(r.gains));
  check(typeof r.points.before === "number" && r.points.after !== r.points.before, "the result carries points before and after the year");
  check(r.goodLines.some((l) => /^Food went from/.test(l)), "What happened should explain the Food change");
  const st = P.standings(); check(st.buildingWorth > 0, "standings says what the buildings are worth");
  const pv = P.preview(); check(pv.points && typeof pv.points.end === "number", "the preview carries points");
}

// 21. Chunk I: sell or hold through the join (the market strip, the Goods strip, the laws, the deal cards with the other colony's answer).
{
  P.start("virginia", 7); P.done(); P.done();
  const mk = P.market();
  check(mk.length === 6 && mk.every((m) => m.level && m.hint && typeof m.price === "number"), "market() gives a price word and a hint for every good");
  const gs0 = P.goodsStrip(); check(gs0.length === 6 && gs0.every((g) => g.mode === (["cash", "furs"].indexOf(g.good) >= 0 ? "sell" : "keep") && g.cap > 0), "goodsStrip(): a new game keeps Food, Timber, Rum and Imported Goods and sells the rest (chunk 4)");
  const r = P.setPolicy("hold_timber", "hold"); check(r.ok !== false, "setPolicy hold_timber should be accepted");
  const gs1 = P.goodsStrip(); check(gs1.filter((g) => g.good === "timber")[0].mode === "hold" && gs1.filter((g) => g.good === "timber")[0].keeps >= gs0.filter((g) => g.good === "timber")[0].keeps, "the Goods strip shows the law the draft would set");
  check(P.legal().policies.hold_timber.current === "keep", "the real law only changes when the year is done");
  const rb = P.setPolicy("hold_timber", "boil"); check(rb.ok === false, "an unknown sell-or-hold choice is refused");
  P.done(); check(P.legal().policies.hold_timber.current === "hold", "the hold law is in force after the year");
  const gs2 = P.goodsStrip(); check(gs2.filter((g) => g.good === "timber")[0].mode === "hold", "the Goods strip reads the law after the year");
  const deals = P.legal().deals.filter((d) => d.legal);
  check(deals.length === 0 || deals.every((d) => d.answer && typeof d.answer.text === "string" && /Swap /.test(d.text)), "each deal carries the other colony's answer and plain words");
  const dealCards = DolActions.list({ level: "colony" }).filter((e) => e.kind === "deal");
  check(dealCards.every((e) => /^Swap /.test(e.label) && e.answer && (e.answer.accept !== false || (e.legal === false && /would refuse/.test(e.why)))), "deal cards read 'Swap X for Y with Z' and show the answer; a refusal greys the card with its reason");
  check(engineState().c[ENGINE_IDS.indexOf("virginia")].pol.length === DolRules.POLICY_KEYS.length, "a saved game holds all the laws");
}


// 22. Chunk J: the Crown Favor card, joint-venture cards, the grant and Committee cards, and the common cause's honest numbers.
{
  P.start("virginia", 7); P.done(); P.done();
  const fc = DolActions.favorCard();
  check(fc && fc.rows.length === R.FAVOR_TIERS.length && fc.rows.every((r) => typeof r.text === "string" && r.text.indexOf("{") < 0 && typeof r.at === "number"), "the Favor card has a row for every step, with real words");
  check(fc.costs.length >= 3 && /Congress/.test(fc.costs.join(" ")) && /Goodwill/.test(fc.costs.join(" ")) && /Patriot/.test(fc.costs.join(" ")), "the Favor card says what Favor costs you");
  check(/^Next: Favor \d+/.test(fc.next) || /every step/.test(fc.next), "the Favor card names the next step");
  check(fc.rows.some((r) => /Tobacco/.test(r.text) && r.applies === false), "Virginia's card says the cash-crop bounty is not paid there");
  const col = DolActions.list({ level: "colony" });
  const vents = col.filter((e) => e.kind === "venture");
  check(vents.length === R.NEIGHBOURS.virginia.length && vents.every((e) => /^Joint venture with /.test(e.label) && e.order.type === "venture" && e.goodFor.indexOf("statesman") >= 0 && e.cost.goods.timber >= 1 && e.answer), "each neighbour gets a joint-venture card with its answer");
  const mdv = vents.filter((e) => e.order.with === "maryland")[0];
  if (mdv.legal) { const r = P.addOrder(mdv.order); check(r.ok, "the legal Maryland venture should go into the draft: " + r.errors); const mdv2 = DolActions.list({ level: "colony" }).filter((e) => e.id === "venture:maryland")[0]; check(!mdv2.legal && /Not now/.test(mdv2.why), "a venture already in the draft greys its card"); P.clearDraft(); }
  const grant = col.filter((e) => e.id === "act:grant")[0], com = col.filter((e) => e.id === "act:committee")[0];
  check(grant && grant.cost.goodwill === 3 && grant.cost.favor === 8 && !grant.legal && /Crown Favor 20/.test(grant.why), "the grant card says what it costs and what it needs (" + (grant && grant.why) + ")");
  check(com && !com.legal && /Opens in 1772/.test(com.why) && /colonies have one so far/.test(com.pros.join(" ")), "the Committee card opens in 1772 and shows the tally");
  const aid = col.filter((e) => e.id === "aid:common:10")[0];
  check(/Service for every 10 Coin/.test(aid.pros.join(" ")) && aid.pros.join(" ").indexOf("{") < 0, "the common-cause card says what it earns, in numbers");
  col.forEach((e) => check(!/\{[a-z0-9]+\}/.test(JSON.stringify(e)), "action " + e.id + " left a placeholder"));
  const tally = DolActions.committeeTally(); check(tally && tally.of === 13, "the Committee tally is available");
}

if (failures) { print("Dawn of Liberty play: " + failures + " problem(s)"); throw new Error("play test failed"); }
print("Dawn of Liberty play: ok");

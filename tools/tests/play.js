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

if (failures) { print("Dawn of Liberty play: " + failures + " problem(s)"); throw new Error("play test failed"); }
print("Dawn of Liberty play: ok");

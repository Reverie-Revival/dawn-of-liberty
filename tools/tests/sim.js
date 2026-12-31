// DAWN OF LIBERTY RULES-ENGINE TEST AND BALANCE RUN (terminal only, no browser, no graphics).
//
// Run (from the repo folder):
//   jsc tools/tests/sim.js -- "$PWD" quick        quick checks, a few seconds (this is what check.sh runs)
//   jsc tools/tests/sim.js -- "$PWD" measure 200  balance report: 200 games per robot strategy
//   (jsc is /System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc)
//
// Robot players: each "strategy" below is a set of preferences handed to the engine's own planner, plus one
// extra robot (random-legal) that picks any legal order. A robot sits in ONE seat; the other twelve colonies are computers.
// This file uses its own seeded random numbers: the engine itself never uses randomness.
const ROOT = arguments[0] || ".";
const MODE = arguments[1] || "quick";
const COUNT = Number(arguments[2]) || 100;
load(ROOT + "/src/rules-data.js");
load(ROOT + "/src/sim.js");
if (arguments[3]) load(arguments[3]);        // optional: a script that changes DolRules numbers before the run (for balance experiments)
const SRC_SIM = readFile(ROOT + "/src/sim.js");
const SRC_RULES = readFile(ROOT + "/src/rules-data.js");
const R = DolRules, S = DolSim, IDS = S.ids, NUM = IDS.length;

let failures = 0;
function check(ok, message) { if (!ok) { failures++; print("BUG: " + message); } }

// ---------------------------------------------------------------------------------------------------------------
// Seeded random numbers for the TEST only (choosing seeds, seats, and the random-legal robot)
function lcg(seed) { let a = (seed >>> 0) || 1; return function () { a = (Math.imul(a, 1664525) + 1013904223) >>> 0; return a / 4294967296; }; }

// ---------------------------------------------------------------------------------------------------------------
// ROBOT STRATEGIES
const BASE = { stance: "petition", boycott: "never", smuggle: 0, tax: "normal", land: "normal", tol: "main", west: "honour",
  aid: 0, aidAmount: 10, muster: 0, petition: 0, leader: 0, mission: 1, deals: 0, sympathy: 0, reserve: 6, path: "shadow",
  followN: 99, joinPat: 99, invest: [1, 1, 1, 1, 1, 1, 1, 1, 1] };
function mk(over) { return Object.assign({}, BASE, over); }
const STRATEGIES = {
  "always-boycott": { prefs: mk({ boycott: "always", petition: 0.5 }), vote: "auto" },
  "never-boycott":  { prefs: mk({ boycott: "never", petition: 0.5 }), vote: "auto" },
  "all-wealth":     { prefs: mk({ boycott: "never", smuggle: 1, tax: "high", land: "strict", mission: 0, invest: [1.3, 1.3, 1, 1, 1.4, 1, 1.6, 0.3, 0] }), vote: "auto" },
  "all-service":    { prefs: mk({ boycott: "always", stance: "defy", aid: 3, aidAmount: 20, muster: 2, leader: 1, sympathy: 3, mission: 1, invest: [0.4, 0.4, 0.4, 0.4, 0.4, 0.4, 0.4, 0.4, 0.4] }), vote: "yes" },
  "loyalist":       { prefs: mk({ stance: "comply", boycott: "never", petition: 1, path: "loyalist" }), vote: "no" },
  "smuggler":       { prefs: mk({ smuggle: 2, boycott: "never", invest: [1, 1, 1, 1, 1.5, 1, 1.5, 0.8, 0.5] }), vote: "auto" },
  "balanced":       { prefs: mk({ boycott: "follow", followN: 3, joinPat: 30, stance: ["petition", "defy"], aid: 0.8, aidAmount: 10, muster: 0.8, petition: 0.8, leader: 0.9, deals: 0.8, sympathy: 0.8,
                       invest: [1.1, 1.0, 0.9, 0.9, 1.0, 1.0, 1.2, 1.1, 0.9] }), vote: "auto" },
  "random-legal":   { random: true, vote: "auto" }
};
const STRATEGY_NAMES = Object.keys(STRATEGIES);

// The random-legal robot: any policy, any legal order, until six orders (buildings have no limit; the robot stops at the computer cap).
function randomOrders(state, id, rnd) {
  const L = S.legalOrders(state, id), pol = {};
  Object.keys(L.policies).forEach((key) => { const o = L.policies[key].options.filter((v) => L.policies[key].locked.indexOf(v) < 0); pol[key] = o[Math.floor(rnd() * o.length)]; });
  const powers = (L.powers || []).map((x) => x.route ? Object.assign({ route: x.choices[Math.floor(rnd() * 6)].good }, x, { route: x.choices[Math.floor(rnd() * 6)].good }) : x);
  const pool = [].concat(L.invest, [L.recruit], L.aid, L.sympathy, [L.muster, L.petition], L.deals, L.ventures || [], L.slot ? [L.slot] : [], powers).filter((x) => x.legal);
  const list = [], used = {};
  let coin = L.coin, tries = 0;
  while (list.length < 6 && pool.length && tries++ < 30) {
    const o = pool[Math.floor(rnd() * pool.length)];
    const key = o.type + (o.sector || o.with || o.to || o.road || "");
    if (used[key] || o.cost > coin) continue;
    const copy = {}; ["type", "sector", "to", "amount", "with", "give", "get", "road", "route"].forEach((k) => { if (o[k] !== undefined) copy[k] = o[k]; });
    // ask the engine about the whole draft so far (goods used by one building are not there for the next)
    if (!S.validateOrders(state, id, { pol: pol, list: list.concat([copy]) }).ok) continue;
    used[key] = 1; coin -= o.cost || 0;
    list.push(copy);
  }
  if (L.mission.legal && rnd() < 0.5 && S.validateOrders(state, id, { pol: pol, list: list.concat([{ type: "mission" }]) }).ok) list.push({ type: "mission" });
  const out = { pol: pol, list: list };
  if (L.paths.length) out.path = L.paths[Math.floor(rnd() * 2)];
  return out;
}

// ---------------------------------------------------------------------------------------------------------------
// PLAYING A GAME. seats: { colonyId: strategyName }; every colony not named is a computer.
// allUse: optional strategy name that EVERY colony uses (for the "does this ending ever happen" scenarios).
function hashText(text) { let h = 2166136261; for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h; }

function playGame(sim, seed, seats, opts) {
  opts = opts || {};
  const rnd = lcg(seed * 7 + 3);
  const humans = Object.keys(seats);
  let state = sim.newGame(seed, { humans: opts.allUse ? [] : humans, shufflePersonalities: !!opts.shuffle });
  let eventHash = 0, maxSnap = 0, problems = [];
  const robotValid = { checked: 0, bad: 0 };
  let ruinRank = 0;
  for (let y = 0; y < 13; y++) {
    const orders = {};
    IDS.forEach((id) => {
      let strat = opts.allUse ? STRATEGIES[opts.allUse] : (seats[id] ? STRATEGIES[seats[id]] : null);
      if (!strat) return;                                           // computer: the engine fills it in
      let o = strat.random ? randomOrders(state, id, rnd) : sim.planOrders(state, id, strat.prefs);
      const v = sim.validateOrders(state, id, o);
      robotValid.checked++;
      if (!v.ok) { robotValid.bad++; problems.push(id + " " + state.year + ": " + v.errors.join("; ")); }
      orders[id] = o;
    });
    if (opts.ruin && opts.ruin.year === state.year) {            // a colony loses nearly everything
      state = JSON.parse(JSON.stringify(state));
      const c = state.c[IDS.indexOf(opts.ruin.id)];
      c.pop = Math.max(c.p0 * R.POP_FLOOR, c.pop * 0.55); c.coin = -30; c.g = [0, 0, 0, 0, 0, 0]; c.s = c.s.map((l) => Math.min(l, 2)); c.inv = c.inv * 0.6;
      ruinRank = sim.finalScores(sim.finalVote(state, null).state).scores.filter((r) => r.id === opts.ruin.id)[0].rank;
    }
    const r = sim.resolveYear(state, orders);
    state = r.state;
    eventHash = (eventHash ^ hashText(JSON.stringify(r.events))) >>> 0;
    maxSnap = Math.max(maxSnap, sim.snapshot(state).length);
    const bad = sanity(state);
    if (bad) problems.push("year " + state.year + ": " + bad);
  }
  const votes = {};
  humans.forEach((id) => { const st = STRATEGIES[seats[id]]; if (st && st.vote !== "auto") votes[id] = st.vote; });
  if (opts.allUse) IDS.forEach((id) => { const st = STRATEGIES[opts.allUse]; if (st.vote !== "auto") votes[id] = st.vote; });
  const fv = sim.finalVote(state, votes);
  state = fv.state;
  const fs = sim.finalScores(state);
  maxSnap = Math.max(maxSnap, sim.snapshot(state).length);
  return { state: state, final: fs, eventHash: eventHash, snapshot: sim.snapshot(state), maxSnap: maxSnap, problems: problems, robotValid: robotValid, votes: fv, ruinRank: ruinRank };
}

// No NaN, nothing impossible: checked after every year of every game.
function sanity(s) {
  const bad = [];
  function fin(v, name) { if (typeof v !== "number" || !isFinite(v)) bad.push(name + " is not a number"); }
  fin(s.un, "unity"); if (s.un < 0 || s.un > 100) bad.push("unity out of range");
  s.pr.forEach((p, g) => { fin(p, "price" + g); if (p < 0 || p > 7.0001) bad.push("price rung out of range"); });
  fin(s.br.tp, "troops"); fin(s.br.pw, "resolve"); s.br.cs.forEach((x) => { fin(x, "customs"); if (x < 0 || x > 1) bad.push("customs share out of range"); });
  s.c.forEach((c, i) => {
    const n = IDS[i];
    ["pop", "coin", "gw", "pat", "con", "def", "sus", "fav", "svc", "inf", "ms", "inv", "ap", "hg"].forEach((k) => fin(c[k], n + "." + k));
    c.g.forEach((v, g) => { fin(v, n + ".goods" + g); if (v < -1e-9) bad.push(n + " has negative goods"); });
    c.s.forEach((v) => { if (!(v >= 0 && v <= R.SECTOR_MAX_LEVEL)) bad.push(n + " sector level out of range"); });
    if (c.pop <= 0) bad.push(n + " has no people");
    if (c.coin < R.DEBT_FLOOR - 1e-9) bad.push(n + " Coin below the debt floor");
    ["pat", "con", "def", "sus", "fav"].forEach((k) => { if (c[k] < 0 || c[k] > 100) bad.push(n + "." + k + " out of range"); });
    if (c.svc < 0 || c.inf < 0 || c.gw < 0) bad.push(n + " has negative Legacy or Goodwill");
    if (c.ldr < 0 || c.ldr > R.LEADER_MAX) bad.push(n + " leaders out of range");
  });
  return bad.length ? bad.slice(0, 3).join("; ") : "";
}

// ---------------------------------------------------------------------------------------------------------------
// QUICK MODE
function quick() {
  // 1. Determinism: same seed, same orders, identical game
  const seatsA = { virginia: "balanced", newyork: "random-legal", georgia: "smuggler" };
  const a = playGame(S, 42, seatsA), b = playGame(S, 42, seatsA), c2 = playGame(S, 43, seatsA);
  check(a.snapshot === b.snapshot && a.eventHash === b.eventHash, "same seed and same orders did not give an identical game");
  check(a.snapshot !== c2.snapshot, "a different seed gave exactly the same game");
  [a, b, c2].forEach((g) => g.problems.forEach((p) => check(false, "game problem: " + p)));

  // 1b. Prove the determinism guard works: a copy of the engine with a Math.random call in it must FAIL the check.
  const marker = "function r2(x) { return Math.round(x * 100) / 100; }";
  check(SRC_SIM.indexOf(marker) >= 0, "test setup: sim.js changed, update the determinism-guard marker");
  const mutant = mutantSim(SRC_SIM.replace(marker, "function r2(x) { return Math.round(x * 100) / 100 + (Math.random() < 0.5 ? 0.01 : 0); }"));
  const m1 = playGame(mutant, 42, seatsA), m2 = playGame(mutant, 42, seatsA);
  check(m1.snapshot !== m2.snapshot, "the determinism check did NOT notice a Math.random call in the engine");
  // 1c. Prove the NaN guard works
  const marker2 = "coinIn += L * (R.TAX_RATE[c.pol[P_TAX]]";
  check(SRC_SIM.indexOf(marker2) >= 0, "test setup: sim.js changed, update the NaN-guard marker");
  const nanMutant = mutantSim(SRC_SIM.replace(marker2, "coinIn += NaN * L * (R.TAX_RATE[c.pol[P_TAX]]"));
  const n1 = playGame(nanMutant, 42, seatsA);
  check(n1.problems.length > 0, "the NaN check did NOT notice a NaN in the engine");

  // 2. Every order a robot picks is valid (counted inside playGame) across all strategies, in several seats
  let checkedOrders = 0;
  STRATEGY_NAMES.forEach((name, k) => {
    const seat = IDS[(k * 5 + 1) % NUM];
    const g = playGame(S, 100 + k, { [seat]: name });
    checkedOrders += g.robotValid.checked;
    g.problems.forEach((p) => check(false, name + " robot: " + p));
    check(g.maxSnap < 15500, name + ": snapshot too big (" + g.maxSnap + ")");
    check(g.final.scores.length === NUM, "ranking should list 13 colonies");
    check(g.state.year === R.VOTE_YEAR, "a full game should reach the " + R.VOTE_YEAR + " vote");
    const ranks = g.final.scores.map((r) => r.rank).sort((x, y) => x - y).join(",");
    check(ranks === "1,2,3,4,5,6,7,8,9,10,11,12,13", name + ": ranks are not 1 to 13");
  });

  // 3. Deliberately bad orders must be rejected
  const st = S.newGame(7, { humans: ["newyork"] });
  const bads = {
    "unknown type": { list: [{ type: "conquer" }] },
    "unknown sector": { list: [{ type: "invest", sector: "gold mines" }] },
    "unaffordable": { list: [{ type: "aid", to: "common", amount: 20 }, { type: "aid", to: "common", amount: 20 }, { type: "invest", sector: "plantations" }, { type: "invest", sector: "shipyards" }, { type: "muster" }] },
    "bad aid amount": { list: [{ type: "aid", to: "common", amount: 7 }] },
    "negative amount": { list: [{ type: "aid", to: "common", amount: -5 }] },
    "NaN amount": { list: [{ type: "aid", to: "common", amount: NaN }] },
    "text amount": { list: [{ type: "aid", to: "common", amount: "5" }] },
    "sympathy to a healthy colony": { list: [{ type: "aid", to: "virginia", amount: 5 }] },
    "aid to myself": { list: [{ type: "aid", to: "newyork", amount: 5 }] },
    "one-way deal (same good)": { list: [{ type: "deal", with: "virginia", give: { good: "furs", amount: 3 }, get: { good: "furs", amount: 3 } }] },
    "deal with nobody": { list: [{ type: "deal", with: "atlantis", give: { good: "furs", amount: 3 }, get: { good: "rum", amount: 3 } }] },
    "deal with too many units": { list: [{ type: "deal", with: "virginia", give: { good: "provisions", amount: 99 }, get: { good: "rum", amount: 3 } }] },
    "bad policy value": { pol: { tax: "crushing" } },
    "unknown policy": { pol: { magic: "yes" } },
    "comeback path when healthy": { path: "shadow" },
    "extra field": { list: [], cheat: 1 },
    "list not an array": { list: "invest" },
    "orders not an object": "invest farms",
    "null order": { list: [null] },
    "two Mission steps": { list: [{ type: "mission" }, { type: "mission" }] },
    "two leaders": { list: [{ type: "recruit" }, { type: "recruit" }] }
  };
  Object.keys(bads).forEach((name) => {
    const v = S.validateOrders(st, "newyork", bads[name]);
    check(!v.ok, "bad order was accepted: " + name);
  });
  // 3b. Many picks of one tab (with Extra hands for them), the same sector twice at rising prices, tier requirements
  const rich = JSON.parse(JSON.stringify(st)), ny = IDS.indexOf("newyork");
  rich.c[ny].coin = 500; rich.c[ny].sl = 12; S.openAll(rich, "newyork");
  rich.c[ny].g = [50, 0, 99, 0, 30, 30];      // chunk 4: a full storehouse, so this asks about an order limit and not about the buying limit
  const lvl0 = rich.c[ny].s.slice();
  const many = ["farms", "lumber", "fisheries", "mills", "trading", "schools", "militia", "farms", "lumber"].map((s) => ({ type: "invest", sector: s }));
  const vm = S.validateOrders(rich, "newyork", { list: many.concat([{ type: "muster" }, { type: "petition" }]) });
  check(vm.ok, "with enough Extra hands, a long affordable list was refused (" + vm.errors.join("; ") + ")");
  const flat = JSON.parse(JSON.stringify(rich)); flat.c[ny].s[0] = 0; flat.c[ny].g = st.c[ny].g.slice();       // farms from level 0: levels 1 and 2 are both tier 1
  const once = S.validateOrders(flat, "newyork", { list: [{ type: "invest", sector: "farms" }] }).cost;
  flat.c[IDS.indexOf("newyork")].sl = 1;     // a second building in one year takes an Extra hand
  const tw = S.validateOrders(flat, "newyork", { list: [{ type: "invest", sector: "farms" }, { type: "invest", sector: "farms" }] });
  const twice = tw.cost;
  check(tw.ok, "the same sector twice in one year was refused (" + tw.errors.join("; ") + ")");
  check(twice > 2 * once - 1e-6 && twice > once, "the same sector twice should cost more than two of the first (" + once + " vs " + twice + ")");
  const LI = S.legalOrders(rich, "newyork");
  check(S.legalOrders(st, "newyork").slots === 0 && LI.missionSlot === 1, "a colony starts with no Extra hands");
  LI.invest.forEach((e) => { if (e.level < S.sectorMax(IDS.length ? R.SECTORS.findIndex((x) => x.id === e.sector) : 0)) check(e.tier && e.tier.of >= 2 && e.tier.name && Array.isArray(e.needs) && Array.isArray(e.nextNeeds), "invest entry lacks tier info: " + e.sector); });
  // tier requirement: a colony with no lumber camp cannot start a boatyard; a draft with the camp first can
  const poor = JSON.parse(JSON.stringify(rich)); poor.c[ny].s[3] = 0; poor.c[ny].s[4] = 0;
  const ship = S.legalOrders(poor, "newyork").invest.filter((e) => e.sector === "shipyards")[0];
  check(!ship.legal && /lumber camp/.test(ship.why), "a shipyard without a lumber camp should say 'Needs a lumber camp' (" + ship.why + ")");
  check(!S.validateOrders(poor, "newyork", { list: [{ type: "invest", sector: "shipyards" }] }).ok, "a boatyard without a lumber camp was accepted");
  check(S.validateOrders(poor, "newyork", { list: [{ type: "invest", sector: "lumber" }, { type: "invest", sector: "shipyards" }] }).ok, "lumber then boatyard in one draft was refused");
  // every tier table row is well formed and the counts match the owner's ruling
  const want = { lumber: 3, mills: 2, plantations: 3, farms: 3, fisheries: 3, shipyards: 3, trading: 3, schools: 4, militia: 4 };
  R.SECTORS.forEach((sec) => {
    const ts = R.TIERS[sec.id];
    check(ts && ts.length === want[sec.id], sec.id + " should have " + want[sec.id] + " tiers");
    let next = 1;
    ts.forEach((tr) => { check(tr.name && tr.what && tr.levels[0] === next && tr.levels[1] >= tr.levels[0] && Array.isArray(tr.needs), sec.id + " tier row is malformed: " + tr.name); next = tr.levels[1] + 1; });
    check(next - 1 <= R.SECTOR_MAX_LEVEL, sec.id + " goes above SECTOR_MAX_LEVEL");
  });
  check(!S.validateOrders(st, "narnia", { list: [] }).ok, "an unknown colony was accepted");
  check(!S.validateOrders(st, "newyork", null).ok, "null orders were accepted");
  check(S.validateOrders(S.openAll(JSON.parse(JSON.stringify(st)), "newyork"), "newyork", { pol: { tax: "low" }, list: [{ type: "petition" }, { type: "mission" }] }).ok, "a good order was rejected");
  // resolving a bad order never crashes and never changes the input state
  const before = S.snapshot(st);
  const rr = S.resolveYear(st, { newyork: { list: [{ type: "conquer" }] } });
  check(S.snapshot(st) === before, "resolveYear changed the state it was given");
  check(rr.events.newyork.some((t) => t.indexOf("not accepted") >= 0), "a rejected order did not get a plain-language note");

  // 4. All four endings reachable: scenarios where every colony follows one plan, over a few seeds
  const found = {}, sample = {};
  const scenarios = [{ name: "computers only" }].concat(STRATEGY_NAMES.map((n) => ({ name: "all-" + n, allUse: n })));
  scenarios.forEach((sc) => {
    for (let seed = 1; seed <= 3; seed++) {
      const g = playGame(S, seed * 31, {}, { allUse: sc.allUse });
      const e = g.final.ending; found[e] = (found[e] || 0) + 1; sample[e] = sample[e] || sc.name;
      g.problems.forEach((p) => check(false, sc.name + ": " + p));
    }
  });
  Object.keys(R.ENDINGS).forEach((e) => check(found[e] > 0, "the ending '" + e + "' was not reached in any scenario (found: " + JSON.stringify(found) + ")"));

  // 5. Final ranking: a colony that loses everything still finishes and can climb
  let climbs = 0, tried = 0, notes = [];
  Array.from({ length: 18 }, (_, k) => k + 3).forEach((seed) => {
    const id = IDS[(seed * 3) % NUM];
    const g = playGame(S, seed, {}, { ruin: { id: id, year: 1766 } });
    g.problems.forEach((p) => check(false, "ruined colony game: " + p));
    check(g.state.year === R.VOTE_YEAR && g.final.scores.length === NUM, "a ruined colony stopped the game");
    const row = g.final.scores.filter((r) => r.id === id)[0];
    tried++; if (g.ruinRank - row.rank >= 2) climbs++;
    notes.push(id + " " + g.ruinRank + "->" + row.rank);
    check(row.total > 0, "a ruined colony ended with no Legacy at all");
  });
  check(climbs * 3 >= tried, "ruined colonies do not climb back up the ranking (" + climbs + " of " + tried + " climbed 2 or more ranks: " + notes.join(", ") + ")");

  // 6. Tie-break rule: equal Legacy, fewer towns ranks first
  const tie = JSON.parse(JSON.stringify(S.finalVote(S.newGame(9, {}), null).state));
  const A = JSON.parse(JSON.stringify(tie.c[0])), B = JSON.parse(JSON.stringify(tie.c[1]));
  B.s = A.s.slice(); B.g = A.g.slice(); ["coin", "gw", "pat", "con", "def", "sus", "fav", "svc", "inf", "ms", "ldr", "inv", "mi"].forEach((k) => { B[k] = A[k]; });
  B.pop = A.pop * 2; B.p0 = A.p0 * 2; B.w0 = A.w0; B.st = 0; A.st = 0; B.path = 0; A.path = 0;
  A.pol = A.pol.map(() => 0); B.pol = B.pol.map(() => 0);      // chunk 4: held goods are valued by the people's needs, so both sell here
  tie.c[0] = A; tie.c[1] = B;
  const tr = S.finalScores(tie).scores;
  const rowA = tr.filter((r) => r.id === IDS[0])[0], rowB = tr.filter((r) => r.id === IDS[1])[0];
  check(Math.abs(rowA.total - rowB.total) < 1e-6 && rowA.towns < rowB.towns, "tie-break test setup went wrong");
  check(rowA.rank < rowB.rank, "tie-break: the colony with fewer towns should rank first");

  // 7. Forecast and comeback safeguards
  const fc = S.forecast(S.newGame(2, {}));
  check(!!fc.ending && fc.notes instanceof Array, "forecast should name an ending and give notes");
  let sus = S.newGame(5, { humans: ["massachusetts"] });
  sus = JSON.parse(JSON.stringify(sus)); sus.c[1].st = 1;
  check(S.validateOrders(sus, "massachusetts", { path: "shadow", list: [] }).ok, "a suspended colony should be able to pick Shadow Assembly");
  const after = S.resolveYear(sus, { massachusetts: { path: "shadow", list: [] } }).state;
  check(after.c[1].path === 1 && after.c[1].pu === 1, "comeback path was not recorded");
  check(!S.validateOrders(after, "massachusetts", { path: "loyalist", list: [] }).ok, "a comeback path was allowed twice");

  // THE YEARLY REPORT (Phase 0). resolveYear also returns { report }: per colony, the Coin lines the year computed and the goods
  // made and used. It is only ever written to, so it must not change the game. This guards three promises over full games:
  //  1. the report is there for all 13 colonies and the state does not carry it (the save stays the same size);
  //  2. the lines ADD UP: start Coin + every Coin line = end Coin (so the Treasury card never shows numbers that do not reconcile);
  //  3. the year is still deterministic: the same state and orders give the same state again.
  // (When the report was added, 8 full games were also compared line by line with the engine as it was before: identical.)
  [3, 17, 52].forEach((seed) => {
    let s = S.newGame(seed, { humans: ["virginia"] });
    for (let y = 1763; y <= 1775; y++) {
      const orders = {};
      IDS.forEach((id) => { orders[id] = S.computerOrders(s, id); });
      const r = S.resolveYear(s, orders), again = S.resolveYear(s, orders);
      check(S.snapshot(r.state) === S.snapshot(again.state), "the same year played twice gave different states (" + seed + ", " + y + ")");
      check(!("report" in r.state) && Object.keys(r.state).join() === Object.keys(s).join(), "the report leaked into the state");
      check(Object.keys(r.report).join() === IDS.join(), "the report should cover all 13 colonies, north to south");
      IDS.forEach((id, i) => {
        const rep = r.report[id], coinLines = rep.lines.filter((l) => l.coin), sum = coinLines.reduce((t, l) => t + l.amount, 0);
        check(Math.abs(rep.coinStart + sum - rep.coinEnd) < 0.05 + 0.005 * coinLines.length, "ledger lines do not add up for " + id + " in " + y + ": " + rep.coinStart + " + " + sum + " vs " + rep.coinEnd);
        check(Math.abs(rep.coinEnd - r.state.c[i].coin) < 0.006, "the report's end Coin differs from the state for " + id);
        // The storehouse adds up for every good: made + bought - used - sold - taken (by Britain) + traded - lost (over the cap) = change in stock.
        // ("used" already counts goods that were bought and then used, so a shortfall year no longer looks too low.)
        R.GOODS.forEach((gd, gi) => {
          const g = rep.goods[gd.id], change = r.state.c[i].g[gi] - s.c[i].g[gi], sum = g.made + g.bought - g.used - g.sold - g.taken + g.traded - g.lost;
          check(Math.abs(change - sum) < 0.1, "storehouse does not add up for " + gd.id + " in " + id + " " + y + ": stock moved " + change + " but the lines give " + sum);
          check(g.ordered >= 0 && g.ordered <= g.used + 1e-9 + Math.max(0, -g.traded) + R.DEAL_MAX_UNITS * R.DEAL_MAX_PER_YEAR, "ordered goods exceed used/given for " + gd.id);   // (chunk F: with deals now common, a good given in one deal can come back in another, so the net 'traded' can be positive while 'ordered' still counts the gift)
        });
        R.GOODS.forEach((gd) => { const g = rep.goods[gd.id]; check(g && g.made >= 0 && g.used >= 0 && g.sold >= 0 && g.bought >= 0, "bad goods line " + gd.id + " for " + id); });
      });
      s = r.state;
    }
  });

  // 12. Engine review fixes: the draft's honest costs (see validateOrders in sim.js).
  {
    const IMPI = R.GOODS.map((g) => g.id).indexOf("imports"), TIMBI = R.GOODS.map((g) => g.id).indexOf("timber");
    const POLB = R.POLICY_KEYS.indexOf("boycott");
    check(IMPI >= 0 && TIMBI >= 0 && POLB >= 0, "test setup: good or policy ids changed");
    // A state at a chosen year, played forward by the computers, then cloned so each check starts fresh.
    function stateAt(year, seed) {
      let s = S.newGame(seed, { humans: [] });
      while (s.year < year) { const o = {}; IDS.forEach((id) => { o[id] = S.computerOrders(s, id); }); s = S.resolveYear(s, o).state; }
      return JSON.parse(JSON.stringify(s));
    }
    // 12a. Boycott + the same sector twice: the second level needs Imported Goods the first already used.
    {
      const s = stateAt(1765, 5), vi = IDS.indexOf("virginia"), c = s.c[vi];
      c.coin = 500; c.pol[POLB] = 1;
      const sector = R.SECTORS.map((x) => x.id).find((id) => {
        const k = R.SECTORS.map((x) => x.id).indexOf(id), ic = S.investQuote(s, "virginia", id), t2 = JSON.parse(JSON.stringify(s));
        t2.c[vi].g[IMPI] = ic.goods[IMPI];
        return ic.goods[IMPI] > 0 && S.validateOrders(t2, "virginia", { list: [{ type: "invest", sector: id }] }).ok;
      });
      check(!!sector, "test setup: found no sector that uses Imported Goods and is open in 1765");
      if (sector) {
        c.g[IMPI] = S.investQuote(s, "virginia", sector).goods[IMPI];
        check(S.validateOrders(s, "virginia", { list: [{ type: "invest", sector }] }).ok, "one order with exactly enough Imported Goods should be fine under the boycott");
        check(!S.validateOrders(s, "virginia", { list: [{ type: "invest", sector }, { type: "invest", sector }] }).ok, "a second order for the same sector must be refused: the first used the only Imported Goods");
      }
    }
    // 12b. Accepted orders build: Coin exactly equal to the validated cost, goods all bought, nine orders.
    {
      const s = stateAt(1768, 6), id = "massachusetts", ci = IDS.indexOf(id), c = s.c[ci];
      c.coin = 5000; c.g = c.g.map(() => 0); c.sl = 12;
      const gentle = R.BUY_LIMIT; R.BUY_LIMIT = { base: 500, perTrading: 0 };      // chunk 4: this asks about prices, so the buying limit is out of the way (tools/tests/goods.js tests it)
      const list = [];
      for (let rep = 0; rep < 2; rep++) R.SECTORS.forEach((sec) => {
        if (list.length < 9 && S.validateOrders(s, id, { list: list.concat([{ type: "invest", sector: sec.id }]) }).ok) list.push({ type: "invest", sector: sec.id });
      });
      check(list.length >= 6, "test setup: wanted a long list of building orders, got " + list.length);
      const v = S.validateOrders(s, id, { list });
      c.coin = v.cost;
      check(S.validateOrders(s, id, { list }).ok, "the exact-Coin draft should validate");
      const before = c.s.reduce((a, b) => a + b, 0), o = {}; IDS.forEach((x) => { o[x] = x === id ? { list } : S.computerOrders(s, x); });
      const r = S.resolveYear(s, o).state, after = r.c[ci].s.reduce((a, b) => a + b, 0);
      check(after - before === list.length, "orders accepted at their exact validated cost should all build: " + (after - before) + " of " + list.length);
      R.BUY_LIMIT = gentle;
    }
    // 12c. Goods given away in a deal are gone before the building is built.
    {
      const s = stateAt(1767, 7), id = "virginia", c = s.c[IDS.indexOf(id)];
      c.g = c.g.map(() => 0); c.g[TIMBI] = 10; c.coin = 500;
      c.s[4] = 0; if (!c.s[3]) c.s[3] = 1;                       // a first boatyard needs only a lumber camp (the computers build differently since chunk F, so set the stage)
      const shipyards = { type: "invest", sector: "shipyards" }, solo = S.validateOrders(s, id, { list: [shipyards] });
      check(solo.ok && solo.cost > 0, "test setup: a shipyard alone should validate");
      c.coin = solo.cost + 0.01;
      const deal = { type: "deal", with: "maryland", give: { good: "timber", amount: 10 }, get: { good: "provisions", amount: 10 } };
      check(S.validateOrders(s, id, { list: [shipyards] }).ok, "the shipyard should be affordable with its Timber in the storehouse");
      check(!S.validateOrders(s, id, { list: [deal, shipyards] }).ok && !S.validateOrders(s, id, { list: [shipyards, deal] }).ok, "Timber given in a deal must not also count toward the shipyard");
    }
    // 12d. No computer colony loses its whole year: if it can afford a building above its reserve, its list is not empty.
    [11, 12, 13].forEach((seed) => {
      let s = S.newGame(seed, { humans: [] });
      while (s.year <= R.YEAR_END) {
        const o = {};
        IDS.forEach((id, i) => {
          o[id] = S.computerOrders(s, id);
          const c = s.c[i], reserve = R.PERSONALITIES[s.pers[i]].reserve, L = S.legalOrders(s, id), boycotting = o[id].pol && o[id].pol.boycott === "join" && R.BOYCOTT_YEARS.indexOf(s.year) >= 0;
          const could = L.invest.some((e) => e.legal && e.cost <= c.coin - reserve - 1e-9 && !(boycotting && e.goods[IMPI] > c.g[IMPI]));
          if (could && !c.st) check(o[id].list.length > 0, "a computer colony ended " + s.year + " with no orders though it could afford a building: " + id + " seed " + seed);
        });
        s = S.resolveYear(s, o).state;
      }
    });
  }

  // 13. Chunk F: building matters, and deals are possible from this year's expected surplus.
  {
    check(R.BUILDING_VALUE >= 1 && R.COST_GROWTH <= 0.4, "chunk F: buildings should count at full value and levels should not get dear too fast");
    const nothing = playPlan(7, "virginia", "do-nothing"), builder = playPlan(7, "virginia", "builder");
    check(builder.total - nothing.total >= 15, "chunk F: a builder should beat doing nothing by a clear margin (" + builder.total + " vs " + nothing.total + ")");
    let s2 = S.newGame(7, { humans: [] });
    for (let k = 0; k < 2; k++) { const o = {}; IDS.forEach((id) => { o[id] = S.computerOrders(s2, id); }); s2 = S.resolveYear(s2, o).state; }
    const offers = S.legalOrders(s2, "virginia").deals.filter((d) => d.legal);
    check(offers.length > 0, "chunk F: with nearly empty storehouses there should still be deal offers from expected surplus");
    if (offers.length) {
      const d = offers[0], v = S.validateOrders(s2, "virginia", { list: [{ type: "deal", with: d.with, give: d.give, get: d.get }] });
      check(v.ok, "chunk F: an offered deal should validate (" + v.errors.join("; ") + ")");
    }
  }

  // 14. Chunk I: sell or hold. Old saves keep today's behaviour; holding keeps goods but has a price; the market and deal answers are honest.
  {
    const PK = R.POLICY_KEYS, TIM = R.GOODS.findIndex((g) => g.id === "timber"), PRV = 0, CSH = 1, hk = (id) => PK.indexOf("hold_" + id);
    check(PK.length === 14 && PK[13] === "focus" && R.POLICY_NAMES.hold_timber.join() === "sell,keep,hold" && R.POLICY_DEFAULT.hold_timber === 0, "chunk I: six sell-or-hold laws that default to sell");
    // an old save has only seven laws: upgrade pads them with 'sell' and the year plays exactly as a fresh game does
    const play2 = (state) => { let s3 = JSON.parse(JSON.stringify(state)); for (let k = 0; k < 3; k++) { const o = {}; IDS.forEach((id) => { o[id] = S.computerOrders(s3, id); }); s3 = S.resolveYear(s3, o).state; } return s3; };
    const fresh = S.newGame(11, { humans: [] });
    check(fresh.c[0].pol[hk("timber")] === 1 && fresh.c[0].pol[hk("cash")] === 0, "chunk 4: a new game keeps Timber and sells cash crops");
    fresh.c.forEach((c) => { for (let n = 7; n < 13; n++) c.pol[n] = 0; });      // chunk 4: new games keep goods, so compare with one set to the old rule
    const old = JSON.parse(JSON.stringify(fresh));
    old.c.forEach((c) => { c.pol = c.pol.slice(0, 7); }); delete old.mk;
    S.upgrade(old);
    check(old.c.every((c) => c.pol.length === PK.length && c.pol.slice(7).every((x) => x === 0)) && Array.isArray(old.mk), "chunk I: an old save is padded with sell and gets a market record");
    check(S.snapshot(play2(old)) === S.snapshot(play2(fresh)), "chunk I: an old save plays the same as a new game on the old rule");
    check(S.snapshot(play2(fresh)) === S.snapshot(play2(fresh)), "chunk I: sell-or-hold stays deterministic");
    // validation: only the three words are allowed
    check(S.validateOrders(fresh, "virginia", { pol: { hold_timber: "hold" } }).ok && !S.validateOrders(fresh, "virginia", { pol: { hold_timber: "maybe" } }).ok && !S.validateOrders(fresh, "virginia", { pol: { hold_gold: "hold" } }).ok, "chunk I: bad sell-or-hold orders are rejected");
    // one year, sell against hold: holding keeps the goods and takes less Coin in
    const base = S.newGame(5, { humans: ["virginia"] });
    base.c[IDS.indexOf("virginia")].g[CSH] = 30; base.c[IDS.indexOf("virginia")].g[TIM] = 25;
    const yr = (pol) => { const o = {}; IDS.forEach((id) => { o[id] = id === "virginia" ? { pol: pol, list: [] } : S.computerOrders(base, id); }); return S.resolveYear(base, o); };
    const sellR = yr({}), holdR = yr({ hold_cash: "hold", hold_timber: "keep" }), vi = IDS.indexOf("virginia");
    check(holdR.state.c[vi].g[CSH] > sellR.state.c[vi].g[CSH] + 10 && holdR.state.c[vi].coin < sellR.state.c[vi].coin, "chunk I: holding cash crops keeps them in the storehouse and earns less Coin now");
    check(holdR.state.c[vi].g[TIM] >= S.rules.RESERVE_FLOOR[TIM] - 1e-6 && holdR.state.c[vi].g[TIM] >= sellR.state.c[vi].g[TIM], "chunk I: 'keep' holds at least the reserve");
    // the price of holding: Food rots, raids take held goods, and held goods count at market price less the storage discount
    const food = S.newGame(5, { humans: ["virginia"] }); food.c[vi].g[PRV] = 60;
    const foodY = (pol) => { const o = {}; IDS.forEach((id) => { o[id] = id === "virginia" ? { pol: pol, list: [] } : S.computerOrders(food, id); }); return S.resolveYear(food, o); };
    const heldF = foodY({ hold_provisions: "hold" });
    check(heldF.events.virginia.some((e) => /spoiled/.test(e)), "chunk I: held Food spoils and the report says so");
    const raidS = S.newGame(5, { humans: ["virginia"] }); raidS.c[vi].g[CSH] = 30; raidS.c[vi].fp = 10;
    const raidY = (() => { const o = {}; IDS.forEach((id) => { o[id] = id === "virginia" ? { pol: { hold_cash: "hold" }, list: [] } : S.computerOrders(raidS, id); }); return S.resolveYear(raidS, o); })();
    check(raidY.events.virginia.some((e) => /Raiders carried off/.test(e)), "chunk I: held goods are raided when Frontier Peace is low");
    const w1 = S.newGame(5, { humans: ["virginia"] }), c1 = w1.c[vi]; c1.g[CSH] = 20;
    const wSell = S.wealthValue(c1, w1); c1.pol[hk("cash")] = 2;
    const wHold = S.wealthValue(c1, w1), mkt = S.goodPrice(w1, "cash");
    check(wHold < wSell + 1e-9 || mkt > R.GOODS[CSH].basePrice, "chunk I: held goods never count for more than their market price");
    check(Math.abs(wHold - (wSell - 20 * R.GOODS[CSH].basePrice + 20 * mkt * (1 - R.STORAGE_DISCOUNT))) < 1e-6, "chunk I: held goods count at market price less the storage discount");
    // the market strip
    const mk = S.marketReport(base);
    check(mk.length === 6 && mk.every((m) => ["cheap", "fair", "dear"].indexOf(m.level) >= 0 && typeof m.hint === "string" && m.rung >= 0 && m.rung <= 7), "chunk I: the market strip has a rung, a word and a hint for every good");
    const crowded = S.newGame(5, {}); crowded.mk[0] = [9, 200]; crowded.pr[0] = 1;
    check(S.marketReport(crowded)[0].crowded && S.marketReport(crowded)[0].level === "cheap" && /colonies sold/.test(S.marketReport(crowded)[0].note), "chunk I: the strip says when several colonies sold the same good");
    const afterY = sellR.state.mk; check(afterY[0][0] >= 1 && afterY[0][1] > 0, "chunk I: the year records who sold what");
    // deal answers: what the card promises is what happens (computers answer by one fixed rule)
    let promised = 0, kept = 0;
    [3, 7].forEach((seed) => {
      let g = S.newGame(seed, { humans: ["virginia"] });
      for (let k = 0; k < 3; k++) { const o = {}; IDS.forEach((id) => { o[id] = id === "virginia" ? { list: [] } : S.computerOrders(g, id); }); g = S.resolveYear(g, o).state; }
      S.legalOrders(g, "virginia").deals.filter((d) => d.legal).forEach((d) => {
        const ans = S.dealAnswer(g, "virginia", d); if (ans.accept === null) return;
        const o = {}; IDS.forEach((id) => { o[id] = id === "virginia" ? { list: [{ type: "deal", with: d.with, give: d.give, get: d.get }] } : { list: [] }; });
        const r = S.resolveYear(g, o), done = r.events.virginia.some((e) => /^Trade with /.test(e)), refused = r.events.virginia.some((e) => /did not agree|fell through/.test(e));
        if (ans.accept) { promised++; if (done) kept++; } else check(!done, "chunk I: a deal marked 'would refuse' must not go through (" + ans.text + ")");
        check(typeof ans.text === "string" && ans.text.length > 5 && /Swap /.test(d.text), "chunk I: every deal has plain words and an answer");
      });
    });
    check(promised > 0 && kept === promised, "chunk I: every deal marked 'would accept' goes through (" + kept + " of " + promised + ")");
    // computers use the new laws
    const cp = S.computerOrders(base, "newyork");
    check(Object.keys(cp.pol).some((k) => k.indexOf("hold_") === 0), "chunk I: computers choose sell, keep or hold for their goods");
  }

  if (failures) { print("Dawn of Liberty sim: FAILED (" + failures + " problems)"); return; }
  print("Dawn of Liberty sim: ok");
}

// Load a changed copy of the engine into its own global object (used only to prove the guards above can fail).
function mutantSim(sourceText) {
  const g = createGlobalObject();
  g.loadString(SRC_RULES);
  g.loadString(sourceText);
  return g.DolSim;
}

// ---------------------------------------------------------------------------------------------------------------
// MEASURE MODE
function pct(x, n) { return (100 * x / Math.max(1, n)).toFixed(1) + "%"; }
function measure(n) {
  const rnd = lcg(2024);
  const fair = 1 / NUM, flags = [];
  print("DAWN OF LIBERTY balance report: " + n + " games per strategy (one robot seat, twelve computer colonies), fair share of wins = " + pct(1, NUM));
  print("");
  const t0 = Date.now();
  const rows = [];
  STRATEGY_NAMES.forEach((name) => {
    let wins = 0, rankSum = 0, spread = 0, scoreSum = 0, medianPts = 0;
    const endings = {}, seatWins = {};
    for (let g = 0; g < n; g++) {
      const seed = 1 + Math.floor(rnd() * 1e6), seat = IDS[Math.floor(rnd() * NUM)];
      const r = playGame(S, seed, { [seat]: name });
      if (r.problems.length) { print("PROBLEM in " + name + " game " + seed + ": " + r.problems[0]); failures++; }
      const row = r.final.scores.filter((x) => x.id === seat)[0];
      if (row.rank === 1) { wins++; seatWins[seat] = (seatWins[seat] || 0) + 1; }
      rankSum += row.rank; scoreSum += row.total;
      spread += r.final.scores[0].total - r.final.scores[NUM - 1].total;
      endings[r.final.ending] = (endings[r.final.ending] || 0) + 1;
    }
    rows.push({ name: name, wins: wins, avgRank: rankSum / n, spread: spread / n, endings: endings, avgScore: scoreSum / n });
    if (wins / n > 2 * fair) flags.push("DOMINANT: " + name + " wins " + pct(wins, n) + " of games (more than 2x the fair " + pct(1, NUM) + ")");
  });
  print("strategy         win rate   avg rank   avg score   1st-13th gap   endings (Declaration / Divided / Olive / Peace)");
  rows.forEach((r) => {
    const e = r.endings;
    print((r.name + "                ").slice(0, 16) + " " + (pct(r.wins, n) + "       ").slice(0, 9) + "  " + r.avgRank.toFixed(2) + "       " + r.avgScore.toFixed(0) + "         " + r.spread.toFixed(0) +
      "             " + pct(e.declaration || 0, n) + " / " + pct(e.divided || 0, n) + " / " + pct(e.olive || 0, n) + " / " + pct(e.peace || 0, n));
  });
  const bal = rows.filter((r) => r.name === "balanced")[0];
  if (bal.wins / n < 0.5 * fair) flags.push("WEAK: balanced wins only " + pct(bal.wins, n) + " (below half the fair share)");

  // Computers only. First the default line-up (each colony keeps its historical personality; only the seeded 1763 mood and the
  // news cards differ between games), then the personalities dealt out again in seeded shuffles, to see whether each colony is fair apart from its history.
  const hn = Math.max(n * 2, 200), histEnd = {}, histWins = {};
  let histYes = 0;
  for (let g = 0; g < hn; g++) {
    const r = playGame(S, 900000 + Math.floor(rnd() * 1e6), {});
    histEnd[r.final.ending] = (histEnd[r.final.ending] || 0) + 1; histYes += r.final.yes;
    histWins[r.final.scores[0].id] = (histWins[r.final.scores[0].id] || 0) + 1;
  }
  print("");
  print("DEFAULT HISTORY LINE-UP, computers only (" + hn + " games): endings Declaration " + pct(histEnd.declaration || 0, hn) + ", Divided " + pct(histEnd.divided || 0, hn) +
    ", Olive Branch " + pct(histEnd.olive || 0, hn) + ", King's Peace " + pct(histEnd.peace || 0, hn) + "; average yes votes " + (histYes / hn).toFixed(1));
  print("  winners: " + Object.keys(histWins).sort((a, b) => histWins[b] - histWins[a]).map((id) => id + " " + pct(histWins[id], hn)).join(", "));
  Object.keys(histWins).forEach((id) => { if (histWins[id] / hn > 2.5 * fair) flags.push("COLONY: " + id + " wins " + pct(histWins[id], hn) + " of default computers-only games (far above a fair " + pct(1, NUM) + ")"); });
  if ((histEnd.declaration || 0) < Math.max(histEnd.divided || 0, histEnd.olive || 0, histEnd.peace || 0)) flags.push("ENDINGS: Declaration Day is not the most common ending in default computers-only play");
  const cn = Math.max(n * 3, 300), colonyWins = {}, persWins = {}, persGames = {}, endings = {}, rankSums = {}, scoreSums = {}, lastWins = {};
  for (let g = 0; g < cn; g++) {
    const seed = 500000 + Math.floor(rnd() * 1e6);
    const r = playGame(S, seed, {}, { shuffle: true });
    const first = r.final.scores[0], last = r.final.scores[NUM - 1];
    colonyWins[first.id] = (colonyWins[first.id] || 0) + 1; lastWins[last.id] = (lastWins[last.id] || 0) + 1;
    const pn = r.state.pers[first.index]; persWins[pn] = (persWins[pn] || 0) + 1;
    r.state.pers.forEach((p) => { persGames[p] = (persGames[p] || 0) + 1; });
    endings[r.final.ending] = (endings[r.final.ending] || 0) + 1;
    r.final.scores.forEach((x) => { rankSums[x.id] = (rankSums[x.id] || 0) + x.rank; scoreSums[x.id] = (scoreSums[x.id] || 0) + x.total; });
  }
  print("");
  print("ALL COMPUTERS, personalities shuffled (" + cn + " games): endings Declaration " + pct(endings.declaration || 0, cn) + ", Divided " + pct(endings.divided || 0, cn) +
    ", Olive Branch " + pct(endings.olive || 0, cn) + ", King's Peace " + pct(endings.peace || 0, cn));
  print("colony           history         wins     avg rank   avg score   finishes last");
  IDS.forEach((id, i) => {
    const w = colonyWins[id] || 0;
    print((id + "               ").slice(0, 16) + " " + (R.COLONIES[i].personality + "              ").slice(0, 15) + " " + (pct(w, cn) + "        ").slice(0, 8) + " " + (rankSums[id] / cn).toFixed(2) + "       " + (scoreSums[id] / cn).toFixed(0) + "         " + pct(lastWins[id] || 0, cn));
    if (w / cn > 2.5 * fair) flags.push("COLONY: " + id + " wins " + pct(w, cn) + " of shuffled all-computer games (far above a fair " + pct(1, NUM) + ")");
  });
  print("personality win rate per seat (fair = " + pct(1, NUM) + "): " + Object.keys(persGames).map((p) => p + " " + pct(persWins[p] || 0, persGames[p])).join(", "));
  Object.keys(persGames).forEach((p) => { if ((persWins[p] || 0) / persGames[p] > 2.5 * fair) flags.push("PERSONALITY: " + p + " wins far more than its fair share"); });
  ["declaration", "divided", "olive", "peace"].forEach((e) => { let any = 0; rows.forEach((r) => { any += r.endings[e] || 0; }); if (any + (endings[e] || 0) + (histEnd[e] || 0) === 0) flags.push("ENDINGS: " + e + " never happened"); });
  print("");
  print(flags.length ? "FLAGS:\n  " + flags.join("\n  ") : "FLAGS: none");
  print("(took " + ((Date.now() - t0) / 1000).toFixed(0) + " seconds)");
}

// ---------------------------------------------------------------------------------------------------------------
// PLANS MODE: human-like strategies for ONE seat against the twelve computers (chunk F). Each plan builds a year's orders from the
// engine's own legal list, the way a person at the desks would. It prints final points and rank per plan, averaged over seeds.
//   jsc tools/tests/sim.js -- "$PWD" plans [seeds]        (Virginia seed 7 alone, then seeds 1..N in five colonies)
const PLAN_NAMES = ["do-nothing", "builder", "four-cheap", "builder+four", "builder+three", "patriot", "merchant", "boycott only", "invite only", "mission only", "muster only", "west only", "smuggle only", "deals only", "hold only", "merchant+hold", "aid only", "venture only", "bounty only", "builder+hints", "everything", "everything+crown", "chain", "west+build", "two ventures", "builder+aid"];
const SINGLES = ["boycott only", "invite only", "mission only", "muster only", "west only", "smuggle only", "deals only", "hold only", "aid only", "venture only"];
// The seven human-like PLANS (chunk J, the plan section of docs/decisions/2026-12-28-next-phase-plan.md), judged in the second table:
// each against twelve computers in six seats, by points, average rank, share in the top half and share of games won.
const SEVEN = ["do-nothing", "builder", "merchant", "courtier", "patriot", "statesman", "grower", "frontiersman", "everything", "tabs, build first", "tabs, no plan"];
// "everything" (Fun Tester, chunks I to K) is the do-it-all stack, not a named plan: it is measured so it can never hide again.
// Spend spare Coin on buildings, best payback first: Coin and goods per level against the cost, as a person would reckon it.
// order (optional) limits the sectors and prefers the earlier ones.
function buildBest(state, id, list, pol, reserve, order, boost) {
  const c = state.c[IDS.indexOf(id)];
  const L = S.legalOrders(state, id);
  const cand = L.invest.filter((e) => e.legal && (!order || order.indexOf(e.sector) >= 0)).map((e) => {
    const k = R.SECTORS.findIndex((x) => x.id === e.sector), sec = R.SECTORS[k];
    let gain = sec.coin;
    for (let g = 0; g < R.GOODS.length; g++) gain += sec.out[g] * R.GOODS[g].basePrice;
    gain *= Math.pow(R.DIMINISHING, c.s[k]);
    gain -= sec.upkeep;
    const pref = order ? order.length - order.indexOf(e.sector) : 0;
    return { e: e, k: k, v: (gain / Math.max(1, e.cost)) * ((boost && boost[e.sector]) || 1) + pref * 0.01 };
  }).sort((a, b) => b.v - a.v);
  for (let round = 0; round < 2; round++) {       // a second round lets the same sector go up again within the year
    for (let n = 0; n < cand.length; n++) {
      const o = { type: "invest", sector: cand[n].e.sector };
      const trial = S.validateOrders(state, id, { pol: pol, list: list.concat([o]) });
      if (trial.ok && trial.cost <= c.coin - reserve) list.push(o);
    }
  }
}
// "<plan>+p0" to "<plan>+p3": the plan, but it also works toward the Trade road and buys up to that many rungs ("+powers" = all three).
function planOrdersFor(fullPlan, state, id) {
  const pw = /\+(powers|p[0-3]|d3)$/.exec(fullPlan), plan = pw ? fullPlan.slice(0, pw.index) : fullPlan, rungs = !pw ? 0 : pw[1] === "powers" ? 3 : pw[1] === "d3" ? 2 : +pw[1][1], deeds3 = !!pw && pw[1] === "d3";   // d3: rungs I and II, plus rung III's buildings without buying it
  const c = state.c[IDS.indexOf(id)], year = state.year, boy = R.BOYCOTT_YEARS.indexOf(year) >= 0;
  const list = [], L = S.legalOrders(state, id);
  // like a player, the robot cannot set a law that is still locked (chunk 3): it keeps what it has and does the key first
  const pol = new Proxy({}, { set: (t, k, v) => { if (!S.lawLock(state, id, k, v)) t[k] = v; return true; } });
  // a person opens the next order slot when an order they want has no room and the Coin is there
  const fits = (more) => S.validateOrders(state, id, { pol: pol, list: list.concat(more) }).ok;
  const add = (o) => { if (o.type === "aid" && o.to === "common" && o.amount > 5 && S.orderLock(state, id, o)) o = { type: "aid", to: "common", amount: 5 };      // the first gift is small (chunk 3)
    if (fits([o])) list.push(o); else if (!process_flags.noslot && o.type !== "invest" && fits([{ type: "slot" }, o])) list.push({ type: "slot" }, o); };
  const dealsNow = () => L.deals.filter((d) => d.legal).slice(0, 2).forEach((d) => add({ type: "deal", with: d.with, give: d.give, get: d.get }));
  const cheap = (which) => {
    if (which.indexOf("boycott") >= 0 && boy) pol.boycott = "join";
    if (which.indexOf("invite") >= 0 && L.recruit.legal) add({ type: "recruit" });
    if (which.indexOf("mission") >= 0) add({ type: "mission" });
    if (which.indexOf("muster") >= 0) add({ type: "muster" });
  };
  // a person's sell-or-hold: keep what the buildings burn, hold cash crops and furs while they are cheap
  const holdWise = () => { ["timber", "rum", "imports"].forEach((g) => { pol["hold_" + g] = "keep"; }); const mk = S.marketReport(state); ["cash", "furs"].forEach((g, n) => { if (mk[n === 0 ? 1 : 3].level === "cheap" && c.fp >= 40) pol["hold_" + g] = "hold"; }); };
  const ALL4 = ["boycott", "invite", "mission", "muster"];
  const reserve = 4;
  const act = (a) => { const x = L.acts.filter((q) => q.act === a)[0]; if (x && x.legal && !x.inPlace) add({ type: "act", act: a }); };
  const ventures = (n) => (L.ventures || []).filter((v) => v.legal && v.answer.accept === true).slice(0, n).forEach((v) => add({ type: "venture", with: v.with }));
  // THE HOME AND OVERSEAS GOODS, as a sensible person uses them (chunks 4 and 5): market days once there is Rum about, a shipment to London when Imported
  // Goods run short (more the year before a boycott you mean to join), and cash crop kept back for it. Food, Timber and Rum are kept by default.
  const goods = (joining) => {
    const impWant = c.pop * R.IMPORT_NEED * (joining && R.BOYCOTT_YEARS.indexOf(year + 1) >= 0 ? R.LONDON.stockYears : R.LONDON.years) - c.g[5];
    if (c.g[4] >= 2 || c.s[5] > 0) act("market");
    if (impWant >= 1 && year < 1774) pol.hold_cash = "keep";
    if (impWant >= 1 && L.london.max >= 1) add({ type: "london", amount: Math.min(L.london.max, Math.ceil(impWant / L.london.perUnit)) });
  };
  if (["builder", "builder+hints", "builder+aid", "two ventures", "west+build", "chain", "everything", "everything+crown", "builder+four", "builder+three", "merchant", "merchant+hold", "statesman", "grower", "frontiersman", "patriot", "courtier", "everything+jobs"].indexOf(plan) >= 0) goods(plan === "patriot" || plan === "statesman");
  const BUILD_ALL = ["farms", "plantations", "fisheries", "lumber", "shipyards", "mills", "trading", "schools", "militia"];
  // THE DO-EVERYTHING STACK: the builder plus the three free laws, invite, Mission, muster, two swaps and paper money (and, "+crown", obey, petition, grant).
  const stack = (crown) => {
    pol.land = "strict"; pol.west = "push"; pol.tol = "open";
    if (crown) { pol.stance = "comply"; add({ type: "petition" }); act("grant"); }
    act("paper"); cheap(["invite", "mission", "muster"]); dealsNow();
    buildBest(state, id, list, pol, reserve);
  };
  // a person who does exactly what the market strip says
  const followHints = () => S.marketReport(state, IDS.indexOf(id)).forEach((m) => { if (pol.hold_cash === "keep" && m.good === "cash") return; pol["hold_" + m.good] = /^keep/.test(m.hint) ? "keep" : /^hold/.test(m.hint) ? "hold" : "sell"; });
  const tryJob = (id) => { const j = R.JOBS.filter((x) => x.id === id)[0]; if (j && L.jobs.some((x) => x.job === id && x.legal)) add({ type: "job", job: id }); };
  if (pw) {
    const offer = (L.powers || []).filter((x) => x.road === "trade")[0];
    if (offer && offer.rung <= rungs && offer.legal) {
      const o = { type: "power", road: "trade" };
      if (offer.route) o.route = offer.choices.filter((x) => !x.taken).sort((a, b) => b.extra - a.extra)[0].good;
      add(o);
    }
    // the deeds: two swaps, then a bigger trading house (and the shipyards a slipway needs)
    if ((c.sw || 0) < 2) { dealsNow(); ventures(1); }
    const k = (n) => R.SECTORS.findIndex((x) => x.id === n), owned = (c.pw && c.pw.trade) || 0;
    const want = (n) => add({ type: "invest", sector: n });
    if (rungs >= 0 && c.s[k("trading")] < 3) { if (c.s[k("trading")] >= 2 && c.s[k("shipyards")] < 1) want("shipyards"); want("trading"); }
    if (owned >= 2 && (rungs === 3 || deeds3) && c.s[k("shipyards")] < 3) { if (c.s[k("shipyards")] >= 2 && c.s[k("lumber")] < 3) { if (c.s[k("mills")] < 1) want("mills"); want("lumber"); } want("shipyards"); }
  }
  if (plan === "job:rally" || plan.indexOf("+job:rally") >= 0 || plan === "builder+boycott") { if (boy) pol.boycott = "join"; }
  if (plan.indexOf("job:scout") >= 0 || plan.indexOf("job:chain-land") >= 0 || plan === "builder+west") pol.west = "push";
  // the plain orders some jobs improve on, for comparison
  if (plan === "builder+petition" || plan === "builder+muster" || plan === "builder+aid10" || plan === "builder+resolves") {
    if (plan === "builder+petition") add({ type: "petition" }); else if (plan === "builder+muster") add({ type: "muster" }); else if (plan === "builder+aid10") add({ type: "aid", to: "common", amount: 10 }); else add({ type: "act", act: "resolves" });
    buildBest(state, id, list, pol, reserve);
  }
  if (plan === "petition only") add({ type: "petition" });
  if (plan === "builder+boycott" || plan === "builder+west") buildBest(state, id, list, pol, reserve);
  if (plan.indexOf("job:") >= 0) {      // "job:drill" alone, "builder+job:drill" with the builder
    tryJob(plan.split("job:")[1]);
    if (plan.indexOf("builder+") === 0) buildBest(state, id, list, pol, reserve);
  }
  // EVERY TAB (the plan's balance bars): something in each of the part tabs, in bar order, as far as the pot goes. "first" pays for the buildings before
  // anything else; "any" has no priorities and takes the first thing it can pay for in each tab, saving nothing.
  const everyTab = (buildingsFirst) => {
    const keep = buildingsFirst ? reserve : 0;
    const first = (orders) => { for (const o of orders) { const v = S.validateOrders(state, id, { pol: pol, list: list.concat([o]) }); if (v.ok && v.cost <= Math.max(0, c.coin - keep)) { list.push(o); return; } } };
    const inv = (sectors) => sectors.map((x) => ({ type: "invest", sector: x }));
    const acts = (ids) => ids.filter((a) => L.acts.some((q) => q.act === a && !q.inPlace && !q.veto)).map((a) => ({ type: "act", act: a }));
    const pw1 = (road) => L.powers.filter((x) => x.road === road && x.legal && !x.route).map((x) => ({ type: "power", road: road }));
    if (buildingsFirst) { first([{ type: "mission" }]); buildBest(state, id, list, pol, reserve); }
    [!buildingsFirst || c.coin < 30 ? acts(["paper", "loan"]) : [], pw1("treasury"),
     inv(["farms", "plantations", "fisheries", "lumber", "shipyards", "mills", "trading"]), L.deals.filter((d) => d.legal).map((d) => ({ type: "deal", with: d.with, give: d.give, get: d.get })), L.london.legal ? [{ type: "london", amount: L.london.amount }] : [], pw1("trade"),
     acts(["relief", "market", "printer", "inoculate"]), inv(["schools"]), pw1("people"),
     acts(["resolves", "committee", "host"]), L.recruit.legal ? [{ type: "recruit" }] : [], pw1("crown").concat(pw1("liberty")),
     [{ type: "aid", to: "common", amount: 5 }], [{ type: "petition" }].concat(acts(["grant"])), L.ventures.filter((v) => v.legal && v.answer.accept === true).map((v) => ({ type: "venture", with: v.with })), pw1("allies"),
     [{ type: "muster" }], inv(["militia"]), pw1("militia"),
     acts(["survey", "rangers", "fort"]), acts(["treaty", "envoys"]), pw1("frontier"),
     [{ type: "mission" }], [{ type: "slot" }]].forEach(first);
  };
  if (["frontiersman", "chain", "west+build", "west only", "everything", "everything+crown", "everything+jobs"].indexOf(plan) >= 0 && !S.isOpen(state, id, "part:frontier")) act("survey");
  switch (plan) {
    case "do-nothing": break;
    case "tabs, build first": goods(false); everyTab(true); break;
    case "tabs, no plan": everyTab(false); break;
    // the do-it-all player who also works the Council: the three starting members' best jobs take the slots first
    case "everything+jobs": pol.land = "strict"; pol.west = "push"; pol.tol = "open"; 
      ["draft-petition", "drill"].forEach(tryJob); stack(false); break;
    case "builder+hints": followHints(); buildBest(state, id, list, pol, reserve); break;
    case "everything": stack(false); break;
    case "everything+crown": stack(true); break;
    case "west+build": pol.west = "push"; buildBest(state, id, list, pol, reserve); break;
    case "chain": pol.west = "push"; act("survey"); act("envoys"); act("treaty"); act("fort"); buildBest(state, id, list, pol, reserve); break;
    case "builder+aid": add({ type: "aid", to: "common", amount: 10 }); buildBest(state, id, list, pol, reserve); break;
    case "two ventures": ventures(2); buildBest(state, id, list, pol, reserve); break;
    case "builder": buildBest(state, id, list, pol, reserve); break;
    case "four-cheap": cheap(ALL4); break;
    case "builder+four": cheap(ALL4); buildBest(state, id, list, pol, reserve); break;
    case "builder+three": cheap(["invite", "mission", "muster"]); buildBest(state, id, list, pol, reserve); break;
    case "boycott only": cheap(["boycott"]); break;
    case "invite only": cheap(["invite"]); break;
    case "mission only": cheap(["mission"]); break;
    case "muster only": cheap(["muster"]); break;
    case "west only": pol.west = "push"; break;
    case "smuggle only": pol.trade = "smuggleLittle"; break;
    case "deals only": dealsNow(); break;
    case "hold only": holdWise(); break;
    case "patriot":
      pol.stance = "defy"; if (boy) pol.boycott = "join"; if (S.lawLock(state, id, "stance", "defy")) act("host");
      // with order slots a person picks the best first: the Mission, a leader, a printer, a swap, then resolves and the common cause
      add({ type: "mission" }); add({ type: "recruit" }); act("printer"); dealsNow(); act("resolves"); add({ type: "aid", to: "common", amount: 10 });
      buildBest(state, id, list, pol, reserve + 4, ["schools", "militia", "farms", "lumber", "fisheries", "mills", "trading", "shipyards", "plantations"]);
      break;
    case "courtier":
      pol.stance = "comply"; pol.boycott = "no"; pol.trade = "legal"; add({ type: "petition" }); add({ type: "mission" }); act("grant");
      buildBest(state, id, list, pol, reserve, ["lumber", "plantations", "shipyards", "trading", "fisheries", "mills", "farms"]);
      break;
    case "statesman":
      if (boy) pol.boycott = "join"; add({ type: "mission" }); add({ type: "recruit" }); act("committee"); dealsNow(); ventures(2);
      add({ type: "aid", to: "common", amount: 10 }); if (L.sympathy.length) add({ type: "aid", to: L.sympathy[0].to, amount: 5 });
      buildBest(state, id, list, pol, reserve + 2);
      break;
    case "grower":
      { const V = (typeof PV !== "undefined") ? PV : {};
      pol.tax = V.tax || "low"; pol.land = V.land || "normal"; pol.tol = "open"; act("relief"); act("inoculate"); act("granary"); act("market"); add({ type: "mission" });
      buildBest(state, id, list, pol, reserve, V.order || ["farms", "schools", "fisheries", "plantations", "lumber", "trading", "mills", "shipyards"]); }
      break;
    case "frontiersman":
      { const V = (typeof FV !== "undefined") ? FV : {};
      pol.west = V.west || "push"; pol.land = V.land || "normal"; act("survey"); act("envoys"); act("treaty"); act("fort"); if (V.rangers) act("rangers"); if (V.muster) add({ type: "muster" }); pol.hold_timber = "keep"; add({ type: "mission" });
      buildBest(state, id, list, pol, reserve, V.order || ["militia", "lumber", "farms", "plantations", "fisheries", "trading", "mills", "shipyards", "schools"]); }
      break;
    case "aid only": add({ type: "aid", to: "common", amount: 10 }); break;
    case "venture only": ventures(2); break;
    case "bounty only": pol.stance = "comply"; add({ type: "petition" }); break;
    case "merchant+hold":
      cheap(["invite", "mission", "muster"]); holdWise();
      buildBest(state, id, list, pol, reserve, ["trading", "shipyards", "mills", "fisheries", "lumber", "plantations", "farms"]);
      dealsNow();
      break;
    case "merchant":
      cheap(["invite", "mission"]);                 // a merchant keeps trading, so no boycott and no militia drill
      buildBest(state, id, list, pol, reserve, ["trading", "shipyards", "mills", "fisheries", "lumber", "plantations", "farms"], { trading: 1.8, shipyards: 1.4, mills: 1.2 });      // a merchant weighs trading houses and ships higher than a plain payback sum does
      dealsNow();
      break;
  }
  // with Price Letters a person holds what will be dearer and sells what will be cheaper, as the market strip says
  if (pw && c.pw && c.pw.trade >= 1) followHints();
  const out = { pol: pol, list: list };
  if (c.st && !c.pu && !c.path) out.path = "shadow";
  const v = S.validateOrders(state, id, out);
  return v.ok ? out : { pol: pol, list: [] };
}
function playPlan(seed, seat, plan) {
  let state = S.newGame(seed, { humans: [seat] });
  const bought = [], me = IDS.indexOf(seat);
  for (let y = 0; y < 13; y++) {
    const orders = {};
    IDS.forEach((id) => { orders[id] = id === seat ? planOrdersFor(plan, state, id) : S.computerOrders(state, id); });
    state = S.resolveYear(state, orders).state;
    const n = (state.c[me].pw && state.c[me].pw.trade) || 0; while (bought.length < n) bought.push(state.year - 1);
  }
  state = S.finalVote(state, null).state;
  const fs = S.finalScores(state), row = fs.scores.filter((r) => r.id === seat)[0];
  const comp = fs.scores.filter((r) => r.id !== seat);
  return { total: row.total, rank: row.rank, ending: fs.ending, compAvg: comp.reduce((a, r) => a + r.total, 0) / comp.length, bought: bought, slots: state.c[me].sl };
}
function plans(seedCount) {
  const seats = ["virginia", "massachusetts", "pennsylvania", "newyork", "georgia"];
  print("PLANS: one human-like seat against twelve computers. Points are final Legacy totals; rank is 1 (best) to 13.");
  print("Columns: Virginia seed 7 alone | Virginia average over seeds 1-" + seedCount + " | all-seat average over seeds 1-" + seedCount + " in " + seats.join(", ") + " (points / rank / share finishing in the top half) | the computers' average.");
  const base = {};
  PLAN_NAMES.forEach((plan) => {
    const one = playPlan(7, "virginia", plan);
    let vp = 0, vr = 0, ap = 0, ar = 0, th = 0, n = 0, ca = 0;
    for (let sd = 1; sd <= seedCount; sd++) seats.forEach((seat) => {
      const r = playPlan(sd, seat, plan); ap += r.total; ar += r.rank; th += r.rank <= 6 ? 1 : 0; n++; ca += r.compAvg;
      if (seat === "virginia") { vp += r.total; vr += r.rank; }
    });
    base[plan] = ap / n;
    print((plan + "                 ").slice(0, 17) + " " + one.total.toFixed(1) + " (" + one.rank + ") | " + (vp / seedCount).toFixed(1) + " / " + (vr / seedCount).toFixed(1) +
      " | " + (ap / n).toFixed(1) + " / " + (ar / n).toFixed(1) + " / " + (100 * th / n).toFixed(0) + "% | " + (ca / n).toFixed(1));
  });
  print("builder+hints - builder: " + (base["builder+hints"] - base["builder"]).toFixed(1) + " (target -1 or better)");
  print("chain - west+build: " + (base["chain"] - base["west+build"]).toFixed(1) + " (target +3 or more)");
  print("two ventures - builder: " + (base["two ventures"] - base["builder"]).toFixed(1) + " (target 0 to +3)");
  print("builder+aid - builder: " + (base["builder+aid"] - base["builder"]).toFixed(1));
  print("builder - do-nothing: " + (base["builder"] - base["do-nothing"]).toFixed(1) + " (target 20 or more)");
  print("builder+four - four-cheap: " + (base["builder+four"] - base["four-cheap"]).toFixed(1) + " (target above 0)");
  SINGLES.forEach((p) => print(p + " alone is worth: " + (base[p] - base["do-nothing"]).toFixed(1) + " points (target: none above 8" + (p === "aid only" ? ", and above 0: the common cause must not be a trap" : "") + ")"));
}

// THE SEVEN PLANS TABLE: six seats, so no plan owes its result to one colony. Targets (chunk J): no plan wins more than about 35% of its games,
// and Builder, Merchant, Courtier, Patriot and Statesman each finish in the top half (average rank 6.5 or better).
function sevenPlans(seedCount) {
  const seats = IDS.slice();        // all thirteen seats: a colony's own luck (Georgia wins every time, Massachusetts never does) must not decide a plan's result
  print("");
  print("THE PLANS (" + seedCount + " seeds x " + seats.length + " seats = " + seedCount * seats.length + " games each, one human-like seat against twelve computers)");
  print("plan              points   avg rank   top half   wins     | wealth people service influence mission favor");
  const out = {};
  (typeof ONLY !== "undefined" ? SEVEN.filter((p) => ONLY.indexOf(p) >= 0) : SEVEN).forEach((plan) => {
    let n = 0, pts = 0, rk = 0, top = 0, win = 0, comp = 0; const bySeat = {}; const part = { wealth: 0, people: 0, service: 0, influence: 0, mission: 0, favor: 0 };
    for (let sd = 1; sd <= seedCount; sd++) seats.forEach((seat) => {
      let state = S.newGame(sd, { humans: [seat] });
      for (let y = 0; y < 13; y++) { const o = {}; IDS.forEach((id) => { o[id] = id === seat ? planOrdersFor(plan, state, id) : S.computerOrders(state, id); }); state = S.resolveYear(state, o).state; }
      const fs = S.finalScores(S.finalVote(state, null).state), row = fs.scores.filter((r) => r.id === seat)[0];
      bySeat[seat] = (bySeat[seat] || 0) + row.rank / seedCount;
      comp += fs.scores.filter((r) => r.id !== seat).reduce((a, r) => a + r.total, 0) / 12;
      n++; pts += row.total; rk += row.rank; top += row.rank <= 6 ? 1 : 0; win += row.rank === 1 ? 1 : 0;
      Object.keys(part).forEach((k) => { part[k] += row[k]; });
    });
    out[plan] = { pts: pts / n, rank: rk / n, top: 100 * top / n, win: 100 * win / n, comp: comp / n };
    print((plan + "                 ").slice(0, 17) + " " + (pts / n).toFixed(1) + "    " + (rk / n).toFixed(1) + "       " + (100 * top / n).toFixed(0) + "%        " + (100 * win / n).toFixed(0) + "%      | " + Object.keys(part).map((k) => (part[k] / n).toFixed(1)).join("  ") + "  | computers " + (comp / n).toFixed(1));
    if (process_flags.seats) print("      rank by seat: " + seats.map((x) => x.slice(0, 5) + " " + bySeat[x].toFixed(1)).join(", "));
  });
  // Computers in every seat: how often each colony wins and where it averages.
  { const won = {}, at = {}, games = 52;
    for (let sd = 1; sd <= games; sd++) {
      let state = S.newGame(sd, { humans: [] });
      for (let y = 0; y < 13; y++) state = S.resolveYear(state, {}).state;
      S.finalScores(S.finalVote(state, null).state).scores.forEach((r) => { at[r.id] = (at[r.id] || 0) + r.rank / games; if (r.rank === 1) won[r.id] = (won[r.id] || 0) + 100 / games; });
    }
    print("ALL COMPUTERS (" + games + " games) wins% / avg rank: " + IDS.map((id) => id.slice(0, 6) + " " + Math.round(won[id] || 0) + "/" + at[id].toFixed(1)).join(", ")); }
  const flags = [];
  SEVEN.forEach((p) => { if (out[p] && p !== "do-nothing" && out[p].win > 35) flags.push(p + " wins " + out[p].win.toFixed(0) + "% of its games (target: " + (p === "everything" ? "about 50" : "35") + "% or less)"); });
  if (out.everything) { const best = Math.max.apply(null, ["merchant", "courtier", "patriot", "statesman", "grower", "frontiersman"].map((p) => out[p] ? out[p].pts : 0)); if (out.everything.pts > best + 5) flags.push("everything beats the best named plan by " + (out.everything.pts - best).toFixed(1) + " points (target: 5 or less)"); }
  ["builder", "merchant", "courtier", "patriot", "statesman"].forEach((p) => { if (out[p] && out[p].rank > 6.5) flags.push(p + " averages rank " + out[p].rank.toFixed(1) + " (target: 6.5 or better, the top half)"); });
  if (out.merchant && out.builder && out.merchant.pts <= out.builder.pts) flags.push("merchant does not beat builder (" + out.merchant.pts.toFixed(1) + " against " + out.builder.pts.toFixed(1) + ")");
  print(flags.length ? "PLAN FLAGS:\n  " + flags.join("\n  ") : "PLAN FLAGS: none");
}
// COUNCIL JOBS (chunk P): Virginia only (the one colony with people). Each job alone and on top of the builder, against the same player without it.
// The robot is not made to invite anyone first, so invited members' jobs look a little better here than in play.
//   jsc tools/tests/sim.js -- "$PWD" jobs [seeds]
function jobsTable(n) {
  const run = (plan) => { let p = 0, rk = 0, w = 0; for (let sd = 1; sd <= n; sd++) { const r = playPlan(sd, "virginia", plan); p += r.total; rk += r.rank; w += r.rank === 1 ? 1 : 0; } return { p: p / n, rk: rk / n, w: 100 * w / n }; };
  const line = (name, r, base) => print((name + "                              ").slice(0, 30) + r.p.toFixed(1) + "  rank " + r.rk.toFixed(1) + "  wins " + r.w.toFixed(0) + "%" + (base ? "  (" + (r.p - base.p >= 0 ? "+" : "") + (r.p - base.p).toFixed(1) + ")" : ""));
  const none = run("do-nothing"), b = run("builder"), e = run("everything");
  line("do-nothing", none); line("builder", b); line("everything", e); line("everything+jobs", run("everything+jobs"), e);
  line("petition only", run("petition only"), none);
  ["petition", "muster", "aid10", "resolves", "boycott", "west"].forEach((k) => line("builder+" + k, run("builder+" + k), b));
  R.JOBS.forEach((j) => { line("job:" + j.id, run("job:" + j.id), none); line("builder+job:" + j.id, run("builder+job:" + j.id), b); });
}
// PAIRS: compare named plans over all thirteen seats and N seeds (mean points, rank, wins).  jsc tools/tests/sim.js -- "$PWD" pairs N "" plan,plan
function pairs(n, names) {
  names.forEach((plan) => {
    let p = 0, rk = 0, w = 0, k = 0; const got = [[], [], []]; let slots = 0;
    for (let sd = 1; sd <= n; sd++) IDS.forEach((seat) => {
      const r = playPlan(sd, seat, plan); p += r.total; rk += r.rank; w += r.rank === 1 ? 1 : 0; k++; slots += r.slots;
      r.bought.forEach((y, j) => got[j].push(y));
    });
    const reach = got.map((a) => a.length ? Math.round(100 * a.length / k) + "% (" + a.sort((x, y) => x - y)[a.length >> 1] + ")" : "-");
    print((plan + "                        ").slice(0, 24) + (p / k).toFixed(1) + "  rank " + (rk / k).toFixed(2) + "  wins " + (100 * w / k).toFixed(0) + "%  extra slots " + (slots / k).toFixed(1) + (/\+(p|powers)/.test(plan) ? "  Trade I " + reach[0] + ", II " + reach[1] + ", III " + reach[2] : ""));
  });
}
const process_flags = { seats: arguments[4] === "seats", noslot: arguments[5] === "noslot" };    // noslot: the robot seat never buys an order slot (what are the slots worth?)
if (MODE === "plans") { plans(COUNT > 12 ? 4 : COUNT); sevenPlans(COUNT > 12 ? 4 : Math.max(COUNT, 3)); }
else if (MODE === "jobs") jobsTable(COUNT > 100 ? 40 : COUNT);
else if (MODE === "plans7") sevenPlans(COUNT > 12 ? 4 : COUNT);
else if (MODE === "measure") measure(COUNT); else if (MODE === "pairs") pairs(COUNT, arguments[4].split(",")); else quick();
if (MODE === "seats") {   // debugging aid: seats <strategy> <games>: wins and average score by seat
  const name = arguments[2] || "random-legal", rnd = lcg(11), wins = {}, cnt = {}, sc = {};
  for (let g = 0; g < COUNT; g++) {
    const seat = IDS[g % NUM], r = playGame(S, 1 + Math.floor(rnd() * 1e6), { [seat]: name }), row = r.final.scores.filter((x) => x.id === seat)[0];
    cnt[seat] = (cnt[seat] || 0) + 1; sc[seat] = (sc[seat] || 0) + row.total; if (row.rank === 1) wins[seat] = (wins[seat] || 0) + 1;
  }
  IDS.forEach((id) => print(id + " wins " + (wins[id] || 0) + "/" + cnt[id] + " avg " + (sc[id] / cnt[id]).toFixed(1)));
}
if (MODE === "explain") { // debugging aid: the score parts for one plan: explain <plan> (Virginia, seed 7)
  const plan = arguments[2] || "builder";
  let state = S.newGame(7, { humans: ["virginia"] });
  for (let y = 0; y < 13; y++) { const o = {}; IDS.forEach((id) => { o[id] = id === "virginia" ? planOrdersFor(plan, state, id) : S.computerOrders(state, id); }); state = S.resolveYear(state, o).state; }
  const fs = S.finalScores(S.finalVote(state, null).state);
  fs.scores.slice(0, 13).forEach((r) => print(r.rank + " " + r.id + " total " + r.total + " wealth " + r.wealth + " people " + r.people + " service " + r.service + " infl " + r.influence + " mission " + r.mission + " favor " + r.favor + " def " + r.defenseBonus));
  print(fs.endingName + " yes " + fs.yes);
}
if (MODE === "detail") { // debugging aid: detail <plan> "" <seat>: one game, year by year (levels, Favor, Coin, ventures), then the score parts
  const plan = arguments[2] || "builder", seat = arguments[4] || "virginia", sd = Number(arguments[5]) || 7;
  let state = S.newGame(sd, { humans: [seat] });
  const si = IDS.indexOf(seat);
  for (let y = 0; y < 13; y++) {
    const c = state.c[si];
    print(state.year + " coin " + c.coin.toFixed(0) + " fav " + c.fav.toFixed(0) + " sus " + c.sus.toFixed(0) + " pat " + c.pat.toFixed(0) + " def " + c.def.toFixed(0) + " levels " + c.s.join("") + " jv " + c.jv.length + " svc " + c.svc.toFixed(1) + " inf " + c.inf.toFixed(1) + " gw " + c.gw.toFixed(0) + " nt " + (c.nt || 0).toFixed(0) + " fp " + c.fp.toFixed(0) + " con " + c.con.toFixed(0) + " pop " + c.pop.toFixed(0) + " ev " + c.ev.join("") + " sa " + c.sa.join("") + (c.st ? " SUSPENDED" : ""));
    const o = {}; IDS.forEach((id) => { o[id] = id === seat ? planOrdersFor(plan, state, id) : S.computerOrders(state, id); }); state = S.resolveYear(state, o).state;
  }
  const fs = S.finalScores(S.finalVote(state, null).state), r = fs.scores.filter((x) => x.id === seat)[0];
  print(fs.endingName + " rank " + r.rank + " total " + r.total + " wealth " + r.wealth + " people " + r.people + " service " + r.service + " infl " + r.influence + " mission " + r.mission + " favor " + r.favor);
}

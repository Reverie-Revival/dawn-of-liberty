// DAWN OF LIBERTY: PLAY (the one seam between the screens and the rules engine).
//
// What this file is: the screens (panels.js, game.js) never talk to the engine (DolSim) directly. They talk to
// DolPlay, which holds the current game, translates colony ids, drafts your orders, runs the year and works out
// how many people live in each town. The full list of functions is in docs/decisions/2026-12-27-dolplay-contract.md.
//
// The engine is deterministic (no dice): the same seed and the same orders always give the same game. This file
// adds NO rules of its own, except the "town people" display rule (towns are not in the engine yet, slice 2b).
//
// Works in the browser and in the terminal test (jsc). In jsc there is no T13 or GameKit unless the test loads
// data.js or hands in fakes with DolPlay.configure({ T13: ..., store: ... }).
var DolPlay = (function () {
  "use strict";

  // ---------------------------------------------------------------------------------------------------------
  // SETTINGS AND DATA TABLES
  // ---------------------------------------------------------------------------------------------------------
  var SAVE_KEY = "dawn-of-liberty-game";   // where the game is saved (through GameKit.save)
  var TOWN_MAX_STEP = 0.15;                // a town's people may change at most 15 percent in one year
  var PEOPLE_PER_UNIT = 1000;              // the engine counts people in thousands; the screens want whole people
  var ORDER_FIELDS = ["type", "sector", "to", "amount", "with", "give", "get"];   // the only fields an order may carry
  var DESCRIBE_DEALS_SHOWN = 4;            // describe() lists only this many trade deals, so the text stays short
  var DESCRIBE_LIMIT = 6000;               // describe() must stay under this many characters

  // What Britain does in each year, in plain words. The dates are the same ones the engine uses in resolveYear
  // (see "b. Britain's schedule" in sim.js); the numbers (troops, boycott years) are read live from the rules.
  var BRITAIN_BY_YEAR = {
    1763: "The Royal Proclamation draws a Line along the mountains: settling west of it angers Britain.",
    1764: "Parliament passes the Sugar Act: new duties on rum and molasses.",
    1765: "The Stamp Act taxes paper. The Stamp Act Congress meets.",
    1766: "Parliament decides whether to repeal the Stamp Act, depending on how many colonies boycotted in 1765.",
    1767: "The Townshend duties tax imported goods, and customs officers multiply.",
    1770: "Parliament decides whether to repeal most of the Townshend duties (the tea duty stays).",
    1773: "The Tea Act: cheap legal tea for those who comply, a choice for those who will not.",
    1774: "The Coercive (Intolerable) Acts punish the most defiant colony and send more troops. The First Continental Congress meets.",
    1775: "Fighting begins. Defense matters now. The Second Continental Congress meets."
  };

  // ---------------------------------------------------------------------------------------------------------
  // THE PARTS WE LEAN ON (looked up when used, so tests can load things in any order)
  // ---------------------------------------------------------------------------------------------------------
  var cfg = { T13: null, store: null };    // overrides given by DolPlay.configure (tests)
  function sim() { return DolSim; }
  function rules() { return DolRules; }
  function t13() { return cfg.T13 || (typeof T13 !== "undefined" ? T13 : null); }
  // A tiny in-memory store with the same two functions as GameKit.save, used when there is no GameKit.
  var memory = {};
  var memoryStore = {
    store: function (k, v) { memory[k] = JSON.stringify(v); },
    load: function (k, fallback) { return Object.prototype.hasOwnProperty.call(memory, k) ? JSON.parse(memory[k]) : fallback; },
    remove: function (k) { delete memory[k]; }
  };
  function store() {
    if (cfg.store) return cfg.store;
    if (typeof GameKit !== "undefined" && GameKit.save) return GameKit.save;
    return memoryStore;
  }

  // ---------------------------------------------------------------------------------------------------------
  // COLONY IDS: the map says "new-hampshire", the engine says "newhampshire".
  // The lookup is built from the two real tables (the engine's R.COLONIES and the map's T13.COLONIES) by matching
  // each map id, with its dashes removed, to an engine id. Nothing is typed by hand. Without a map table (the
  // terminal test) the engine ids are used as they are.
  // ---------------------------------------------------------------------------------------------------------
  var toEngine = {}, toMap = {}, builtFor = null;
  function buildIds() {
    var T = t13(), key = T ? T.COLONIES : rules().COLONIES;
    if (builtFor === key) return;
    toEngine = {}; toMap = {};
    var engine = rules().COLONIES.map(function (c) { return c.id; });
    var mapIds = T ? T.COLONIES.map(function (c) { return c.id; }) : engine.slice();
    mapIds.forEach(function (m) {
      var e = m.replace(/-/g, "");
      if (engine.indexOf(e) < 0) throw new Error("DolPlay: map colony " + m + " has no engine colony");
      toEngine[m] = e; toMap[e] = m;
    });
    if (Object.keys(toEngine).length !== engine.length) throw new Error("DolPlay: map and engine colony lists differ");
    builtFor = key;
  }
  function eng(mapId) { buildIds(); return toEngine[mapId]; }
  // Both of these accept EITHER kind of id, so the screens never need their own dash-stripping.
  function mapId(anyId) { buildIds(); return toMap[anyId] || (toEngine[anyId] ? anyId : undefined); }
  function colonyName(anyId) {
    buildIds();
    var e = toEngine[anyId] || anyId, cs = rules().COLONIES;
    for (var i = 0; i < cs.length; i++) if (cs[i].id === e) return cs[i].name;
    return anyId;
  }

  // ---------------------------------------------------------------------------------------------------------
  // THE GAME IN PROGRESS
  // ---------------------------------------------------------------------------------------------------------
  var autosave = true;   // false while a test URL trick plays with the game, so it never overwrites the real save
  var G = null;   // { player (map id), eid (engine id), state, draft, towns: {townId: people}, base: {townId: people 1763}, final }

  function emptyDraft() { return { pol: {}, list: [], path: null }; }
  function need() { if (!G) throw new Error("DolPlay: no game yet, call start() first"); }
  function round0(x) { return Math.round(x); }
  function colonyPeople(state, engineId) { return round0(state.c[sim().ids.indexOf(engineId)].pop * PEOPLE_PER_UNIT); }
  function copy(x) { return JSON.parse(JSON.stringify(x)); }

  // The draft in the exact shape DolSim.validateOrders accepts (empty parts are left out).
  function engineOrders(d) {
    var o = { list: copy(d.list) };
    if (Object.keys(d.pol).length) o.pol = copy(d.pol);
    if (d.path) o.path = d.path;
    return o;
  }

  // ---------------------------------------------------------------------------------------------------------
  // TOWN PEOPLE (display rule until real town growth arrives in slice 2b)
  // A town's people = its 1763 map pop x (colony people now / colony people in 1763), but a town may move at most
  // 15 percent in a single year. Each town remembers last year's number so it can move toward the target.
  // ---------------------------------------------------------------------------------------------------------
  function townsOfColony(engineId) {
    var T = t13();
    return T ? T.townsOf(mapId(engineId)) : [];
  }
  function ratioNow(state, engineId) {
    var c = state.c[sim().ids.indexOf(engineId)];
    return c.p0 > 0 ? c.pop / c.p0 : 1;
  }
  function allTowns() { var T = t13(); return T ? T.TOWNS : []; }
  function seedTowns() {
    G.base = {}; G.towns = {};
    allTowns().forEach(function (t) { G.base[t.id] = t.pop; G.towns[t.id] = t.pop; });
  }
  // A save that lacks a town (or holds a broken number) must not turn into NaN on the map. A missing 1763 base comes
  // from the map's table; a missing current number comes from the base and the colony's growth so far.
  function goodNumber(x) { return typeof x === "number" && isFinite(x) && x > 0; }
  function repairTowns() {
    if (!G.base || typeof G.base !== "object") G.base = {};
    if (!G.towns || typeof G.towns !== "object") G.towns = {};
    allTowns().forEach(function (t) {
      if (!goodNumber(G.base[t.id])) G.base[t.id] = t.pop;
      if (!goodNumber(G.towns[t.id])) G.towns[t.id] = Math.max(1, round0(G.base[t.id] * ratioNow(G.state, eng(t.colony))));
    });
  }
  // Move every town one step toward its target. Returns nothing; G.towns is updated.
  function stepTowns() {
    var S = G.state;
    rules().COLONIES.forEach(function (c) {
      var ratio = ratioNow(S, c.id);
      townsOfColony(c.id).forEach(function (t) {
        var now = G.towns[t.id], target = G.base[t.id] * ratio;
        var lo = now * (1 - TOWN_MAX_STEP), hi = now * (1 + TOWN_MAX_STEP);
        G.towns[t.id] = Math.max(1, round0(Math.min(hi, Math.max(lo, target))));
      });
    });
  }

  // ---------------------------------------------------------------------------------------------------------
  // GAME LIFE
  // ---------------------------------------------------------------------------------------------------------
  function start(mapColonyId, seed) {
    var e = eng(mapColonyId);
    if (!e) throw new Error("DolPlay: unknown colony " + mapColonyId);
    if (seed === undefined || seed === null) seed = (Date.now() % 2147483647) + 1;
    G = { player: mapColonyId, eid: e, state: sim().newGame(seed, { humans: [e] }), draft: emptyDraft(), towns: {}, base: {}, final: null };
    seedTowns();
    return true;
  }
  function year() { need(); return G.state.year; }
  function player() { need(); return G.player; }
  function isOver() { need(); return G.state.year > rules().YEAR_END; }

  function save() {
    need();
    // "final" is the vote result (null until the vote), so a finished game cannot be voted again after a reload.
    store().store(SAVE_KEY, { v: 1, player: G.player, snap: sim().snapshot(G.state), draft: G.draft, towns: G.towns, base: G.base, final: G.final });
    return true;
  }
  // Save after a change, unless autosave is off (URL test options turn it off).
  function persist() { if (autosave) save(); }
  function setAutosave(on) { autosave = !!on; }
  function hasSave() { var s = store().load(SAVE_KEY, null); return !!(s && s.snap && s.player); }
  function load() {
    var s = store().load(SAVE_KEY, null);
    if (!s || !s.snap || !s.player) return false;
    var state;
    try { state = sim().restore(s.snap); eng(s.player); } catch (err) { return false; }
    G = { player: s.player, eid: eng(s.player), state: state, draft: s.draft || emptyDraft(), towns: s.towns || {}, base: s.base || {}, final: s.final || null };
    repairTowns();
    return true;
  }
  function clearSave() {
    var st = store();
    if (st.remove) st.remove(SAVE_KEY); else st.store(SAVE_KEY, null);
  }

  // ---------------------------------------------------------------------------------------------------------
  // DRAFTING THE YEAR (nothing happens until done())
  // ---------------------------------------------------------------------------------------------------------
  function legal() { need(); return sim().legalOrders(G.state, G.eid); }
  function draft() { need(); return copy(G.draft); }
  function check() { need(); return sim().validateOrders(G.state, G.eid, engineOrders(G.draft)); }
  // Reads the colony straight from the state: the engine's legalOrders builds every order list, far too much work
  // for a number the panel asks for on every click.
  function slotsUsed() {
    need();
    var c = G.state.c[sim().ids.indexOf(G.eid)], normal = 0, mission = 0;
    G.draft.list.forEach(function (o) { if (o.type === "mission") mission++; else normal++; });
    return { normal: normal, slots: sim().slotsFor(c), mission: mission, missionSlot: rules().MISSION_SLOT };
  }
  // Try a changed draft: keep it only if the engine accepts it.
  function tryDraft(next) {
    var v = sim().validateOrders(G.state, G.eid, engineOrders(next));
    if (v.ok) { G.draft = next; persist(); }   // the draft is saved too, so a reload keeps it
    return { ok: v.ok, errors: v.errors };
  }
  function setPolicy(key, value) {
    need();
    var next = copy(G.draft); next.pol[key] = value;
    return tryDraft(next);
  }
  function addOrder(order) {
    need();
    // Keep only the fields the engine knows, so a screen can hand in a whole entry from legal() (with its cost, why, etc.).
    var clean = {};
    ORDER_FIELDS.forEach(function (k) { if (order && order[k] !== undefined) clean[k] = copy(order[k]); });
    var next = copy(G.draft); next.list.push(clean);
    return tryDraft(next);
  }
  function removeOrder(index) {
    need();
    if (!(index >= 0 && index < G.draft.list.length)) return { ok: false, errors: ["no such order"] };
    var next = copy(G.draft); next.list.splice(index, 1);
    return tryDraft(next);
  }
  function setPath(path) {
    need();
    var next = copy(G.draft); next.path = path || null;
    return tryDraft(next);
  }
  function clearDraft() { need(); G.draft = emptyDraft(); persist(); }

  // ---------------------------------------------------------------------------------------------------------
  // FACTS FOR THE SCREENS
  // ---------------------------------------------------------------------------------------------------------
  function meters() {
    need();
    var c = G.state.c[sim().ids.indexOf(G.eid)], u = slotsUsed();
    return { coin: c.coin, goodwill: c.gw, people: colonyPeople(G.state, G.eid), contentment: c.con, defense: c.def, suspicion: c.sus,
      favor: c.fav, patriot: c.pat, orders: u };
  }
  function forecast() { need(); return sim().forecast(G.state); }

  // Britain this year, in plain words. Dates are from BRITAIN_BY_YEAR; troops and boycott facts are read live.
  function britain() {
    need();
    var R = rules(), s = G.state, y = s.year, br = s.br, lines = [];
    if (y > R.YEAR_END) return { headline: "The year of decision: the colonies vote.", lines: [] };
    var headline = BRITAIN_BY_YEAR[y] || "No new Act from Parliament this year.";
    if (!BRITAIN_BY_YEAR[y]) lines.push("A quieter year: the old Acts stay in force and the colonies feel their weight.");
    if (br.su && y > 1764) lines.push("The Sugar Act is in force.");
    if (br.st === 1) lines.push("The Stamp Act is in force.");
    if (br.tw === 1) lines.push("The Townshend duties are in force.");
    else if (br.tw === 2) lines.push("Only the tea duty is left from the Townshend duties.");
    if (R.BOYCOTT_YEARS.indexOf(y) >= 0) {
      lines.push("A boycott (Non-Importation) is called this year. It works only if " + R.BOYCOTT_NEEDED + " of 13 colonies join. Joining costs trade income; "
        + "your policy \"boycott\" chooses whether you join.");
    } else lines.push("No boycott is called this year.");
    if (y === 1766 || y === 1770) {
      var yearsChecked = y === 1766 ? [1765] : [1767, 1768, 1769];
      var worked = yearsChecked.some(function (b) { return br.bw.indexOf(b) >= 0; });
      lines.push(worked ? "An earlier boycott worked, so Parliament is likely to repeal." : "No boycott has worked yet, so Parliament is likely to hold firm.");
    }
    lines.push("Troops in the colonies: " + Math.round(br.tp) + ". Parliament's resolve: " + Math.round(br.pw) + " out of 100.");
    return { headline: headline, lines: lines };
  }

  function townPeople(townId) {
    need();
    return Object.prototype.hasOwnProperty.call(G.towns, townId) ? G.towns[townId] : null;
  }
  function allTownPeople() { need(); return copy(G.towns); }

  // ---------------------------------------------------------------------------------------------------------
  // RESOLVING A YEAR
  // ---------------------------------------------------------------------------------------------------------
  function done() {
    need();
    if (isOver()) return { ok: false, errors: ["the game is over: time for the vote"] };
    var mine = engineOrders(G.draft), v = sim().validateOrders(G.state, G.eid, mine);
    if (!v.ok) return { ok: false, errors: v.errors };     // nothing changes: the year does not advance
    var S = G.state, ids = sim().ids, played = S.year;
    var before = { coin: S.c[ids.indexOf(G.eid)].coin, people: colonyPeople(S, G.eid) };
    var townsBefore = {};
    townsOfColony(G.eid).forEach(function (t) { townsBefore[t.id] = G.towns[t.id]; });
    var orders = {};
    ids.forEach(function (id) { orders[id] = id === G.eid ? mine : sim().computerOrders(S, id); });
    var r = sim().resolveYear(S, orders);
    G.state = r.state;
    G.draft = emptyDraft();
    stepTowns();
    var after = { coin: G.state.c[ids.indexOf(G.eid)].coin, people: colonyPeople(G.state, G.eid) };
    var towns = townsOfColony(G.eid).map(function (t) { return { id: t.id, name: t.name, before: townsBefore[t.id], after: G.towns[t.id] }; });
    persist();
    return { ok: true, year: played, events: (r.events[G.eid] || []).slice(), before: before, after: after, towns: towns, over: isOver() };
  }

  // After 1775: the vote and the final ranking. The result is stored in the game and the save, so it is only ever taken once.
  function vote(yourVote) {
    need();
    if (!isOver()) return { ok: false, errors: ["the vote comes after 1775"] };
    if (G.final) return copy(G.final);   // already voted: the result stands, the vote cannot be redone
    var v = yourVote === "no" || yourVote === "abstain" ? yourVote : "yes";
    var humanVotes = {}; humanVotes[G.eid] = v;
    var fv = sim().finalVote(G.state, humanVotes), fs = sim().finalScores(fv.state);
    var votes = rules().COLONIES.map(function (c) { return { id: mapId(c.id), name: c.name, vote: fv.votes[c.id] }; });   // north to south
    var scores = fs.scores.map(function (r) {
      return { rank: r.rank, id: mapId(r.id), name: r.name, total: r.total, wealth: r.wealth, people: r.people, service: r.service,
        influence: r.influence, mission: r.mission, human: r.human };
    });
    G.final = { ok: true, endingName: fv.endingName, yes: fv.yes, unity: fv.unity, defense: fv.defense, britain: fv.britain, votes: votes, scores: scores };
    persist();
    return copy(G.final);
  }
  // The stored vote result, or null before the vote.
  function finalResult() { need(); return G.final ? copy(G.final) : null; }

  // ---------------------------------------------------------------------------------------------------------
  // DESCRIBE: the decisions screen as plain text (for tests and a Claude playtester)
  // ---------------------------------------------------------------------------------------------------------
  function describe() {
    need();
    var out = [], L = legal(), m = meters(), f = forecast(), b = britain(), d = G.draft;
    function add(t) { out.push(t); }
    add(colonyName(G.eid) + ", the year " + year() + (isOver() ? " (the vote is next)" : ""));
    if (isOver()) { add("All thirteen years are played. Call vote(\"yes\"|\"no\"|\"abstain\")."); return out.join("\n"); }
    add("Coin " + m.coin + ", Goodwill " + m.goodwill + ", people " + m.people + ", Contentment " + Math.round(m.contentment) + ", Defense " + Math.round(m.defense)
      + ", Crown Suspicion " + Math.round(m.suspicion) + ", Crown Favor " + Math.round(m.favor) + ", Patriot " + Math.round(m.patriot));
    add("Orders: " + m.orders.normal + " of " + m.orders.slots + " used, Mission step " + m.orders.mission + " of " + m.orders.missionSlot + ". Status: " + L.status + ".");
    add("");
    add("POLICIES (now / choices):");
    Object.keys(L.policies).forEach(function (k) {
      var p = L.policies[k], chosen = d.pol[k] ? " -> draft: " + d.pol[k] : "";
      add("  " + k + ": " + p.current + " / " + p.options.join(", ") + chosen);
    });
    add("");
    add("ORDERS (cost in Coin):");
    function line(o, text) { add("  " + text + " [" + (o.cost === undefined ? 0 : o.cost) + " Coin]" + (o.legal ? "" : " NOT LEGAL: " + o.why)); }
    L.invest.forEach(function (o) { line(o, "invest " + o.sector + " (level " + o.level + ")"); });
    line(L.recruit, "recruit a leader");
    L.aid.forEach(function (o) { line(o, "aid common " + o.amount); });
    L.sympathy.forEach(function (o) { line(o, "aid " + colonyName(o.to) + " " + o.amount); });
    line(L.muster, "muster the militia");
    line(L.petition, "petition the Crown");
    var shown = 0;
    L.deals.forEach(function (o) {
      if (o.legal && shown < DESCRIBE_DEALS_SHOWN) { shown++; line(o, "deal with " + colonyName(o.with) + ": give " + o.give.amount + " " + o.give.good + " for " + o.get.amount + " " + o.get.good); }
    });
    line(L.mission, "mission step: " + L.mission.text + " (" + L.mission.steps + " of " + L.mission.stepsNeeded + ")");
    if (L.paths.length) add("  comeback path: " + L.paths.join(" or "));
    add("");
    add("YOUR DRAFT: " + (d.list.length ? d.list.map(function (o) { return o.type + (o.sector ? " " + o.sector : "") + (o.with ? " " + o.with : "") + (o.to ? " " + o.to + " " + o.amount : ""); }).join("; ") : "no orders yet")
      + (d.path ? "; path " + d.path : ""));
    add("FORECAST: " + f.endingName + " (" + f.yes + " yes votes, Unity " + f.unity + ", Defense " + f.defense + ", Britain " + f.britain + "). " + f.notes.join(". "));
    add("BRITAIN: " + b.headline);
    b.lines.forEach(function (t) { add("  " + t); });
    var text = out.join("\n");
    return text.length > DESCRIBE_LIMIT ? text.slice(0, DESCRIBE_LIMIT - 3) + "..." : text;
  }

  // Tests hand in fakes here (a T13 table, a save store). Passing nothing resets to the real ones.
  function configure(o) { o = o || {}; cfg.T13 = o.T13 || null; cfg.store = o.store || null; builtFor = null; }

  return {
    configure: configure, start: start, hasSave: hasSave, load: load, save: save, clearSave: clearSave, player: player, year: year, isOver: isOver,
    legal: legal, draft: draft, setPolicy: setPolicy, addOrder: addOrder, removeOrder: removeOrder, setPath: setPath, clearDraft: clearDraft,
    check: check, slotsUsed: slotsUsed, meters: meters, forecast: forecast, britain: britain, townPeople: townPeople, allTownPeople: allTownPeople,
    done: done, vote: vote, finalResult: finalResult, setAutosave: setAutosave, colonyName: colonyName, mapId: mapId, describe: describe
  };
})();

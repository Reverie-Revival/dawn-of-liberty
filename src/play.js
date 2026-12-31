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
  var ORDER_FIELDS = ["type", "sector", "to", "amount", "with", "give", "get", "act", "job", "road", "route"];   // the only fields an order may carry
  var DESCRIBE_DEALS_SHOWN = 4;            // describe() lists only this many trade deals, so the text stays short
  var DESCRIBE_LIMIT = 6000;               // describe() must stay under this many characters
  var TAG_FIELDS = ["town", "person"];     // extra labels a screen may put on an order. The engine never sees them.
  var BUILT_GROWTH_WEIGHT = 1.5;           // a town where something was built this year gets this share of the growth (others: 1)
  var START_YEAR = 1763;
  var COMING_SOON_MAX = 5;                 // comingSoon() lists at most this many locked buildings

  // WHAT FITS WHERE. A town only offers the buildings that make sense there (the owner's rule, slice 3a).
  // Each sector has: a label for the button, the test, and the sentence shown when it fits ("fits").
  //   harbour  = the map's "coastal" flag (ships can tie up). Shipyards, fisheries and trading houses need one.
  //   river    = the map's "river" flag. Mills and distilleries need running water.
  //   size     = a school needs a town of at least SCHOOL_MIN_PEOPLE people, or the colony's capital.
  //   south     = plantations are offered only in Maryland and the colonies south of it (SOUTH below).
  //   anywhere = farms, lumber and militia can be set up in any town.
  var SCHOOL_MIN_PEOPLE = 1500;
  // Frontier towns (not tidewater). data.js has no such flag yet, so it lives here, keyed by town id.
  // Slice 2b will move this flag into data.js with the other town facts; then delete this table.
  //   (Plantations are now allowed in every southern town; the frontier towns simply do not welcome them: see PLANT_WELCOME.)
  var SOUTH = { "maryland": true, "virginia": true, "north-carolina": true, "south-carolina": true, "georgia": true };   // plantations are offered only from Maryland southward
  // PLANTATION MOOD (owner's ruling, 2026-12-27). Towns that historically welcomed plantations: tidewater Virginia, the Maryland
  // tobacco shore, eastern North Carolina, the South Carolina lowcountry and the Georgia coast. A plantation in any other southern
  // town (the backcountry, the Valley German and Scots-Irish farm towns, the frontier) lowers that town's mood: see MOOD.plantUnwelcome.
  // Verify list: which towns count is a judgment call from town founding stories, not a sourced fact.
  var PLANT_WELCOME = { "annapolis": true, "baltimore": true, "chestertown": true,
    "williamsburg": true, "norfolk": true, "richmond": true, "fredericksburg": true, "alexandria": true,
    "new-bern": true, "edenton": true, "wilmington-nc": true, "halifax-nc": true,
    "charleston": true, "georgetown-sc": true, "beaufort": true,
    "savannah": true, "darien": true, "sunbury": true };
  var FITS = {
    farms:       { label: "Plant farms here",          test: function () { return true; },  fits: "Farms can be planted in any town." },
    plantations: { label: "Start a plantation here",   test: function (t) { return !!SOUTH[t.colony]; }, fits: "The South has the warm, wet land plantations need." },
    fisheries:   { label: "Start a fishery here",      test: function (t) { return !!t.coastal; }, fits: "It has a harbour for fishing boats." },
    lumber:      { label: "Cut lumber here",           test: function () { return true; },  fits: "Timber can be cut near any town." },
    shipyards:   { label: "Build a shipyard here",     test: function (t) { return !!t.coastal; }, fits: "It has a harbour where ships can be built." },
    mills:       { label: "Build a mill here",         test: function (t) { return !!t.river; },   fits: "It has a river to turn the mill wheel." },
    trading:     { label: "Open a trading house here", test: function (t) { return !!t.coastal; }, fits: "It has a harbour for trading ships." },
    schools:     { label: "Open a school here",        test: function (t, people, isCapital) { return isCapital || people >= SCHOOL_MIN_PEOPLE; },
                   fits: "It is big enough (or the capital) to support a school." },
    militia:     { label: "Raise a militia here",      test: function () { return true; },  fits: "A militia company can form in any town." }
  };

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
  var cfg = { T13: null, store: null, people: null };    // overrides given by DolPlay.configure (tests)
  function sim() { return DolSim; }
  function rules() { return DolRules; }
  // The people list (DolPeople, written separately). Everything here still works when it is missing: no Council then.
  function ppl() { return cfg.people || (typeof DolPeople !== "undefined" ? DolPeople : null); }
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

  function emptyDraft() { return { pol: {}, list: [], path: null, keep: {} }; }
  function need() { if (!G) throw new Error("DolPlay: no game yet, call start() first"); }
  function round0(x) { return Math.round(x); }
  function colonyPeople(state, engineId) { return round0(state.c[sim().ids.indexOf(engineId)].pop * PEOPLE_PER_UNIT); }
  function copy(x) { return JSON.parse(JSON.stringify(x)); }

  // The draft in the exact shape DolSim.validateOrders accepts (empty parts are left out).
  function engineOrders(d) {
    // Town and person tags are for the screens and the join only; the engine rejects fields it does not know.
    var o = { list: d.list.map(function (x) { var c = copy(x); TAG_FIELDS.forEach(function (k) { delete c[k]; }); return c; }) };
    if (Object.keys(d.pol).length) o.pol = copy(d.pol);
    if (d.keep && Object.keys(d.keep).length) o.keep = copy(d.keep);      // crates to store per good (chunk 5)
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
  // Move every town one step toward its target. G.towns is updated.
  // builtNow = ids of towns where something was built this year (only ever in your own colony). Those towns get
  // BUILT_GROWTH_WEIGHT times their normal share of the colony's growth this year; the colony's total is the same.
  function stepTowns(builtNow, X) {
    X = X || G;                 // X is any { state, towns, base }; the real game by default (preview hands in copies)
    var S = X.state;
    builtNow = builtNow || [];
    rules().COLONIES.forEach(function (c) {
      var ratio = ratioNow(S, c.id), ts = townsOfColony(c.id), inc = {}, total = 0, weighted = 0, anyBuilt = false;
      ts.forEach(function (t) {
        var now = X.towns[t.id], target = X.base[t.id] * ratio;
        var lo = now * (1 - TOWN_MAX_STEP), hi = now * (1 + TOWN_MAX_STEP);
        inc[t.id] = Math.max(1, round0(Math.min(hi, Math.max(lo, target)))) - now;   // the plain, unweighted step
        total += inc[t.id];
        var w = builtNow.indexOf(t.id) >= 0 ? BUILT_GROWTH_WEIGHT : 1;
        if (w !== 1) anyBuilt = true;
        weighted += inc[t.id] * w;
      });
      // Reweight only when the colony is really growing: the same total growth, shared out with the weights.
      var scale = anyBuilt && total > 0 && weighted > 0 ? total / weighted : 0;
      var prev = {}, given = 0;
      ts.forEach(function (t) {
        var now = X.towns[t.id], step = inc[t.id];
        prev[t.id] = now;
        if (scale) {
          step = round0(inc[t.id] * (builtNow.indexOf(t.id) >= 0 ? BUILT_GROWTH_WEIGHT : 1) * scale);
          // The 15 percent cap still holds, whatever the weight.
          step = Math.max(-Math.floor(now * TOWN_MAX_STEP), Math.min(Math.floor(now * TOWN_MAX_STEP), step));
          given += step;
        }
        X.towns[t.id] = Math.max(1, now + step);
      });
      // Rounding (and the cap) can leave the total a few people off. Hand the difference, one person at a time, to
      // the towns that were built in first, then the rest, never past the cap. So the colony's total stays the same.
      if (scale) {
        var order = ts.filter(function (t) { return builtNow.indexOf(t.id) >= 0; }).concat(ts.filter(function (t) { return builtNow.indexOf(t.id) < 0; }));
        var diff = total - given, dir = diff > 0 ? 1 : -1, guard = 0;
        while (diff !== 0 && guard++ < 1000) {
          var moved = false;
          for (var i = 0; i < order.length && diff !== 0; i++) {
            var id = order[i].id, p0 = prev[id], next = X.towns[id] + dir;
            if (next >= 1 && next <= Math.floor(p0 * (1 + TOWN_MAX_STEP)) && next >= Math.ceil(p0 * (1 - TOWN_MAX_STEP))) { X.towns[id] = next; diff -= dir; moved = true; }
          }
          if (!moved) break;
        }
      }
      // Keep the colony's towns following the colony from here on: the boosted town keeps its extra people next year.
      if (scale) ts.forEach(function (t) { X.base[t.id] = X.towns[t.id] / ratio; });
    });
  }

  // ---------------------------------------------------------------------------------------------------------
  // GAME LIFE
  // ---------------------------------------------------------------------------------------------------------
  function start(mapColonyId, seed) {
    var e = eng(mapColonyId);
    if (!e) throw new Error("DolPlay: unknown colony " + mapColonyId);
    if (seed === undefined || seed === null) seed = (Date.now() % 2147483647) + 1;
    stCache = null;
    pc = null; compOrders = null;
    G = { player: mapColonyId, eid: e, state: sim().newGame(seed, { humans: [e] }), draft: emptyDraft(), towns: {}, base: {}, final: null,
      built: {}, council: [], last: null, lastRep: null, goals: null, stars: { total: 0, last: null }, hist: [], pins: [], settled: {}, lastPicks: [], seen: {} };
    G.council = startingCouncil();
    seedTowns();
    return true;
  }
  function year() { need(); return G.state.year; }
  function player() { need(); return G.player; }
  function isOver() { need(); return G.state.year > rules().YEAR_END; }

  function save() {
    need();
    // "final" is the vote result (null until the vote), so a finished game cannot be voted again after a reload.
    store().store(SAVE_KEY, { v: 1, player: G.player, snap: sim().snapshot(G.state), draft: G.draft, towns: G.towns, base: G.base, final: G.final,
      built: G.built, council: G.council, last: G.last, rep: G.lastRep, goals: G.goals, stars: G.stars, hist: G.hist, pins: G.pins, settled: G.settled, lastPicks: G.lastPicks, seen: G.seen });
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
    try { state = sim().upgrade(sim().restore(s.snap)); eng(s.player); } catch (err) { return false; }
    stCache = null; pc = null; compOrders = null;
    G = { player: s.player, eid: eng(s.player), state: state, draft: s.draft || emptyDraft(), towns: s.towns || {}, base: s.base || {}, final: s.final || null,
      settled: s.settled && typeof s.settled === "object" ? s.settled : {}, seen: s.seen && typeof s.seen === "object" ? s.seen : {}, lastPicks: Array.isArray(s.lastPicks) ? s.lastPicks : [],
      pins: Array.isArray(s.pins) ? s.pins.filter(function (x) { return typeof x === "string"; }) : [], built: s.built && typeof s.built === "object" ? s.built : {}, council: [], last: s.last || null, lastRep: s.rep || null, goals: s.goals && s.goals.list ? s.goals : null, stars: s.stars && typeof s.stars.total === "number" ? s.stars : { total: 0, last: null }, hist: Array.isArray(s.hist) ? s.hist : [] };
    G.council = Array.isArray(s.council) ? s.council.filter(function (x) { return typeof x === "string"; }) : startingCouncil();
    repairTowns();
    fitDraft();
    return true;
  }
  // A save from before one pick per tab may hold two picks of one tab: keep the orders that fit, in the order chosen.
  function fitDraft() {
    if (isOver() || sim().validateOrders(G.state, G.eid, engineOrders(G.draft)).errors.join(" ").search(/one pick a year|free Extra hand/) < 0) return;
    var keep = copy(G.draft); keep.list = [];
    G.draft.list.forEach(function (o) { var t = copy(keep); t.list.push(o); if (sim().validateOrders(G.state, G.eid, engineOrders(t)).ok) keep = t; });
    G.draft = keep;
  }
  function clearSave() {
    var st = store();
    if (st.remove) st.remove(SAVE_KEY); else st.store(SAVE_KEY, null);
  }

  // ---------------------------------------------------------------------------------------------------------
  // DRAFTING THE YEAR (nothing happens until done())
  // ---------------------------------------------------------------------------------------------------------
  function legal() {
    need(); var L = sim().legalOrders(G.state, G.eid);
    L.deals.forEach(function (d) { if (d.text) d.text = plainGoods(d.text); if (d.answer && d.answer.text) d.answer.text = plainGoods(d.answer.text); });
    return L;
  }
  function draft() { need(); return copy(G.draft); }
  function check() { need(); return sim().validateOrders(G.state, G.eid, engineOrders(G.draft)); }
  // EXTRA HANDS (the old order slots): one more pick each, in any tab. used = hands the draft takes up (picks over one in a tab, and Council jobs);
  // slots = hands there are this year, counting any being opened in this draft; locked = the hands still to open, with price and Mission deed.
  function slotsUsed() {
    need();
    var mission = 0, opening = 0;
    G.draft.list.forEach(function (o) { if (o.type === "slot") opening++; if (o.type === "mission") mission++; });
    var info = sim().slotInfo(G.state, G.eid), used = sim().validateOrders(G.state, G.eid, engineOrders(G.draft)).picks;
    used = used ? used.over : 0;
    return { normal: used, used: used, slots: info.open + opening, mission: mission, opening: opening, max: info.max,
      locked: info.locked.slice(opening).map(function (x) { return { slot: x.slot, cost: x.cost, met: x.met, deed: x.deed, progress: x.progress }; }) };
  }
  // Try a changed draft: keep it only if the engine accepts it.
  // Two judges must agree: the engine (Coin, goods, tiers, boycott) and the town needs (harbour, river, size), re-checked
  // for EVERY tagged order at its own place in the draft, so adding or removing one order cannot leave a later one stranded.
  function judgeDraft(next) {
    var v = sim().validateOrders(G.state, G.eid, engineOrders(next));
    if (!v.ok) return { ok: false, errors: v.errors };
    var problem = draftProblem(next.list);
    return problem ? { ok: false, errors: [problem] } : { ok: true, errors: [] };
  }
  function tryDraft(next) {
    var j = judgeDraft(next);
    if (j.ok) { G.draft = next; persist(); }   // the draft is saved too, so a reload keeps it
    return { ok: j.ok, errors: j.errors };
  }
  // Walk a draft in order and return the first town-need problem ("" when fine). levels follow the draft so far, so a second
  // order for a sector is judged at the next level. A building with no town named is fine only if SOME town of the colony
  // could host it right now.
  function draftProblem(list) {
    var levels = G.state.c[sim().ids.indexOf(G.eid)].s.slice(), towns = townsOfColony(G.eid), R = rules();
    for (var n = 0; n < list.length; n++) {
      var o = list[n], p = tagProblem(o, 0, levels);
      if (p) return p;
      if (o.type === "invest") {
        var k = sectorIndex(o.sector);
        if (o.town === undefined && towns.length && k >= 0 && levels[k] < sim().sectorMax(k)) {
          var st = sim().stepInfo(G.state.year, levels, k, levels[k], mySA()), anyFits = towns.some(function (t) {
            return fitsSector(t, o.sector) && !townNeeds(t, st.needs).some(function (x) { return x.met === false; });
          });
          if (!anyFits) return "none of your towns can host " + R.SECTORS[k].name + " at that level yet";
        }
        if (k >= 0) levels[k]++;
      }
    }
    return "";
  }
  function setPolicy(key, value) {
    need();
    var next = copy(G.draft); next.pol[key] = value;
    if (key.indexOf("hold_") === 0 && next.keep) delete next.keep[key.slice(5)];
    return tryDraft(next);
  }
  // Store or ship (chunk 5): value = crates to store, or null for Auto. goodId is the engine's ("provisions", "cash" ...).
  function setKeep(goodId, value) {
    need();
    var next = copy(G.draft); if (!next.keep) next.keep = {};
    next.keep[goodId] = value === null ? null : Math.max(0, Math.round(value));
    return tryDraft(next);
  }
  // Is this tag allowed on this order? Returns a problem sentence, or "" when fine.
  // priorCount (optional) = how many earlier orders in the draft raise the same sector; with it the town's own needs
  // (a harbour, a big enough town) are checked for the level this order would reach.
  function tagProblem(o, priorCount, levels) {
    if (o.town !== undefined) {
      if (o.type !== "invest") return "a town can only be named on a building order";
      var t = townRow(o.town);
      if (!t) return "unknown town: " + String(o.town).slice(0, 30);
      if (mapId(t.colony) !== G.player) return t.name + " is not in your colony";
      if (!fitsSector(t, o.sector)) return t.name + " is not a good place for " + o.sector;
      if (priorCount !== undefined) {
        var lv = levels || projectedLevels(), sk = sectorIndex(o.sector), st = sk >= 0 && lv[sk] < sim().sectorMax(sk) ? sim().stepInfo(G.state.year, lv, sk, lv[sk], mySA()) : null;
        var tn = st ? townNeeds(t, st.needs).filter(function (n) { return n.met === false; }) : [];
        if (tn.length) return t.name + " is not ready: " + tn[0].text.replace(/^Needs /, "needs ");
      }
    }
    if (o.type === "job") {
      var j = rules().JOBS.filter(function (x) { return x.id === o.job; })[0];
      if (j && G.council.indexOf(j.person) < 0) return "that person is not on your Council";
      if (j && o.person !== undefined && o.person !== j.person) return "that is someone else's job";
    } else if (o.person !== undefined) {
      if (o.type !== "recruit") return "a person can only be named on an invitation";
      if (typeof o.person !== "string" || invitable().indexOf(o.person) < 0) return "that person cannot be invited this year";
    }
    return "";
  }
  function mySA() { var c = G.state.c[sim().ids.indexOf(G.eid)]; return c.sa || null; }
  function sectorIndex(id) { return rules().SECTORS.map(function (x) { return x.id; }).indexOf(id); }
  function sameSectorCount(sector) { return G.draft.list.filter(function (d) { return d.type === "invest" && d.sector === sector; }).length; }
  // The colony's sector levels as they will stand after the draft, so the next order for a sector is judged at the next level.
  function projectedLevels() {
    var lv = G.state.c[sim().ids.indexOf(G.eid)].s.slice();
    G.draft.list.forEach(function (d) { if (d.type === "invest") lv[sectorIndex(d.sector)]++; });
    return lv;
  }
  // Fill in the town-sized needs (townMin, harbour) the engine could not judge.
  function townNeeds(t, needs) {
    var now = Object.prototype.hasOwnProperty.call(G.towns, t.id) ? G.towns[t.id] : t.pop;
    return needs.map(function (n) {
      var m = n.met;
      if (n.kind === "town") m = now >= parseInt(n.text.replace(/\D/g, ""), 10);
      else if (n.kind === "harbour") m = !!t.coastal;
      return { text: n.text, met: m, kind: n.kind };
    });
  }
  function addOrder(order) {
    need();
    // Keep only the fields the engine knows (plus our two tags), so a screen can hand in a whole entry from legal().
    var clean = {};
    ORDER_FIELDS.concat(TAG_FIELDS).forEach(function (k) { if (order && order[k] !== undefined) clean[k] = copy(order[k]); });
    var problem = tagProblem(clean, clean.type === "invest" ? sameSectorCount(clean.sector) : undefined);
    if (problem) return { ok: false, errors: [problem] };      // the draft is untouched
    var next = copy(G.draft); next.list.push(clean);
    var r = tryDraft(next);
    if (r.ok) r.order = copy(clean);                           // callers (the screens) send this on the bus
    return r;
  }
  function removeOrder(index) {
    need();
    if (!(index >= 0 && index < G.draft.list.length)) return { ok: false, errors: ["no such order"] };
    var gone = copy(G.draft.list[index]);
    // Take it out, then keep each later order only if the draft still holds up. An order that fails now needed what we
    // removed (a Sawmill needs its mill), so it goes too, and we say so. Orders before it are untouched.
    var next = copy(G.draft); next.list = G.draft.list.slice(0, index);
    var dropped = [];
    G.draft.list.slice(index + 1).forEach(function (o) {
      var trial = copy(next); trial.list.push(copy(o));
      if (judgeDraft(trial).ok) next = trial; else dropped.push(copy(o));
    });
    var r = tryDraft(next);
    if (r.ok) {
      r.order = gone; r.removed = dropped;
      if (dropped.length) {
        var R = rules(), label = function (o) { var k = o.type === "invest" ? sectorIndex(o.sector) : -1; return k >= 0 ? R.SECTORS[k].name : o.type === "power" ? "the " + powerName(o.road).toLowerCase() : o.type; };
        r.note = "Also removed: " + dropped.map(label).join(", ") + " (it needed " + (gone.type === "slot" ? "the Extra hand" : gone.type === "invest" ? "the " + label(gone).toLowerCase() : "that order") + ")";
      }
    }
    return r;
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
      favor: c.fav, patriot: c.pat, frontier: c.fp === undefined ? 70 : c.fp, prices: c.pl === undefined ? 100 : c.pl, orders: u };
  }
  function forecast() { need(); return sim().forecast(G.state); }

  // THE BOYCOTT TALLY (chunk Q). Every computer colony decides from the state at the start of the year, before it sees your orders, so
  // their choices can be told truthfully now. Returns null when no boycott is called. mine follows your draft, then your standing law.
  // does this colony hold a power with this flag? (the screens' own reading of the rules table)
  function hasFlag(c, flag) { return rules().ROADS.some(function (r) { return (r.rungs || []).slice(0, (c.pw && c.pw[r.id]) || 0).some(function (g) { return g[flag]; }); }); }
  function twoVotes(c) { return hasFlag(c, "twoVotes"); }
  var boyCache = null;     // the computers' count, once per game and year: working out twelve sets of orders is too slow for every tray redraw
  function boycottTally() {
    need();
    var R = rules(), S = G.state;
    if (isOver() || R.BOYCOTT_YEARS.indexOf(S.year) < 0) return null;
    var key = G.player + "|" + S.year;
    if (!boyCache || boyCache.state !== S || boyCache.key !== key) {
      var n = 0;
      sim().ids.forEach(function (id, k) { if (id !== G.eid && sim().computerOrders(S, id).pol.boycott === "join") n += twoVotes(S.c[k]) ? 2 : 1; });
      boyCache = { state: S, key: key, others: n };
    }
    var c = S.c[sim().ids.indexOf(G.eid)], chosen = G.draft.pol.boycott !== undefined ? G.draft.pol.boycott : R.POLICY_NAMES.boycott[c.pol[R.POLICY_KEYS.indexOf("boycott")]];
    return { others: boyCache.others + (chosen === "join" && twoVotes(c) ? 1 : 0), mine: chosen === "join", needed: R.BOYCOTT_NEEDED, of: sim().ids.length };
  }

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

  // TOWN MILESTONES (chunk K): a town that passes a size opens the next tier of building. R.TOWN_MILESTONES gives the sizes; what each opens is read
  // from the `townMin` needs in R.TIERS, so the bar, the card and the build buttons always agree.
  function opensAt(at) {
    var out = [], R = rules();
    Object.keys(R.TIERS).forEach(function (sec) {
      R.TIERS[sec].forEach(function (t) { if ((t.needs || []).some(function (n) { return n.townMin === at; })) out.push(t.build.replace(/^an? /, "")); });
    });
    return out;
  }
  function aOpens(list) { return list.length ? list.slice(0, 2).map(function (x) { return /^[aeiou]/i.test(x) ? "an " + x : "a " + x; }).join(" and ") + (list.length > 2 ? " and more" : "") + " open" + (list.length === 1 && !/s$/.test(list[0]) ? "s" : "") : "bigger buildings open"; }
  // One town's progress: its people, the milestones behind it, the next one with how far it is, and the words for the bar.
  function milestoneOf(people, name) {
    var ms = rules().TOWN_MILESTONES, passed = [], next = null;
    ms.forEach(function (m) { if (people >= m.at) passed.push({ at: m.at, name: m.name, opens: opensAt(m.at) }); else if (!next) next = { at: m.at, name: m.name, opens: opensAt(m.at), gap: m.at - people }; });
    var prev = passed.length ? passed[passed.length - 1].at : 0;
    var out = { people: people, passed: passed, next: next, pct: next ? Math.max(0, Math.min(100, Math.round(100 * (people - prev) / (next.at - prev)))) : 100 };
    if (next) out.text = (name || "The town") + " " + NUM.format(people) + " / " + NUM.format(next.at) + ": " + aOpens(next.opens);
    else out.text = (name || "The town") + " " + NUM.format(people) + ": the biggest buildings are open.";
    return out;
  }
  var NUM = typeof Intl !== "undefined" && Intl.NumberFormat ? new Intl.NumberFormat("en-US") : { format: function (n) { return String(n); } };
  function townMilestone(townId) {
    need();
    var t = townRow(townId); if (!t || !Object.prototype.hasOwnProperty.call(G.towns, townId)) return null;
    return milestoneOf(G.towns[townId], t.name);
  }
  // Your colony's towns that are closest to their next milestone (for Randolph's advice): [{ id, name, ...milestone }], nearest first.
  function milestones() {
    need();
    return townsOfColony(G.eid).map(function (t) { var m = milestoneOf(G.towns[t.id], t.name); m.id = t.id; m.name = t.name; return m; })
      .filter(function (m) { return m.next; }).sort(function (a, b) { return (a.next.gap / a.next.at) - (b.next.gap / b.next.at); });
  }

  // ---------------------------------------------------------------------------------------------------------
  // TOWNS: what each town can do, and what has been built there
  // ---------------------------------------------------------------------------------------------------------
  function townRow(id) { var T = t13(); return T && typeof id === "string" && T.townById ? T.townById[id] || null : null; }
  function isCapital(t) { var T = t13(), c = T && T.colonyById ? T.colonyById[t.colony] : null; return !!c && c.capital === t.id; }
  function fitsSector(t, sector) {
    if (!Object.prototype.hasOwnProperty.call(FITS, sector)) return false;
    var now = Object.prototype.hasOwnProperty.call(G.towns, t.id) ? G.towns[t.id] : t.pop;
    return !!FITS[sector].test(t, now, isCapital(t));
  }
  // The building orders that fit this town (only towns of your own colony; others give an empty list).
  // Each entry: { order, label, sector, town, townName, cost, coin, goods, level, legal, why, fits,
  //   tier: { n, of, name, nextName, opens } (the tier this order builds: opens = it starts a new tier),
  //   needs: [{ text, met }] (what this tier needs; empty inside a tier), nextNeeds: [{ text, met }] (what the tier after needs),
  //   welcome?: { welcome: true|false, text } (plantations only: does this town want them) }
  // The numbers follow the DRAFT: a second order for the same sector is the next level at the next level's price.
  function townActions(townId) {
    need();
    var t = townRow(townId);
    if (!t || mapId(t.colony) !== G.player) return [];
    var out = [], S = sim(), R = rules(), levels = projectedLevels(), draftNow = S.validateOrders(G.state, G.eid, engineOrders(G.draft));
    rules().SECTORS.forEach(function (sec, k) {
      if (!fitsSector(t, sec.id)) return;
      var lvl = levels[k], top = lvl >= S.sectorMax(k), st = top ? null : S.stepInfo(G.state.year, levels, k, lvl, mySA());
      var needs = st ? townNeeds(t, st.needs) : [], nextNeeds = st ? townNeeds(t, st.nextNeeds) : [];
      var q = top ? null : S.investQuote(G.state, G.eid, sec.id, lvl), ok = !top, why = top ? "Already at the top level" : "", cost = q ? q.total : 0;
      var unmet = needs.filter(function (n) { return n.met === false; }), locked = !!sim().orderLock(G.state, G.eid, { type: "invest", sector: sec.id });
      if (locked) { ok = false; why = sim().lockWords(G.state, G.eid, "sector:" + sec.id).replace(/^needs/, "Needs"); }
      else if (unmet.length) { ok = false; why = /^Opens/.test(unmet[0].text) ? unmet[0].text : "Needs " + unmet.map(function (n) { return n.text.replace(/^Needs /, ""); }).join(" and "); }
      if (ok) {
        // Ask the engine about the draft PLUS this order, so the buttons never offer something addOrder will refuse.
        var next = copy(G.draft);
        next.list.push({ type: "invest", sector: sec.id });
        var v = S.validateOrders(G.state, G.eid, engineOrders(next));
        if (v.ok) cost = Math.round((v.cost - draftNow.cost) * 100) / 100;     // what THIS order adds to the year's bill
        else {
          ok = false;
          var msg = (v.errors || []).join(" ");
          if (msg.indexOf("afford") >= 0) why = "Not enough Coin left this year";
          else if (msg.indexOf("boycott") >= 0) why = "The boycott blocks buying Imported Goods";
          else why = ((v.errors && v.errors[0]) || "The engine will not take this order now").replace(/^order \d+: /, "").replace(/^you can buy/, "You can buy");
        }
      }
      var e = { order: { type: "invest", sector: sec.id, town: t.id }, label: FITS[sec.id].label, sector: sec.id, town: t.id, townName: t.name, cost: cost,
        coin: q ? q.coin : 0, goods: q ? q.goods : [], level: lvl, legal: ok, why: why, fits: FITS[sec.id].fits,
        tier: st ? st.tier : null, needs: needs, nextNeeds: nextNeeds, locked: locked };
      if (sec.id === "plantations") {
        var w = !!PLANT_WELCOME[t.id];
        e.welcome = { welcome: w, text: w ? t.name + " has long welcomed plantations." : t.name + " does not want plantations: building one here will upset the town." };
      }
      out.push(e);
    });
    return out;
  }
  // Every tier of one sector with its needs ticked against your colony (and the town, when given). [{ name, what, levels, needs: [{text, met}] }]
  function tierList(sector, townId) {
    need();
    var S = sim(), R = rules(), k = sectorIndex(sector), t = townId ? townRow(townId) : null, levels = projectedLevels();
    if (k < 0) return [];
    return R.TIERS[sector].map(function (tr, ti) {
      var nd = S.tierNeeds(G.state.year, levels, k, ti, mySA());
      if (t) nd = townNeeds(t, nd);
      return { name: tr.name, what: tr.what, levels: tr.levels, needs: nd.map(function (n) { return { text: n.text, met: n.met === null || n.met === undefined ? true : !!n.met }; }) };
    });
  }
  // COMING SOON: the next locked tiers and the buildings not yet unlocked that are nearest to unlocking, at most 5.
  // For a town: only buildings that fit it, with the town's own needs filled in. townId null: the colony as a whole
  // (town-sized needs stay met: null because no one town is named).
  // Entry: { label, sector, tierName, needs: [{ text, met }] } (label: "Fishing fleet and drying racks", the tier it opens).
  // Nearest = fewest needs still unmet, then a year wait last, then the usual sector order.
  function comingSoon(townId) {
    need();
    var t = townId ? townRow(townId) : null, S = sim(), R = rules(), levels = projectedLevels(), rows = [];
    if (townId && (!t || mapId(t.colony) !== G.player)) return [];
    R.SECTORS.forEach(function (sec, k) {
      if (t ? !fitsSector(t, sec.id) : (sec.id === "plantations" && !SOUTH[G.player])) return;
      if (levels[k] >= S.sectorMax(k)) return;
      // the next tier boundary this sector has not passed: if mid-tier the next level is open, so look at the tier after
      var st = S.stepInfo(G.state.year, levels, k, levels[k], mySA());
      if (!st.tier.opens && st.tier.nextName) {
        var ti = st.ti + 1, tier = R.TIERS[sec.id][ti];
        st = { ti: ti, tier: { n: ti + 1, of: R.TIERS[sec.id].length, name: tier.name, nextName: null, opens: true }, needs: S.tierNeeds(G.state.year, levels, k, ti, mySA()) };
      } else if (!st.tier.opens) return;
      var needs = t ? townNeeds(t, st.needs) : st.needs.map(function (n) { return { text: n.text, met: n.met, kind: n.kind }; });
      if (levels[k] === 0 && sim().orderLock(G.state, G.eid, { type: "invest", sector: sec.id }))      // its key comes first
        needs = [{ text: sim().lockWords(G.state, G.eid, "sector:" + sec.id).replace(/^needs/, "Needs"), met: false }].concat(needs);
      if (needs.some(function (n) { return n.text === "Not yet"; })) return;      // only a date will open it: say nothing
      var unmet = needs.filter(function (n) { return n.met === false; });
      if (!unmet.filter(function (n) { return n.text !== "Not yet"; }).length) return;              // nothing blocks it: it is not "coming soon", it is available now
      rows.push({ label: st.tier.name, sector: sec.id, tierName: st.tier.name, needs: needs.map(function (n) { return { text: n.text, met: n.met }; }),
        score: unmet.length * 10 + (unmet.some(function (n) { return n.text === "Not yet"; }) ? 5 : 0) + k * 0.01 });
    });
    rows.sort(function (a, b) { return a.score - b.score; });
    return rows.slice(0, COMING_SOON_MAX).map(function (r) { delete r.score; return r; });
  }
  // ---------------------------------------------------------------------------------------------------------
  // KEYS (R.UNLOCKS in the engine): what is locked, what is new, what a choice leads to. Screen reading only.
  // ---------------------------------------------------------------------------------------------------------
  // The id of the lock on an order or a law ({ policy: { key, value } }, { key, value } or an order); "" = open.
  function lockOf(x) {
    need();
    if (!x) return "";
    var p = x.policy || (x.key ? x : null);
    return p ? sim().lawLock(G.state, G.eid, p.key, p.value) : sim().orderLock(G.state, G.eid, x.order || x);
  }
  function partOpen(place) { need(); return sim().isOpen(G.state, G.eid, "part:" + place); }
  function tabShown(place, tab) { need(); return sim().tabShown(G.state, G.eid, place, tab); }
  // The locked cards of one part, closest first, in plain words.
  function plainKey(k) { k.name = plainGoods(k.name); k.gives = plainGoods(k.gives); return k; }
  function unlocks(place) { need(); return sim().unlocks(G.state, G.eid, place).map(plainKey); }
  function keys() { need(); return sim().keys(G.state, G.eid).map(plainKey); }
  // What opened this year and has not been looked at: [{ id, name, place, tab }]. Nothing is "new" in the first year.
  function news(place) {
    need();
    if (G.state.year <= START_YEAR || isOver()) return [];
    return keys().filter(function (k) { return k.open && k.since === G.state.year && (!place || k.place === place) && !G.seen[k.id]; });
  }
  function isNew(x) {
    need();
    var o = x && (x.order || x), id = !o && !x ? "" : x.policy ? "law:" + x.policy.key + ":" + x.policy.value : !o ? "" : o.type === "invest" ? "sector:" + o.sector : o.type === "act" ? "act:" + o.act
      : o.type === "venture" ? "venture" : o.type === "london" ? "london" : o.type === "aid" && o.amount >= 10 ? "aid:" + (o.amount >= 15 ? 15 : 10) : "";
    return !!id && news().some(function (k) { return k.id === id; });
  }
  function seeNew(place) { need(); var list = news(place); list.forEach(function (k) { G.seen[k.id] = G.state.year; }); if (list.length) persist(); return list.length; }
  // What choosing this leads to: the locked cards it takes a step toward.
  function opens(x) {
    need();
    var o = x && (x.policy ? { key: x.policy.key, value: x.policy.value } : x.order || x), clean = {};
    if (!o) return [];
    if (o.key) clean = o; else ORDER_FIELDS.forEach(function (k) { if (o[k] !== undefined) clean[k] = o[k]; });
    return sim().opensBy(G.state, G.eid, clean).map(plainKey);
  }
  function openAll(ids) { need(); sim().openAll(G.state, G.eid, ids); }

  // How many buildings of each sector were built in this town so far, e.g. { shipyards: 1 }.
  function townBuildings(townId) { need(); return copy(G.built[townId] || {}); }

  // ---------------------------------------------------------------------------------------------------------
  // THE COUNCIL (people who help you). Needs DolPeople; without it the Council is simply empty.
  // ---------------------------------------------------------------------------------------------------------
  // Start: the advisor, plus anyone the people list marks start:true for this colony.
  function startingCouncil() {
    var P = ppl(), out = [];
    if (!P || !G) return out;
    var adv = P.advisor ? P.advisor(G.player, START_YEAR) : null;
    if (adv && adv.id) out.push(adv.id);
    (P.list ? P.list(G.player) : []).forEach(function (p) { if (p && p.start === true && out.indexOf(p.id) < 0) out.push(p.id); });
    return out;
  }
  function council() { need(); return G.council.slice(); }
  // People who could be invited this year (active now, not already in the Council). Nobody once the game is over.
  function invitable() {
    need();
    var P = ppl();
    if (!P || !P.activeIn || isOver()) return [];
    return P.activeIn(G.player, G.state.year).map(function (p) { return p.id; }).filter(function (id) { return G.council.indexOf(id) < 0; });
  }
  function lastResult() { need(); return G.last ? copy(G.last) : null; }

  // ---------------------------------------------------------------------------------------------------------
  // STANDINGS: "if the game ended today" (goal-and-standings spec). Read-only: finalScores runs on a COPY of the
  // state (it calls finalVote(null) itself when there is no result), so the real game, and every later result, are untouched.
  // ---------------------------------------------------------------------------------------------------------
  var stCache = null;      // { key, value }: one answer per year per game, because the screens ask often
  function steadyScores(state) {
    var as = copy(state); if (!as.res) as.res = { e: "declaration", y: 0, u: 0, d: 0, b: 0, v: "" };
    return sim().finalScores(as);
  }
  function standings() {
    need();
    var key = G.player + "|" + G.state.year + "|" + (G.final ? "f" : "");
    if (stCache && stCache.key === key) return copy(stCache.value);
    // Until the vote, every year is scored the same way (as Declaration Day would), so places move because of what colonies did, not because
    // the forecast of the vote flipped. No ending is named. The vote itself still decides what counts at the end.
    var fs = steadyScores(G.state), mine = null, leader = null;
    var rows = fs.scores.map(function (r) {
      var row = { rank: r.rank, id: mapId(r.id), name: r.name, total: r.total, wealth: r.wealth, people: r.people, service: r.service,
        influence: r.influence, mission: r.mission, you: r.id === G.eid };
      var cr = G.state.c[sim().ids.indexOf(r.id)]; row.crown = cr.fav; row.defense = cr.def;     // the score strip shows where these two meters stand
      if (row.you) mine = { wealth: r.wealth, people: r.people, service: r.service, influence: r.influence, mission: r.mission, favor: r.favor, defense: r.defenseBonus, total: r.total, rank: r.rank };
      if (r.rank === 1) leader = { id: row.id, name: row.name };
      return row;
    });
    var E = rules().ENDINGS[fs.ending];
    var gapUp = null, above = rows.filter(function (r) { return r.rank === mine.rank - 1; })[0];
    if (above) gapUp = { name: above.name, rank: above.rank, points: above.total - mine.total };
    var cMe = G.state.c[sim().ids.indexOf(G.eid)];
    var value = { gapUp: gapUp, buildingWorth: rules().BUILDING_VALUE * cMe.inv, ending: fs.ending, endingName: fs.endingName, mult: copy(E.mult), rank: mine.rank, of: rows.length, leader: leader, rows: rows,
      mine: { wealth: mine.wealth, people: mine.people, service: mine.service, influence: mine.influence, mission: mine.mission, favor: mine.favor, defense: mine.defense, total: mine.total } };
    stCache = { key: key, value: value };
    return copy(value);
  }

  // THE OVERVIEW's score page (chunk M). met(colonyMapId) says whether the fog of war has let you meet a colony; with no test, all are met.
  // ranked is false until a year has been played: before that the order comes only from where each colony starts, so no place is shown.
  // change = places gained last year (null after the first year, as there is no earlier place to compare with). An unmet colony's name is null.
  // parts add up to total: each is the points as they count today, so the screen never has to name a multiplier.
  // The other colonies you have met: how you stand with each, and what they cannot make (chunk 6).
  function neighbors(met) {
    need(); var say = function (g) { return goodName(GOOD_KEYS[g]); };
    return sim().neighbors(G.state, G.eid).filter(function (n) { return !met || !!met(mapId(n.id)); }).map(function (n) { n.lackNames = n.lacks.map(say); n.needNames = n.theyNeed.map(say); return n; });
  }
  // The pile the colony just above you leads you in by the most points (chunk 11), or null.
  function leadsIn(st, above) {
    var names = { wealth: "Wealth", people: "People", service: "Service", influence: "Influence", mission: "Mission" }, best = null, gap = 0.5;
    Object.keys(names).forEach(function (k) { var d = (above[k] - st.mine[k]) * st.mult[k]; if (d > gap) { gap = d; best = names[k]; } });
    return best;
  }
  function scoreboard(met) {
    var st = standings(), ranked = !!G.last || G.state.year > 1763, seen = function (id) { return id === G.player || !met || !!met(id); };
    var change = ranked && G.last && G.last.year > 1763 && typeof G.last.rankBefore === "number" ? G.last.rankBefore - st.rank : null;
    var parts = ["wealth", "people", "service", "influence", "mission"].map(function (k) { return { id: k, points: st.mine[k] * st.mult[k] }; });
    parts.push({ id: "other", points: st.mine.favor + st.mine.defense });
    var above = ranked ? st.rows.filter(function (r) { return r.rank === st.rank - 1; })[0] : null;
    return { ranked: ranked, rank: ranked ? st.rank : null, of: st.of, change: change, total: st.mine.total, parts: parts,
      ahead: above ? { name: seen(above.id) ? above.name : null, rank: above.rank, points: above.total - st.mine.total, pile: leadsIn(st, above) } : null,
      rows: ranked ? st.rows.map(function (r) { return { rank: r.rank, name: seen(r.id) ? r.name : null, total: r.total, you: r.you }; }) : [] };
  }

  // POWERS. road(id): every rung with price, deed, progress and what it would do today. A purchase already in the draft is marked `ordered`.
  function road(id) {
    need();
    if (!rules().ROADS.some(function (x) { return x.id === id; })) return null;
    var r = sim().roadReport(G.state, G.eid, id);
    G.draft.list.forEach(function (o, at) {
      if ((id === "mission" && o.type === "slot") || (o.type === "power" && o.road === id)) {
        var rg = r.rungs.filter(function (x) { return !x.owned && !x.ordered; })[0];
        if (rg) { rg.ordered = true; rg.draftIndex = at; rg.legal = false; rg.why = ""; }
      }
    });
    // the rung after the ordered ones can be bought the same year too
    var after = r.rungs.filter(function (x) { return !x.owned && !x.ordered; })[0];
    if (after && !after.next) { after.next = true; after.legal = after.met; after.why = after.met ? "" : "do the deed first"; }
    var routed = G.draft.list.filter(function (o) { return o.type === "power" && o.route; }).map(function (o) { return o.route; });
    r.rungs.forEach(function (rg) {
      if (rg.choices && !rg.ordered) rg.choices.forEach(function (c) { if (routed.indexOf(c.good) >= 0) c.taken = true; });
      if (rg.choices) rg.choices.forEach(function (c) { c.name = goodName(GOOD_KEYS[c.good]); });
      if (rg.today && rg.today.ups) rg.today.ups.forEach(function (u) { u.name = goodName(GOOD_KEYS[u.good]); });
      if (rg.today && rg.today.goods) rg.today.names = rg.today.goods.map(function (g) { return goodName(GOOD_KEYS[g]); });
      if (rg.progress) rg.progress = plainGoods(rg.progress);
    });
    r.routes = (G.state.c[sim().ids.indexOf(G.eid)].rt || []).map(function (g) { var gd = rules().GOODS[g]; return { good: gd.id, name: goodName(GOOD_KEYS[gd.id]), to: rules().ROUTES[gd.id].to }; });
    return r;
  }
  function powerName(id) { var r = sim().roadReport(G.state, G.eid, id), rg = r.rungs[r.owned]; return rg ? rg.name : r.name; }
  function buildsToward(order) { need(); var o = {}; ORDER_FIELDS.forEach(function (k) { if (order && order[k] !== undefined) o[k] = order[k]; }); return sim().buildsToward(G.state, G.eid, o); }
  // The next rungs whose deed is done, keyed so a year's news can tell which are new.
  function readyRungs() {
    var out = {};
    rules().ROADS.forEach(function (rd) {
      var r = sim().roadReport(G.state, G.eid, rd.id), rg = r.rungs[r.owned];
      if (rg && rg.met) out[rd.id + ":" + rg.n] = rg;
    });
    return out;
  }

  // Your secret Mission: its text and how many steps are done of how many are needed.
  function mission() {
    need();
    var m = sim().legalOrders(G.state, G.eid).mission;
    return m ? { text: m.text, done: m.steps, needed: m.stepsNeeded, progress: m.progress || "" } : null;
  }

  // ---------------------------------------------------------------------------------------------------------
  // RESOLVING A YEAR
  // ---------------------------------------------------------------------------------------------------------
  // What changed about Powers this year (Extra hands are the Mission road): a deed was done, so a rung may now be bought.
  function powerNews(before, slotsWere) {
    var now = readyRungs(), out = [], slots = sim().slotInfo(G.state, G.eid).open;
    if (slots > slotsWere) out.push("You have a new Extra hand: one more pick a year, in any tab, from now on.");
    Object.keys(now).forEach(function (k) {
      var rg = now[k];
      if (!before[k]) out.push("Deed done! You may now buy " + rg.name + " for " + Math.round(rg.cost) + " Coin.");
    });
    return out;
  }
  function done() {
    need();
    if (isOver()) return { ok: false, errors: ["the game is over: time for the vote"] };
    var rankBefore = standings().rank, yearGoals = goalList();
    var mine = engineOrders(G.draft), v = sim().validateOrders(G.state, G.eid, mine);
    if (!v.ok) return { ok: false, errors: v.errors };     // nothing changes: the year does not advance
    var S = G.state, ids = sim().ids, played = S.year;
    var before = { coin: S.c[ids.indexOf(G.eid)].coin, people: colonyPeople(S, G.eid) };
    var townsBefore = {};
    townsOfColony(G.eid).forEach(function (t) { townsBefore[t.id] = G.towns[t.id]; });
    // Remember what the tags promised, and what the engine's colony looked like, to check the engine really did it.
    var me = ids.indexOf(G.eid), levelsBefore = S.c[me].s.slice(), leadersBefore = S.c[me].ldr;
    var tagged = G.draft.list.filter(function (o) { return tagProblem(o) === ""; });
    var orders = {};
    ids.forEach(function (id) { orders[id] = id === G.eid ? mine : sim().computerOrders(S, id); });
    var readyBefore = readyRungs(), slotsWere = sim().slotInfo(G.state, G.eid).open;
    var ptsBefore = standings().mine.total, goodsBefore = S.c[me].g.slice(), yieldBy = [], lvNow = levelsBefore.slice();
    tagged.forEach(function (o) {      // what each new building will make, worked out on today's numbers, before the year is played
      if (o.type !== "invest" || !o.town) return;
      var k = rules().SECTORS.map(function (x) { return x.id; }).indexOf(o.sector);
      if (k < 0) return;
      yieldBy.push({ town: o.town, sector: o.sector, y: sim().sectorYield(S, G.eid, o.sector, lvNow[k]) }); lvNow[k]++;
    });
    var r = sim().resolveYear(S, orders);
    var goalsMet = yearGoals.map(function (g) { return { text: plainGoods(g.text), done: DolPlans.check(g, r.state, G.eid) }; });
    if (yearGoals.length) { G.stars.total += goalsMet.filter(function (g) { return g.done; }).length; G.stars.last = { year: played, list: goalsMet }; }
    G.goals = null;
    G.state = r.state;
    G.lastPicks = copy(G.draft.list); G.settled = {};
    G.draft = emptyDraft();
    // Buildings: count a tagged order only if the engine really raised that sector (an order can be skipped if the
    // money ran short when the year resolved).
    var builtNow = [], builtList = [], joined = null;
    tagged.forEach(function (o) {
      if (o.type === "invest" && o.town) {
        var k = rules().SECTORS.map(function (x) { return x.id; }).indexOf(o.sector);
        if (k >= 0 && G.state.c[me].s[k] > levelsBefore[k]) {
          G.built[o.town] = G.built[o.town] || {};
          G.built[o.town][o.sector] = (G.built[o.town][o.sector] || 0) + 1;
          if (builtNow.indexOf(o.town) < 0) builtNow.push(o.town);
          builtList.push({ town: o.town, sector: o.sector });
        }
      }
      // A person joins the Council only if the engine accepted the invitation (its leader count went up).
      if (o.type === "recruit" && o.person && G.state.c[me].ldr > leadersBefore && G.council.indexOf(o.person) < 0) { G.council.push(o.person); joined = o.person; }
    });
    stepTowns(builtNow);
    // Keep the engine's own ledger for the year just played (the Treasury card's "last year" column).
    G.lastRep = r.report && r.report[G.eid] ? { year: played, coinStart: r.report[G.eid].coinStart, coinEnd: r.report[G.eid].coinEnd,
      lines: r.report[G.eid].lines, goods: r.report[G.eid].goods, bySector: r.report[G.eid].bySector } : null;
    pc = null; compOrders = null;
    var after = { coin: G.state.c[ids.indexOf(G.eid)].coin, people: colonyPeople(G.state, G.eid) };
    var towns = townsOfColony(G.eid).map(function (t) { return { id: t.id, name: t.name, before: townsBefore[t.id], after: G.towns[t.id] }; });
    var crossed = [];
    townsOfColony(G.eid).forEach(function (t) { rules().TOWN_MILESTONES.forEach(function (m) { if (townsBefore[t.id] < m.at && G.towns[t.id] >= m.at) crossed.push({ town: t.id, name: t.name, at: m.at, title: m.name, opens: opensAt(m.at), text: t.name + " passed " + NUM.format(m.at) + " people: " + aOpens(opensAt(m.at)) + "." }); }); });
    stCache = null;
    var st = standings();
    // Each year's scores for all thirteen, as they stood when the year ended (the Overview's line chart reads these).
    G.hist = (G.hist || []).filter(function (h) { return h.year !== played; });
    G.hist.push({ year: played, rows: steadyScores(G.state).scores.map(function (x) {
      return { id: mapId(x.id), rank: x.rank, total: x.total, wealth: x.wealth, people: x.people, service: x.service, influence: x.influence, mission: x.mission, favor: x.favor, defenseBonus: x.defenseBonus }; }) });
    // WHAT YOUR NEW BUILDINGS MADE, and why the goods moved (the "What happened" card): plain lines, worked out from the engine's own report.
    var gains = [], seenB = {};
    builtList.forEach(function (b) {
      var yb = yieldBy.filter(function (x) { return x.town === b.town && x.sector === b.sector && !x.used; })[0];
      if (!yb) return; yb.used = true;
      var y = yb.y, bits = [], k = rules().SECTORS.map(function (x) { return x.id; }).indexOf(b.sector), ti = sim().tierAt(k, y.level + 1), tr = ti >= 0 ? rules().TIERS[b.sector][ti] : null;
      Object.keys(y.made).forEach(function (gid) { if (y.made[gid] > 0.04) bits.push("+" + (Math.round(y.made[gid] * 10) / 10) + " " + goodName(GOOD_KEYS[gid])); });
      if (y.coin > 0.04) bits.push("+" + (Math.round(y.coin * 10) / 10) + " Coin");
      var tn = townRow(b.town);
      gains.push((tr ? tr.name : rules().SECTORS[k].name) + (tn ? " in " + tn.name : "") + ": " + (bits.length ? bits.join(", ") + " a year" : "no goods, but it pays in other ways") + (y.upkeep > 0.04 ? " (upkeep " + (Math.round(y.upkeep * 10) / 10) + " Coin)" : "") + ".");
    });
    var goodLines = [], gRep = r.report && r.report[G.eid] ? r.report[G.eid].goods : null;
    if (gRep) rules().GOODS.forEach(function (gd, g) {
      var x = gRep[gd.id], a = goodsBefore[g], b2 = G.state.c[me].g[g], nm = goodName(GOOD_KEYS[gd.id]), rd = function (v) { return Math.round(v * 10) / 10; };
      if (!x || Math.abs(b2 - a) < 0.5) return;
      var why = [];
      if (x.made > 0.04) why.push("made " + rd(x.made)); if (x.used > 0.04) why.push((gd.id === "provisions" ? "eaten " : "used ") + rd(x.used));
      if (x.sold > 0.04) why.push("sold " + rd(x.sold)); if (x.bought > 0.04) why.push("bought " + rd(x.bought));
      goodLines.push(nm + " went from " + rd(a) + " to " + rd(b2) + " (" + why.join(", ") + (b2 < a && x.sold > 0.04 ? ": extra is sold for Coin each autumn" : "") + ").");
    });
    var ptsAfter = st.mine.total;
    var result = { ok: true, year: played, gains: gains, goodLines: goodLines, points: { before: ptsBefore, after: ptsAfter }, gapUp: st.gapUp, buildingWorth: st.buildingWorth, rankBefore: rankBefore, rankAfter: st.rank, leader: st.leader, events: (r.events[G.eid] || []).map(function (t) { return plainGoods(t); }), before: before, after: after, towns: towns, over: isOver(),
      opened: news().map(function (k) { return { id: k.id, name: k.name, place: k.place }; }), built: builtList, joined: joined, goals: goalsMet, stars: G.stars.total, milestones: crossed, slotNews: powerNews(readyBefore, slotsWere) };
    G.last = copy(result);      // kept in the save, so a reload can still show "What happened"
    persist();
    return result;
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
  // GOODS WITH PLAIN NAMES (the wording guide: Food, Tobacco, Timber ... never "Provisions" or "Cash Crops")
  // ---------------------------------------------------------------------------------------------------------
  // The engine has one "cash crop" good. What it really is differs by colony, so the name is a small table; a colony
  // that is not listed here says "Cash crops". (Rice and indigo for the far south, tobacco for the Chesapeake and
  // North Carolina: still on the design's Verify list with the other 1763 facts.)
  var GOOD_KEYS = { provisions: "food", cash: "cash", timber: "timber", furs: "furs", rum: "rum", imports: "imports" };   // engine id -> plain key
  var GOOD_NAMES = { food: "Food", cash: "Cash crops", timber: "Timber", furs: "Furs", rum: "Rum", imports: "Imported Goods" };
  var CASH_CROP_NAME = { virginia: "Tobacco", maryland: "Tobacco", northcarolina: "Tobacco", southcarolina: "Rice and indigo", georgia: "Rice and indigo" };
  function goodName(key, colonyEngineId) {
    if (key === "cash") return CASH_CROP_NAME[colonyEngineId || (G && G.eid)] || GOOD_NAMES.cash;
    return GOOD_NAMES[key] || key;
  }
  // The engine's own good names, swapped for the plain ones in any sentence it wrote, so the player sees one name for each good.
  function plainGoods(text, colonyEngineId) {
    return String(text).replace(/Timber and Naval Stores/g, "Timber").replace(/Rum and Molasses/g, "Rum").replace(/Provisions/g, "Food").replace(/Cash Crops/g, goodName("cash", colonyEngineId));
  }
  // The stock of each good, with what was made and used last year (zeros before the first year is played).
  function goods() {
    need();
    var c = G.state.c[sim().ids.indexOf(G.eid)], rep = G.lastRep ? G.lastRep.goods : null;
    return rules().GOODS.map(function (gd, g) {
      var key = GOOD_KEYS[gd.id], r = rep && rep[gd.id] ? rep[gd.id] : { made: 0, used: 0, sold: 0, bought: 0, taken: 0 };
      return { key: key, id: gd.id, name: goodName(key), possible: canHave(key), stock: c.g[g], madeLastYear: r.made, usedLastYear: r.used, soldLastYear: r.sold, boughtLastYear: r.bought };
    });
  }
  // WHAT THE BUILDINGS EARN (chunk H). The engine's report says, for each kind of building, the Coin and goods it made and its upkeep.
  // Here each row gets plain good keys, a name that follows the tier ("Fishing boats"), what the goods are worth at today's market
  // prices (sold, less what a sector burns), and the net after upkeep.
  function earningRows(bySector, state) {
    var R = rules(), S = sim(), GOOD_IDX_OF = {}; R.GOODS.forEach(function (gd, g) { GOOD_IDX_OF[gd.id] = g; });
    return (bySector || []).map(function (b) {
      var k = R.SECTORS.map(function (x) { return x.id; }).indexOf(b.sector), ti = S.tierAt(k, b.level), tier = ti >= 0 ? R.TIERS[b.sector][ti] : null;
      var made = [], used = [], worth = 0;
      Object.keys(b.made).forEach(function (gid) { var key = GOOD_KEYS[gid]; made.push({ key: key, name: goodName(key), units: b.made[gid] }); worth += b.made[gid] * S.goodPrice(state, gid) * (R.GOODS[GOOD_IDX_OF[gid]].enumerated ? 1 - R.DUTY_BASE : 1); });
      Object.keys(b.used).forEach(function (gid) { var key = GOOD_KEYS[gid]; used.push({ key: key, name: goodName(key), units: b.used[gid] }); worth -= b.used[gid] * S.goodPrice(state, gid); });
      return { sector: b.sector, level: b.level, name: tier ? tier.name : R.SECTORS[k].name, coin: b.coin, made: made, used: used, upkeep: b.upkeep, goodsWorth: Math.round(worth * 100) / 100,
        net: Math.round((b.coin + worth - b.upkeep) * 100) / 100 };
    });
  }
  // One row per kind of building you have, from last year's real report (or this year's plan when there is no last year yet; `plan` = true then).
  function earnings() {
    need();
    var rep = G.lastRep && G.lastRep.bySector ? G.lastRep.bySector : null;
    if (rep) return { year: G.lastRep.year, plan: false, rows: earningRows(rep, G.state) };
    var p = isOver() ? null : preview();
    return p && p.ok ? { year: G.state.year, plan: true, rows: p.bySector || [] } : { year: G.state.year, plan: true, rows: [] };
  }
  // What ONE more level of a kind of building is worth each year (the engine's sectorYield, with plain good keys). level defaults to your level now.
  function sectorYield(sector, level) {
    need();
    var y = sim().sectorYield(G.state, G.eid, sector, level), plain = function (o) { var r = {}; Object.keys(o).forEach(function (gid) { r[GOOD_KEYS[gid]] = o[gid]; }); return r; };
    y.made = plain(y.made); y.used = plain(y.used);
    return y;
  }
  // Can this colony ever have this good (its land makes it, or a building does)? The Furs icon is hidden for a colony that never can.
  function canHave(key) {
    need();
    var gi = rules().GOODS.map(function (gd) { return GOOD_KEYS[gd.id]; }).indexOf(key);
    if (gi < 0) return true;
    var ci = sim().ids.indexOf(G.eid), c = G.state.c[ci];
    return rules().COLONIES[ci].land[gi] > 0 || (gi === 3 && (rules().FRONTIER_EXPOSURE[rules().COLONIES[ci].id] || 0) > 0) || rules().SECTORS.some(function (sd) { return sd.out[gi] > 0; }) || c.g[gi] > 0.01 || (G.lastRep && G.lastRep.goods && G.lastRep.goods[rules().GOODS[gi].id].made > 0.01);
  }
  // Last year's real ledger for your colony ({ year, coinStart, coinEnd, lines: [{ key, label, amount, coin }], goods }), or null in the first year.
  function lastLedger() { need(); return G.lastRep ? copy(G.lastRep) : null; }

  // ---------------------------------------------------------------------------------------------------------
  // TOWN MOOD FACES. Until towns are real units in the engine (phase 3) a town's mood is the colony's Contentment
  // moved up or down by what is happening in that town. All the numbers are in this table so they are easy to tune.
  //   happyAt / angryBelow : score at or above happyAt is a green smile; below angryBelow a red frown; between is uneasy.
  //   The other numbers are points added to (or taken from) the colony's Contentment (0 to 100).
  // The engine's Contentment already reacts slowly to taxes, so these are small: they show what the town feels THIS year.
  // ---------------------------------------------------------------------------------------------------------
  // Why these numbers (measured over robot games): the engine's Contentment sits near 50 to 58 in normal play and 40 to 50 under high
  // taxes. So "typical" is 52: a colony at or above it is happy, one a little under is uneasy, and one 8 or more under it is angry.
  // The old line for angry (38) was never reached, so every face was a smile. Towns also differ from each other now: big,
  // crowded towns (crowdedAt people or more) feel prices and noise first, so they are a few points less content than small ones.
  var MOOD = { typical: 52, happyAt: 52, angryBelow: 44, taxLow: 3, taxHigh: -5, foodShort: -8, builtHere: 6, growing: 2, shrinking: -4, troops: -6, plantUnwelcome: -8, crowded: -3, crowdedAt: 4000 };
  function faceOf(score) { return score >= MOOD.happyAt ? "happy" : score < MOOD.angryBelow ? "angry" : "uneasy"; }
  // ctx = { c: the colony's engine row, foodShort, builtHere, plantUnwelcome (a plantation stands in a town that never welcomed them), change (people now minus a year ago, 0 if unknown) }
  function moodFrom(t, ctx) {
    var c = ctx.c, score = c.con, why = [];
    why.push(c.con >= MOOD.happyAt ? "People across the colony are content." : c.con >= MOOD.angryBelow ? "People across the colony are getting restless." : "People across the colony are unhappy.");
    var tax = rules().POLICY_NAMES.tax[c.pol[0]];
    if (tax === "low") { score += MOOD.taxLow; why.push("Taxes are low."); }
    else if (tax === "high") { score += MOOD.taxHigh; why.push("Taxes are high."); }
    if (ctx.foodShort) { score += MOOD.foodShort; why.push("Not enough food: Food had to be bought."); }
    if (ctx.pop >= MOOD.crowdedAt) { score += MOOD.crowded; why.push(t.name + " is crowded, and prices are rising."); }
    if (ctx.plantUnwelcome) { score += MOOD.plantUnwelcome; why.push(t.name + " did not want a plantation, and people there are angry about it."); }
    if (ctx.builtHere) { score += MOOD.builtHere; why.push("A new building brought work to " + t.name + "."); }
    if (ctx.change > 0) { score += MOOD.growing; why.push(t.name + " is growing."); }
    else if (ctx.change < 0) { score += MOOD.shrinking; why.push("People are leaving " + t.name + "."); }
    if (c.sus > rules().TROOPS_LINE && !hasFlag(c, "noTroops") && (t.coastal || isCapital(t))) { score += MOOD.troops; why.push("Troops are quartered here."); }
    score = Math.round(Math.max(0, Math.min(100, score)));
    return { face: faceOf(score), score: score, reasons: why };
  }
  // A plantation (already built, or ordered in `draftBuilds`, a list of town ids) in a town that never welcomed them.
  function hasUnwelcomePlantation(t, draftBuilds) {
    if (PLANT_WELCOME[t.id]) return false;
    return ((G.built[t.id] || {}).plantations > 0) || (draftBuilds || []).indexOf(t.id) >= 0;
  }
  function townMood(townId) {
    need();
    var t = townRow(townId);
    if (!t) return null;
    var e = eng(t.colony), c = G.state.c[sim().ids.indexOf(e)], mine = e === G.eid, ctx = { c: c, foodShort: false, builtHere: false, plantUnwelcome: mine && hasUnwelcomePlantation(t), change: 0, pop: G.towns[townId] || t.pop };
    if (mine) {
      ctx.foodShort = !!(G.lastRep && G.lastRep.goods.provisions.bought > 0) || c.hg > 0;
      if (G.last) {
        ctx.builtHere = (G.last.built || []).some(function (b) { return b.town === townId; });
        (G.last.towns || []).forEach(function (x) { if (x.id === townId) ctx.change = x.after - x.before; });
      }
    }
    return moodFrom(t, ctx);
  }

  // ---------------------------------------------------------------------------------------------------------
  // THE PREVIEW: play next year on a COPY with the current draft and see what happens (no dice, so it is exact).
  // resolveYear never touches the state it is given, so nothing here can change the game or the save. The other
  // twelve colonies use DolSim.computerOrders on the same state, exactly as done() does: so the preview's Coin at
  // year's end equals the real Coin after done() with the same draft (the test checks this to the last decimal).
  // Speed: computer orders do not depend on your draft, so they are made once per year; whole previews are cached
  // on year + draft (+ the extra thing in previewWith) and thrown away when the game moves on.
  // ---------------------------------------------------------------------------------------------------------
  // THE PLAYER MAT (chunk K2): the six plan tracks, this year's three goals and the stars won. The rules are in plans.js; this only remembers.
  // G.goals = { year, list } (set once a year, from the colony as it stands when the year begins); G.stars = { total, last: { year, list } }.
  // Saves from before the mat have neither: the goals are worked out when first asked for, and the stars start at 0.
  function goalList() {
    if (typeof DolPlans === "undefined" || isOver()) return [];
    if (!G.goals || G.goals.year !== G.state.year) G.goals = { year: G.state.year, list: DolPlans.goals(G.state, G.eid, computerSet()) };
    return G.goals.list;
  }
  // PINNED GOALS (chunk 7): up to three things to work toward, each with what it needs and how to get the rest. Kept with the save.
  // ids: "build:<sector>", "power:<road>", "boycott", "goal:<this year's mat goal>".
  var PIN_MAX = 3;
  function one(v) { return String(Math.round(v * 10) / 10); }
  function colonyNow() { return G.state.c[sim().ids.indexOf(G.eid)]; }
  function nextBoycott() { return rules().BOYCOTT_YEARS.filter(function (y) { return y >= G.state.year; })[0] || null; }
  function need_(text, ok, how) { return { text: text, ok: !!ok, how: ok ? "" : how || "" }; }
  function pinInfo(id) {
    var bits = id.split(":"), kind = bits[0], key = bits[1], c = colonyNow(), R2 = rules();
    if (kind === "build") {
      var e = legal().invest.filter(function (x) { return x.sector === key; })[0], sec = R2.SECTORS.filter(function (x) { return x.id === key; })[0];
      if (!e || !sec) return null;
      var lim = buyLimit(), needs = [need_("Coin " + one(e.coin) + " (you have " + one(c.coin) + ")", c.coin >= e.coin, "Earn more, or spend less this year.")];
      e.goods.forEach(function (n, g) {
        if (n <= 0) return;
        var gd = R2.GOODS[g], name = goodName(GOOD_KEYS[gd.id]);
        // short of a good but still able to build = the order buys the rest, so it is not a missing need
        var short = Math.max(0, n - c.g[g]);
        needs.push(need_(name + " " + one(n) + " (in store " + one(c.g[g]) + (short && e.legal ? "; you will buy the rest" : "") + ")", !short || e.legal, "Swap for it, or store it in the storehouse."));
      });
      if (!e.legal) needs.push(need_(plainGoods(e.why), false, ""));
      return { id: id, name: "Build: " + sec.name, needs: needs, ready: e.legal, desk: "trade", tab: "build" };
    }
    if (kind === "power") {
      var r = road(key); if (!r) return null;
      var rg = r.rungs.filter(function (x) { return !x.owned; })[0];
      var home = rules().ROADS.filter(function (x) { return x.id === key; })[0].desk, desk = key === "mission" ? "mission" : home, tab = key === "mission" ? "slots" : "powers";
      if (!rg) return { id: id, name: r.name + ": every power is yours", needs: [], ready: true, desk: desk, tab: tab };
      return { id: id, name: rg.name, needs: [need_(rg.progress || rg.deed, rg.met, rg.deed + "."), need_("Coin " + one(rg.cost) + " (you have " + one(c.coin) + ")", c.coin >= rg.cost, "Earn more, or spend less this year.")],
        ready: rg.met && c.coin >= rg.cost, desk: desk, tab: tab };
    }
    if (kind === "boycott") {
      var y = nextBoycott(); if (!y) return { id: id, name: "The boycotts are over", needs: [], ready: true, desk: "assembly" };
      var IMP2 = R2.GOODS.map(function (x) { return x.id; }).indexOf("imports"), want = c.pop * R2.IMPORT_NEED, have = c.g[IMP2];
      var br = G.state.br.bj || [], last = br.filter(function (x) { return x; }).length, friends = neighbors().filter(function (n) { return n.word === "friend"; }).length;
      var list = [need_(goodName(GOOD_KEYS.imports) + " in store " + one(have) + " of " + one(want), have >= want, "Store some of your crop in the Treasury, send it to London next year, or swap for it. A full store softens the boycott."),
        need_("Friends who may follow you: " + friends, friends >= 2, "Swap with other colonies, especially goods they cannot make.")];
      if (last) list.push(need_("Colonies that joined last time: " + last + " (" + R2.BOYCOTT_NEEDED + " make it work)", last >= R2.BOYCOTT_NEEDED, "Each join makes others likelier next time."));
      return { id: id, name: "Be ready for a boycott", needs: list, ready: have >= want, desk: "assembly" };
    }
    if (kind === "goal") {
      var x = goals().list.filter(function (q) { return q.id === key; })[0];
      return x ? { id: id, name: "Goal: " + x.text, needs: [need_("On track with this year's orders", x.onTrack, x.how)], ready: x.onTrack, desk: x.desk } : null;
    }
    return null;
  }
  function pins() { need(); if (isOver()) return []; return (G.pins || []).map(pinInfo).filter(Boolean); }
  function pinChoices() {
    need(); if (isOver()) return [];
    var ids = [], have = G.pins || [];
    if (rules().BOYCOTT_YEARS.indexOf(G.state.year) >= 0) ids.push("boycott");
    rules().ROADS.forEach(function (rd) { ids.push("power:" + rd.id); });
    legal().invest.forEach(function (e) { if (!/nowhere|no ground|cannot grow|top/i.test(e.why)) ids.push("build:" + e.sector); });
    goals().list.forEach(function (x) { ids.push("goal:" + x.id); });
    return ids.filter(function (id) { return have.indexOf(id) < 0; }).map(pinInfo).filter(Boolean).map(function (p) { return { id: p.id, name: p.name }; });
  }
  function pin(id) {
    need(); var list = (G.pins || []).filter(function (x) { return !!pinInfo(x); });
    if (list.indexOf(id) >= 0) return { ok: true };
    if (list.length >= PIN_MAX) return { ok: false, errors: ["You can pin " + PIN_MAX + " things. Unpin one first."] };
    G.pins = list.concat([id]); persist(); return { ok: true };
  }
  function unpin(id) { need(); G.pins = (G.pins || []).filter(function (x) { return x !== id; }); persist(); }
  // THE ALMANAC: this year, the rumors already heard (next year's price news is one), and a log of past years. Never what is coming.
  function almanac() {
    need(); var R2 = rules(), year = G.state.year, W = typeof DolLetterWords !== "undefined" ? DolLetterWords.YEARS : {}, now = [], rumors = [], past = [];
    var title = function (y) { return W[y] && W[y].title ? W[y].title : ""; };
    if (year > R2.YEAR_END) now.push("The vote. The best ranked colony wins.");
    else {
      if (title(year)) now.push(title(year) + ".");
      if (R2.BOYCOTT_YEARS.indexOf(year) >= 0) now.push("A boycott of British goods is called. It works if " + R2.BOYCOTT_NEEDED + " of 13 join.");
      if (R2.CONGRESS_YEARS.indexOf(year) >= 0) now.push("A Congress of the colonies meets.");
      var rumor = sim().priceRumor ? sim().priceRumor(G.state) : null;
      if (rumor) rumors.push(goodName(GOOD_KEYS[R2.GOODS[rumor.good].id]) + " prices are likely to " + (rumor.dir > 0 ? "jump" : "fall") + " next year.");
    }
    for (var y = Math.min(year, R2.YEAR_END + 1) - 1; y >= START_YEAR; y--) if (title(y)) past.push({ year: y, title: title(y) });
    return { year: year, now: now, rumors: rumors, past: past };
  }
  // History facts on cards: leave out any sentence that names a year still to come. It shows once that year arrives.
  function soFar(text) {
    if (!text) return text || "";
    var year = G ? (isOver() ? rules().YEAR_END + 1 : G.state.year) : START_YEAR;
    return String(text).split(/(?<=[.!?]) +/).filter(function (s) {
      return !(s.match(/\b17[6-9]\d\b/g) || []).some(function (y) { return Number(y) > year; });
    }).join(" ");
  }
  function endStateNow() { return cached("end|" + previewKey(G.draft), function () { return runYear(G.draft).state; }); }
  // { year, stars (total so far), last (the year just judged, or null), list: [{ id, text, how, desk, plan, onTrack }] }
  function goals() {
    need();
    var list = goalList(), ok = list.length && sim().validateOrders(G.state, G.eid, engineOrders(G.draft)).ok, end = ok ? endStateNow() : null;
    return { year: G.state.year, stars: G.stars.total, last: G.stars.last ? copy(G.stars.last) : null,
      list: list.map(function (g) { return { id: g.id, text: plainGoods(g.text), how: plainGoods(g.how), desk: g.desk, plan: g.plan, pile: g.pile || "", onTrack: end ? DolPlans.check(g, end, G.eid) : false }; }) };
  }
  // The six tracks as they are now; `after` = how full each would be after the year with these orders (for a faint second marker).
  function plans() {
    need();
    if (typeof DolPlans === "undefined") return [];
    var now = DolPlans.tracks(copy(G.state), G.eid);
    if (!isOver() && sim().validateOrders(G.state, G.eid, engineOrders(G.draft)).ok) {
      var end = DolPlans.tracks(endStateNow(), G.eid);
      now.forEach(function (t, k) { t.after = end[k].at; t.focus = end[k].focus; t.steps.forEach(function (s, j) { s.after = end[k].steps[j].frac; }); });
    } else now.forEach(function (t) { t.after = t.at; t.steps.forEach(function (s) { s.after = s.frac; }); });
    return now;
  }
  // Which plan the draft leans on (the standing law unless the draft changes it), and the whole list of focus choices with their words.
  function focus() {
    need();
    var c = G.state.c[sim().ids.indexOf(G.eid)];
    return { current: G.draft.pol.focus || rules().FOCUS[c.pol[rules().POLICY_KEYS.indexOf("focus")] || 0].id, choices: rules().FOCUS.map(function (f) { return { id: f.id, name: f.name, bonus: f.bonus, drawback: f.drawback }; }) };
  }

  var pc = null;            // { key: preview } cache
  var compOrders = null;    // { key, orders } the computer colonies' orders for this year
  function computerSet() {
    var key = G.player + "|" + G.state.year;
    if (compOrders && compOrders.key === key) return compOrders.orders;
    var o = {};
    sim().ids.forEach(function (id) { if (id !== G.eid) o[id] = sim().computerOrders(G.state, id); });
    compOrders = { key: key, orders: o };
    return o;
  }
  function runYear(d) {
    var orders = {}, comp = computerSet();
    sim().ids.forEach(function (id) { orders[id] = id === G.eid ? engineOrders(d) : comp[id]; });
    return sim().resolveYear(G.state, orders);
  }
  function buildPreview(d) {
    var r = runYear(d), ids = sim().ids, me = ids.indexOf(G.eid), c0 = G.state.c[me], c1 = r.state.c[me], rep = r.report[G.eid];
    var out = { ok: true, year: G.state.year };
    out.coin = { now: c0.coin, end: c1.coin };
    out.people = { now: colonyPeople(G.state, G.eid), end: colonyPeople(r.state, G.eid) };
    out.mood = { now: c0.con, end: c1.con };
    out.britain = { suspicion: { now: c0.sus, end: c1.sus }, favor: { now: c0.fav, end: c1.fav } };
    // every other benefit a card can promise (chunk H): Defense, Patriot feeling, Influence, Service, Goodwill, Frontier Peace
    out.defense = { now: c0.def, end: c1.def }; out.patriot = { now: c0.pat, end: c1.pat }; out.influence = { now: c0.inf, end: c1.inf };
    out.service = { now: c0.svc, end: c1.svc }; out.goodwill = { now: c0.gw, end: c1.gw }; out.frontier = { now: c0.fp, end: c1.fp };
    out.bySector = rep.bySector ? earningRows(rep.bySector, r.state) : [];
    out.goods = {};
    rules().GOODS.forEach(function (gd, g) {
      var key = GOOD_KEYS[gd.id], x = rep.goods[gd.id];
      out.goods[key] = { name: goodName(key), now: c0.g[g], end: c1.g[g], made: x.made, used: x.used, sold: x.sold, bought: x.bought, taken: x.taken,
        ordered: x.ordered };   // ordered = goods your draft's orders take out of the stock (buildings, deals): the screens show stock minus this
    });
    var fs = steadyScores(r.state), rankEnd = 0, ptsEnd = 0;
    fs.scores.forEach(function (row) { if (row.id === G.eid) { rankEnd = row.rank; ptsEnd = row.total; } });
    out.rank = { now: standings().rank, end: rankEnd };
    out.points = { now: standings().mine.total, end: ptsEnd };       // your Legacy points if the game ended then (buildings count at their full value)
    // Towns: step a COPY of the town numbers, then judge the mood with next year's facts.
    var built = [], plantBuilt = [];
    d.list.forEach(function (o) {
      if (o.type === "invest" && o.sector === "plantations" && o.town && tagProblem(o) === "") plantBuilt.push(o.town);
      var k = rules().SECTORS.map(function (x) { return x.id; }).indexOf(o.sector);
      if (o.type === "invest" && o.town && tagProblem(o) === "" && k >= 0 && c1.s[k] > c0.s[k] && built.indexOf(o.town) < 0) built.push(o.town);
    });
    var X = { state: r.state, towns: copy(G.towns), base: copy(G.base) };
    stepTowns(built, X);
    out.towns = townsOfColony(G.eid).map(function (t) {
      var now = townMood(t.id), end = moodFrom(t, { c: c1, foodShort: rep.goods.provisions.bought > 0, builtHere: built.indexOf(t.id) >= 0, plantUnwelcome: hasUnwelcomePlantation(t, plantBuilt), change: X.towns[t.id] - G.towns[t.id], pop: X.towns[t.id] });
      return { id: t.id, name: t.name, now: G.towns[t.id], end: X.towns[t.id], mood: { now: now.face, end: end.face }, score: { now: now.score, end: end.score }, reasonsEnd: end.reasons };
    });
    out.ledger = rep.lines.map(function (l) { return { key: l.key, label: l.label, amount: l.amount, coin: l.coin }; });
    return out;
  }
  function previewKey(d, extra) { return G.player + "|" + G.state.year + "|" + JSON.stringify(d) + (extra ? "|" + JSON.stringify(extra) : ""); }
  function cached(key, make) {
    if (pc && pc.size > 160) pc = null;     // a long session of clicking must not pile up copies
    if (!pc) pc = { size: 0, items: {} };
    if (!pc.items[key]) { pc.items[key] = make(); pc.size++; }
    return copy(pc.items[key]);
  }
  function preview() {
    need();
    if (isOver()) return { ok: false, errors: ["the game is over: time for the vote"] };
    return cached(previewKey(G.draft), function () { return buildPreview(G.draft); });
  }
  // Is this order legal to add to the draft right now? { ok, why } with a plain sentence (the same words everywhere).
  function canAdd(order) {
    need();
    if (isOver()) return { ok: false, why: "Not now: the game is over." };
    var clean = {};
    ORDER_FIELDS.concat(TAG_FIELDS).forEach(function (k) { if (order && order[k] !== undefined) clean[k] = copy(order[k]); });
    var problem = tagProblem(clean, clean.type === "invest" ? sameSectorCount(clean.sector) : undefined);
    if (problem) return { ok: false, why: "Not now: " + problem + "." };
    var next = copy(G.draft); next.list.push(clean);
    var v = sim().validateOrders(G.state, G.eid, engineOrders(next));
    if (v.ok) return { ok: true, why: "" };
    var msg = (v.errors || []).join(" ");
    var c = G.state.c[sim().ids.indexOf(G.eid)];
    var tabFull = /one pick a year in each tab: (.+?) has its pick/.exec(msg);
    if (tabFull) return { ok: false, why: "Not now: " + tabFull[1] + " already has its pick this year." };
    if (msg.indexOf("free Extra hand") >= 0) return { ok: false, why: "Not now: a Council member needs a free Extra hand." };
    if (msg.indexOf("afford") >= 0) return { ok: false, why: "Not now: with your other orders this would cost " + Math.round(v.cost) + " Coin in all, and you have " + Math.round(c.coin) + "." };
    if (msg.indexOf("twice") >= 0 || msg.indexOf("only once") >= 0 || msg.indexOf("only one") >= 0 || msg.indexOf("two deals") >= 0) return { ok: false, why: "Not now: you already have this order this year." };
    if (msg.indexOf("Goodwill") >= 0) return { ok: false, why: "Not now: you need more Goodwill." };
    if (msg.indexOf("boycott") >= 0) return { ok: false, why: "Not now: the boycott blocks buying Imported Goods." };
    var first = ((v.errors && v.errors[0]) || "the engine will not take this order").replace(/^order \d+: /, "");
    return { ok: false, why: "Not now: " + first.charAt(0).toLowerCase() + first.slice(1) + "." };
  }
  // The draft plus ONE more thing: an order ({ type: ... , maybe town / person }) or a law ({ key, value } or { policy: { key, value } }).
  function previewWith(extra) {
    need();
    if (isOver()) return { ok: false, errors: ["the game is over: time for the vote"] };
    var next = copy(G.draft);
    var pol = extra && extra.policy ? extra.policy : (extra && extra.key !== undefined && extra.value !== undefined ? extra : null);
    if (pol) next.pol[pol.key] = pol.value;
    else {
      var clean = {};
      ORDER_FIELDS.concat(TAG_FIELDS).forEach(function (k) { if (extra && extra[k] !== undefined) clean[k] = copy(extra[k]); });
      var problem = tagProblem(clean, clean.type === "invest" ? sameSectorCount(clean.sector) : undefined);
      if (problem) return { ok: false, errors: [problem] };
      next.list.push(clean);
    }
    var v = sim().validateOrders(G.state, G.eid, engineOrders(next));
    if (!v.ok) return { ok: false, errors: v.errors };      // resolveYear would quietly drop invalid orders, which would mislead
    return cached(previewKey(next, "with"), function () { return buildPreview(next); });
  }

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
    add("Picks: one in each tab, from one shared pot. Extra hands used: " + m.orders.used + " of " + m.orders.slots + ". Status: " + L.status + ".");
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
    L.jobs.forEach(function (o) { if (G.council.indexOf(o.person) >= 0) line(o, "job " + o.job + " (" + o.person + ")"); });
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

  // Sell or hold (chunk I). market(): per good, the shared price rung, plain words for it, a hint and how many colonies sold it last year.
  // goodsStrip(): this colony's storehouse per good with the law the draft would set (sell / keep / hold), the stock, the cap and the amount that would be kept.
  // dealAnswer(deal): would the other colony accept this swap? (computers answer by a fixed rule; a person must send the same swap)
  function market() {
    need();
    // Price Letters ordered in this year's draft already shows next year's prices: they open before the autumn market.
    var c = G.state.c[sim().ids.indexOf(G.eid)], saved = c.pw, out;
    var bought = G.draft.list.filter(function (o) { return o.type === "power"; });
    try {
      if (bought.length) { c.pw = copy(saved || {}); bought.forEach(function (o) { c.pw[o.road] = (c.pw[o.road] || 0) + 1; }); }
      out = sim().marketReport(G.state, sim().ids.indexOf(G.eid));
    } finally { c.pw = saved; }
    return out.map(function (m) { m.hint = m.hint.replace(/^keep some/, "store some").replace(/^hold/, "store"); m.name = goodName(GOOD_KEYS[m.good]); m.note = plainGoods(m.note); return m; });
  }
  function goodsStrip() {
    need();
    var i = sim().ids.indexOf(G.eid), c = G.state.c[i], PK = rules().POLICY_KEYS, saved = c.pol.slice(), savedKp = c.kp, out;
    try {
      var kp = copy(c.kp || {}); Object.keys(G.draft.pol || {}).forEach(function (key) { if (key.indexOf("hold_") === 0) delete kp[key.slice(5)]; });
      Object.keys(G.draft.keep || {}).forEach(function (gid) { kp[gid] = G.draft.keep[gid]; });
      c.kp = kp;
      Object.keys(G.draft.pol || {}).forEach(function (key) { var pi = PK.indexOf(key); if (pi >= 0) c.pol[pi] = rules().POLICY_NAMES[key].indexOf(G.draft.pol[key]); });
      out = sim().goodsReport(G.state, i);
      out.forEach(function (x) { x.name = goodName(GOOD_KEYS[x.good]); });
    } finally { c.pol = saved; if (savedKp === undefined) delete c.kp; else c.kp = savedKp; }
    return out;
  }
  // Chunk 4: the buying limit and this year's needs, counting the orders in the draft (goods keyed by the plain keys).
  function byPlainKey(o) { var r = {}; Object.keys(o).forEach(function (gid) { r[GOOD_KEYS[gid]] = o[gid]; }); return r; }
  function buyLimit() { need(); var b = sim().buyLimit(G.state, G.eid, engineOrders(G.draft)); return { limit: b.limit, used: byPlainKey(b.used), left: byPlainKey(b.left) }; }
  function dealAnswer(deal) { need(); var a = sim().dealAnswer(G.state, G.eid, deal); if (a) a.text = plainGoods(a.text); return a; }

  // Tests hand in fakes here (a T13 table, a save store). Passing nothing resets to the real ones.
  function configure(o) { o = o || {}; cfg.T13 = o.T13 || null; cfg.store = o.store || null; cfg.people = o.people || null; builtFor = null; }

  // ==== CHUNK 2 (the boards): new functions only, nothing above changes ==========================================
  // What each good is needed for this year, for the Treasury storehouse board: per good (engine id, "provisions", "cash" ...)
  // { have, made, needed, spare, by: [{ what, units }] }. The rules work it out (DolSim.goodUses), counting the draft's orders.
  // One extra line per good says what the dearest building you could order now would take; optional: true, so it never counts as "short".
  function goodUses() {
    need();
    var out = sim().goodUses(G.state, G.eid, engineOrders(G.draft)), next = [], L = isOver() ? { invest: [] } : legal();
    L.invest.forEach(function (o) { if (o.legal) (o.goods || []).forEach(function (u, g) { if (u > (next[g] ? next[g].units : 0)) next[g] = { units: u, what: "to build " + rules().SECTOR_NOUN[o.sector] }; }); });
    rules().GOODS.forEach(function (gd, g) {
      var x = out[gd.id]; x.good = gd.id;
      if (next[g] && !x.by.some(function (b) { return b.what === "new buildings"; })) { x.by.push({ what: next[g].what, units: next[g].units, optional: true }); x.needed = Math.round((x.needed + next[g].units) * 100) / 100; }
    });
    return out;
  }
  // ==== end of chunk 2 ===========================================================================================

  // ==== CHUNK 5 (goods you can see) ================================================================================
  // THE STOREHOUSE: per good { good, name, have, makes (the coming harvest), need, short, spare, usedBy: [{ what, place, units }],
  // store (crates that will stay), ship (crates that will sail), coin (what the ship earns), auto, isAuto, cap, stored (the number in force) }.
  // store and ship come from playing this year on a copy, so they are what "End the year" will do.
  function storehouse() {
    need();
    var strip = goodsStrip(), uses = goodUses(), spent = pot(), dry = null;
    if (!isOver()) dry = cached(previewKey(G.draft, ["store"]), function () { var r = runOn(G.state, G.draft); return { goods: r.report[G.eid].goods, g: r.state.c[sim().ids.indexOf(G.eid)].g }; });
    return strip.map(function (x, g) {
      var u = uses[x.good], rep = dry ? dry.goods[x.good] : null, usedBy = [], needed = 0;
      // what the people and the buildings use up, then what each part's picks take from the store
      u.by.forEach(function (b) {
        if (b.optional) return;
        var place = /people (eat|use)/.test(b.what) ? "people" : / burn$/.test(b.what) || b.what === "new buildings" ? "trade" : b.what === "sent to London" ? "trade" : "";
        if (place) usedBy.push({ what: b.what, place: place, units: b.units });
      });
      (spent[x.good] ? spent[x.good].by : []).forEach(function (b) {
        if (b.order.type === "invest" || b.order.type === "london") return;      // counted above
        usedBy.push({ what: "picks", place: b.place, units: b.amount });
      });
      usedBy.forEach(function (b) { needed += b.units; });
      needed = Math.round(needed * 100) / 100;
      var have = u.have, makes = u.made, short = Math.round((needed - have - makes) * 100) / 100;
      return { good: x.good, name: x.name, have: have, makes: makes, need: needed, usedBy: usedBy, short: short > 0.05 ? short : 0, spare: short > 0 ? 0 : -short,
        store: dry ? dry.g[g] : have, ship: rep ? rep.sold : 0, coin: rep ? rep.earned : 0, lost: rep ? rep.lost : 0, taken: rep ? rep.taken : 0, stored: x.keeps, auto: x.auto, isAuto: x.isAuto, cap: x.cap, spoils: x.spoils, raidRisk: x.raidRisk };
    });
  }
  // WHERE A GOOD COMES FROM, town by town: { good, total (a year), towns: [{ id, units }] }. A building's goods go to the towns you have built one in
  // (for the buildings you started with, to the towns that could have one); the land's share is spread by how many people live in each town.
  function goodSources(goodId) {
    need();
    var made = sim().goodMakers(G.state, G.eid, goodId), towns = townsOfColony(G.eid), weight = {}, total = made.land;
    var pop = function (t) { return Object.prototype.hasOwnProperty.call(G.towns, t.id) ? G.towns[t.id] : t.pop; };
    function spread(list, amount) { var sum = list.reduce(function (a, t) { return a + pop(t); }, 0) || 1; list.forEach(function (t) { weight[t.id] = (weight[t.id] || 0) + amount * pop(t) / sum; }); }
    if (made.land > 0) spread(towns, made.land);
    made.sectors.forEach(function (sec) {
      var at = towns.filter(function (t) { return (G.built[t.id] || {})[sec.id] > 0; });
      if (!at.length) at = towns.filter(function (t) { return fitsSector(t, sec.id); });
      spread(at.length ? at : towns, sec.units); total += sec.units;
    });
    var port = towns.filter(function (t) { return fitsSector(t, "shipyards"); }).sort(function (a, b) { return pop(b) - pop(a); })[0];
    return { good: goodId, name: goodName(GOOD_KEYS[goodId]), port: port ? port.id : null, total: Math.round(total * 10) / 10, towns: towns.filter(function (t) { return weight[t.id] >= 0.05; }).map(function (t) { return { id: t.id, units: Math.round(weight[t.id] * 10) / 10 }; }) };
  }

  // GET MORE: the buildings that make a good, each with the town to put it in and what one more level would add a year. The biggest town that can take it.
  function getMore(goodId) {
    need();
    var R = rules(), g = R.GOODS.map(function (x) { return x.id; }).indexOf(goodId), i = sim().ids.indexOf(G.eid), c = G.state.c[i], out = [];
    if (g < 0 || isOver()) return out;
    var towns = townsOfColony(G.eid).slice().sort(function (a, b) { return (G.towns[b.id] || b.pop) - (G.towns[a.id] || a.pop); });
    R.SECTORS.forEach(function (sec, k) {
      if (!(sec.out[g] > 0) || c.s[k] >= sim().sectorMax(k)) return;
      var before = sim().goodMakers(G.state, G.eid, goodId), after, units = 0;
      c.s[k]++; try { after = sim().goodMakers(G.state, G.eid, goodId); } finally { c.s[k]--; }
      after.sectors.forEach(function (x) { if (x.id === sec.id) units = x.units; });
      before.sectors.forEach(function (x) { if (x.id === sec.id) units -= x.units; });
      var best = null;
      towns.forEach(function (t) { if (best && best.legal) return; townActions(t.id).forEach(function (e) { if (e.sector === sec.id && e.order.type === "invest" && (!best || (e.legal && !best.legal))) best = e; }); });
      if (best && units > 0.05) out.push({ sector: sec.id, town: best.town, townName: best.townName, noun: R.SECTOR_NOUN[sec.id].replace(/^an? /, "").replace(/^./, function (x) { return x.toUpperCase(); }), units: Math.round(units * 10) / 10, cost: best.cost, legal: best.legal, why: best.why });
    });
    return out.sort(function (a, b) { return (b.legal - a.legal) || (b.units - a.units); }).slice(0, 2);
  }

  // ==== CHUNK 3 (the tiles and the ghost numbers): new functions only ==============================================
  function runOn(state, d) {
    var orders = {}, comp = computerSet();
    sim().ids.forEach(function (id) { orders[id] = id === G.eid ? engineOrders(d) : comp[id]; });
    return sim().resolveYear(state, orders);
  }
  function cleanOf(o) { var c = {}; ORDER_FIELDS.concat(TAG_FIELDS).forEach(function (k) { if (o && o[k] !== undefined) c[k] = copy(o[k]); }); return c; }
  function sameAs(a, b) { return ORDER_FIELDS.concat(TAG_FIELDS).every(function (k) { return JSON.stringify(a[k]) === JSON.stringify(b[k]); }); }
  // What the colony looks like at the end of a year that was played on a copy.
  function snapOf(r) {
    var i = sim().ids.indexOf(G.eid), c = r.state.c[i], rep = r.report[G.eid], goods = {};
    rules().GOODS.forEach(function (gd, g) { goods[GOOD_KEYS[gd.id]] = { end: c.g[g], made: rep.goods[gd.id].made, used: rep.goods[gd.id].used }; });
    return { coin: c.coin, people: colonyPeople(r.state, G.eid), mood: c.con, suspicion: c.sus, favor: c.fav, defense: c.def, patriot: c.pat, influence: c.inf,
      service: c.svc, goodwill: c.gw, frontier: c.fp, prices: c.pl, trust: c.nt, goods: goods };
  }
  // GHOST NUMBERS: the year's end with this draft, without and with one more order or law ({ key, value }). The "with" side is exactly what
  // done() would give (the same dry run as preview). added = the order is already in the draft, so "without" is the draft with it taken out.
  // { ok: false } when the engine would not take it (the screens then show no ghost).
  function ghost(extra, added) {
    need();
    if (isOver() || !extra) return { ok: false };
    var a = copy(G.draft), b = copy(G.draft);
    if (extra.key !== undefined) b.pol[extra.key] = extra.value;
    else {
      var o = cleanOf(extra);
      if (added) { var at = -1; a.list.forEach(function (x, k) { if (at < 0 && sameAs(x, o)) at = k; }); if (at < 0) return { ok: false }; a.list.splice(at, 1); }
      else { if (tagProblem(o, o.type === "invest" ? sameSectorCount(o.sector) : undefined)) return { ok: false }; b.list.push(o); }
    }
    if (!sim().validateOrders(G.state, G.eid, engineOrders(a)).ok || !sim().validateOrders(G.state, G.eid, engineOrders(b)).ok) return { ok: false };
    return cached(previewKey(b, ["ghost", a]), function () { return { ok: true, without: snapOf(runOn(G.state, a)), with: snapOf(runOn(G.state, b)) }; });
  }
  // WHAT ONE THING DOES BY ITSELF, for the "Now" line on a tile: the year with only this order (and your laws) against the year without it, on a
  // copy with a very full chest, so a choice you cannot pay for yet still shows its real numbers. For a law: that choice against the law you have now.
  function effects(extra) {
    need();
    if (isOver() || !extra) return { ok: false };
    var a = { pol: copy(G.draft.pol), list: [], path: G.draft.path, keep: copy(G.draft.keep || {}) }, b;
    if (extra.key !== undefined) { delete a.pol[extra.key]; b = copy(a); b.pol[extra.key] = extra.value; }
    else { b = copy(a); b.list.push(cleanOf(extra)); }
    return cached(previewKey(b, ["effects", a]), function () {
      var rich = sim().restore(sim().snapshot(G.state));
      rich.c[sim().ids.indexOf(G.eid)].coin += 100000;
      if (!sim().validateOrders(rich, G.eid, engineOrders(a)).ok || !sim().validateOrders(rich, G.eid, engineOrders(b)).ok) return { ok: false };
      return { ok: true, without: snapOf(runOn(rich, a)), with: snapOf(runOn(rich, b)) };
    });
  }
  // ==== end of chunk 3 ===========================================================================================

  // ==== WHAT EVERY CHOICE DOES TO THE SEVEN PILES =================================================================
  // effect(choice, added) -> { ok, now: { pile: points }, later: { pile: -3..3 } }. choice = an order or { key, value } (a law).
  // "Now" is exact: the year played with and without the choice, everything else in the draft the same. "Later" is a forecast to 1776 that changes only
  // this choice: the other colonies do what they would have done, and you do nothing more. opts.now = skip the forecast (it takes longer).
  var fx = { key: "", ahead: null, items: {} };      // the computers' orders for the years ahead, and answers, for one year of one game
  function fxFresh() {
    var key = G.player + "|" + G.state.year + "|" + G.state.seed;
    if (fx.key !== key) fx = { key: key, ahead: null, items: {} };
    return fx;
  }
  // The same colonies, `before` the choice and `after` it: the two order sets to compare, on a chest big enough to pay for both.
  function pairFor(choice, added) {
    var a = copy(G.draft), b, st = G.state;
    if (choice.key !== undefined) {
      var chosen = a.pol[choice.key];
      b = copy(a);
      if (chosen === choice.value) delete a.pol[choice.key]; else b.pol[choice.key] = choice.value;
    } else {
      var o = cleanOf(choice), at = -1;
      a.list.forEach(function (x, k) { if (at < 0 && sameAs(x, o)) at = k; });
      if (added && at >= 0) { b = copy(a); a.list.splice(at, 1); }
      else { b = copy(a); b.list.push(o); }
    }
    var ok = function (s, d) { return sim().validateOrders(s, G.eid, engineOrders(d)); };
    var v = ok(st, b);
    // the tab has its pick already: compare as if this took its place
    if (!v.ok && choice.key === undefined) {
      var tab = sim().tabOf(cleanOf(choice)), same = tab && function (x) { var t = sim().tabOf(x); return t && t.place === tab.place && t.tab === tab.tab && !sameAs(x, cleanOf(choice)); };
      if (same) { a.list = a.list.filter(function (x) { return !same(x); }); b.list = b.list.filter(function (x) { return !same(x); }); v = ok(st, b); }
    }
    // short of Coin: still show what it would do, with just enough added to both sides to pay for it
    if (!v.ok) {
      var i = sim().ids.indexOf(G.eid), need = (v.cost || 0) - st.c[i].coin;
      if (need > 0) { st = sim().restore(sim().snapshot(st)); st.c[i].coin += Math.ceil(need) + 1; v = ok(st, b); }
    }
    return v.ok && ok(st, a).ok ? { state: st, a: a, b: b } : null;
  }
  function ordersFor(d, others) { var o = {}; sim().ids.forEach(function (id) { o[id] = id === G.eid ? engineOrders(d) : others[id]; }); return o; }
  function aheadOrders() {
    var f = fxFresh();
    if (f.ahead) return f.ahead;
    var s = sim().resolveYear(G.state, ordersFor(emptyDraft(), computerSet())).state, list = [];
    while (s.year <= rules().YEAR_END) {
      var o = {}; sim().ids.forEach(function (id) { o[id] = id === G.eid ? { list: [] } : sim().computerOrders(s, id); });
      list.push(o); s = sim().resolveYear(s, o).state;
    }
    f.ahead = list;
    return list;
  }
  function toEnd(state) { aheadOrders().forEach(function (o) { if (state.year <= rules().YEAR_END) state = sim().resolveYear(state, o).state; }); return state; }
  function arrows(x) { var A = rules().ARROWS, m = Math.abs(x), n = m < A[0] ? 0 : m < A[1] ? 1 : m < A[2] ? 2 : 3; return x < 0 ? -n : n; }
  function effect(choice, added, opts) {
    need();
    if (isOver() || !choice) return { ok: false };
    var f = fxFresh(), key = JSON.stringify([choice.key !== undefined ? [choice.key, choice.value] : cleanOf(choice), !!added, G.draft]), r = f.items[key];
    if (opts && opts.peek && !(r && r.later)) return { ok: false, pending: true };
    if (!r) {
      var p = pairFor(choice, added);
      if (!p) return { ok: false };
      var endA = sim().resolveYear(p.state, ordersFor(p.a, computerSet())).state, endB = sim().resolveYear(p.state, ordersFor(p.b, computerSet())).state;
      var x = sim().piles(endA, G.eid), y = sim().piles(endB, G.eid), now = {};
      Object.keys(x).forEach(function (k) { now[k] = y[k] - x[k]; });
      r = f.items[key] = { ok: true, now: now, later: null, ends: [endA, endB] };
    }
    if (!r.later && !(opts && opts.now)) {
      var a = sim().piles(toEnd(r.ends[0]), G.eid), b = sim().piles(toEnd(r.ends[1]), G.eid), later = {};
      Object.keys(a).forEach(function (k) { later[k] = arrows(b[k] - a[k]); });
      r.later = later; r.ends = null;
    }
    return { ok: true, now: copy(r.now), later: r.later ? copy(r.later) : null };
  }
  // ==== end of what every choice does ============================================================================

  // ==== ONE PICK PER TAB, ONE SHARED POT =========================================================================
  // What one order would take and buy, after everything already chosen: { coin, goods, buy, buyCoin, home } (goods keyed by the engine's ids).
  function stockNow() {
    var v = check(), c = G.state.c[sim().ids.indexOf(G.eid)];
    return rules().GOODS.map(function (gd, g) { return Math.max(0, (v.spent || []).reduce(function (n, x) { return n - x.goods[g]; }, c.g[g])); });
  }
  function pickCost(order) {
    need();
    var joined = (G.draft.pol.boycott !== undefined ? G.draft.pol.boycott === "join" : undefined);
    return sim().pickCost(G.state, G.eid, cleanOf(order), stockNow(), joined);
  }
  function pickGoods(order) { need(); return sim().pickCost(G.state, G.eid, cleanOf(order), [0, 0, 0, 0, 0, 0], false).goods; }
  // Would adding this take up an Extra hand (its tab already has its pick)?
  function needsHand(order) {
    need();
    var next = copy(G.draft); next.list.push(cleanOf(order));
    var v = sim().validateOrders(G.state, G.eid, engineOrders(next)), now = check();
    return !!(v.picks && now.picks && v.picks.over > now.picks.over);
  }
  // THE POT: { coin: { had, left, by: [{ place, order, amount }] }, provisions: ..., and so on for each good }. left is what is still unspent.
  function pot(d) {
    need();
    var v = sim().validateOrders(G.state, G.eid, engineOrders(d || G.draft)), c = G.state.c[sim().ids.indexOf(G.eid)], list = (d || G.draft).list, out = {};
    function row(had) { return { had: had, left: had, by: [] }; }
    out.coin = row(c.coin);
    rules().GOODS.forEach(function (gd, g) { out[gd.id] = row(c.g[g]); });
    (v.spent || []).forEach(function (x, n) {
      var o = list[n]; if (!o) return;
      var t = sim().tabFor(G.state, G.eid, cleanOf(o)) || sim().tabOf(cleanOf(o)), place = t ? t.place : "assembly";
      function add(key, amount) { if (Math.abs(amount) < 1e-9) return; var r = out[key]; r.left = Math.round((r.left - amount) * 100) / 100; if (amount > 0) r.by.push({ place: place, order: copy(o), amount: Math.round(amount * 100) / 100 }); }
      add("coin", x.coin);
      rules().GOODS.forEach(function (gd, g) { add(gd.id, x.goods[g]); });
    });
    return out;
  }
  // EVERY CHOICE THAT IS A PICK, as plain orders, by part and tab (for the tab marks and the "you could no longer pay for" line).
  function choices() {
    need(); if (isOver()) return [];
    var L = legal(), out = [], inDraft = {};
    function add(order, legalNow) { var t = sim().tabFor(G.state, G.eid, order); if (t) out.push({ order: order, place: t.place, tab: t.tab, legal: legalNow !== false }); }
    L.invest.forEach(function (e) { if (!/nowhere|no ground|cannot grow|top level/i.test(e.why || "")) add({ type: "invest", sector: e.sector }, e.legal); });
    if (L.recruit) add({ type: "recruit" }, L.recruit.legal);
    L.aid.concat(L.sympathy).forEach(function (a) { add({ type: "aid", to: a.to, amount: a.amount }, a.legal); });
    add({ type: "muster" }, L.muster.legal); add({ type: "petition" }, L.petition.legal);
    if (L.mission.stepsNeeded && L.mission.steps < rules().MISSION_STEPS) add({ type: "mission" }, L.mission.legal);
    L.acts.forEach(function (a) { if (!a.veto && !a.inPlace) add({ type: "act", act: a.act }, a.legal); });
    var seen = 0;
    L.deals.forEach(function (d) { if (seen < 6 && d.legal && d.answer && d.answer.accept !== false) { seen++; add({ type: "deal", with: d.with, give: d.give, get: d.get }, true); } });
    L.ventures.forEach(function (x) { add({ type: "venture", with: x.with }, x.legal); });
    if (L.london && L.london.legal) add({ type: "london", amount: L.london.amount }, true);
    L.powers.forEach(function (pw) { if (!pw.route) add({ type: "power", road: pw.road }, pw.legal); else if (!inDraft[pw.road]) { inDraft[pw.road] = 1; add({ type: "power", road: pw.road, route: pw.route }, pw.legal); } });
    if (L.slot) add({ type: "slot" }, L.slot.legal);
    return out;
  }
  // Would this be allowed with a full chest and storehouse? Tells "you cannot pay for it" from "it is still locked".
  function payable(order) {
    var rich = sim().restore(sim().snapshot(G.state)), c = rich.c[sim().ids.indexOf(G.eid)];
    c.coin += 100000; c.g = c.g.map(function (x) { return x + 1000; });
    return sim().validateOrders(rich, G.eid, { pol: G.draft.pol, keep: G.draft.keep || {}, list: [cleanOf(order)] }).ok;
  }
  // THE TABS: for each part { id, name, tabs: [{ id, name, kind, state }], done, total, started, settled }. state: "picked", "could" (you can pay for
  // something), "broke" (nothing you can pay for), "set" (a setting, always answered), "look", "none" (nothing to choose this year).
  function tabState() {
    need();
    var R = rules(), picked = {}, byTab = {};
    G.draft.list.forEach(function (o) { var t = sim().tabFor(G.state, G.eid, cleanOf(o)); if (t) picked[t.place + "/" + t.tab] = (picked[t.place + "/" + t.tab] || 0) + 1; });
    choices().forEach(function (x) { (byTab[x.place + "/" + x.tab] = byTab[x.place + "/" + x.tab] || []).push(x); });
    return R.PLACES.map(function (pl) {
      var done = 0, total = 0, started = false, open = false, closed = !partOpen(pl.id);
      var tabs = pl.tabs.filter(function (t) { return tabShown(pl.id, t.id); }).map(function (t) {
        var key = pl.id + "/" + t.id, state = "none";
        if (t.kind === "look") state = "look";
        else if (picked[key]) { state = "picked"; started = true; }
        else if (t.kind === "setting") state = "set";
        else {
          var list = byTab[key] || [];
          if (list.some(function (x) { return x.legal && canAdd(x.order).ok; })) { state = "could"; open = true; }
          else if (list.some(function (x) { return payable(x.order); })) state = "broke";      // short of Coin or goods; a locked thing is not "broke"
        }
        if (t.kind !== "look" && state !== "none") { total++; if (state === "picked" || state === "set") done++; }
        return { id: t.id, name: t.name, kind: t.kind, state: state };
      });
      return { id: pl.id, name: pl.name, tabs: tabs, done: done, total: total, started: started, open: open, closed: closed, fresh: news(pl.id).length, settled: !!G.settled[pl.id] };
    });
  }
  // What choosing this would take the place of: the picks already in its tab, when taking them out would make room. null = nothing to swap.
  function swapFor(order) {
    need();
    if (isOver() || canAdd(order).ok) return null;
    var t = sim().tabFor(G.state, G.eid, cleanOf(order)); if (!t) return null;
    var next = copy(G.draft), out = [];
    next.list = next.list.filter(function (o) { var u = sim().tabFor(G.state, G.eid, cleanOf(o)); if (u && u.place === t.place && u.tab === t.tab) { out.push(copy(o)); return false; } return true; });
    if (!out.length || out.some(function (o) { return sameAs(cleanOf(o), cleanOf(order)); })) return null;     // already picked: nothing to swap
    var clean = {}; ORDER_FIELDS.concat(TAG_FIELDS).forEach(function (k) { if (order[k] !== undefined) clean[k] = copy(order[k]); });
    next.list.push(clean);
    return judgeDraft(next).ok ? out : null;
  }
  // CHOOSING: like addOrder, but when the tab already has its pick (and no Extra hand is free) the new one takes its place.
  function pickOrder(order) {
    var r = addOrder(order);
    if (r.ok) return r;
    var t = sim().tabFor(G.state, G.eid, cleanOf(order)); if (!t) return r;
    var saved = copy(G.draft), swapped = [];
    for (var n = G.draft.list.length - 1; n >= 0; n--) {
      var u = sim().tabFor(G.state, G.eid, cleanOf(G.draft.list[n]));
      if (!u || u.place !== t.place || u.tab !== t.tab) continue;
      var gone = removeOrder(n); if (!gone.ok) break;
      swapped.push(gone.order); (gone.removed || []).forEach(function (o) { swapped.push(o); });
      var again = addOrder(order);
      if (again.ok) { again.swapped = swapped; return again; }
      break;
    }
    G.draft = saved; persist();
    return r;
  }
  // WHAT THIS PICK WOULD CROWD OUT: the choices you could pay for now, in tabs still empty, that you could not pay for after it.
  function crowdsOut(order) {
    need();
    if (!canAdd(order).ok) return [];
    var t = sim().tabFor(G.state, G.eid, cleanOf(order)), next = copy(G.draft), picked = {};
    next.list.push(cleanOf(order));
    G.draft.list.forEach(function (o) { var u = sim().tabFor(G.state, G.eid, cleanOf(o)); if (u) picked[u.place + "/" + u.tab] = 1; });
    var out = [], found = {};
    choices().forEach(function (x) {
      var key = x.place + "/" + x.tab;
      if (picked[key] || found[key] || (t && t.place === x.place && t.tab === x.tab) || !x.legal) return;
      if (!canAdd(x.order).ok) return;
      var trial = copy(next); trial.list.push(cleanOf(x.order));
      var v = sim().validateOrders(G.state, G.eid, engineOrders(trial));
      if (!v.ok && v.errors.join(" ").search(/afford|buy|boycott|Timber|enough/i) >= 0) { found[key] = 1; out.push(x); }
    });
    return out;
  }
  // SETTLING A PART is only on this screen: it is never sent to the engine, and it starts again each year.
  function settle(place, on) { need(); if (on === false) delete G.settled[place]; else G.settled[place] = true; persist(); }
  function isSettled(place) { need(); return !!G.settled[place]; }
  function carryOnRest() { need(); rules().PLACES.forEach(function (p) { G.settled[p.id] = true; }); persist(); }
  // SAME AGAIN: last year's picks of one part (or one tab) that are still possible and whose tab is empty.
  function lastPicksFor(place, tabId) {
    need();
    var have = {};
    G.draft.list.forEach(function (o) { var u = sim().tabFor(G.state, G.eid, cleanOf(o)); if (u) have[u.place + "/" + u.tab] = 1; });
    return (G.lastPicks || []).filter(function (o) {
      if (o.type === "slot" || o.type === "power") return false;
      var t = sim().tabFor(G.state, G.eid, cleanOf(o));
      return t && t.place === place && (!tabId || t.tab === tabId) && !have[t.place + "/" + t.tab] && canAdd(o).ok;
    }).map(copy);
  }
  function sameAgain(place, tabId) {
    var added = [];
    lastPicksFor(place, tabId).forEach(function (o) { if (addOrder(o).ok) added.push(o); });
    return { ok: added.length > 0, added: added };
  }

  return {
    ghost: ghost, effects: effects,
    pickCost: pickCost, pot: pot, choices: choices, tabState: tabState, swapFor: swapFor, pickGoods: pickGoods, needsHand: needsHand, pickOrder: pickOrder, crowdsOut: crowdsOut,
    lockOf: lockOf, partOpen: partOpen, tabShown: tabShown, unlocks: unlocks, keys: keys, news: news, isNew: isNew, seeNew: seeNew, opens: opens, openAll: openAll,
    settle: settle, isSettled: isSettled, carryOnRest: carryOnRest, lastPicksFor: lastPicksFor, sameAgain: sameAgain,
    configure: configure, start: start, hasSave: hasSave, load: load, save: save, clearSave: clearSave, player: player, year: year, isOver: isOver,
    legal: legal, draft: draft, setPolicy: setPolicy, addOrder: addOrder, removeOrder: removeOrder, setPath: setPath, clearDraft: clearDraft,
    check: check, comingSoon: comingSoon, slotsUsed: slotsUsed, meters: meters, forecast: forecast, britain: britain, boycottTally: boycottTally, townPeople: townPeople, allTownPeople: allTownPeople, townMilestone: townMilestone, milestones: milestones, milestoneOf: milestoneOf,
    done: done, vote: vote, finalResult: finalResult, setAutosave: setAutosave, colonyName: colonyName, mapId: mapId, describe: describe,
    pins: pins, pinChoices: pinChoices, pin: pin, unpin: unpin, almanac: almanac, soFar: soFar, preview: preview, previewWith: previewWith, plans: plans, goals: goals, effect: effect, history: function () { need(); return copy(G.hist || []); }, focus: focus, lastLedger: lastLedger, earnings: earnings, sectorYield: sectorYield, canHave: canHave, yearsLeft: function () { need(); return Math.max(0, rules().YEAR_END - G.state.year + 1); }, townMood: townMood, goods: goods, canAdd: canAdd, goodName: goodName,
    market: market, goodUses: goodUses, buyLimit: buyLimit, goodsStrip: goodsStrip, setKeep: setKeep, storehouse: storehouse, goodSources: goodSources, getMore: getMore, dealAnswer: dealAnswer, tierList: tierList, townActions: townActions, townBuildings: townBuildings, council: council, invitable: invitable, lastResult: lastResult, standings: standings, scoreboard: scoreboard, neighbors: neighbors, mission: mission, road: road, buildsToward: buildsToward
  };
})();

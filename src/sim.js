// DAWN OF LIBERTY: THE RULES ENGINE (no graphics). One global object, `DolSim`, that works in a browser page
// (as a plain script, after rules-data.js) and in the terminal test (macOS jsc). It never touches the page.
//
// How it works, in one paragraph: a game is one plain "state" object (numbers, short arrays, nothing fancy).
// `resolveYear(state, orders)` never changes the state it is given. It copies it, plays the whole year in a fixed
// published order, and returns the NEW state plus plain-language "what changed" lines for each colony. There are
// no dice and no Math.random: the same seed and the same orders always give the same game. The only random-looking
// step is a seeded shuffle at setup (the news-card order and which secret Mission each colony is dealt).
//
// Sections:
//   1. Helpers            2. The market        3. Reading a colony    4. Orders: legal, valid, planned
//   5. Resolving a year   6. The vote, endings and scores            7. Public object
var DolSim = (function () {
  "use strict";
  var R = DolRules;

  // ==========================================================================================================
  // 1. HELPERS
  // ==========================================================================================================
  var N = R.COLONIES.length;                       // 13
  var GN = R.GOODS.length;                         // 6 goods
  var SN = R.SECTORS.length;                       // 9 sectors
  var IDX = {};                                    // colony id -> position in map order (north to south)
  R.COLONIES.forEach(function (c, i) { IDX[c.id] = i; });
  var SECTOR_IDX = {};
  R.SECTORS.forEach(function (s, i) { SECTOR_IDX[s.id] = i; });
  var GOOD_IDX = {};
  R.GOODS.forEach(function (g, i) { GOOD_IDX[g.id] = i; });
  var PROV = 0, CASH = 1, TIMB = 2, FURS = 3, RUM = 4, IMP = 5;
  var F_FARMS = 0, F_PLANT = 1, F_LUMBER = 3, F_SHIP = 4, F_TRADE = 6, F_SCHOOL = 7, F_MIL = 8;
  var PK = R.POLICY_KEYS;
  var P_TAX = 0, P_LAND = 1, P_TOL = 2, P_STANCE = 3, P_WEST = 4, P_TRADE = 5, P_BOYCOTT = 6, P_HOLD = 7, P_FOCUS = PK.indexOf("focus");   // P_HOLD + good number: Sell or hold (0 sell, 1 keep, 2 hold)

  // diminishing returns: level 1 gives 1, level 2 gives 1.8, level 3 gives 2.44 ... (each adds 80% of the last)
  var CURVE = [0];
  (function () { var tot = 0, add = 1; for (var l = 1; l <= R.SECTOR_MAX_LEVEL + 1; l++) { tot += add; add *= R.DIMINISHING; CURVE.push(tot); } })();

  function r2(x) { return Math.round(x * 100) / 100; }
  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function isInt(x) { return typeof x === "number" && isFinite(x) && Math.floor(x) === x; }
  function own(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }

  // The seeded random generator is used ONLY inside newGame (setup shuffle). Nothing else may call it.
  function seededRandom(seed) {
    var a = (seed >>> 0) || 1;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function labour(c) { return clamp(Math.sqrt(c.pop) / 10, R.LABOUR_MIN, R.LABOUR_MAX); }
  function towns(c) { return Math.min(R.TOWN_MAX, R.TOWN_BASE + Math.floor(c.pop / R.TOWN_PER_POP)); }
  function isBoycottYear(year) { return R.BOYCOTT_YEARS.indexOf(year) >= 0; }
  function isHuman(s, id) { return s.hum.indexOf(id) >= 0; }

  // The player's focus (R.FOCUS): the yearly numbers of the plan this colony leans on; "none" (and every computer) has none.
  function focusFx(c) { var f = R.FOCUS[c.pol[P_FOCUS] || 0]; return f ? f.fx : {}; }

  // EXTRA HANDS (see R.SLOTS). c.sl = how many this colony has opened.
  function openSlots(c) { return R.SLOTS.start + (c.sl || 0); }
  // The n-th Extra hand (0 = the first): its price now and the Secret Mission deed that opens the right to buy it (see R.SLOTS.steps).
  // met = the deed is done; deed = what it is in words; progress = how far along it is.
  function slotStep(s, c, n) {
    var st = R.SLOTS.steps[n]; if (!st) return null;
    var i = s.c.indexOf(c), met = !!(c.op && c.op["slot:" + n] !== undefined) || (st.goal ? missionOK(s, i) : c.ms >= st.steps);
    var deed = st.goal ? "your Secret Mission's goal met" : (st.steps >= R.MISSION_STEPS ? "all " + R.MISSION_STEPS : st.steps) + " Mission steps";
    var progress = st.goal ? (c.ms < R.MISSION_STEPS ? c.ms + " of " + R.MISSION_STEPS + " steps, then " : "") + missionProgress(s, i) : Math.min(c.ms, st.steps) + " of " + st.steps + " steps";
    return { slot: R.SLOTS.start + n + 1, name: st.name, cost: orderCoin(c, st.coin), met: met, deed: deed, progress: progress };
  }
  function slotInfo(state, colonyId) {
    upgrade(state);
    var c = state.c[IDX[colonyId]], locked = [];
    for (var n = c.sl; n < R.SLOTS.steps.length; n++) locked.push(slotStep(state, c, n));
    return { open: openSlots(c), max: R.SLOTS.start + R.SLOTS.steps.length, locked: locked };
  }
  // POWERS (R.ROADS). c.pw = { roadId: rungs owned }, c.rt = the goods of your routes (first = Named route), c.ru = years the Named route has
  // shipped, c.sw = swaps made. The Mission road is the order slots, so its count is c.sl.
  var ROAD_IDX = {}; R.ROADS.forEach(function (r, i) { ROAD_IDX[r.id] = i; });
  function powerCount(c, road) { return road === "mission" ? c.sl || 0 : (c.pw && c.pw[road]) || 0; }
  // What a colony's powers add up to for one thing they give (a number), over every rung it owns.
  function powerSum(c, key) { var n = 0; R.ROADS.forEach(function (r) { (r.rungs || []).slice(0, powerCount(c, r.id)).forEach(function (g) { if (typeof g[key] === "number") n += g[key]; }); }); return n; }
  function powerHas(c, flag) { return R.ROADS.some(function (r) { return (r.rungs || []).slice(0, powerCount(c, r.id)).some(function (g) { return g[flag]; }); }); }
  function deedPart(c, d) {
    var at = d.kind === "act" ? 1 : d.kind === "coin" ? Math.round(d.at * labour(c)) : d.at;
    var have = d.kind === "swaps" ? c.sw || 0 : d.kind === "routeYears" ? c.ru || 0 : d.kind === "level" ? c.s[SECTOR_IDX[d.sector]] : d.kind === "coin" ? Math.floor(Math.max(0, c.coin))
      : d.kind === "stat" ? Math.floor(c[d.key] || 0) : d.kind === "ventures" ? (c.jv || []).length : d.kind === "act" ? (c.sa[ACT_IDX[d.id]] ? 1 : 0) : 0;
    return { kind: d.kind, id: d.id || "", sector: d.sector || "", word: d.word, have: Math.min(have, at), need: at, met: have >= at };
  }
  function deedWords(parts) { return parts.map(function (p) { return p.kind === "act" ? p.word + (p.have ? " (in place)" : " (not yet)") : p.word + " " + p.have + " of " + p.need; }).join(", "); }
  // UNLOCKS (R.UNLOCKS). A key is judged on the colony as it stands; once met it is written in c.op (the year) and never locks again.
  var UNLOCK = {}; R.UNLOCKS.forEach(function (u) { UNLOCK[u.id] = u; });
  function keyParts(s, i, u, c) {
    c = c || s.c[i];
    return u.deed.map(function (d) {
      var have;
      if (d.kind === "played") have = s.year - R.YEAR_START;
      else if (d.kind === "hosted") have = c.ht || 0;
      else if (d.kind === "aided") have = c.ad || 0;
      else if (d.kind === "smuggled") have = c.sq || 0;
      else if (d.kind === "mission") have = c.ms;
      else if (d.kind === "friend") { have = 0; (c.rel || []).forEach(function (v, j) { if (j !== i && v >= R.REL.friend) have++; }); }
      else return deedPart(c, d);
      return { kind: d.kind, id: "", sector: "", word: d.word, have: Math.min(have, d.at), need: d.at, met: have >= d.at };
    });
  }
  function keyMet(s, i, u, c) {
    c = c || s.c[i];
    if (u.from && s.year < u.from) return false;
    if (u.id.indexOf("sector:") === 0 && c.s[SECTOR_IDX[u.id.slice(7)]] > 0) return true;       // you already have one
    var parts = keyParts(s, i, u, c), test = function (p) { return p.met; };
    return !parts.length || (u.any ? parts.some(test) : parts.every(test));
  }
  function openId(s, i, id) {
    var u = UNLOCK[id];
    if (!u) return true;
    var c = s.c[i];
    return !!(c.op && c.op[id] !== undefined) || keyMet(s, i, u);
  }
  // A key whose deed can slip back (Coin, a meter, a friend) has to be written down; the others only ever go up.
  function canSlip(u) { return u.deed.some(function (d) { return d.kind === "coin" || d.kind === "stat" || d.kind === "friend"; }); }
  // Write down every key that is met now; returns the ids that were not written before. A player's colony writes them all (the screens show what is
  // new); a computer's only those that could slip back, so saved games stay small.
  function openKeys(s, i) {
    var c = s.c[i], out = [], mine = isHuman(s, R.COLONIES[i].id);
    R.UNLOCKS.forEach(function (u) { if (c.op[u.id] === undefined && (mine || canSlip(u)) && keyMet(s, i, u)) { c.op[u.id] = s.year; out.push(u.id); } });
    return out;
  }
  // Test links and tests only: open everything (or the ids named) without doing the deeds. An act's own requirement (Crown Favor, militia level,
  // Native trust) still counts unless that key is named, so the tests of those rules keep their meaning.
  function openAll(state, colonyId, ids) {
    upgrade(state);
    var c = state.c[IDX[colonyId]];
    R.UNLOCKS.forEach(function (u) {
      var named = ids && (ids.indexOf(u.id) >= 0 || ids.indexOf(u.id.replace(/^[a-z]+:/, "")) >= 0);
      var own_ = u.id.indexOf("act:") === 0 ? R.ACTS[ACT_IDX[u.id.slice(4)]] : null;
      if ((named || (!ids && !(own_ && (own_.favor || own_.needs || own_.needsTrust)))) && c.op[u.id] === undefined) c.op[u.id] = state.year - 1;
    });
    return state;
  }
  // Is this a card the colony may see at all? (Nothing dated before its year, nothing that can never apply.)
  function keyShown(s, i, u) {
    var c = s.c[i];
    if (u.from && s.year < u.from) return false;
    if (u.cash && !growsCash(i, c)) return false;
    if (u.once && !((c[u.once] || 0) >= 1)) return false;
    return true;
  }
  // Every key of one colony: { id, place, tab, name, gives, open, since, parts, near (0..1), go, goWord, hint, closed, any }. place = one part, or all.
  function keyInfo(s, i, u) {
    var c = s.c[i], parts = keyParts(s, i, u), open = openId(s, i, u.id);
    var shares = parts.map(function (p) { return p.need > 0 ? Math.max(0, Math.min(1, p.have / p.need)) : 1; });
    var near = !shares.length ? 0 : u.any ? Math.max.apply(null, shares) : shares.reduce(function (a, b) { return a + b; }, 0) / shares.length;
    return { id: u.id, place: u.place, tab: u.tab, name: u.name, gives: u.gives, open: open, since: c.op ? c.op[u.id] : undefined, parts: parts, near: open ? 1 : near,
      go: u.go || null, goWord: u.goWord || "", hint: u.hint || "", closed: !!u.closed, any: !!u.any, road: u.road || "", rung: u.rung || 0 };
  }
  function keysOf(state, colonyId, place) {
    upgrade(state);
    var i = IDX[colonyId];
    return R.UNLOCKS.filter(function (u) { return (!place || u.place === place) && keyShown(state, i, u); }).map(function (u) { return keyInfo(state, i, u); });
  }
  // The locked cards of one part, closest to opening first. A closed part has one card, its own key. Only the next rung of a Power road counts.
  function unlocks(state, colonyId, place) {
    upgrade(state);
    var i = IDX[colonyId], c = state.c[i], part = "part:" + place;
    if (UNLOCK[part] && !openId(state, i, part)) return [keyInfo(state, i, UNLOCK[part])];
    return keysOf(state, colonyId, place).filter(function (k) { return !k.open && !k.closed && (!k.road || k.rung === powerCount(c, k.road) + 1); })
      .map(function (k, n) { k.order = n; return k; }).sort(function (a, b) { return b.near - a.near || a.order - b.order; });
  }
  // A tab is hidden until its first choice opens.
  function tabShown(s, i, place, tab) {
    var c = s.c[i], part = "part:" + place;
    if (UNLOCK[part] && !openId(s, i, part)) return false;
    if (tab === "powers") return R.UNLOCKS.some(function (u) { return u.place === place && u.road && (powerCount(c, u.road) > 0 || openId(s, i, u.id)); });
    if (place === "trade" && tab === "ships") return growsCash(i, c) && openId(s, i, "london");
    if (place === "letters" && tab === "ventures") return (c.jv || []).length > 0 || openId(s, i, "venture");
    if (place === "mission" && tab === "slots") return (c.sl || 0) > 0 || openId(s, i, "slot");
    return true;
  }
  // The words of a refusal.
  function lockWords(s, i, id) {
    var u = UNLOCK[id], parts = keyParts(s, i, u);
    if (u.from && s.year < u.from) return "Not yet";
    if (u.closed && !u.deed.some(function (d) { return d.kind !== "played"; })) return "needs your first year finished";
    var bits = parts.map(function (p) {
      return p.kind === "act" ? p.word : p.kind === "stat" ? p.word + " " + p.need + " (you have " + Math.floor(p.have) + ")" : p.word + " " + p.need + " (you have " + p.have + ")";
    });
    return "needs " + bits.join(u.any ? " or " : " and ") + (u.id === "act:treaty" ? ": send envoys" : "");
  }
  // Which locked thing stops this order ("" = none). Answering a trouble that is on is never locked.
  function orderLock(s, i, o) {
    var c = s.c[i], need = [], k = o && underlying(o);
    if (!o) return "";
    if (o.type === "act" && own(ACT_IDX, o.act)) { var a = R.ACTS[ACT_IDX[o.act]]; if (a.ev && c.ev[a.ev[0]] > 0) return ""; }
    if (o.type === "invest") need = ["sector:" + o.sector];
    else if (o.type === "mission" || o.type === "slot") need = ["part:mission"];
    else if (o.type === "london") need = ["london"];
    else if (o.type === "venture") need = ["venture"];
    else if (o.type === "aid") need = [o.amount >= 15 ? "aid:15" : o.amount >= 10 ? "aid:10" : ""];
    else if (k === "muster") need = ["part:militia"];
    else if (typeof k === "string" && own(ACT_IDX, k)) {
      if (R.ACTS[ACT_IDX[k]].desk === "frontier" && k !== "survey") need.push("part:frontier");
      need.push("act:" + k);
    }
    for (var n = 0; n < need.length; n++) if (need[n] && !openId(s, i, need[n])) return need[n];
    return "";
  }
  function lawLock(s, i, key, value) {
    var c = s.c[i], id = "law:" + key + ":" + value;
    if (R.POLICY_NAMES[key][c.pol[PK.indexOf(key)]] === value) return "";      // what you already have stays yours
    if (key === "west" && value === "push" && !openId(s, i, "part:frontier")) return "part:frontier";
    return openId(s, i, id) ? "" : id;
  }
  // What choosing an order (or a law: { key, value }) would move: every locked, visible key it takes a step toward. [{ id, name, have, need, done }]
  function opensBy(state, colonyId, o) {
    upgrade(state);
    var s = state, i = IDX[colonyId], c = s.c[i], after = {}, out = [];
    if (!o) return out;
    Object.keys(c).forEach(function (k) { after[k] = c[k]; });
    var act = function (id) { after.sa = c.sa.slice(); after.sa[ACT_IDX[id]] = 1; var a = R.ACTS[ACT_IDX[id]]; if (id === "host") after.ht = (c.ht || 0) + 1; if (a.now && a.now.nt) after.nt = c.nt + a.now.nt; if (a.now && a.now.pat) after.pat = c.pat + a.now.pat; };
    var k = o.type ? underlying(o) : "";
    if (o.key === "trade" && o.value !== "legal") after.sq = (c.sq || 0) + 1;
    else if (o.type === "invest") { after.s = c.s.slice(); after.s[SECTOR_IDX[o.sector]]++; }
    else if (o.type === "deal") after.sw = (c.sw || 0) + 1;
    else if (o.type === "venture") { after.sw = (c.sw || 0) + 2; after.jv = (c.jv || []).concat([-1]); }
    else if (o.type === "mission") after.ms = c.ms + 1;
    else if (k === "aid") after.ad = (c.ad || 0) + 1;
    else if (k === "muster") after.def = c.def + R.MUSTER_DEFENSE;
    else if (k === "petition") after.fav = c.fav + R.PETITION_FAVOR;
    else if (typeof k === "string" && own(ACT_IDX, k)) act(k);
    R.UNLOCKS.forEach(function (u) {
      if (!keyShown(s, i, u) || openId(s, i, u.id) || (u.road && u.rung !== powerCount(c, u.road) + 1)) return;
      var was = keyParts(s, i, u, c), now = keyParts(s, i, u, after), done = keyMet(s, i, u, after);
      for (var n = 0; n < now.length; n++) if (now[n].have > was[n].have) { out.push({ id: u.id, name: u.name, have: now[n].have, need: now[n].need, done: done }); return; }
    });
    return out;
  }
  // How many units of a good a colony can expect to have to sell this autumn (storehouse plus this year's surplus), for "what would it do for me".
  function sellable(s, i, g, sur) { var c = s.c[i]; return Math.max(0, c.g[g] + (sur || expectedSurplus(s, i))[g] - (chosenStore(c, g) ? keepAmount(s, c, g) : holdMode(c, g) === 0 ? baseKeep(c, g) : reserveAmount(s, c, g))); }
  function shipload(c, load) { return R.SHIPLOAD * labour(c) * (load || routeLoad(c)); }
  function routeLoad(c) { var n = 1; R.ROADS.forEach(function (r) { (r.rungs || []).slice(0, powerCount(c, r.id)).forEach(function (g) { if (g.load) n = g.load; }); }); return n; }
  function routeClosed(s, c, g) { var rt = R.ROUTES[R.GOODS[g].id]; return rt.britain ? (s.br.wa || s.year >= 1775 ? "the fighting has closed the sea road to Britain" : boycottBlocks(s, c, s.year) ? "your boycott closes the road to Britain this year" : "") : ""; }
  // The multiplier of each route (in c.rt order) with n rungs of a road owned.
  function routeMults(c) { var m = []; R.ROADS.forEach(function (r) { var n = powerCount(c, r.id); (r.rungs || []).slice(0, n).forEach(function (g) { if (g.mult) m = g.mult; }); }); return m; }
  // Every good as a route for this colony: what one shipload would earn EXTRA a year at multiplier `mult` on today's prices.
  function routeChoices(s, i, mult, load) {
    var c = s.c[i], sur = expectedSurplus(s, i);
    return R.GOODS.map(function (gd, g) {
      var units = Math.min(shipload(c, load), sellable(s, i, g, sur));
      return { good: gd.id, to: R.ROUTES[gd.id].to, britain: !!R.ROUTES[gd.id].britain, units: r2(units), extra: r2(units * priceNow(s, g) * (mult - 1)), taken: (c.rt || []).indexOf(g) >= 0 };
    });
  }
  // What the next rung would be worth to this colony TODAY, in Coin a year (price letters: what waiting on rising goods is worth this year).
  function rungToday(s, i, road, n) {
    var c = s.c[i], rung = R.ROADS[ROAD_IDX[road]].rungs[n], sur = expectedSurplus(s, i), g;
    if (rung.sight) {
      var gain = 0, ups = [];
      for (g = 0; g < GN; g++) {
        var now = priceNow(s, g), nx = nextPrice(s, g);
        if (s.year < R.YEAR_END && nx > now + 1e-9) { gain += sellable(s, i, g, sur) * (nx - now); ups.push({ good: R.GOODS[g].id, now: r2(now), next: r2(nx) }); }
      }
      return { kind: "sight", coin: r2(gain), ups: ups };
    }
    if (rung.mult) {
      var rt = c.rt || [], vals = R.GOODS.map(function (gd, gi) { return Math.min(shipload(c, rung.load || 1), sellable(s, i, gi, sur)) * priceNow(s, gi); });
      var was = R.GOODS.map(function (gd, gi) { return Math.min(shipload(c), sellable(s, i, gi, sur)) * priceNow(s, gi); });
      var old = routeMults(c), have = 0, used = {};
      rt.forEach(function (gi, k) { used[gi] = 1; have += was[gi] * ((old[k] || 1) - 1); });
      var total = 0, goods = rt.slice();
      while (goods.length < rung.mult.length) {       // the best goods not yet on a route
        var best = -1; vals.forEach(function (v, gi) { if (!used[gi] && (best < 0 || v > vals[best])) best = gi; });
        used[best] = 1; goods.push(best);
      }
      goods.forEach(function (gi, k) { total += vals[gi] * ((rung.mult[k] || 1) - 1); });
      return { kind: "route", coin: r2(total - have), goods: goods.map(function (gi) { return R.GOODS[gi].id; }) };
    }
    return { kind: "other", coin: 0 };
  }
  // One road for one colony: every rung with its price, deed and progress, and whether it can be bought now.
  function roadReport(s, i, roadId) {
    var c = s.c[i], road = R.ROADS[ROAD_IDX[roadId]], own = powerCount(c, roadId), out = { id: road.id, name: road.name, desk: road.desk, owned: own, rungs: [] };
    if (road.slots) {
      R.SLOTS.steps.forEach(function (st, n) {
        var sl = slotStep(s, c, n);
        out.rungs.push({ n: n + 1, name: st.name, what: "One more pick a year, anywhere, for good.", cost: sl.cost, owned: n < own, next: n === own, met: n < own || sl.met, deed: "Needs " + sl.deed, progress: n < own ? "" : sl.progress,
          legal: n === own && sl.met && c.coin >= sl.cost, why: n < own ? "" : n > own ? "buy the one before it first" : !sl.met ? "do the deed first" : c.coin < sl.cost ? "not enough Coin" : "", today: null });
      });
      return out;
    }
    road.rungs.forEach(function (rg, n) {
      var parts = rg.deed.map(function (d) { return deedPart(c, d); }), met = n < own || openId(s, i, "pw:" + road.id + ":" + (n + 1)), cost = orderCoin(c, rg.price);
      out.rungs.push({ n: n + 1, name: rg.name, what: rg.what, gives: givesWords(c, rg, R.FRONTIER_EXPOSURE[R.COLONIES[i].id] || 0), cost: cost, owned: n < own, next: n === own, met: met, parts: parts, progress: n < own ? "" : deedWords(parts), deed: "Needs " + parts.map(function (d) { return d.kind === "act" ? d.word : d.word + " " + d.need; }).join(" and "),
        legal: n === own && met && c.coin >= cost, why: n < own ? "" : n > own ? "buy the one before it first" : !met ? "do the deed first" : c.coin < cost ? "not enough Coin" : "",
        route: !!rg.routes, choices: rg.routes && n >= own ? routeChoices(s, i, rg.mult[rg.mult.length - 1], rg.load || 1) : null, today: n < own ? null : rungToday(s, i, roadId, n) });
    });
    return out;
  }
  // What a power gives, in numbers, for this colony.
  function givesWords(c, rg, ex) {
    var bits = [], n = function (v) { return String(Math.round(v * 10) / 10); };
    if (rg.coin) bits.push("+" + n(rg.coin * labour(c)) + " Coin a year");
    if (rg.svc) bits.push("+" + n(rg.svc) + " Service a year");
    if (rg.inf) bits.push("+" + n(rg.inf) + " Influence a year");
    if (rg.def) bits.push("+" + n(rg.def) + " Defense a year");
    if (rg.gw) bits.push("+" + n(rg.gw) + " Goodwill a year");
    if (rg.growth) bits.push("people grow " + n(rg.growth * 100) + "% faster");
    if (rg.furs && ex) bits.push("+" + n(rg.furs * ex * labour(c)) + " Furs a year");
    if (rg.farms) bits.push("+" + n(rg.farms * 100) + "% Food from farms");
    return bits.join(", ");
  }
  // WHAT AN ORDER BUILDS TOWARD: for each road, the next rung whose deed this order moves forward. { road, name, text, done (it finishes the deed), cost }.
  function buildsToward(state, colonyId, o) {
    upgrade(state);
    var s = state, i = IDX[colonyId], c = s.c[i], out = [];
    if (!o || !o.type) return out;
    function push(road, name, part, after, others, cost) {
      out.push({ road: road, name: name, cost: cost, done: after >= part.need && others, text: name + " (" + part.word + (part.kind === "act" ? "" : " " + Math.min(part.need, after) + " of " + part.need) + ")" });
    }
    R.ROADS.forEach(function (road) {
      var n = powerCount(c, road.id);
      if (road.slots) {
        var st = R.SLOTS.steps[n]; if (!st) return;
        var sl = slotStep(s, c, n);
        if (sl.met) return;
        if (o.type === "mission" && c.ms < (st.goal ? R.MISSION_STEPS : st.steps)) { push(road.id, sl.name, { word: "Mission steps", need: st.goal ? R.MISSION_STEPS : st.steps }, c.ms + 1, !st.goal, sl.cost); return; }
        if (!st.goal) return;
        var ch = R.COLONIES[i].missions[c.mi].check, k = ch[0];
        var fits = (k === "sector" && o.type === "invest" && o.sector === ch[1]) || (k === "leaders" && o.type === "recruit") || (k === "service" && o.type === "aid") ||
          (k === "defense" && (o.type === "muster" || (o.type === "invest" && o.sector === "militia"))) || (k === "popGrowth" && ((o.type === "invest" && o.sector === "farms") || (o.type === "act" && (o.act === "relief" || o.act === "market" || o.act === "inoculate"))));
        if (!fits) return;
        var have = k === "sector" ? c.s[SECTOR_IDX[ch[1]]] : k === "leaders" ? c.ldr : -1;
        var finish = have >= 0 && have + 1 >= ch[2 - (k === "sector" ? 0 : 1)] && c.ms >= R.MISSION_STEPS;
        out.push({ road: road.id, name: sl.name, cost: sl.cost, done: finish, text: sl.name + " (your Mission's goal: " + missionProgress(s, i) + ")" });
        return;
      }
      // the first rung not yet owned whose deed this order moves forward (the next one, or one further up: its deed can be done early)
      for (var m = n; m < road.rungs.length; m++) {
        var rg = road.rungs[m], parts = rg.deed.map(function (d) { return deedPart(c, d); }), hit = -1;
        parts.forEach(function (p, k2) { if (hit < 0 && !p.met && ((p.kind === "swaps" && (o.type === "deal" || o.type === "venture")) || (p.kind === "level" && o.type === "invest" && o.sector === p.sector) || (p.kind === "ventures" && o.type === "venture") || (p.kind === "act" && o.type === "act" && o.act === p.id))) hit = k2; });
        if (hit < 0) continue;
        push(road.id, rg.name, parts[hit], parts[hit].have + 1, m === n && parts.every(function (q, j) { return j === hit || q.met; }), orderCoin(c, rg.price));
        break;
      }
    });
    return out;
  }


  // A colony's gains in Service and Influence shrink while its charter is suspended (the 80% safeguard).
  function gainFactor(c) {
    var drag = Math.max(R.SUSPICION_DRAG_MIN, 1 - R.SUSPICION_DRAG * Math.max(0, c.sus - R.SUSPICION_DRAG_LINE));     // chunk J: the Crown hounds a defiant colony's friends
    if (!c.st) return drag;
    if (c.path === 1) return drag * Math.min(R.COMEBACK_SHADOW_RAW, R.COMEBACK_CAP);
    return drag * R.COMEBACK_PLAIN;
  }
  function addService(c, x) { c.svc += x * gainFactor(c); }
  function addInfluence(c, x) { c.inf += x * gainFactor(c); }

  // How a colony treats a good at the autumn market: 0 sell all above the usual keep, 1 keep a reserve, 2 hold. Old saves have no such laws: 0.
  function holdMode(c, g) { return c.pol[P_HOLD + g] || 0; }
  // STORE OR SHIP (chunk 5): c.kp holds one choice per good a player has made: a number of crates to store, or null for Auto. A good with no
  // entry still follows its old Sell, Keep or Hold law (computers and old saves), so sell = the small usual keep, keep = Auto, hold = store all that fits.
  function chosenStore(c, g) { return !!c.kp && own(c.kp, R.GOODS[g].id); }
  function heldGood(c, g) { return chosenStore(c, g) ? c.kp[R.GOODS[g].id] !== 0 : holdMode(c, g) > 0; }
  function usualKeep(c, g) { return g === PROV ? c.pop * R.FOOD_NEED * (c.rn ? 0.9 : 1) * 0.7 : R.GOODS[g].keep; }
  // Auto: exactly what next year needs (buildings, people, the next building, a handful to swap), and never more than fits.
  function autoKeep(s, c, g) { return Math.min(storageCap(c, g), Math.max(usualKeep(c, g), reserveAmount(s, c, g))); }
  // How many crates stay in the store this autumn; everything above goes on the ship.
  function keepAmount(s, c, g) {
    if (chosenStore(c, g)) { var v = c.kp[R.GOODS[g].id]; return v === null ? autoKeep(s, c, g) : Math.min(storageCap(c, g), v); }
    var mode = holdMode(c, g);
    return mode === 2 ? storageCap(c, g) : mode === 1 ? autoKeep(s, c, g) : usualKeep(c, g);
  }
  // The stock a colony always keeps back (the old rule): a good's small keep, or 70% of a year's Food.
  function baseKeep(c, g) { return g === PROV ? c.pop * R.FOOD_NEED * (c.rn ? 0.9 : 1) * 0.7 : R.GOODS[g].keep; }
  function storageCap(c, g) { return R.GOODS[g].cap * (0.5 + R.STORAGE_PER_LABOUR * Math.sqrt(c.pop) / 20) * (1 + powerSum(c, "store")); }
  // Goods count at their middle price, except goods being HELD (above the usual keep), which count at today's market price less a storage discount.
  function goodsValue(c, s) {
    var v = 0;
    for (var g = 0; g < GN; g++) {
      var base = R.GOODS[g].basePrice, units = c.g[g];
      if (heldGood(c, g) && s) {
        var kept = Math.min(units, baseKeep(c, g)), held = units - kept;
        v += kept * base + held * priceNow(s, g) * (1 - R.STORAGE_DISCOUNT);
      } else v += units * base;
    }
    return v;
  }
  // Fixed-price orders cost more in a big colony and less in a small one (like investments), so small colonies can compete.
  function orderCoin(c, base) { return r2(Math.max(1, base * labour(c) * (1 - powerSum(c, "discount")))); }
  function payCoin(c, base) { return r2(Math.max(1, base * labour(c))); }      // money coming IN is never discounted
  // Underdog help (published rule): a colony that has lost a quarter of its people or sunk deep into debt is "rebuilding".
  // Rebuilding colonies pay less for investments and attract more newcomers, so nobody is stuck at the bottom.
  function rebuilding(c) { return c.pop < c.p0 * R.RELIEF_POP_LINE || c.coin < R.RELIEF_DEBT_LINE; }
  // Coin in the chest buys less while prices are high (paper money), so it counts for less.
  // Coin beyond about a year's income counts half (chunk 11): a hoard does less for a colony than what it built.
  function coinWorth(c) {
    if (c.coin <= 0) return c.coin;
    var full = Math.max(c.iy || 0, R.SCORE.coinFloor * labour(c));
    return (Math.min(c.coin, full) + Math.max(0, c.coin - full) * R.SCORE.hoard) * Math.min(1, R.PRICE_LEVEL_REST / c.pl);
  }
  function wealthValue(c, s) { return coinWorth(c) + goodsValue(c, s) + R.BUILDING_VALUE * c.inv; }

  // ACTS and EVENTS (see rules-data.js). ACT_IDX: act id -> position (also its place in a colony's c.sa list of standing acts).
  var ACT_IDX = {}; R.ACTS.forEach(function (a, i) { ACT_IDX[a.id] = i; });
  var EVN = R.EVENTS.length;
  function actCost(c, a) { return a.coin ? orderCoin(c, a.coin) : 0; }
  // Council jobs (chunk P, R.JOBS). A job that runs another order's rules needs what that order needs.
  function jobById(id) { for (var n = 0; n < R.JOBS.length; n++) if (R.JOBS[n].id === id) return R.JOBS[n]; return null; }
  function jobCost(c, j) {
    if (j.kind === "muster") return r2(orderCoin(c, R.MUSTER_COIN) * j.coinShare);
    if (j.kind === "act") return actCost(c, R.ACTS[ACT_IDX[j.act]]);
    return j.kind === "aid" ? j.amount : 0;
  }
  function jobWhy(state, c, j, boycottDraft) {
    if (j.kind === "act") return actWhy(state, c, R.ACTS[ACT_IDX[j.act]]);
    if (j.boycott) {
      if (R.BOYCOTT_YEARS.indexOf(state.year) < 0) return "there is no boycott this year";
      var joined = boycottDraft !== undefined ? boycottDraft : R.POLICY_NAMES.boycott[c.pol[PK.indexOf("boycott")]];
      if (joined !== "join") return "join the boycott first";
    }
    return "";
  }
  // Older saves lack the newer fields: fill them in (safe to call again and again).
  function upgrade(state) {
    if (!state || !state.c) return state;
    if (!state.mk) state.mk = R.GOODS.map(function () { return [0, 0]; });
    state.c.forEach(function (c, i) {
      while (c.pol.length < PK.length) c.pol.push(R.POLICY_DEFAULT[PK[c.pol.length]]);      // laws added later start on their old behaviour
      if (!c.sa) { c.sa = R.ACTS.map(function () { return 0; }); c.ev = [0, 0, 0]; c.ea = [0, 0, 0]; c.ec = [0, 0, 0]; c.er = [0, 0, 0]; c.pl = R.PRICE_LEVEL_REST; c.qt = 0; c.rn = 0; c.fp = frontierTarget(c, i); }
      while (c.sa.length < R.ACTS.length) c.sa.push(0);          // acts added later (chunk J: the royal grant and the Committee) start not in place
      if (!c.jv) c.jv = [];                                       // joint ventures (chunk J): the neighbours this colony shares a road or bridge with
      if (c.nt === undefined) c.nt = R.NATIVE.start;               // Native trust (chunk K)
      if (c.fr === undefined) c.fr = 1;                            // last year's Food grown as a share of what the colony eats (chunk K)
      if (c.fs === undefined) c.fs = 0;                            // Full storehouse last autumn (chunk 4)
      if (c.iy === undefined) c.iy = 0;                            // last year's earnings, for what a hoard is worth (chunk 11)
      if (c.ff === undefined) c.ff = 0;                            // Crown Favor the Furs won last autumn (chunk 5)
      if (!c.sl) c.sl = 0;                                        // extra order slots opened (old saves start with none)
      if (!c.pw) c.pw = {};                                        // Powers owned by road, your routes, years on the Named route, swaps made
      if (!c.rt) c.rt = [];
      if (!c.ru) c.ru = 0;
      if (!c.sw) c.sw = 0;
      if (!c.rv) c.rv = 0;
      if (!c.rel) c.rel = R.COLONIES.map(function () { return 0; });   // standing with each other colony (chunk 6)                                        // how many times this colony has passed resolves (they land softer each time)
      if (!c.op) {      // saves from before the keys (chunk 3): whatever is built, passed, bought or in use stays open
        c.op = {};
        var had = function (id) { c.op[id] = state.year - 1; };
        R.SECTORS.forEach(function (sec, k) { if (c.s[k] > 0) had("sector:" + sec.id); });
        R.ACTS.forEach(function (a, k) { if (c.sa[k]) had("act:" + a.id); });
        R.ROADS.forEach(function (r) { for (var n = 0; n < powerCount(c, r.id); n++) had(r.slots ? "slot:" + n : "pw:" + r.id + ":" + (n + 1)); });
        if (c.sl) had("slot");
        if ((c.jv || []).length) had("venture");
        PK.forEach(function (key, p) { var v = R.POLICY_NAMES[key][c.pol[p]]; if (key === "stance" && v === "defy") had("law:stance:defy"); if (key === "trade" && v !== "legal") { had("law:trade:" + v); had("law:trade:smuggleLittle"); c.sq = 1; } });
        if (state.year > R.YEAR_START) {
          had("part:mission");
          if (c.sa[ACT_IDX.survey] || c.sa[ACT_IDX.treaty] || c.sa[ACT_IDX.fort] || c.sa[ACT_IDX.rangers] || c.pol[P_WEST] === 1 || c.nt > 0) had("part:frontier");
          if (c.s[F_MIL] > 0) had("part:militia");
        }
        openKeys(state, i);
      }
    });
    return state;
  }
  // Frontier land only sells well once it is surveyed and a treaty says where the boundary runs.
  function westCoin(c) { return R.WEST_COIN * (1 + (focusFx(c).west || 0)) * (c.sa[ACT_IDX.survey] ? R.SURVEY.westCoin : 1) * (c.sa[ACT_IDX.treaty] ? R.TREATY_WEST_COIN : 1); }
  // OPPOSITES (Fun Tester, chunks I to K): a colony cannot collect the good side of two choices that pull against each other. Both are named on the cards.
  function westPushed(c) { return c.pol[P_WEST] === 1; }
  function westNewcomers(c) { return westPushed(c) && c.pol[P_LAND] !== 2; }      // strict land sales and pushing west: the newcomers stay away
  // The yearly furs trade (chunk K): where trust has been built and the colony has a frontier, the nations bring furs to trade.
  function fursTrade(c, i) { return R.NATIVE.furs * (c.nt / 100) * (R.FRONTIER_EXPOSURE[R.COLONIES[i].id] || 0) * labour(c); }
  // GROWTH (chunk K). One place that adds up what makes a colony's people grow, so the game and the People desk read the same numbers.
  // Each part is a share of the people per year (0.019 = 1.9%). `direct` is what the yearly growth step adds; `acts` are standing acts whose people gain is
  // applied separately at the year's end (relief, inoculation, market days, the granary), listed here so the line shows everything.
  var GROWTH_ACTS = [["relief", "poor relief"], ["inoculate", "inoculation"], ["market", "market days"], ["granary", "the granary"]];
  function growthParts(c) {
    var P = [], H = R.GROWTH_HAPPY, plenty = clamp((c.fr === undefined ? 1 : c.fr) - 1, 0, 1), add = function (id, label, v, outside) { P.push({ id: id, label: label, v: v, outside: !!outside }); };
    add("base", "families and births", R.GROWTH_BASE);
    add("content", "Contentment", R.GROWTH_CONTENT * (c.con - 50));
    add("happy", "happy towns", H.per * Math.max(0, c.con - H.at));
    add("food", "plenty of Food", R.GROWTH_FOOD * plenty);
    add("store", "a full storehouse", c.fs ? R.GROWTH_STORE : 0);
    add("schools", "schools", R.SCHOOL_GROWTH * CURVE[c.s[F_SCHOOL]]);
    add("tax", c.pol[P_TAX] === 0 ? "light taxes" : "heavy taxes", R.TAX_GROWTH[c.pol[P_TAX]] || 0);
    add("tol", "open tolerance", R.TOL_GROWTH[c.pol[P_TOL]] || 0);
    add("west", "open land in the west", westNewcomers(c) ? R.WEST_GROWTH : 0);
    add("focus", "your focus", focusFx(c).growth || 0);
    add("hunger", "hunger", -R.GROWTH_HUNGER * c.hg);
    add("rebuild", "rebuilding help", rebuilding(c) ? R.RELIEF_GROWTH : 0);
    add("powers", "your powers", powerSum(c, "growth"));
    var direct = 0, total = 0;
    P.forEach(function (p) { direct += p.v; });
    total = direct;
    GROWTH_ACTS.forEach(function (g) { var a = R.ACTS[ACT_IDX[g[0]]]; if (c.sa[ACT_IDX[g[0]]] && a.yearly && a.yearly.popPct) { var v = a.yearly.popPct / 100; add(g[0], g[1], v, true); total += v; } });
    return { parts: P, direct: direct, total: total };
  }
  // What the People desk shows: the growth per year, split into what pushes and what holds back, plus a note on the biggest drag (and the biggest lift).
  function growthReport(s, i) {
    var c = s.c[i], g = growthParts(c), pushes = [], holds = [];
    g.parts.forEach(function (p) { if (p.id === "base") return; var pct = r2(p.v * 100); if (pct >= 0.05) pushes.push({ id: p.id, label: p.label, pct: pct }); else if (pct <= -0.05) holds.push({ id: p.id, label: p.label, pct: pct }); });
    pushes.sort(function (a, b) { return b.pct - a.pct; }); holds.sort(function (a, b) { return a.pct - b.pct; });
    var words = (g.total >= 0 ? "+" : "") + r2(g.total * 100) + "%" + (pushes.length || holds.length ? ": " : "") + pushes.slice(0, 3).map(function (p) { return p.label.replace(/^plenty of /, "") === p.label ? p.label : p.label; }).join(", ") +
      holds.map(function (p) { return (pushes.length ? "; " : "") + p.pct + "% " + p.label; }).join("");
    var tips = [];
    if (c.hg > 0.05) tips.push("Debt is making people go hungry: clear it.");
    if (c.con < R.GROWTH_HAPPY.at) tips.push("Contentment " + Math.round(c.con) + " is under " + R.GROWTH_HAPPY.at + ": above it every point adds growth (poor relief, market days and low taxes lift it).");
    if ((c.fr === undefined ? 1 : c.fr) < 1.2) tips.push("Farms make little more than people eat: more Food adds growth.");
    if (!c.fs && s.year > R.YEAR_START) tips.push("Keep a year of Food in store after the autumn: a full storehouse adds " + r2(R.GROWTH_STORE * 100) + "% growth.");
    return { total: r2(g.total * 100), base: r2(R.GROWTH_BASE * 100), parts: g.parts.map(function (p) { return { id: p.id, label: p.label, pct: r2(p.v * 100), outside: p.outside }; }), pushes: pushes, holds: holds, words: words, tips: tips,
      contentment: r2(c.con), foodRatio: r2(c.fr === undefined ? 1 : c.fr), happyAt: R.GROWTH_HAPPY.at };
  }
  // NATIVE TRUST and the western chain, for the Frontier desk: each link with whether it is in place, what it needs and what it pays.
  function frontierReport(s, i) {
    var c = s.c[i], ex = R.FRONTIER_EXPOSURE[R.COLONIES[i].id] || 0, has = function (id) { return !!c.sa[ACT_IDX[id]]; };
    var surveyed = has("survey"), treaty = has("treaty"), fort = has("fort"), west = c.pol[P_WEST] === 1;
    var at = Math.max(c.nt, R.ACTS[ACT_IDX.treaty].needsTrust), furAt = R.NATIVE.furs * (at / 100) * ex * labour(c);      // what trust at the treaty level brings, so a colony at 0 is not told "nothing"
    return { trust: r2(c.nt), exposure: ex, peace: r2(c.fp), furs: r2(fursTrade(c, i)), fursPerYear: r2(fursTrade(c, i) * R.GOODS[FURS].basePrice), atTrust: Math.round(at), fursAt: r2(furAt), coinAt: r2(furAt * R.GOODS[FURS].basePrice), raidsBelow: R.FRONTIER.raidsBelow,
      chain: [
        { id: "envoys", name: "Send envoys", done: c.nt >= R.NATIVE.start + 8, note: "Each visit adds trust (" + R.ACTS[ACT_IDX.envoys].now.nt + ") and Frontier Peace." },
        { id: "survey", name: "Survey the west", done: surveyed, note: "Land sold west of the Line fetches " + Math.round((R.SURVEY.westCoin - 1) * 100) + "% more Coin, and more again with a treaty." },
        { id: "treaty", name: "Make a treaty", done: treaty, note: "Needs the survey and trust " + R.ACTS[ACT_IDX.treaty].needsTrust + ". Adds trust every year, the furs trade grows with trust, and land west of the Line fetches " + Math.round((R.TREATY_WEST_COIN - 1) * 100) + "% more Coin." },
        { id: "fort", name: "Build a fort", done: fort, note: "Needs Militia 2 and Timber. Frontier Peace and Defense up; settling west costs half the Defense." },
        { id: "west", name: "Settle west of the Line", done: west, note: "Land Coin and new families (pays well only after a survey and a treaty). Crown Favor cannot rise, obeying stops calming Britain, raid risk grows and trust wears down " + R.NATIVE.push + " a year." }
      ], hasTreaty: treaty, trustWears: west };
  }
  // The level Frontier Peace moves toward (see R.FRONTIER).
  function frontierTarget(c, i) {
    var F = R.FRONTIER, ex = R.FRONTIER_EXPOSURE[R.COLONIES[i].id] || 0;
    return clamp(F.rest - F.exposure * ex - (c.pol[P_WEST] ? F.push : 0) + F.defense * (c.def - 30) + (c.sa[ACT_IDX.rangers] ? F.rangers : 0) + (c.fav >= R.CROWN.troopsAt ? R.CROWN.troopsFp : 0) + R.NATIVE.fp * (c.nt === undefined ? R.NATIVE.start : c.nt) / 100 + (c.sa[ACT_IDX.fort] ? R.FORT.fp : 0), 0, 100);
  }
  // Why an act cannot be ordered now ("" when it can). Coin is checked by the whole-draft check, not here.
  function actTimber(c, a) { return a.timber ? Math.max(1, Math.ceil(a.timber * labour(c) - 1e-9)) : 0; }
  function actWhy(s, c, a) {
    if (a.from && s.year < a.from) return "Not yet";
    if (a.kind === "standing" && c.sa[ACT_IDX[a.id]]) return "already in place";
    if (a.kind === "response" && !c.ev[a.ev[0]]) return "there is no " + R.EVENTS[a.ev[0]].name.toLowerCase() + " to answer";
    if (a.now && a.now.gw < 0 && c.gw < -a.now.gw) return "needs " + (-a.now.gw) + " Goodwill (you have " + Math.round(c.gw) + ")";
    if (a.needsAct && !c.sa[ACT_IDX[a.needsAct]]) return "needs " + R.ACTS[ACT_IDX[a.needsAct]].name.toLowerCase() + " first";
    var i = s.c.indexOf(c), lock = orderLock(s, i, { type: "act", act: a.id });      // favor, militia level and Native trust are keys now: open for good
    if (lock) return lockWords(s, i, lock);
    if (a.timber && c.g[TIMB] < actTimber(c, a)) return "needs " + actTimber(c, a) + " Timber in the storehouse (you have " + Math.floor(c.g[TIMB]) + ")";
    return "";
  }
  // Plantations only where cash crops grow (Maryland southward): the same rule the screens already apply to a player.
  function noGround(i, k) { return k === F_PLANT && !(R.COLONIES[i].land[CASH] > 0); }
  // The Crown's visible veto: "" when the law goes through, else the words for the card.
  function crownWhy(s, c, a, sus) {
    if (sus === undefined) sus = c.sus;
    if (!a.crown || s.year < a.crown.from || sus <= a.crown.sus) return "";
    return "The Crown will probably strike this down: Crown Suspicion " + Math.round(sus) + " is above " + a.crown.sus + ".";
  }

  // ==========================================================================================================
  // 2. THE MARKET (fixed price ladders, shared by all colonies, plus the West Indies)
  // ==========================================================================================================
  // PRICES MOVE (R.PRICE_NEWS): the swing of every good for every year, from the seed alone. Nothing is stored in the state, so old saves work.
  // at(year) = { rung: [6] the usual rung that year, big: the good with the big swing (-1 none), dir: 1 dearer / -1 cheaper }.
  var swingCache = {};
  function priceYear(seed, year) {
    var key = String(seed), list = swingCache[key];
    if (!list) {
      var P = R.PRICE_NEWS, last = -1;
      list = [];
      for (var y = R.YEAR_START; y <= R.YEAR_END + 1; y++) {
        var rnd = seededRandom((isInt(seed) ? seed : 1) * 7919 + y * 104729), rung = [], big = -1, dir = 0, g;
        rnd(); rnd();
        if (y > R.YEAR_START) {
          big = Math.floor(rnd() * GN); if (big === last) big = (big + 1 + Math.floor(rnd() * (GN - 1))) % GN;
          dir = rnd() < 0.65 ? 1 : -1;
        }
        for (g = 0; g < GN; g++) {
          var sw = y === R.YEAR_START ? 0 : g === big ? (dir > 0 ? P.up : P.down) : P.small[Math.floor(rnd() * P.small.length)];
          rung.push(clamp(R.PRICE_START_STEP + clamp(sw, P.downMax[g], P.upMax[g]), 0, R.PRICE_STEPS.length - 1));
        }
        list.push({ rung: rung, big: big, dir: dir }); last = big;
      }
      swingCache[key] = list;
    }
    return list[clamp(year - R.YEAR_START, 0, list.length - 1)];
  }
  function rungPrice(g, k) { return R.GOODS[g].basePrice * R.PRICE_STEPS[clamp(Math.round(k), 0, R.PRICE_STEPS.length - 1)]; }
  // What next year's price of a good will open at, if nobody floods the market this autumn.
  function nextPrice(s, g) { return rungPrice(g, priceYear(s.seed, s.year + 1).rung[g]); }
  // The news everyone hears: next year's one big swing (null after the last year of sales).
  function priceRumor(s) {
    if (s.year >= R.YEAR_END) return null;
    var p = priceYear(s.seed, s.year + 1);
    return p.big < 0 ? null : { good: p.big, dir: p.dir };
  }
  // Is it worth holding this good for next year? known = the colony knows next year's price (the public news, or Price Letters).
  function worthHolding(s, c, g, known) {
    if (!known || s.year >= R.YEAR_END || c.coin < R.HOLD_MIN_COIN || (c.fp < R.FRONTIER.raidsBelow)) return false;
    return nextPrice(s, g) >= priceNow(s, g) * (g === PROV ? R.PRICE_NEWS.foodGain : R.PRICE_NEWS.holdGain) - 1e-9;
  }
  // s.pr[g] is the good's position on the ladder (0 to 7, fractions allowed). Selling lowers it, buying raises it.
  function priceNow(s, g) {
    var k = clamp(Math.round(s.pr[g]), 0, R.PRICE_STEPS.length - 1);
    return R.GOODS[g].basePrice * R.PRICE_STEPS[k];
  }
  function buyPriceNow(s, g) {
    return Math.min(priceNow(s, g) * R.BUY_MARKUP, R.GOODS[g].basePrice * R.WEST_INDIES_BUY);
  }
  function sellUnits(s, g, n) {
    var base = R.GOODS[g].basePrice, floor = base * R.WEST_INDIES_SELL, rev = 0, idx = s.pr[g], guard = 0;
    while (n > 1e-9 && guard++ < 40) {
      var k = clamp(Math.round(idx), 0, R.PRICE_STEPS.length - 1);
      var price = base * R.PRICE_STEPS[k];
      if (price <= floor) { rev += n * floor; n = 0; break; }      // the West Indies pay more than the ladder now
      var room = k === 0 ? n : Math.max(1e-6, idx - (k - 0.5)) * R.UNITS_PER_STEP;
      var take = Math.min(n, room);
      rev += take * price; idx = Math.max(0, idx - take / R.UNITS_PER_STEP); n -= take;
    }
    s.pr[g] = idx;
    return rev;
  }
  function buyUnits(s, g, n) {
    var base = R.GOODS[g].basePrice, cap = base * R.WEST_INDIES_BUY, cost = 0, idx = s.pr[g], top = R.PRICE_STEPS.length - 1, guard = 0;
    while (n > 1e-9 && guard++ < 40) {
      var k = clamp(Math.round(idx), 0, top);
      var price = base * R.PRICE_STEPS[k] * R.BUY_MARKUP;
      if (price >= cap) { cost += n * cap; n = 0; break; }          // the West Indies sell cheaper than the ladder now
      var room = k === top ? n : Math.max(1e-6, (k + 0.5) - idx) * R.UNITS_PER_STEP;
      var take = Math.min(n, room);
      cost += take * price; idx = Math.min(top, idx + take / R.UNITS_PER_STEP); n -= take;
    }
    s.pr[g] = idx;
    return cost;
  }

  // ==========================================================================================================
  // 3. NEW GAME, STATE SHAPE
  // ==========================================================================================================
  // State (all plain numbers and short arrays, so it saves and sends small):
  //   year, seed, hum (human colony ids), un (Unity), deck (news card order), pr (price ladders), res (vote result)
  //   br: Britain  (tp troops, pw Parliament's resolve, su/st/tw/te/co/wa act flags, bw boycott years that worked,
  //                 bj who joined last time, jl how many, cs customs share per colony, np petitions last year)
  //   c[13], in map order. Each colony: pop coin gw g[6] s[9] pat con def sus fav pol[7] ldr svc inf ms md mi
  //                 st path pu inv w0 p0 ap hg sm ys cn au hs
  function newGame(seed, setup) {
    setup = setup || {};
    var rnd = seededRandom(isInt(seed) ? seed : 1);
    var humans = [];
    (setup.humans || []).forEach(function (id) { if (own(IDX, id) && humans.indexOf(id) < 0) humans.push(id); });
    var deck = [], k;
    for (k = 0; k < R.NEWS_CARDS.length; k++) deck.push(k);
    for (k = deck.length - 1; k > 0; k--) { var j = Math.floor(rnd() * (k + 1)); var tmp = deck[k]; deck[k] = deck[j]; deck[j] = tmp; }
    deck = deck.slice(0, R.YEAR_END - R.YEAR_START + 1);     // one card for each played year
    var pers = R.COLONIES.map(function (d) { return d.personality; });
    // Optional (used by balance tests): deal the personalities out again in a seeded shuffle, so a colony's strength
    // can be measured apart from its history.
    if (setup.shufflePersonalities) {
      for (k = pers.length - 1; k > 0; k--) { var j2 = Math.floor(rnd() * (k + 1)); var t2 = pers[k]; pers[k] = pers[j2]; pers[j2] = t2; }
    }
    var s = { v: 1, seed: seed, year: R.YEAR_START, hum: humans, pers: pers, un: R.UNITY_START, deck: deck, pr: [], res: null, c: [],
      br: { tp: R.TROOPS_START, pw: R.RESOLVE_START, su: 0, st: 0, tw: 0, te: 0, co: 0, wa: 0, bw: [], bj: [], jl: 0, cs: [], np: 0 } };
    for (k = 0; k < GN; k++) s.pr.push(R.PRICE_START_STEP);
    s.mk = R.GOODS.map(function () { return [0, 0]; });      // last year's market: [colonies that sold, units sold] per good
    // The seed also decides the mood of the year 1763: one national swing (a restless or a quiet decade) and a small
    // swing for each colony. This is setup only, so the game itself still has no dice.
    var nationalMood = (rnd() - 0.5) * 2 * R.START_MOOD_NATIONAL;
    R.COLONIES.forEach(function (d, i) {
      var pol = []; PK.forEach(function (key) { pol.push(R.POLICY_DEFAULT[key]); });
      R.NEW_KEEP.forEach(function (gid) { pol[PK.indexOf("hold_" + gid)] = 1; });      // new games keep what they need (chunk 4)
      var c = { pop: d.pop, coin: d.coin, gw: d.goodwill, g: [0, 0, 0, 0, 0, 0], s: d.sectors.slice(), pat: clamp(d.pat + nationalMood + (rnd() - 0.5) * 2 * R.START_MOOD_SPREAD, 2, 98), con: d.con,
        def: 0, sus: d.sus, fav: 8, pol: pol, ldr: 0, svc: 0, inf: 0, ms: 0, md: 0, mi: rnd() < 0.5 ? 0 : 1,
        st: 0, path: 0, pu: 0, inv: 0, iy: 0, w0: 0, p0: d.pop, ap: 50, hg: 0, sm: 0, ys: 0, cn: 0, au: 0, hs: 0,
        rel: R.COLONIES.map(function () { return 0; }), sa: R.ACTS.map(function () { return 0; }), ev: [0, 0, 0], ea: [0, 0, 0], ec: [0, 0, 0], er: [0, 0, 0], pl: R.PRICE_LEVEL_REST, qt: 0, rn: 0, fp: 0, jv: [], rv: 0, sl: 0, pw: {}, rt: [], ru: 0, sw: 0, nt: R.NATIVE.start, fr: 1, fs: 0, ff: 0 };
      c.def = Math.max(R.DEFENSE_START_MIN, 8 + 6 * CURVE[c.s[F_MIL]]);
      c.fp = r2(frontierTarget(c, R.COLONIES.indexOf(d)));
      c.g[PROV] = Math.ceil(c.pop * R.FOOD_NEED * 1.5);
      c.g[TIMB] = 4; c.g[RUM] = 2; c.g[IMP] = 3;
      var invested = 0;
      c.s.forEach(function (lvl, k2) { for (var l = 0; l < lvl; l++) invested += R.SECTORS[k2].cost * (1 + R.COST_GROWTH * l); });
      c.inv = r2(invested);
      c.w0 = r2(R.LEGACY.wealthRef * labour(c) * (d.yardstick || 1));   // wealth is judged against the colony's own size, so a small colony can compete
      c.op = {};
      s.c.push(c);
      s.br.cs.push(R.CUSTOMS_BASE); s.br.bj.push(0);
    });
    for (k = 0; k < N; k++) openKeys(s, k);
    return s;
  }

  // ==========================================================================================================
  // 4. READING A COLONY: Britain's strength, Unity, Defense, votes, forecast
  // ==========================================================================================================
  function avg(s, key) { var t = 0; for (var i = 0; i < N; i++) t += s.c[i][key]; return t / N; }

  // How hard each Act lands: bigger when the colonies are defiant (high Suspicion), smaller when they comply.
  function strengthMult(s) {
    return clamp(1 + (avg(s, "sus") - avg(s, "fav")) / R.STRENGTH_SCALE, R.STRENGTH_MIN, R.STRENGTH_MAX);
  }
  function britainStrength(s) {
    var cust = 0; for (var i = 0; i < N; i++) cust += s.br.cs[i];
    var b = s.br.pw + R.BRITAIN_FAVOR_WEIGHT * avg(s, "fav") + R.BRITAIN_TROOP_WEIGHT * s.br.tp + R.BRITAIN_CUSTOMS_WEIGHT * (cust / N);
    return clamp(b, 0, 100);
  }
  function colonialDefense(s) { return clamp(avg(s, "def"), 0, 100); }

  // How a colony would vote on independence right now (computers by their personality; humans by their choice).
  function voteOf(s, i, humanVotes) {
    var c = s.c[i], id = R.COLONIES[i].id;
    if (isHuman(s, id) && humanVotes && own(humanVotes, id) && (humanVotes[id] === "yes" || humanVotes[id] === "no" || humanVotes[id] === "abstain")) return humanVotes[id];
    var bias = isHuman(s, id) ? 0 : R.PERSONALITIES[s.pers[i]].voteBias;
    if (c.st && c.path === 2) bias -= 25; else if (c.st && c.path === 1) bias += 8;
    var score = c.pat - R.VOTE_FAVOR_WEIGHT * c.fav + bias;
    if (score >= R.VOTE_LINE) return "yes";
    if (score >= R.VOTE_LINE - R.VOTE_ABSTAIN_BAND) return "abstain";
    return "no";
  }

  function endingOf(yes, U, D, B) {
    var S = (U + D) / 2;
    if (yes >= R.VOTE_YES_LINE && U >= R.DECLARATION_UNITY && D >= R.DECLARATION_DEFENSE && S >= B + R.DECLARATION_MARGIN) return "declaration";
    if (yes >= R.VOTE_YES_LINE) return "divided";
    if (B >= S + R.PEACE_MARGIN) return "peace";
    return "olive";
  }

  function tally(s, humanVotes) {
    var votes = [], yes = 0;
    for (var i = 0; i < N; i++) { var v = voteOf(s, i, humanVotes); votes.push(v); if (v === "yes") yes++; }
    var U = s.un, D = colonialDefense(s), B = britainStrength(s);
    return { votes: votes, yes: yes, unity: U, defense: D, britain: B, strength: (U + D) / 2, ending: endingOf(yes, U, D, B) };
  }

  // The Forecast Bar: which ending the game leans toward right now, with margins in plain words.
  function forecast(state) {
    var t = tally(state, null), notes = [];
    var S = t.strength;
    if (t.yes < R.VOTE_YES_LINE) notes.push((R.VOTE_YES_LINE - t.yes) + " more yes vote" + (R.VOTE_YES_LINE - t.yes === 1 ? "" : "s") + " needed to pass independence");
    else {
      if (t.unity < R.DECLARATION_UNITY) notes.push("Unity is " + r2(R.DECLARATION_UNITY - t.unity) + " short of Declaration Day");
      if (t.defense < R.DECLARATION_DEFENSE) notes.push("Defense is " + r2(R.DECLARATION_DEFENSE - t.defense) + " short of Declaration Day");
      if (S < t.britain + R.DECLARATION_MARGIN) notes.push("Colonial Strength must beat Britain by " + R.DECLARATION_MARGIN + " (now " + r2(S - t.britain) + ")");
    }
    if (t.yes < R.VOTE_YES_LINE) {
      var gap = t.britain - S;
      notes.push(gap >= R.PEACE_MARGIN ? "Britain leads by " + r2(gap) + ": the King's Peace is near" : "Britain is " + r2(R.PEACE_MARGIN - gap) + " points from the King's Peace");
    }
    return { ending: t.ending, endingName: R.ENDINGS[t.ending].name, yes: t.yes, votes: t.votes, unity: r2(t.unity), defense: r2(t.defense),
      strength: r2(S), britain: r2(t.britain), notes: notes };
  }

  function missionOK(s, i) {
    var c = s.c[i], m = R.COLONIES[i].missions[c.mi], ch = m.check, k = ch[0];
    if (c.ms < R.MISSION_STEPS) return false;
    if (k === "sector") return c.s[SECTOR_IDX[ch[1]]] >= ch[2];
    if (k === "leaders") return c.ldr >= ch[1];
    if (k === "service") return c.svc >= ch[1];
    if (k === "popGrowth") return c.pop >= c.p0 * ch[1];
    if (k === "defense") return c.def >= ch[1];
    if (k === "boycott") return c.ys >= ch[1];
    return false;
  }

  // One honest line on what the Mission's final check is looking at right now (the check itself is missionOK above).
  function missionProgress(s, i) {
    var c = s.c[i], ch = R.COLONIES[i].missions[c.mi].check, k = ch[0];
    if (k === "sector") return R.SECTORS[SECTOR_IDX[ch[1]]].name + " level: " + c.s[SECTOR_IDX[ch[1]]] + " of " + ch[2];
    if (k === "leaders") return "Leaders invited to your Council: " + Math.min(c.ldr, ch[1]) + " of " + ch[1];
    if (k === "service") return "Service: " + Math.round(c.svc) + " of " + ch[1];
    if (k === "popGrowth") return "People grown by " + Math.round((c.pop / c.p0 - 1) * 100) + "% of the " + Math.round((ch[1] - 1) * 100) + "% needed";
    if (k === "defense") return "Defense: " + Math.round(c.def) + " of " + ch[1];
    if (k === "boycott") return "Boycott years joined: " + c.ys + " of " + ch[1];
    return "";
  }

  // ==========================================================================================================
  // 5. ORDERS: costs, what is legal, validation, and the computer planner
  // ==========================================================================================================
  // TIERS. A sector's top level is the end of its last tier. tierAt(k, level) says which tier a level belongs to.
  function sectorMax(k) { var t = R.TIERS[R.SECTORS[k].id]; return t[t.length - 1].levels[1]; }
  function tierAt(k, level) {
    var t = R.TIERS[R.SECTORS[k].id];
    for (var i = 0; i < t.length; i++) if (level >= t[i].levels[0] && level <= t[i].levels[1]) return i;
    return -1;
  }
  // Plain words for one need. townMin and harbour are about the TOWN, which only play.js knows, so the engine leaves met as null.
  function needText(nd) {
    if (nd.sector) {
      var j = SECTOR_IDX[nd.sector], ti = tierAt(j, nd.level);
      return "Needs " + (ti > 0 ? R.TIERS[nd.sector][ti].build : R.SECTOR_NOUN[nd.sector]);     // "a lumber camp", or for a higher tier "a sawmill"
    }
    if (nd.townMin) return "Needs a town of " + nd.townMin + " people or more";
    if (nd.harbour) return "Needs a harbour town";
    if (nd.act) return "Needs " + (R.ACT_NOUN[nd.act] || R.ACTS[ACT_IDX[nd.act]].name.toLowerCase());
    if (nd.year) return "Not yet";
    return "Needs something more";
  }
  // The needs of tier index ti, each {text, met, kind}. levels = the sector levels to judge by (so earlier orders in a draft count).
  function tierNeeds(year, levels, k, ti, sa) {
    return R.TIERS[R.SECTORS[k].id][ti].needs.map(function (nd) {
      var met = null, kind = nd.sector ? "sector" : nd.townMin ? "town" : nd.harbour ? "harbour" : nd.act ? "act" : "year";
      if (nd.act) met = sa ? !!sa[ACT_IDX[nd.act]] : null;
      else if (nd.sector) met = levels[SECTOR_IDX[nd.sector]] >= nd.level;
      else if (nd.year) met = year >= nd.year;
      return { text: needText(nd), met: met, kind: kind };
    });
  }
  // Everything about raising sector k from `level` to level+1: the tier it lands in, and the needs that apply (only on the
  // first level of a tier; once inside a tier more levels need nothing new).
  function stepInfo(year, levels, k, level, sa) {
    var ti = tierAt(k, level + 1), tiers = R.TIERS[R.SECTORS[k].id];
    if (ti < 0) return null;
    var opens = level + 1 === tiers[ti].levels[0];
    return { ti: ti, tier: { n: ti + 1, of: tiers.length, name: tiers[ti].name, nextName: ti + 1 < tiers.length ? tiers[ti + 1].name : null, opens: opens },
      needs: opens ? tierNeeds(year, levels, k, ti, sa) : [], nextNeeds: ti + 1 < tiers.length ? tierNeeds(year, levels, k, ti + 1, sa) : [] };
  }
  function unmetText(needs) {
    var bad = needs.filter(function (n) { return n.met === false; }).map(function (n) { return n.text.replace(/^Needs /, ""); });
    if (!bad.length) return "";
    return /^Opens/.test(bad[0]) ? bad[0] : "Needs " + bad.join(" and ");
  }
  // lvl and stock default to the colony's real level and goods; validateOrders passes the projected ones so a second order for
  // the same sector costs the NEXT level's price and sees the goods the first one already used.
  function investCost(s, c, k, lvl, stock) {
    if (lvl === undefined) lvl = c.s[k];
    if (!stock) stock = c.g;
    var sec = R.SECTORS[k], mult = 1 + R.COST_GROWTH * lvl, goods = [], missingCoin = 0, g, size = labour(c), relief = rebuilding(c) ? R.RELIEF_COST : 1;
    for (g = 0; g < GN; g++) {
      var need = Math.ceil(sec.goods[g] * mult * size * relief - 1e-9);
      goods.push(need);
      if (need > stock[g]) missingCoin += (need - stock[g]) * buyPriceNow(s, g);
    }
    var coin = sec.cost * mult * size * R.COST_SCALE * relief;   // a big colony pays more, because its sectors also produce more
    return { coin: r2(coin), goods: goods, total: r2(coin + missingCoin), nominal: r2(sec.cost * mult * size * R.COST_SCALE) };
  }
  // THE BUYING LIMIT (chunk 4): how many units of EACH good a colony may buy for its orders this year.
  function buyCap(c) { return Math.ceil((R.BUY_LIMIT.base + R.BUY_LIMIT.perTrading * c.s[F_TRADE]) * labour(c) - 1e-9); }
  function limitWords(c, g, want) {
    return "you can buy only " + buyCap(c) + " " + R.GOOD_SHORT[g] + " a year and this needs " + want + " bought. Do less this year, " +
      (g === TIMB ? "raise a lumber camp and use its Timber next year" : g === RUM ? "raise a mill or swap for Rum and use it next year" : "keep or swap for some and build next year") +
      ", or raise your trading house for a bigger limit";
  }
  // LONDON (chunk 5). The share of a shipment Britain keeps, worked out from the year's Acts alone so that the order check and the year always agree (the
  // richest colony's surcharge is not charged here). The share you smuggle pays nothing.
  function londonDuty(s, c, trade) {
    var br = s.br, tw = s.year === 1767 ? 1 : br.tw;
    if (s.year === 1770 && tw === 1 && [1767, 1768, 1769].some(function (y) { return br.bw.indexOf(y) >= 0; })) tw = 2;
    var rate = R.DUTY_BASE + (br.su || s.year >= 1764 ? R.DUTY_SUGAR : 0) + (tw === 1 ? R.DUTY_TOWNSHEND : tw === 2 ? R.DUTY_TOWNSHEND_LEFT : 0);
    return rate * strengthMult(s) * (1 - dutyCutOf(c)) * (1 - R.SMUGGLE_FRACTION[trade]);
  }
  // Imported Goods a shipment of `amount` cash crop brings: today's price of the crop, less the duty, against today's price of Imported Goods, no markup.
  function londonUnits(s, c, amount, trade) { return r2(amount * priceNow(s, CASH) * (1 - londonDuty(s, c, trade)) / priceNow(s, IMP)); }
  function londonShut(s, c, joined) {
    if (s.br.wa || s.year >= 1775) return "the fighting has closed the road to London";
    return joined && isBoycottYear(s.year) ? "your boycott closes the road to London this year" : "";
  }
  // The law a draft will set (or the one standing).
  function draftPol(c, orders, key) { var v = orders && orders.pol && R.POLICY_NAMES[key].indexOf(orders.pol[key]); return typeof v === "number" && v >= 0 ? v : c.pol[PK.indexOf(key)]; }
  // What the draft's shipment brings ({ amount, units }), zeros when there is none or London is shut.
  function londonOf(s, c, orders) {
    var list = orders && Array.isArray(orders.list) ? orders.list : [], o = list.filter(function (x) { return !!x && x.type === "london"; })[0];
    if (!o || !isInt(o.amount) || o.amount < 1 || o.amount > c.g[CASH] + 1e-9 || londonShut(s, c, draftPol(c, orders, "boycott") === 1)) return { amount: 0, units: 0 };
    return { amount: o.amount, units: londonUnits(s, c, o.amount, draftPol(c, orders, "trade")) };
  }
  // How much cash crop is a sensible shipment to hold back (middle prices, so it does not jump about).
  function londonReserve(c) { return Math.ceil((c.pop * R.IMPORT_NEED * R.LONDON.years + R.LONDON.spare * labour(c)) * R.GOODS[IMP].basePrice / R.GOODS[CASH].basePrice - 1e-9); }
  function importsShort(c) { return c.g[IMP] < c.pop * R.IMPORT_NEED * R.LONDON.years - 1e-9; }
  function growsCash(i, c) { return R.COLONIES[i].land[CASH] > 0 || c.s[F_PLANT] > 0 || c.g[CASH] >= 1; }
  // ENVOYS' GIFTS (chunk 5).
  function giftUnits(c) { return clamp(Math.round(R.GIFTS.units * labour(c)), 1, R.GIFTS.max); }
  // Imported Goods left for the envoys: today's store, plus the London shipment, less deals and what the draft's buildings take.
  function giftsFor(s, c, orders) {
    var list = (orders && Array.isArray(orders.list) ? orders.list : []).filter(function (o) { return !!o; }), left = c.g[IMP] + londonOf(s, c, orders).units, lvl = c.s.slice();
    if (!list.some(function (o) { return o.type === "act" && o.act === "envoys"; })) return 0;
    list.forEach(function (o) { left = Math.max(0, left - pickGoods(c, o)[IMP]); });      // picks are paid first
    list.forEach(function (o) { if (o.type === "deal" && o.give && o.give.good === "imports") left -= o.give.amount; });
    list.forEach(function (o) {
      if (o.type !== "invest" || !own(SECTOR_IDX, o.sector)) return;
      var k = SECTOR_IDX[o.sector]; if (lvl[k] >= sectorMax(k)) return;
      left -= investCost(s, c, k, lvl[k]).goods[IMP]; lvl[k]++;
    });
    var u = giftUnits(c); return left >= u - 1e-9 ? u : 0;
  }
  // ONE PICK PER TAB (R.PLACES, R.PICK). The tab an order is the pick of: { place, tab }, or null when it is never a pick.
  function underlying(o) {      // what an order really does: a Council job runs a petition, muster, aid or act
    if (o.type !== "job") return o.type === "act" ? o.act : o.type;
    var j = jobById(o.job); return !j || j.kind === "gift" ? null : j.kind === "act" ? j.act : j.kind;
  }
  function tabOf(o) {
    if (!o) return null;
    if (o.type === "invest") return { place: R.PICK_BUILD[o.sector] || "trade", tab: "build" };
    if (o.type === "power") return own(R.PICK_POWER, o.road) ? { place: R.PICK_POWER[o.road], tab: "powers" } : null;
    if (o.type === "job") return null;
    var k = underlying(o), p = typeof k === "string" && own(R.PICK, k) ? R.PICK[k] : null;
    return p && !p.once ? { place: p.place, tab: p.tab } : null;
  }
  // The same, for this colony now: answering a trouble that is on never uses up the tab's pick.
  function pickTabFor(c, o) {
    if (o && o.type === "act" && own(ACT_IDX, o.act)) { var a = R.ACTS[ACT_IDX[o.act]]; if (a.ev && c.ev[a.ev[0]] > 0) return null; }
    return tabOf(o);
  }
  // The goods an order takes from the pot for being made: units per good (buildings and ventures count their own goods; the fort's Timber is on the act).
  function pickGoods(c, o) {
    var need = [0, 0, 0, 0, 0, 0];
    if (!o || o.type === "invest" || o.type === "power") return need;
    var k = underlying(o), p = typeof k === "string" && own(R.PICK, k) ? R.PICK[k] : null;
    if (p) Object.keys(p.goods).forEach(function (id) { need[GOOD_IDX[id]] = Math.max(0.5, Math.round(p.goods[id] * labour(c) * 2) / 2); });
    return need;
  }
  // Buying what the storehouse lacks: the Coin, at the market (walking `ladder`, a { pr } copy or the real state), or homemade when a joined boycott shuts the market.
  function homemadeCoin(s, g, n) { return n * R.HOMEMADE * buyPriceNow(s, g); }
  // What one order would take and buy from this stock: { goods, buy (units by good), buyCoin, home (some is homemade) }. Report only.
  function pickCost(state, colonyId, o, stock, joined) {
    upgrade(state);
    var c = state.c[IDX[colonyId]], need = pickGoods(c, o), have = stock || c.g, ladder = { pr: state.pr.slice() };
    if (o && o.type === "act" && own(ACT_IDX, o.act)) need[TIMB] += actTimber(c, R.ACTS[ACT_IDX[o.act]]);
    if (joined === undefined) joined = c.pol[P_BOYCOTT] === 1;
    var out = { goods: {}, buy: {}, buyCoin: 0, home: false };
    need.forEach(function (n, g) {
      if (!(n > 0)) return;
      var id = R.GOODS[g].id, miss = n - Math.max(0, have[g]);
      out.goods[id] = n;
      if (miss <= 1e-9) return;
      out.buy[id] = r2(miss);
      if (g === IMP && joined && isBoycottYear(state.year)) { out.home = true; out.buyCoin += homemadeCoin(state, g, miss); }
      else out.buyCoin += buyUnits(ladder, g, miss);
    });
    out.buyCoin = r2(out.buyCoin);
    return out;
  }
  // How a draft uses the tabs: { tabs: { "trade/build": n }, over (Extra hands needed), jobs, hands (open, counting any opened in the draft), full (first tab over) }.
  function pickCount(c, list) {
    var tabs = {}, jobs = 0, opening = 0, over = 0, full = "";
    (list || []).forEach(function (o) {
      if (!o) return;
      if (o.type === "job") { jobs++; return; }
      if (o.type === "slot") opening++;
      var t = pickTabFor(c, o); if (!t) return;
      var k = t.place + "/" + t.tab; tabs[k] = (tabs[k] || 0) + 1;
      if (tabs[k] > R.PICKS_PER_TAB) { over++; if (!full) full = k; }
    });
    return { tabs: tabs, over: over + jobs, jobs: jobs, hands: (c.sl || 0) + opening, full: full };
  }
  function tabName(key) {
    var k = key.split("/"), p = R.PLACES.filter(function (x) { return x.id === k[0]; })[0], t = p && p.tabs.filter(function (x) { return x.id === k[1]; })[0];
    return p && t ? p.name + ", " + t.name : key;
  }
  // RUM (chunk 4). Units one use takes (0 kinds do not exist), and which of this year's orders get it: buildings take Rum first, then the leader, then the
  // muster (the order the year resolves in). `left` is the Rum in the storehouse after deals and buildings, so the check and the year always agree.
  function rumUnits(c, use) { return Math.max(1, Math.round(R.RUM_USE[use].units * labour(c))); }
  function rumPlan(c, list, left) {
    var out = { recruit: 0, muster: 0, left: left };
    list = (Array.isArray(list) ? list : []).filter(function (o) { return !!o; });
    var wants = { recruit: list.some(function (o) { return o.type === "recruit"; }),
      muster: list.some(function (o) { var j = o.type === "job" ? jobById(o.job) : null; return o.type === "muster" || (!!j && j.kind === "muster"); }) };
    ["recruit", "muster"].forEach(function (use) { var u = rumUnits(c, use); if (wants[use] && out.left >= u - 1e-9) { out[use] = u; out.left -= u; } });
    return out;
  }
  // What the storehouse's Rum will be for this year's orders: today's Rum, less what deals give away, less what the draft's buildings take.
  function rumForOrders(s, c, list) {
    var left = c.g[RUM], lvl = c.s.slice();
    list = (Array.isArray(list) ? list : []).filter(function (o) { return !!o; });
    list.forEach(function (o) { left = Math.max(0, left - pickGoods(c, o)[RUM]); });      // picks are paid first
    list.forEach(function (o) { if (o.type === "deal" && o.give && o.give.good === "rum") left -= o.give.amount; });
    list.forEach(function (o) {
      if (o.type !== "invest" || !own(SECTOR_IDX, o.sector)) return;
      var k = SECTOR_IDX[o.sector]; if (lvl[k] >= sectorMax(k)) return;
      left -= investCost(s, c, k, lvl[k]).goods[RUM]; lvl[k]++;
    });
    return Math.max(0, left);
  }
  // The Rum line a card shows for one use: units it takes and whether the storehouse has them.
  function rumInfo(c, use) { var u = rumUnits(c, use); return { units: u, have: c.g[RUM] >= u - 1e-9, bonus: R.RUM_USE[use] }; }

  // SECTOR YIELD (chunk H, report only, changes no rule): what ONE more level of a kind of building is worth each year, in Coin,
  // using the same production formula as resolveYear (output = per-level amount x curve step x labour x Contentment factor) and
  // today's market prices (what the goods would sell for, less the Crown's usual share of enumerated goods). `level` is the level
  // the colony has NOW, so the answer is for building level+1 (the same meaning as `level` in legalOrders().invest).
  // Returns { sector, level, coin, made: {goodId: units}, used: {goodId: units}, upkeep, goodsWorth, perYear, cost, payback, effects }.
  //   perYear = Coin + the market worth of the goods made - the worth of goods burned - upkeep (what it adds each year after).
  //   payback = years to earn back the full price (null when it earns nothing in Coin: schools, militia).
  //   effects = what it does besides Coin each year: defense, patriot (feeling), growthPct (extra people growth, % a year), influence (one-off, in the score).
  function sectorYield(state, colonyId, sectorId, level) {
    var i = IDX[colonyId], k = SECTOR_IDX[sectorId], c = state.c[i];
    if (level === undefined) level = c.s[k];
    var sec = R.SECTORS[k], step = CURVE[level + 1] - CURVE[level], lab = labour(c), conF = 0.6 + 0.4 * c.con / 100, g;
    var made = {}, used = {}, worth = 0, coin = sec.coin * step * lab * conF;
    for (g = 0; g < GN; g++) {
      var share = R.GOODS[g].enumerated || (g === RUM && state.br.su) ? 1 - R.DUTY_BASE : 1;
      if (sec.out[g] > 0) { var m = sec.out[g] * step * lab * conF; made[R.GOODS[g].id] = r2(m); worth += m * priceNow(state, g) * share; }
      if (sec.needs[g] > 0) { var u = sec.needs[g] * step; used[R.GOODS[g].id] = r2(u); worth -= u * priceNow(state, g); }
    }
    var upkeep = sec.upkeep * c.pl / R.PRICE_LEVEL_REST, perYear = coin + worth - upkeep, cost = investCost(state, c, k, level).total;
    var effects = { defense: 0, patriot: 0, growthPct: 0, influence: 0 };
    if (sectorId === "militia") effects.defense = r2(R.MILITIA_DEFENSE * step);
    if (sectorId === "schools") { effects.patriot = r2(R.SCHOOL_PATRIOT * step); effects.growthPct = r2(R.SCHOOL_GROWTH * step * 100); effects.influence = r2(R.LEGACY.schoolInfluence * step); }
    return { sector: sectorId, level: level, coin: r2(coin), made: made, used: used, upkeep: r2(upkeep), goodsWorth: r2(worth), perYear: r2(perYear), cost: cost,
      payback: perYear > 0.05 ? r2(cost / perYear) : null, effects: effects };
  }
  // EXPECTED SURPLUS (chunk F): what a colony will make this year beyond what it must eat or burn, counted prudently (a share is
  // held back for the Crown's duties, customs and bad luck). Trade deals may promise goods from this, because goods that are
  // sold every autumn leave the storehouse nearly empty, so a deal made from stock alone was almost never possible. A deal is
  // paid from stock first and then from this year's harvest (see "owe" in resolveYear). Deterministic: it reads only the state.
  function expectedSurplus(s, i) {
    var c = s.c[i], d = R.COLONIES[i], L = Math.sqrt(c.pop), lab = labour(c), conF = 0.6 + 0.4 * c.con / 100, out = [], g, k;
    for (g = 0; g < GN; g++) out.push(d.land[g] * L * R.LAND_YIELD * conF);
    for (k = 0; k < SN; k++) {
      if (!c.s[k]) continue;
      var sec = R.SECTORS[k], cur = CURVE[c.s[k]];
      for (g = 0; g < GN; g++) { out[g] += sec.out[g] * cur * lab * conF; out[g] -= sec.needs[g] * cur; }
    }
    out[PROV] -= c.pop * R.FOOD_NEED;
    for (g = 0; g < GN; g++) {
      var share = R.GOODS[g].enumerated || (g === RUM && s.br.su) ? 1 - R.DEAL_ENUM_HOLDBACK - R.SMUGGLE_FRACTION[c.pol[P_TRADE]] : 1;
      out[g] = Math.max(0, out[g] * share * R.DEAL_SURPLUS_SHARE);
    }
    return out;
  }
  // KEEP A RESERVE (chunk I): what "keep" holds back of a good: a few years of what the buildings burn, the next building's need, and for Food a
  // full year of eating; never less than a handful to swap (R.RESERVE_FLOOR), never more than the storehouse holds.
  function reserveAmount(s, c, g) {
    var need = 0, k, sum = 0, n = 0, i = s.c.indexOf(c);
    for (k = 0; k < SN; k++) {
      if (c.s[k]) need += R.SECTORS[k].needs[g] * CURVE[c.s[k]];
      if (c.s[k] >= sectorMax(k) || (i >= 0 && noGround(i, k)) || !R.SECTORS[k].goods[g]) continue;
      var st = stepInfo(s.year, c.s, k, c.s[k], c.sa);
      if (st && !unmetText(st.needs)) { sum += investCost(s, c, k).goods[g]; n++; }
    }
    // enough for one building of ordinary size (the average of those open now), not the dearest: goods sitting in store earn nothing
    var r = need * R.RESERVE_YEARS + (n ? Math.ceil(sum / n - 1e-9) : 0), floor = Math.ceil(R.RESERVE_FLOOR[g] * Math.min(1, labour(c)) - 1e-9);
    if (g === PROV) r += c.pop * R.FOOD_NEED * (c.rn ? 0.9 : 1);
    if (g === RUM) r += rumYear(c);                              // market days, a muster, a leader (chunk 4)
    if (g === IMP) r += c.pop * R.IMPORT_NEED;                   // the people use some every year
    if (g === CASH) r = Math.max(r, londonReserve(c));           // a shipment to London (chunk 5)
    return Math.min(storageCap(c, g), Math.max(Math.min(R.GOODS[g].keep, floor), floor, r));
  }
  // The Rum a colony could use in a year: market days if in place, a muster, and a leader while there is room for one.
  function rumYear(c) { return (c.sa[ACT_IDX.market] ? rumUnits(c, "market") : 0) + rumUnits(c, "muster") + (c.ldr < R.LEADER_MAX ? rumUnits(c, "recruit") : 0); }
  // THE MARKET STRIP: per good, the shared price rung, plain words for it, a hint, and how many colonies sold the same good last year.
  // The building a colony can afford now whose goods would be sold off by the usual rule: the one honest reason to keep a good.
  function neededBy(s, c, g) {
    if (g === PROV) return "";
    for (var k = 0; k < SN; k++) {
      if (c.s[k] >= sectorMax(k) || noGround(s.c.indexOf(c), k)) continue;
      var st = stepInfo(s.year, c.s, k, c.s[k], c.sa); if (!st || unmetText(st.needs)) continue;
      var ic = investCost(s, c, k);
      if (ic.goods[g] > R.GOODS[g].keep && ic.total <= c.coin) return R.SECTOR_NOUN[R.SECTORS[k].id].replace(/^an? /, "");
    }
    return "";
  }
  // i (optional): the colony asking, so the hint can name its next building. Selling is the usual answer: holding costs Coin now, and Food spoils.
  function marketReport(s, i) {
    var out = [];
    for (var g = 0; g < GN; g++) {
      var rung = clamp(Math.round(s.pr[g]), 0, R.PRICE_STEPS.length - 1), mk = s.mk || [], sellers = mk[g] ? mk[g][0] : 0;
      var level = rung <= R.MARKET_CHEAP ? "cheap" : rung >= R.MARKET_DEAR ? "dear" : "fair";
      var crowd = sellers >= R.SELLERS_FLAG;
      var want = i === undefined ? "" : neededBy(s, s.c[i], g);
      var me = i === undefined ? null : s.c[i], rumor = priceRumor(s), heard = !!rumor && rumor.good === g;
      var letters = !!me && powerHas(me, "sight") && s.year < R.YEAR_END, nx = nextPrice(s, g);
      var hold = !!me && worthHolding(s, me, g, heard || letters);
      var falling = (heard && rumor.dir < 0) || (letters && nx < priceNow(s, g) - 1e-9);
      var london = g === CASH && !!me && growsCash(i, me) && importsShort(me) && !londonShut(s, me, me.pol[P_BOYCOTT] === 1) && s.year < R.YEAR_END - 1;
      var hint = london ? "keep some for London" : hold ? "hold for next year" : level === "dear" || falling ? "sell now" : want && level === "cheap" ? "keep some for your next " + want : "sell";
      var was = s.year > R.YEAR_START ? priceYear(s.seed, s.year - 1).rung[g] : R.PRICE_START_STEP, usual = priceYear(s.seed, s.year).rung[g];
      out.push({ moved: usual > was ? 1 : usual < was ? -1 : 0, rumor: heard ? rumor.dir : 0, rumorPrice: heard ? r2(nextPrice(s, g)) : null, next: letters ? r2(nx) : null, good: R.GOODS[g].id, name: R.GOODS[g].name, rung: rung, price: r2(priceNow(s, g)), base: R.GOODS[g].basePrice, level: level, hint: hint, sellers: sellers, units: mk[g] ? mk[g][1] : 0,
        crowded: crowd, note: crowd ? sellers + " colonies sold " + R.GOODS[g].name + " last year, so the price is soft." : "" });
    }
    return out;
  }
  // WHAT A COLONY'S STOREHOUSE DOES THIS AUTUMN, per good: stock, the cap, the mode, and the amount it would sell or keep (for the Goods strip).
  function goodsReport(s, i) {
    var c = s.c[i], out = [];
    for (var g = 0; g < GN; g++) {
      var mode = holdMode(c, g), cap = storageCap(c, g), usual = baseKeep(c, g), res = reserveAmount(s, c, g);
      var keep = keepAmount(s, c, g);
      out.push({ good: R.GOODS[g].id, name: R.GOODS[g].name, stock: r2(c.g[g]), cap: Math.round(cap), mode: R.POLICY_NAMES[PK[P_HOLD + g]][mode], reserve: Math.round(res), usual: r2(usual), keeps: r2(Math.min(cap, keep)),
        spoils: g === PROV, raidRisk: c.fp < R.FRONTIER.raidsBelow,
        auto: r2(autoKeep(s, c, g)), isAuto: chosenStore(c, g) ? c.kp[R.GOODS[g].id] === null : mode === 1,
        hint: g === CASH && growsCash(i, c) && importsShort(c) && s.year < R.YEAR_END - 1 ? "Imported Goods are short: store some and send it to London." : "" });
    }
    return out;
  }
  // How many units of each good the colony will lack this year for its next building and its people, after stock and expected surplus (0 = fine).
  function needShortfall(s, i, sur) {
    var c = s.c[i], need = [0, 0, 0, 0, 0, 0], out = [], g, k;
    for (k = 0; k < SN; k++) if (c.s[k] < sectorMax(k) && !noGround(i, k)) { var gg = investCost(s, c, k).goods; for (g = 0; g < GN; g++) need[g] = Math.max(need[g], gg[g]); }
    need[RUM] = Math.max(need[RUM], rumYear(c));
    need[IMP] += c.pop * R.IMPORT_NEED;
    for (g = 0; g < GN; g++) out.push(Math.max(0, need[g] - c.g[g] - sur[g]));
    return out;
  }
  // WOULD THIS COLONY ACCEPT THIS DEAL? The fixed rule a computer uses when it answers a swap, so a player can see the answer before committing:
  // it must be able to deliver (stock plus its expected surplus) and get at least 95% of the value it gives (middle prices), and the boycott must not block Imported Goods.
  // A colony run by a person answers by sending the mirror deal, so the card says so. Returns { accept, text }.
  // What a computer colony's own buildings will take from its storehouse this year (it builds before it swaps), so a swap card does not promise
  // goods that will be gone. Computers' orders depend only on the state at the start of the year, so one answer per state is kept.
  var planning = 0, spentCache = null;
  function spentByPlan(s, j) {
    var key = s.seed + "|" + s.year + "|" + s.c[j].coin + "|" + s.c[j].g.join() + "|" + s.c[j].s.join() + "|" + s.pr.join();
    if (!spentCache || spentCache.s !== s) spentCache = { s: s, by: {} };
    if (spentCache.by[j] && spentCache.by[j].key === key) return spentCache.by[j].goods;
    var spent = [0, 0, 0, 0, 0, 0], c = s.c[j], lvl = c.s.slice();
    computerOrders(s, R.COLONIES[j].id).list.forEach(function (o) {
      if (o.type !== "invest") return;
      var k = SECTOR_IDX[o.sector], goods = investCost(s, c, k, lvl[k]).goods; lvl[k]++;
      for (var g = 0; g < GN; g++) spent[g] += goods[g];
    });
    spentCache.by[j] = { key: key, goods: spent };
    return spent;
  }
  function dealAnswer(s, i, j, d) {
    var b = s.c[j], name = R.COLONIES[j].name, gi = GOOD_IDX[d.give.good], gt = GOOD_IDX[d.get.good];
    if (isHuman(s, R.COLONIES[j].id)) return { accept: null, text: name + " is played by a person: they must send you the same swap." };
    if (standing(s, j, i) <= R.REL.rival) return { accept: false, text: name + " is your rival and will not swap with you." };
    var have = (planning ? b.g[gt] : Math.max(0, b.g[gt] - spentByPlan(s, j)[gt])) + expectedSurplus(s, j)[gt];
    if (have < d.get.amount) return { accept: false, text: name + " would refuse: they cannot spare " + d.get.amount + " " + R.GOODS[gt].name + " (about " + Math.floor(have) + " to spare)." };
    var worthGive = d.give.amount * R.GOODS[gi].basePrice, worthGet = d.get.amount * R.GOODS[gt].basePrice;
    if (worthGive < worthGet * dealRatio(s, j, i)) return { accept: false, text: name + " would refuse: they want more value (" + Math.round(worthGive) + " against " + Math.round(worthGet) + " Coin of goods)." };
    if ((gt === IMP && boycottBlocks(s, s.c[i], s.year)) || (gi === IMP && boycottBlocks(s, b, s.year))) return { accept: false, text: name + " would refuse: the boycott blocks Imported Goods." };
    return { accept: true, text: name + " would accept." };
  }
  function recruitCoin(c) { return r2(orderCoin(c, R.RECRUIT_COIN) * (c.pat >= R.PATRIOT_ENDS.high ? R.PATRIOT_ENDS.recruit : 1)); }
  function westPays(c, i) { return !!R.FRONTIER_EXPOSURE[R.COLONIES[i].id] && c.fp >= R.WEST_PAYS.at; }
  function boycottBlocks(s, c, year) { return isBoycottYear(year) && c.pol[P_BOYCOTT] === 1; }

  // CROWN FAVOR PAYS (chunk J). The share of the enumerated-goods duty a colony is forgiven for its Favor (R.CROWN.dutyCut), and the whole card of Favor steps.
  function dutyCutOf(c) { var cut = 0; R.CROWN.dutyCut.forEach(function (t) { if (c.fav >= t[0]) cut = t[1]; }); return cut; }
  function favorReport(s, i) {
    var c = s.c[i], id = R.COLONIES[i].id, cashOk = R.CROWN.cashColonies.indexOf(id) >= 0, nxt = null;
    var tiers = R.FAVOR_TIERS.map(function (t) {
      var on = c.fav >= t.at, applies = t.id !== "cash" || cashOk; if (!on && applies && !nxt) nxt = t;
      return { at: t.at, id: t.id, text: t.text, on: on, gap: on ? 0 : r2(t.at - c.fav), applies: applies };
    });
    return { favor: r2(c.fav), tiers: tiers, next: nxt ? { at: nxt.at, id: nxt.id, text: nxt.text, gap: r2(nxt.at - c.fav) } : null,
      bountyTimber: c.fav >= R.CROWN.bountyAt ? R.CROWN.bountyTimber : 0, bountyCash: c.fav >= R.CROWN.cashAt && cashOk ? R.CROWN.bountyCash : 0, cashColony: cashOk,
      dutyCut: dutyCutOf(c), troops: c.fav >= R.CROWN.troopsAt, grantOk: c.fav >= R.CROWN.grantAt,
      furs: { perUnit: r2(R.FURS_FAVOR.perUnit / labour(c)), cap: R.FURS_FAVOR.cap, last: r2(c.ff || 0) } };      // Furs sold honestly (chunk 5)
  }
  // The Committees of Correspondence tally: how many colonies have one (shown on the card).
  function committeeCount(s) { var n = 0; for (var k = 0; k < N; k++) if (s.c[k].sa[ACT_IDX.committee]) n++; return n; }
  // JOINT VENTURES. What one side pays: Coin (scaled like other orders) and units of the good (scaled by labour), and the Coin to buy any the storehouse lacks.
  function ventureCost(s, c, stock) {
    var gv = GOOD_IDX[R.VENTURE.good], units = Math.max(1, Math.ceil(R.VENTURE.units * labour(c) - 1e-9)), have = (stock || c.g)[gv];
    return { coin: orderCoin(c, R.VENTURE.coin), good: R.VENTURE.good, units: units, buyCoin: r2(Math.max(0, units - have) * buyPriceNow(s, gv)) };
  }
  // WOULD THIS NEIGHBOUR TAKE PART? The published rule: a border in common, fewer than R.VENTURE.max ventures each, its charter not suspended, and enough Coin to pay
  // its share and still keep R.VENTURE.spare in the chest. A colony run by a person answers by sending the same venture. Returns { accept, text }.
  function ventureAnswer(s, i, j) {
    var a = s.c[i], b = s.c[j], name = R.COLONIES[j].name;
    if (R.NEIGHBOURS[R.COLONIES[i].id].indexOf(R.COLONIES[j].id) < 0) return { accept: false, text: name + " does not share a border with you." };
    if ((a.jv || []).indexOf(j) >= 0) return { accept: false, text: "You already share a venture with " + name + "." };
    if (isHuman(s, R.COLONIES[j].id)) return { accept: null, text: name + " is played by a person: they must send you the same venture." };
    if ((b.jv || []).length >= R.VENTURE.max) return { accept: false, text: name + " would refuse: it already has " + R.VENTURE.max + " joint ventures." };
    if (standing(s, j, i) <= R.REL.rival) return { accept: false, text: name + " is your rival and will not build with you." };
    if (b.st) return { accept: false, text: name + " would refuse: Britain has suspended its charter." };
    var q = ventureCost(s, b), need = q.coin + q.buyCoin + R.VENTURE.spare;
    if (b.coin < need) return { accept: false, text: name + " would refuse: it cannot pay its share (" + Math.round(q.coin + q.buyCoin) + " Coin) and keep " + R.VENTURE.spare + " in its chest." };
    return { accept: true, text: name + " would accept." };
  }

  // FRIENDS AND RIVALS (chunk 6). Standing is kept the same on both sides.
  function standing(s, i, j) { var r = s.c[i].rel; return r ? r[j] || 0 : 0; }
  function standWord(v) { return v >= R.REL.friend ? "friend" : v <= R.REL.rival ? "rival" : "neutral"; }
  function addStanding(s, i, j, x) {
    if (i === j) return;
    var v = r2(clamp(standing(s, i, j) + x, -R.REL.max, R.REL.max));
    [[i, j], [j, i]].forEach(function (p) { if (!s.c[p[0]].rel) s.c[p[0]].rel = R.COLONIES.map(function () { return 0; }); s.c[p[0]].rel[p[1]] = v; });
  }
  // can colony i make good g itself? (its land, or a building that turns it out)
  function friendsIn(s, i) { var n = 0, bj = s.br.bj || []; for (var j = 0; j < N; j++) if (j !== i && bj[j] && standing(s, i, j) >= R.REL.friend) n++; return n; }
  function canMake(s, i, g) {
    if (R.COLONIES[i].land[g] > 0) return true;
    for (var k = 0; k < SN; k++) if (s.c[i].s[k] && R.SECTORS[k].out[g] > 0) return true;
    return false;
  }
  // THE OTHER TWELVE, seen from one colony: how you stand, what each cannot make, and what it can.
  function neighbors(s, i) {
    var out = [];
    for (var j = 0; j < N; j++) {
      if (j === i) continue;
      var makes = [], lacks = [], sells = [];
      for (var g = 0; g < GN; g++) { (canMake(s, j, g) ? makes : lacks).push(R.GOODS[g].id); if (canMake(s, i, g) && !canMake(s, j, g)) sells.push(R.GOODS[g].id); }
      out.push({ id: R.COLONIES[j].id, name: R.COLONIES[j].name, value: standing(s, i, j), word: standWord(standing(s, i, j)), makes: makes, lacks: lacks, theyNeed: sells });
    }
    return out;
  }
  // how much value colony j wants back from i, as a share of what it gets
  function dealRatio(s, j, i) { return standing(s, j, i) >= R.REL.friend ? R.REL.friendRatio : R.REL.ratio; }

  // One entry of the legal list: {legal, why}. The UI lists these, robots pick from them.
  function legalOrders(state, colonyId) {
    upgrade(state);
    var i = IDX[colonyId], s = state, c = s.c[i], year = s.year;
    var blocked = boycottBlocks(s, c, year), over = s.year > R.YEAR_END;
    var out = { colony: colonyId, year: year, slots: openSlots(c), slot: null, missionSlot: R.MISSION_SLOT, coin: r2(c.coin), goodwill: c.gw,
      status: c.st ? "suspended" : "ok", path: c.path, boycottCalled: isBoycottYear(year), policies: {}, invest: [], recruit: null,
      aid: [], sympathy: [], muster: null, petition: null, deals: [], ventures: [], mission: null, paths: [], gameOver: over, acts: [], events: [], frontier: r2(c.fp), prices: r2(c.pl), favorInfo: favorReport(s, i), committees: { count: committeeCount(s), of: N, mine: !!c.sa[ACT_IDX.committee] }, resolveStrength: r2(Math.pow(R.RESOLVE_FADE, c.rv || 0)), growth: growthReport(s, i), frontierInfo: frontierReport(s, i) };
    PK.forEach(function (key) { out.policies[key] = { options: R.POLICY_NAMES[key].slice(), locked: R.POLICY_NAMES[key].filter(function (v) { return !!lawLock(s, i, key, v); }), current: R.POLICY_NAMES[key][c.pol[PK.indexOf(key)]] }; });
    var k;
    for (k = 0; k < SN; k++) {
      var ic = investCost(s, c, k), why = "", st = c.s[k] >= sectorMax(k) ? null : stepInfo(year, c.s, k, c.s[k], c.sa);
      if (noGround(i, k)) why = "cash crops do not grow here";
      else if (!st) why = "already at the top level";
      else if (orderLock(s, i, { type: "invest", sector: R.SECTORS[k].id })) why = lockWords(s, i, "sector:" + R.SECTORS[k].id);
      else if (unmetText(st.needs)) why = unmetText(st.needs);
      else if (ic.total > c.coin) why = "not enough Coin";
      else if (blocked && ic.goods[IMP] > c.g[IMP]) why = "the boycott blocks buying Imported Goods";
      else for (var bg = 0; bg < GN && !why; bg++) if (ic.goods[bg] - c.g[bg] > buyCap(c)) why = limitWords(c, bg, Math.ceil(ic.goods[bg] - c.g[bg] - 1e-9));
      out.invest.push({ type: "invest", sector: R.SECTORS[k].id, level: c.s[k], cost: ic.total, coin: ic.coin, goods: ic.goods, legal: why === "", why: why,
        tier: st ? st.tier : null, needs: st ? st.needs : [], nextNeeds: st ? st.nextNeeds : [], locked: !openId(s, i, "sector:" + R.SECTORS[k].id) });
    }
    var next = openId(s, i, "part:mission") ? slotStep(s, c, c.sl) : null;
    if (next) out.slot = { type: "slot", slot: next.slot, cost: next.cost, deed: next.deed, progress: next.progress, legal: next.met && c.coin >= next.cost, why: !next.met ? "needs " + next.deed : c.coin < next.cost ? "not enough Coin" : "" };
    // Powers: the next rung of each road that is not the order slots.
    out.powers = R.ROADS.filter(function (r) { return !r.slots && r.rungs[powerCount(c, r.id)]; }).map(function (r) {
      var rg = roadReport(s, i, r.id).rungs[powerCount(c, r.id)];
      return { type: "power", road: r.id, rung: rg.n, name: rg.name, cost: rg.cost, legal: rg.legal, why: rg.why, route: rg.route, choices: rg.choices };
    });
    var rc = recruitCoin(c), mc = orderCoin(c, R.MUSTER_COIN), sc = orderCoin(c, R.MISSION_COIN);
    // Can this pick be paid for alone: its Coin, plus buying the goods the storehouse lacks, inside the year's buying limit.
    function short(order, coin) {
      var lock = orderLock(s, i, order);
      if (lock) return lockWords(s, i, lock);
      var q = pickCost(s, colonyId, order), why = "";
      Object.keys(q.buy).forEach(function (id) { var g = GOOD_IDX[id]; if (!why && !(q.home && g === IMP) && q.buy[id] > buyCap(c) + 1e-9) why = limitWords(c, g, Math.ceil(q.buy[id] - 1e-9)); });
      return why || (c.coin >= coin + q.buyCoin - 1e-9 ? "" : "not enough Coin");
    }
    out.recruit = { type: "recruit", cost: rc, goodwill: R.RECRUIT_GOODWILL, legal: c.ldr < R.LEADER_MAX && !short({ type: "recruit" }, rc) && c.gw >= R.RECRUIT_GOODWILL,
      why: c.ldr >= R.LEADER_MAX ? "no room for more leaders" : c.gw < R.RECRUIT_GOODWILL ? "needs Goodwill" : short({ type: "recruit" }, rc), rum: rumInfo(c, "recruit") };
    R.AID_AMOUNTS.forEach(function (amt) { var w = short({ type: "aid" }, amt); out.aid.push({ type: "aid", to: "common", amount: amt, cost: amt, legal: !w, why: w }); });
    for (var j = 0; j < N; j++) if (j !== i && s.c[j].st) {
      R.AID_AMOUNTS.forEach(function (amt) { var w = short({ type: "aid" }, amt); out.sympathy.push({ type: "aid", to: R.COLONIES[j].id, amount: amt, cost: amt, legal: !w, why: w }); });
    }
    out.muster = { type: "muster", cost: mc, legal: !short({ type: "muster" }, mc), why: short({ type: "muster" }, mc), rum: rumInfo(c, "muster") };
    out.rum = { have: r2(c.g[RUM]), market: rumInfo(c, "market"), muster: rumInfo(c, "muster"), recruit: rumInfo(c, "recruit"), host: rumInfo(c, "host") };
    out.buyLimit = buyCap(c);
    out.petition = { type: "petition", cost: 0, legal: !short({ type: "petition" }, 0), why: short({ type: "petition" }, 0) };
    var lmax = Math.floor(c.g[CASH] + 1e-9), shut = londonShut(s, c, c.pol[P_BOYCOTT] === 1);
    if (orderLock(s, i, { type: "london" })) shut = lockWords(s, i, "london");
    var want = reserveAmount(s, c, IMP) + c.pop * R.IMPORT_NEED - c.g[IMP], per = londonUnits(s, c, 1, c.pol[P_TRADE]);
    var lamt = clamp(Math.ceil(want / Math.max(0.05, per) - 1e-9), 1, Math.max(1, lmax));
    out.london = { type: "london", amount: lamt, units: londonUnits(s, c, lamt, c.pol[P_TRADE]), perUnit: per, max: lmax, cost: 0,
      legal: !shut && lmax >= 1, why: shut || (lmax < 1 ? "nothing in store to send: store some this year, then send it next year" : "") };
    out.gifts = { units: giftUnits(c), have: c.g[IMP] >= giftUnits(c) - 1e-9, bonus: R.GIFTS };
    var impNeedL = c.pop * R.IMPORT_NEED, met = impNeedL > 0 ? clamp(c.g[IMP] / impNeedL, 0, 1) : 1;
    out.boycottStore = { met: r2(met), loss: r2(R.BOYCOTT_INCOME_LOSS * (1 - R.BOYCOTT_STORED_CUT * met)), full: R.BOYCOTT_INCOME_LOSS, have: r2(c.g[IMP]), need: r2(impNeedL) };
    out.jobs = R.JOBS.filter(function (j) { return j.colony === colonyId; }).map(function (j) {
      var w = jobWhy(s, c, j), cost = jobCost(c, j);
      if (!w) w = short({ type: "job", job: j.id }, cost);
      return { type: "job", job: j.id, person: j.person, cost: cost, legal: !w, why: w };
    });
    // Trade deals: one suggestion per partner, swapping my biggest surplus for their biggest surplus. A surplus is what is in the
    // storehouse plus what the colony is expected to make this year beyond its needs (expectedSurplus), minus what it keeps.
    // (chunk I) Goods being HELD count in full as a surplus (that is what holding is for); and the good I ask for is the one I am short of
    // for my next building or my people, when the partner has it, so a deal is "you gain what you need".
    var mySur = expectedSurplus(s, i), shortOf = needShortfall(s, i, mySur);
    for (j = 0; j < N; j++) {
      if (j === i) continue;
      var give = -1, get = -1, gs = 2.9, ts = 2.9, g, hisSur = expectedSurplus(s, j), bestTs = -1;
      var hisSpent = planning || isHuman(s, R.COLONIES[j].id) ? null : spentByPlan(s, j);      // offer only what they will still have
      for (g = 0; g < GN; g++) {
        var mine = c.g[g] + mySur[g] - (heldGood(c, g) ? 0 : R.GOODS[g].keep) - (shortOf[g] > 0 ? 99 : 0);
        if (mine > gs) { gs = mine; give = g; }
      }
      for (g = 0; g < GN; g++) {
        var his = (hisSpent ? Math.max(0, s.c[j].g[g] - hisSpent[g]) : s.c[j].g[g]) + hisSur[g] - (heldGood(s.c[j], g) ? 0 : R.GOODS[g].keep), sc = his + (shortOf[g] > 0 ? 12 : 0);
        if (g !== give && his > 2.9 && sc > bestTs) { bestTs = sc; ts = his; get = g; }
      }
      if (give >= 0 && get >= 0) {
        // a fair swap: about the same value each way (computers only agree when they get at least what they give), as many units as both can spare
        var pg = R.GOODS[give].basePrice, pt = R.GOODS[get].basePrice;
        var n = Math.min(R.DEAL_MAX_UNITS, Math.floor(gs)), m = Math.min(R.DEAL_MAX_UNITS, Math.floor(ts), Math.floor(n * pg / pt + 1e-9));
        if (m > 0) n = Math.min(n, Math.ceil(m * pt / pg - 1e-9));
        var dl = { type: "deal", with: R.COLONIES[j].id, give: { good: R.GOODS[give].id, amount: n }, get: { good: R.GOODS[get].id, amount: m }, legal: n > 0 && m > 0 && !(blocked && get === IMP), why: "",
          needed: shortOf[get] > 0, held: heldGood(c, give) };
        dl.answer = dealAnswer(s, i, j, dl);
        dl.text = "Swap " + n + " " + R.GOODS[give].name + " for " + m + " " + R.GOODS[get].name + " with " + R.COLONIES[j].name + ": they gain Goodwill, " + (dl.needed ? "you gain what you need." : "you gain a good to use or trade on.");
        out.deals.push(dl);
      }
    }
    // Joint ventures: one card per neighbour you share a border with (chunk J).
    var vq = ventureCost(s, c);
    R.NEIGHBOURS[colonyId].forEach(function (nid) {
      var nj = IDX[nid], why2 = "", tot = vq.coin + vq.buyCoin;
      if (!openId(s, i, "venture")) why2 = lockWords(s, i, "venture");
      else if ((c.jv || []).indexOf(nj) >= 0) why2 = "you already share a venture with " + R.COLONIES[nj].name;
      else if ((c.jv || []).length >= R.VENTURE.max) why2 = "you already have " + R.VENTURE.max + " joint ventures";
      else if (c.coin < tot) why2 = "not enough Coin";
      var ans = ventureAnswer(s, i, nj);
      out.ventures.push({ type: "venture", with: nid, cost: r2(tot), coin: vq.coin, good: vq.good, units: vq.units, legal: why2 === "", why: why2, answer: ans, partners: (c.jv || []).map(function (x) { return R.COLONIES[x].id; }) });
    });
    var mw = short({ type: "mission" }, sc), ml = c.ms < R.MISSION_STEPS && !mw;
    out.mission = { type: "mission", cost: sc, steps: c.ms, stepsNeeded: R.MISSION_STEPS, text: R.COLONIES[i].missions[c.mi].text, progress: missionProgress(s, i), legal: ml,
      why: c.ms >= R.MISSION_STEPS ? "Mission steps all done" : mw, locked: !openId(s, i, "part:mission") };
    if (c.st && !c.pu && !c.path) out.paths = ["shadow", "loyalist"];
    R.ACTS.forEach(function (a) {
      var cost = actCost(c, a), w = actWhy(s, c, a);
      if (!w) w = short({ type: "act", act: a.id }, cost);
      out.acts.push({ type: "act", act: a.id, name: a.name, kind: a.kind, desk: a.desk, cost: cost, legal: w === "", why: w, veto: crownWhy(s, c, a), locked: !!orderLock(s, i, { type: "act", act: a.id }), inPlace: a.kind === "standing" && !!c.sa[ACT_IDX[a.id]], ev: a.ev ? a.ev[0] : -1 });
    });
    R.EVENTS.forEach(function (e, k) { out.events.push({ id: e.id, name: e.name, index: k, stage: c.ev[k], age: c.ea[k], answered: c.er[k] === 1 }); });
    return out;
  }

  // Safety check for anything a player (or, later, another device) sends. Returns {ok, errors, cost}.
  var ORDER_TYPES = ["invest", "recruit", "aid", "muster", "petition", "deal", "mission", "act", "venture", "slot", "job", "power", "london"];
  function validateOrders(state, colonyId, orders) {
    upgrade(state);
    var errors = [], cost = 0;
    function bad(msg) { errors.push(msg); }
    if (!state || typeof state !== "object" || !own(IDX, colonyId)) return { ok: false, errors: ["unknown colony"], cost: 0 };
    var i = IDX[colonyId], c = state.c[i];
    if (!orders || typeof orders !== "object" || Array.isArray(orders)) return { ok: false, errors: ["orders must be an object"], cost: 0 };
    var allowedTop = { pol: 1, list: 1, path: 1, keep: 1 };
    Object.keys(orders).forEach(function (key) { if (!own(allowedTop, key)) bad("unknown field: " + String(key).slice(0, 20)); });
    if (own(orders, "pol")) {
      var pol = orders.pol;
      if (!pol || typeof pol !== "object" || Array.isArray(pol)) bad("pol must be an object");
      else Object.keys(pol).forEach(function (key) {
        if (!own(R.POLICY_NAMES, key)) bad("unknown policy: " + String(key).slice(0, 20));
        else if (R.POLICY_NAMES[key].indexOf(pol[key]) < 0) bad("bad value for policy " + key);
        else if (lawLock(state, i, key, pol[key])) bad(lockWords(state, i, lawLock(state, i, key, pol[key])));
      });
    }
    if (own(orders, "keep")) {
      var kp = orders.keep;
      if (!kp || typeof kp !== "object" || Array.isArray(kp)) bad("keep must be an object");
      else Object.keys(kp).forEach(function (gid) {
        if (!own(GOOD_IDX, gid)) bad("unknown good to store: " + String(gid).slice(0, 20));
        else if (kp[gid] !== null && !(typeof kp[gid] === "number" && kp[gid] >= 0 && kp[gid] <= 999)) bad("bad number of crates for " + gid);
      });
    }
    if (own(orders, "path")) {
      if (orders.path !== "shadow" && orders.path !== "loyalist") bad("unknown comeback path");
      else if (!c.st) bad("only a suspended colony can choose a comeback path");
      else if (c.pu || c.path) bad("a comeback path can be used once per game");
    }
    var list = own(orders, "list") ? orders.list : [];
    if (!Array.isArray(list)) { bad("list must be an array"); return { ok: false, errors: errors, cost: 0 }; }
    var opening = 0, mission = 0, seen = {}, aidN = 0, dealN = 0, ventN = 0, goodsLeft = c.g.slice(), lvl = c.s.slice(), stockLeft = c.g.slice(), expect = expectedSurplus(state, i);
    goodsLeft = goodsLeft.map(function (x, gx) { return x + expect[gx]; });     // a deal may promise this year's expected surplus too
    // The London shipment is first of all (chunk 5): it leaves the storehouse, and its Imported Goods are there for this year's orders.
    var ship = londonOf(state, c, orders);
    goodsLeft[CASH] -= ship.amount; stockLeft[CASH] -= ship.amount; goodsLeft[IMP] += ship.units; stockLeft[IMP] += ship.units;
    // Deals resolve BEFORE investments, so goods promised away in a deal are not in the storehouse when a building is built.
    // stockLeft is the storehouse the buildings will see: today's goods minus every pick's goods and every deal's give side (the deal check
    // itself still runs against goodsLeft, in draft order, so an over-promise is reported on the deal). Prices for goods that must be bought
    // are walked up a SCRATCH copy of the price ladder, the way buyUnits will at resolve, so the cost shown is the real cost
    // if this colony buys first. (Other colonies buying earlier can push prices up; resolve turns that into debt, see there.)
    var ladder = { pr: state.pr.slice() }, bought = [0, 0, 0, 0, 0, 0];
    // THE POT: what each order in the list takes, { coin, goods (from the storehouse) }, so a screen can show who spent what.
    var spent = list.map(function () { return { coin: 0, goods: [0, 0, 0, 0, 0, 0] }; });
    function take(n, g, units) { var u = Math.min(Math.max(0, stockLeft[g]), units); stockLeft[g] -= u; spent[n].goods[g] += u; return u; }
    function overLimit(gg, miss) {      // buying goods for one order, within the year's limit: the words of the refusal, or ""
      if (miss <= 0) return "";
      if (bought[gg] + miss > buyCap(c) + 1e-9) return limitWords(c, gg, Math.ceil(bought[gg] + miss - 1e-9));
      bought[gg] += miss; return "";
    }
    if (ship.amount) list.forEach(function (o, n) { if (o && o.type === "london") { spent[n].goods[CASH] += ship.amount; spent[n].goods[IMP] -= ship.units; } });
    // Picks are paid first, from what you HAVE; what is missing is bought (homemade Imported Goods in a boycott you join).
    var shut = isBoycottYear(state.year) && draftPol(c, orders, "boycott") === 1;
    list.forEach(function (o, n) {
      if (!o || typeof o !== "object") return;
      var need = pickGoods(c, o);
      for (var g = 0; g < GN; g++) {
        if (!(need[g] > 0)) continue;
        var miss = need[g] - take(n, g, need[g]), pay = 0;
        goodsLeft[g] = Math.max(0, goodsLeft[g] - need[g]);
        if (miss <= 1e-9) continue;
        if (g === IMP && shut) pay = homemadeCoin(state, g, miss);
        else { var over = overLimit(g, miss); if (over) { bad("order " + (n + 1) + ": " + over); continue; } pay = buyUnits(ladder, g, miss); }
        cost += pay; spent[n].coin += pay;
      }
    });
    // Timber that acts burn (the fort) is set aside next, as in the year itself, so buildings never count it twice.
    var actT = 0;
    list.forEach(function (o, n) {
      if (o && o.type === "deal" && o.give && typeof o.give.good === "string" && own(GOOD_IDX, o.give.good) && isInt(o.give.amount) && o.give.amount > 0) take(n, GOOD_IDX[o.give.good], o.give.amount);
      if (o && o.type === "act" && typeof o.act === "string" && own(ACT_IDX, o.act)) actT += actTimber(c, R.ACTS[ACT_IDX[o.act]]);
    });
    if (actT > stockLeft[TIMB] + 1e-9) bad("not enough Timber in the storehouse for what this year's orders burn");
    list.forEach(function (o, n) { if (o && o.type === "act" && typeof o.act === "string" && own(ACT_IDX, o.act)) take(n, TIMB, actTimber(c, R.ACTS[ACT_IDX[o.act]])); });
    if (list.length > R.ORDERS_HARD_LIMIT) { bad("too many orders"); return { ok: false, errors: errors, cost: 0 }; }
    list.forEach(function (o, n) {
      var c0 = cost, s0 = stockLeft.slice();
      judge(o, n);
      if (!spent[n]) return;
      spent[n].coin += cost - c0;
      for (var g = 0; g < GN; g++) spent[n].goods[g] += Math.max(0, s0[g] - stockLeft[g]);
    });
    function judge(o, n) {
      var tag = "order " + (n + 1) + ": ";
      if (!o || typeof o !== "object" || Array.isArray(o)) return bad(tag + "not an object");
      if (ORDER_TYPES.indexOf(o.type) < 0) return bad(tag + "unknown type");
      if (o.type === "mission") mission++;
      var allowedKeys = { type: 1 };
      if (o.type === "invest") allowedKeys.sector = 1;
      if (o.type === "aid") { allowedKeys.to = 1; allowedKeys.amount = 1; }
      if (o.type === "deal") { allowedKeys.with = 1; allowedKeys.give = 1; allowedKeys.get = 1; }
      if (o.type === "venture") allowedKeys.with = 1;
      if (o.type === "london") allowedKeys.amount = 1;
      if (o.type === "act") allowedKeys.act = 1;
      if (o.type === "job") allowedKeys.job = 1;
      if (o.type === "power") { allowedKeys.road = 1; allowedKeys.route = 1; }
      Object.keys(o).forEach(function (key) { if (!own(allowedKeys, key)) bad(tag + "unknown field"); });
      var lock = orderLock(state, i, o);
      if (lock && o.type !== "act") return bad(tag + lockWords(state, i, lock));      // acts are judged by actWhy below
      if (o.type === "london") {
        if (seen.lon) return bad(tag + "only one shipment to London a year"); seen.lon = 1;
        if (!isInt(o.amount) || o.amount < 1) return bad(tag + "bad London shipment");
        var shutL = londonShut(state, c, draftPol(c, orders, "boycott") === 1);
        if (shutL) return bad(tag + shutL);
        if (o.amount > c.g[CASH] + 1e-9) return bad(tag + "not enough in store to send: store some of your crop and send it next year");
      } else if (o.type === "slot") {
        var sl = slotStep(state, c, c.sl + opening);
        if (!sl) return bad(tag + "every Extra hand is already open");
        if (!sl.met) return bad(tag + "opening this Extra hand needs " + sl.deed);
        cost += sl.cost; opening++;
      } else if (o.type === "power") {
        if (typeof o.road !== "string" || !own(ROAD_IDX, o.road) || R.ROADS[ROAD_IDX[o.road]].slots) return bad(tag + "unknown road");
        var had = seen["pw" + o.road] || 0;      // no limit: more than one rung a year, in order, if the deeds are done
        var rg = R.ROADS[ROAD_IDX[o.road]].rungs[powerCount(c, o.road) + had]; seen["pw" + o.road] = had + 1;
        if (!rg) return bad(tag + "you already own every Power on that road");
        if (!openId(state, i, "pw:" + o.road + ":" + (powerCount(c, o.road) + had + 1))) return bad(tag + rg.name + " needs its deed first");
        if (rg.routes) {
          if (typeof o.route !== "string" || !own(GOOD_IDX, o.route)) return bad(tag + "pick a good for the route");
          if ((c.rt || []).indexOf(GOOD_IDX[o.route]) >= 0 || seen["rt" + o.route]) return bad(tag + "you already have a route for that good");
          seen["rt" + o.route] = 1;
        } else if (o.route !== undefined) return bad(tag + "unknown field");
        cost += orderCoin(c, rg.price);
      } else if (o.type === "invest") {
        if (typeof o.sector !== "string" || !own(SECTOR_IDX, o.sector)) return bad(tag + "unknown sector");
        var k = SECTOR_IDX[o.sector];
        // The same sector may be ordered again: each extra is the NEXT level at the next level's price (lvl tracks the draft so far).
        if (lvl[k] >= sectorMax(k)) return bad(tag + "sector already at top level");
        if (noGround(IDX[colonyId], k)) return bad(tag + "cash crops do not grow here");
        var st = stepInfo(state.year, lvl, k, lvl[k], c.sa), why = unmetText(st.needs);
        if (why) return bad(tag + why);
        var ic = investCost(state, c, k, lvl[k], stockLeft);
        // Boycott: Imported Goods cannot be BOUGHT. Judge against what the draft has left, not the whole storehouse.
        if (isBoycottYear(state.year) && draftPol(c, orders, "boycott") === 1 && ic.goods[IMP] > stockLeft[IMP]) return bad(tag + "the boycott blocks buying Imported Goods");
        var buyCoin = 0;
        for (var gg = 0; gg < GN; gg++) {
          var miss = ic.goods[gg] - stockLeft[gg], over = overLimit(gg, miss);
          if (over) return bad(tag + over);
          if (miss > 0) buyCoin += buyUnits(ladder, gg, miss);
          stockLeft[gg] = Math.max(0, stockLeft[gg] - ic.goods[gg]);
        }
        cost += ic.coin + buyCoin;
        lvl[k]++;
      } else if (o.type === "recruit") {
        if (seen.r) return bad(tag + "only one leader a year"); seen.r = 1;
        if (c.ldr >= R.LEADER_MAX) return bad(tag + "no room for more leaders");
        if (c.gw < R.RECRUIT_GOODWILL) return bad(tag + "not enough Goodwill");
        cost += recruitCoin(c);
      } else if (o.type === "aid") {
        aidN++;
        if (aidN > R.AID_MAX_PER_YEAR) return bad(tag + "too many aid orders");
        if (R.AID_AMOUNTS.indexOf(o.amount) < 0) return bad(tag + "bad aid amount");
        if (o.to !== "common") {
          if (typeof o.to !== "string" || !own(IDX, o.to)) return bad(tag + "unknown colony");
          if (o.to === colonyId) return bad(tag + "cannot aid yourself");
          if (!state.c[IDX[o.to]].st) return bad(tag + "Sympathy Aid goes only to a suspended colony");
        }
        cost += o.amount;
      } else if (o.type === "muster") {
        if (seen.m) return bad(tag + "only one muster a year"); seen.m = 1;
        cost += orderCoin(c, R.MUSTER_COIN);
      } else if (o.type === "petition") {
        if (seen.p) return bad(tag + "only one petition a year"); seen.p = 1;
      } else if (o.type === "deal") {
        dealN++;
        if (dealN > R.DEAL_MAX_PER_YEAR) return bad(tag + "too many deals");
        if (typeof o.with !== "string" || !own(IDX, o.with) || o.with === colonyId) return bad(tag + "bad deal partner");
        if (seen["d" + o.with]) return bad(tag + "two deals with the same colony"); seen["d" + o.with] = 1;
        var sides = [o.give, o.get], okSides = true;
        sides.forEach(function (sd) {
          if (!sd || typeof sd !== "object" || typeof sd.good !== "string" || !own(GOOD_IDX, sd.good) || !isInt(sd.amount) || sd.amount < 1 || sd.amount > R.DEAL_MAX_UNITS) okSides = false;
        });
        if (!okSides) return bad(tag + "bad deal terms");
        if (o.give.good === o.get.good) return bad(tag + "a deal needs something going each way (different goods)");
        var gi = GOOD_IDX[o.give.good];
        goodsLeft[gi] -= o.give.amount;
        if (goodsLeft[gi] < 0) return bad(tag + "not enough of the good to give");
        if (GOOD_IDX[o.get.good] === IMP && isBoycottYear(state.year) && draftPol(c, orders, "boycott") === 1) return bad(tag + "the boycott blocks Imported Goods");
      } else if (o.type === "venture") {
        if (typeof o.with !== "string" || !own(IDX, o.with) || o.with === colonyId) return bad(tag + "bad joint venture partner");
        if (R.NEIGHBOURS[colonyId].indexOf(o.with) < 0) return bad(tag + "a joint venture needs a neighbour that shares your border");
        if ((c.jv || []).indexOf(IDX[o.with]) >= 0) return bad(tag + "you already share a venture with that colony");
        if (seen["v" + o.with]) return bad(tag + "two ventures with the same colony"); seen["v" + o.with] = 1;
        ventN++;
        if ((c.jv || []).length + ventN > R.VENTURE.max) return bad(tag + "too many joint ventures");
        var vqq = ventureCost(state, c, stockLeft), gvv = GOOD_IDX[vqq.good];
        var overV = overLimit(gvv, vqq.units - stockLeft[gvv]); if (overV) return bad(tag + overV);
        stockLeft[gvv] = Math.max(0, stockLeft[gvv] - vqq.units);
        cost += vqq.coin + vqq.buyCoin;
      } else if (o.type === "act") {
        if (typeof o.act !== "string" || !own(ACT_IDX, o.act)) return bad(tag + "unknown act");
        var ac = R.ACTS[ACT_IDX[o.act]];
        if (seen["a:" + o.act]) return bad(tag + ac.name + " only once a year"); seen["a:" + o.act] = 1;
        var aw = actWhy(state, c, ac); if (aw) return bad(tag + ac.name + ": " + aw);
        cost += actCost(c, ac);
      } else if (o.type === "job") {
        var j = jobById(o.job);
        if (!j || j.colony !== colonyId) return bad(tag + "unknown job");
        if (seen["j:" + j.person]) return bad(tag + "each Council member can do one job a year"); seen["j:" + j.person] = 1;
        var jw = jobWhy(state, c, j, own(orders, "pol") && orders.pol ? orders.pol.boycott : undefined); if (jw) return bad(tag + jw);
        if (j.kind === "petition") { if (seen.p) return bad(tag + "only one petition a year"); seen.p = 1; }
        if (j.kind === "muster") { if (seen.m) return bad(tag + "only one muster a year"); seen.m = 1; }
        if (j.kind === "aid") { aidN++; if (aidN > R.AID_MAX_PER_YEAR) return bad(tag + "too many aid orders"); }
        if (j.kind === "act") { if (seen["a:" + j.act]) return bad(tag + R.ACTS[ACT_IDX[j.act]].name + " only once a year"); seen["a:" + j.act] = 1; }
        cost += jobCost(c, j);
      } else if (o.type === "mission") {
        if (seen.ms) return bad(tag + "only one Mission step a year"); seen.ms = 1;
        if (c.ms >= R.MISSION_STEPS) return bad(tag + "Mission steps all done");
        cost += orderCoin(c, R.MISSION_COIN);
      }
    }
    if (mission > R.MISSION_SLOT) bad("only one Mission step a year");
    var pc = pickCount(c, list);
    if (pc.over > pc.hands) bad(pc.full ? "one pick a year in each tab: " + tabName(pc.full) + " has its pick, and no Extra hand is free" : "a Council job needs a free Extra hand");
    if (cost > Math.max(0, c.coin) + 1e-9) bad("cannot afford: costs " + r2(cost) + " Coin, have " + r2(c.coin));
    // The cost is rounded UP to a whole hundredth: a colony holding exactly the quoted Coin must still pass the check above.
    var rp = rumPlan(c, list, rumForOrders(state, c, list)), giftN = giftsFor(state, c, orders);
    // The automatic extras (Rum at a muster or for a leader, a gift with envoys or a petition) come out of the pot too.
    function extra(match, g, units) { for (var n = 0; n < list.length; n++) if (list[n] && match(list[n])) { take(n, g, units); return; } }
    if (rp.muster) extra(function (o) { return underlying(o) === "muster"; }, RUM, rp.muster);
    if (rp.recruit) extra(function (o) { return o.type === "recruit"; }, RUM, rp.recruit);
    if (giftN) extra(function (o) { return o.type === "act" && o.act === "envoys"; }, IMP, giftN);
    if (stockLeft[IMP] >= R.PETITION_GIFT.units - 1e-9) extra(function (o) { return underlying(o) === "petition"; }, IMP, R.PETITION_GIFT.units);
    return { ok: errors.length === 0, errors: errors, cost: Math.ceil(cost * 100 - 1e-7) / 100, bought: bought, buyLimit: buyCap(c), rum: { recruit: rp.recruit, muster: rp.muster }, london: ship, gifts: giftN, spent: spent, picks: pc };
  }

  // The planner: turns "preferences" into a legal list of orders. Computer colonies use their personality as the
  // preferences; test robots use other preference sets. No randomness: ties go to the lower sector number.
  function planOrders(state, colonyId, P) {
    planning++; try { return planOrdersInner(state, colonyId, P); } finally { planning--; }
  }
  function planOrdersInner(state, colonyId, P) {
    var s = state, i = IDX[colonyId], c = s.c[i], year = s.year, d = R.COLONIES[i];
    var L = legalOrders(s, colonyId), early = year < 1773;
    var pol = {}, stance = Array.isArray(P.stance) ? P.stance[early ? 0 : 1] : P.stance;
    pol.stance = stance; pol.tax = c.coin < 0 ? "normal" : P.tax; pol.land = P.land; pol.tol = P.tol; pol.west = P.west;
    var smug = P.smuggle; if (c.sus > 75) smug = 0;
    while (smug > 0 && lawLock(s, i, "trade", R.POLICY_NAMES.trade[smug])) smug--;
    pol.trade = R.POLICY_NAMES.trade[smug];
    // KEYS: a computer that means to defy hosts its Assembly first (and asks politely until then).
    var wantsDefy = pol.stance === "defy" && lawLock(s, i, "stance", "defy");
    if (wantsDefy) pol.stance = "petition";
    if (pol.west === "push" && lawLock(s, i, "west", "push")) pol.west = "honour";
    var join = 0;
    if (P.boycott === "always") join = 1;
    else if (P.boycott === "follow") join = (s.br.jl >= P.followN || c.pat >= P.joinPat || friendsIn(s, i) >= R.REL.boycottFriends) ? 1 : 0;
    pol.boycott = join ? "join" : "no";
    // Sell or hold (chunk I). A computer with P.hold keeps a reserve of the goods its buildings burn (it would otherwise sell them and buy them back
    // dearer), and holds cash crops and furs while their price is cheap, unless raiders are about (held goods are a target) or the storehouse is nearly full.
    var comfy = !rebuilding(c) && c.coin >= R.HOLD_MIN_COIN;
    R.NEW_KEEP.forEach(function (gid) { pol["hold_" + gid] = comfy ? "keep" : "sell"; });      // computers keep what they need, by the same rules (chunk 4)
    if (P.hold && comfy) {      // a poor or rebuilding colony needs Coin now, so it sells
      var mk = marketReport(s), shortOf = needShortfall(s, i, expectedSurplus(s, i));
      R.GOODS.forEach(function (gd, g) {
        var mode = R.NEW_KEEP.indexOf(gd.id) >= 0 ? "keep" : "sell";
        if (g !== PROV && shortOf[g] > 0 && P.hold >= 1) mode = "keep";                 // a building needs it and this year's harvest will not cover it: do not sell it and buy it back dearer
        else if (g !== PROV && P.hold >= 2 && mk[g].level === "cheap" && c.fp >= R.FRONTIER.raidsBelow && c.g[g] < 0.7 * storageCap(c, g)) mode = "hold";   // wait for a better price
        var rum = priceRumor(s);
        if (g !== PROV && P.hold >= 2 && rum && rum.good === g) mode = worthHolding(s, c, g, true) ? "hold" : mode;      // computers hear the same news
        pol["hold_" + gd.id] = mode;
      });
    }
    // LONDON AND THE BOYCOTT (chunk 5). A computer with a cash crop keeps a shipment back when its Imported Goods are low, and lays in more the year before a
    // boycott it expects to join. Merchants and loyal-leaning computers, who like trade with Britain, keep it up whenever London is open.
    var willJoin = P.boycott === "always" || (P.boycott === "follow" && (s.br.jl >= P.followN || c.pat >= P.joinPat || friendsIn(s, i) >= R.REL.boycottFriends));
    var stockUp = willJoin && isBoycottYear(year + 1), impWant = c.pop * R.IMPORT_NEED * (stockUp ? R.LONDON.stockYears : R.LONDON.years) - c.g[IMP];
    var mayShip = !orderLock(s, i, { type: "london" });
    if (mayShip && growsCash(i, c) && year < 1774 && !rebuilding(c) && c.coin >= R.HOLD_MIN_COIN && (stockUp || importsShort(c))) pol.hold_cash = "keep";
    var ship = null, per = londonUnits(s, c, 1, R.POLICY_NAMES.trade.indexOf(pol.trade));
    if (mayShip && impWant >= 1 && c.g[CASH] >= 1 && !londonShut(s, c, join === 1)) ship = { type: "london", amount: Math.min(Math.floor(c.g[CASH]), Math.ceil(impWant / per - 1e-9)) };


    var budget = Math.max(0, c.coin - P.reserve), cand = [], k, hunger = c.hg > 0 ? 1 : 0;
    var wantMission = P.mission > 0 && L.mission.legal && budget >= L.mission.cost;
    if (wantMission) budget -= L.mission.cost;      // set the Mission step's Coin aside first so other orders cannot crowd it out
    var joined = isBoycottYear(year) && join === 1;
    for (k = 0; k < SN; k++) {
      var e = L.invest[k]; if (!e.legal) continue;
      var w = P.invest[k] * 10 / (1 + c.s[k]);
      if (k === F_FARMS) w *= (0.7 + 0.12 * d.land[PROV]) * (1 + 3 * hunger);
      if (k === F_LUMBER) w *= d.land[TIMB] > 0 ? 1 : 0.4;
      if (k === F_MIL && P.muster > 0 && !openId(s, i, "part:militia")) w += 6 * P.muster;      // the key to its militia
      if (joined && e.goods[IMP] > c.g[IMP]) continue;
      cand.push({ score: w - k * 0.001, order: { type: "invest", sector: e.sector }, cost: e.cost });
    }
    var aidAmount = P.aidAmount;
    while (aidAmount > 5 && orderLock(s, i, { type: "aid", amount: aidAmount })) aidAmount -= 5;
    if (P.aid > 0) cand.push({ score: 4 * P.aid, order: { type: "aid", to: "common", amount: aidAmount }, cost: aidAmount });
    if (wantsDefy && L.acts[ACT_IDX.host].legal) cand.push({ score: 12, order: { type: "act", act: "host" }, cost: L.acts[ACT_IDX.host].cost });
    // The bolder ones survey the west where there is a long frontier.
    if (P.boycott !== "never" && (R.FRONTIER_EXPOSURE[d.id] || 0) >= 0.6 && year >= 1764 && L.acts[ACT_IDX.survey].legal && !L.acts[ACT_IDX.survey].inPlace) cand.push({ score: 3, order: { type: "act", act: "survey" }, cost: L.acts[ACT_IDX.survey].cost });
    if (P.muster > 0 && c.def < 90) cand.push({ score: P.muster * (3 + (c.def < 30 ? 2 : 0) + (year >= 1773 ? 3 : 0)), order: { type: "muster" }, cost: L.muster.cost });
    L.powers.forEach(function (pw) { if (pw.legal && !pw.route && pw.road !== "trade" && year <= 1771 && c.coin >= pw.cost * 3) cand.push({ score: 4, order: { type: "power", road: pw.road }, cost: pw.cost }); });
    if (P.petition > 0) cand.push({ score: P.petition * 3 * (early ? 1.3 : 0.8), order: { type: "petition" }, cost: 0 });
    if (P.leader > 0 && L.recruit.legal) cand.push({ score: P.leader * 3.5, order: { type: "recruit" }, cost: L.recruit.cost });
    if (P.sympathy > 0 && L.sympathy.length) {
      var first = L.sympathy[0];
      cand.push({ score: P.sympathy * 5, order: { type: "aid", to: first.to, amount: aidAmount }, cost: aidAmount });
    }
    if (P.deals > 0 && L.deals.length) {
      var best = L.deals[0], bestV = -1;
      L.deals.forEach(function (dl) { var v = dl.give.amount; if (v > bestV && dl.legal && dl.answer.accept !== false) { bestV = v; best = dl; } });   // only swaps the other side would take
      if (bestV > 0) cand.push({ score: P.deals * 3, order: { type: "deal", with: best.with, give: best.give, get: best.get }, cost: 0 });
    }
    // Joint ventures: a computer proposes one to the first neighbour that would take part; and from 1772 the keen ones form a Committee of Correspondence (chunk J).
    if (P.ventures > 0 && L.ventures.length) {
      var bv = null; L.ventures.forEach(function (vn) { if (!bv && vn.legal && vn.answer.accept === true) bv = vn; });
      if (bv) cand.push({ score: 3.2 * P.ventures, order: { type: "venture", with: bv.with }, cost: bv.cost });
    }
    // With Rum in store a computer may host its Assembly (small, and the Assembly's only act before 1764).
    if (!wantsDefy && L.acts[ACT_IDX.host].legal && c.g[RUM] >= pickGoods(c, { type: "act", act: "host" })[RUM]) cand.push({ score: 1 + (P.committee || 0), order: { type: "act", act: "host" }, cost: L.acts[ACT_IDX.host].cost });
    if (P.committee > 0 && year >= 1772 && L.acts[ACT_IDX.committee].legal) cand.push({ score: 5.5 * P.committee, order: { type: "act", act: "committee" }, cost: L.acts[ACT_IDX.committee].cost });
    // Computers answer each trouble with the first response they can afford (the first listed act of that event), and appoint a printer
    // when they want a grammar school (the school's second tier needs one).
    var answered = {};
    R.ACTS.forEach(function (a) {
      if (!a.ev || answered[a.ev[0]] || !c.ev[a.ev[0]]) return;
      var al = L.acts[ACT_IDX[a.id]];
      if (al.legal && !al.veto) { answered[a.ev[0]] = 1; cand.push({ score: 9 + c.ev[a.ev[0]], order: { type: "act", act: a.id }, cost: al.cost }); }
    });
    if (P.invest[7] >= 1 && !c.sa[ACT_IDX.printer] && c.s[F_SCHOOL] >= 2 && L.acts[ACT_IDX.printer].legal) cand.push({ score: P.invest[7] * 4, order: { type: "act", act: "printer" }, cost: L.acts[ACT_IDX.printer].cost });
    cand.sort(function (a, b) { return b.score - a.score; });
    // Spending Coin is the point of a year, so a computer with P.extraBuilds may order that many buildings BEYOND its usual slots
    // (it would otherwise let petitions and gifts crowd its Coin out). Everything else keeps to the slots.
    var list = [], usedSector = {}, usedOnce = {}, aidCount = 0;
    // Extra hands, by the same rule as a player. A computer opens one only when two things it wants share a tab and Coin is lying idle (see R.SLOTS.computerSpare).
    var wants = {}, crowded = 0;
    cand.forEach(function (x) { var t = x.score > 0 ? pickTabFor(c, x.order) : null; if (!t) return; var key = t.place + "/" + t.tab; wants[key] = (wants[key] || 0) + 1; if (wants[key] > 1) crowded++; });
    if (L.slot && L.slot.legal && crowded > (c.sl || 0) && L.slot.cost * R.SLOTS.computerSpare <= budget) list.push({ type: "slot" });
    if (ship) list.push(ship);
    for (k = 0; k < cand.length; k++) {
      var cd = cand[k], o = cd.order;
      if (cd.score <= 0) continue;
      if (o.type === "invest") { if (usedSector[o.sector]) continue; usedSector[o.sector] = 1; }
      else if (o.type === "aid") { if (aidCount >= R.AID_MAX_PER_YEAR) continue; if (usedOnce["a" + o.to]) continue; usedOnce["a" + o.to] = 1; aidCount++; }
      else if (o.type === "deal") { if (usedOnce.deal) continue; usedOnce.deal = 1; }
      else if (o.type === "act") { if (usedOnce["act" + o.act]) continue; usedOnce["act" + o.act] = 1; }
      else if (o.type === "power") { /* one road's rung each; the tab check limits the rest */ }
      else if (usedOnce[o.type]) continue; else usedOnce[o.type] = 1;
      // Ask the whole-draft check before keeping it: two buildings share one storehouse, and the second may need goods the first used.
      // The check includes the Mission step that is appended last (its Coin was set aside, and it must still fit), and it prices
      // every level and every bought good for real. The Coin kept in reserve is held back by comparing against coin - reserve.
      var trial = validateOrders(s, colonyId, { pol: pol, list: list.concat([o], wantMission ? [{ type: "mission" }] : []) });
      if (!trial.ok || trial.cost > Math.max(0, c.coin - P.reserve) + 1e-9) { if (o.type === "invest") delete usedSector[o.sector]; continue; }
      list.push(o);
    }
    if (wantMission) list.push({ type: "mission" });
    var orders = { pol: pol, list: list };
    if (c.st && !c.pu && !c.path && P.path) orders.path = P.path;
    // Make sure the planner never hands back something invalid (it falls back to just the policies).
    var v = validateOrders(s, colonyId, orders);
    if (!v.ok) orders = { pol: pol, list: [] };
    return orders;
  }
  function computerOrders(state, colonyId) {
    var i = IDX[colonyId];
    return planOrders(state, colonyId, R.PERSONALITIES[state.pers[i]]);
  }

  // ==========================================================================================================
  // 6. RESOLVING A YEAR (the fixed published order)
  // ==========================================================================================================
  // Order of events (the same every year, nothing depends on who clicked first):
  //   a. Policies and comeback paths take effect          b. Britain's schedule for the year (Acts, repeals)
  //   c. Orders, in this order: deals, aid, investments, leaders, muster, petitions, Mission steps
  //      (colonies take turns in "market order": smaller population first, then north to south; this favours the underdog)
  //   d. Production, upkeep, duties, smuggling, then buying and selling in market order
  //   e. Population moves and growth   f. Meters   g. Boycott and Congress results, Unity, Britain, Charter Suspended
  function marketOrder(s) {
    var ids = []; for (var i = 0; i < N; i++) ids.push(i);
    ids.sort(function (a, b) { return (s.c[a].pop - s.c[b].pop) || (a - b); });
    return ids;
  }
  function note(ev, i, text) { ev[R.COLONIES[i].id].push(text); }

  function resolveYear(state, ordersBy) {
    var s = upgrade(clone(state)), ev = {}, i, k, g;
    R.COLONIES.forEach(function (d) { ev[d.id] = []; });
    if (s.year > R.YEAR_END) return { state: s, events: ev, error: "the game is over" };
    var year = s.year, called = isBoycottYear(year), br = s.br;
    var start = []; for (i = 0; i < N; i++) start.push({ coin: s.c[i].coin, pop: s.c[i].pop, pat: s.c[i].pat, sus: s.c[i].sus, con: s.c[i].con });

    // a. orders in, policies and comeback paths take effect
    var ords = [];
    for (i = 0; i < N; i++) {
      var id = R.COLONIES[i].id, o = ordersBy && own(ordersBy, id) ? ordersBy[id] : null;
      if (o) {
        var v = validateOrders(state, id, o);
        if (!v.ok) { note(ev, i, "Your orders were not accepted (" + v.errors[0] + "), so only the policies stayed as they were."); o = isHuman(s, id) ? { list: [] } : computerOrders(state, id); }
      } else o = isHuman(s, id) ? { list: [] } : computerOrders(state, id);
      ords.push(o);
      var c0 = s.c[i];
      if (o.pol) PK.forEach(function (key, pi) {
        if (!own(o.pol, key)) return;
        c0.pol[pi] = R.POLICY_NAMES[key].indexOf(o.pol[key]);
        if (key.indexOf("hold_") === 0 && c0.kp) delete c0.kp[key.slice(5)];      // an old-style law replaces the store number
      });
      if (o.keep) Object.keys(o.keep).forEach(function (gid) { if (!c0.kp) c0.kp = {}; c0.kp[gid] = o.keep[gid]; });
      if (o.path) {
        c0.path = o.path === "shadow" ? 1 : 2; c0.pu = 1;
        note(ev, i, o.path === "shadow" ? "Your assembly goes underground: a Shadow Assembly." : "You make peace with the Crown: the Loyalist Turn.");
      }
    }
    var card = R.NEWS_CARDS[s.deck[year - R.YEAR_START] % R.NEWS_CARDS.length];

    // b. Britain's schedule
    var m = strengthMult(s), pwChange = R.RESOLVE_PER_YEAR + (card.pw || 0), cardUnity = card.un || 0;
    var worked = br.bw.indexOf(year - 1) >= 0;
    var allNote = [];   // lines every colony reads in its year-end review
    if (year === 1763) allNote.push("The Royal Proclamation draws a Line along the mountains: settling west of it angers Britain.");
    if (year === 1764) { br.su = 1; allNote.push("Parliament passes the Sugar Act: new duties on rum and molasses."); }
    if (year === 1765) { br.st = 1; allNote.push("The Stamp Act taxes paper. A boycott (Non-Importation) is called, and the Stamp Act Congress meets."); }
    if (year === 1766 && br.st === 1) {
      if (worked) { br.st = 2; pwChange -= R.REPEAL_RESOLVE; allNote.push("The boycott worked: the Stamp Act is repealed."); giveRepealCredit(s, ev, 1765); }
      else allNote.push("Not enough colonies boycotted: Parliament holds firm and the Stamp Act stays.");
    }
    if (year >= 1767 && br.st === 1 && year >= R.STAMP_LAST_YEAR_IF_FAILED) { br.st = 2; allNote.push("The Stamp Act quietly fades away."); }
    if (year === 1767) { br.tw = 1; allNote.push("The Townshend duties tax imported goods, and customs officers multiply. A boycott is called."); }
    if (year === 1767) {
      var worst = -1, ws = R.RESTRAIN_LINE;
      for (i = 0; i < N; i++) if (s.c[i].sus >= ws && !s.c[i].st) { ws = s.c[i].sus; worst = i; }
      if (worst >= 0) { s.c[worst].st = 2; allNote.push(R.COLONIES[worst].name + "'s assembly is suspended by the Restraining Act."); }
    }
    if (year === 1770 && br.tw === 1) {
      var good = 0; [1767, 1768, 1769].forEach(function (y) { if (br.bw.indexOf(y) >= 0) good++; });
      if (good >= 1) { br.tw = 2; pwChange -= R.REPEAL_RESOLVE; allNote.push("The boycott worked: most Townshend duties are repealed (the tea duty stays)."); giveRepealCredit(s, ev, 1769); }
      else allNote.push("The Townshend duties stay in force.");
    }
    if (year === 1773) { br.te = 1; allNote.push("The Tea Act: cheap legal tea for those who comply, a choice for those who will not."); }
    if (year === 1774) { br.co = 1; allNote.push("The Coercive (Intolerable) Acts punish the most defiant colony and send more troops. The First Continental Congress meets."); }
    if (year === 1775) { br.wa = 1; allNote.push("Fighting begins. Defense matters now. The Second Continental Congress meets."); }
    if (card.region) allNote.push("News: " + card.name + (card.region === "all" ? "." : " (" + card.region + " colonies)."));
    for (i = 0; i < N; i++) allNote.forEach(function (t) { note(ev, i, t); });

    // Duty rate this year (share of enumerated goods that Britain takes) and the strength of each Act in force
    var duty = R.DUTY_BASE + (br.su ? R.DUTY_SUGAR : 0) + (br.tw === 1 ? R.DUTY_TOWNSHEND : br.tw === 2 ? R.DUTY_TOWNSHEND_LEFT : 0);
    duty *= m;
    var richest = 0, rv = -1e9;
    for (i = 0; i < N; i++) { var wv = wealthValue(s.c[i], s); if (wv > rv) { rv = wv; richest = i; } }

    var order = marketOrder(s);
    // THE REPORT (Phase 0): a plain record of the Coin and goods lines the year already computes, per colony. It is
    // only ever WRITTEN to below, never read by any rule, so it cannot change a number in the state (the tests play
    // full games and compare). The screens use it for the Treasury ledger and the storehouse.
    var REP = []; for (i = 0; i < N; i++) REP.push(newReport());
    var T = []; for (i = 0; i < N; i++) T.push({ passed: 0, aid: 0, pet: 0, deals: 0, seized: 0, paid: 0, hungry: 0, short: 0, sym: 0, income: 0, joined: 0, congress: 0, spent: 0 });

    // c. orders, phase by phase
    var c, susAtStart = s.c.map(function (x) { return x.sus; });   // the Crown judges a law by the Suspicion you showed up with, so the order of your list never matters
    function eachOrder(type, fn) {
      order.forEach(function (ci) {
        (ords[ci].list || []).forEach(function (o) { if (o.type === type) fn(ci, o); });
      });
    }
    // Extra hands open first, so they work this same year
    eachOrder("slot", function (ci) {
      c = s.c[ci]; var sl = slotStep(s, c, c.sl); if (!sl || !sl.met || c.coin < sl.cost) return;
      c.coin -= sl.cost; REP[ci].orders += sl.cost; c.sl++;
      note(ev, ci, "A new Extra hand: one more pick a year, anywhere, from now on.");
    });
    // Powers are bought next (they too work this same year)
    eachOrder("power", function (ci, o) {
      c = s.c[ci]; var road = R.ROADS[ROAD_IDX[o.road]], rg = road.rungs[powerCount(c, o.road)];
      var was = upgrade(state).c[ci];      // the deed counts as the player saw it, even if this year's orders spent the Coin
      if (!rg) return;
      if (!rg.deed.every(function (d) { return deedPart(was, d).met || deedPart(c, d).met; }) || c.coin < orderCoin(c, rg.price)) { note(ev, ci, "You could not get " + rg.name + " after all: not enough Coin or the deed was not done."); return; }
      var cost = orderCoin(c, rg.price);
      c.coin -= cost; REP[ci].orders += cost; c.pw[o.road] = powerCount(c, o.road) + 1;
      if (rg.routes) c.rt.push(GOOD_IDX[o.route]);
      note(ev, ci, "You now have " + rg.name + (rg.routes ? ": " + R.GOODS[GOOD_IDX[o.route]].name + " to " + R.ROUTES[o.route].to : "") + ".");
    });
    // The buying limit is set by the trading house a colony starts the year with. A computer that is asked into a swap or a venture it did not plan
    // may buy that much more (it could not count on it when it planned).
    var cap = s.c.map(function (x) { return buyCap(x); }), boughtY = s.c.map(function () { return [0, 0, 0, 0, 0, 0]; });
    function listed(ci, type, cj) { return (ords[ci].list || []).some(function (q) { return q.type === type && q.with === R.COLONIES[cj].id; }); }
    // London first (chunk 5): quoted from the state everyone planned from, so it is exactly what the order check counted.
    eachOrder("london", function (ci, o) {
      var at = upgrade(state).c[ci], q = londonOf(state, at, ords[ci]);
      if (!q.amount || q.amount !== o.amount) return;
      c = s.c[ci]; c.g[CASH] -= q.amount; c.g[IMP] += q.units; REP[ci].traded[CASH] -= q.amount; REP[ci].ordered[CASH] += q.amount; REP[ci].traded[IMP] += q.units;
      note(ev, ci, "London: " + q.amount + " units of your cash crop went to London and came back as " + r2(q.units) + " Imported Goods.");
    });
    // THE PICKS' GOODS come out of what each colony HAS, before deals and buildings (London's cargo has arrived). They are held aside and paid as each
    // order happens, so an order that does not go ahead leaves them in the storehouse.
    var needs = [], hold = [];
    for (i = 0; i < N; i++) {
      var at = s.c[i];
      needs.push((ords[i].list || []).map(function (q) { return pickGoods(at, q); }));
      hold.push([0, 1, 2, 3, 4, 5].map(function (gx) { var u = Math.min(Math.max(0, at.g[gx]), needs[i].reduce(function (a, n) { return a + n[gx]; }, 0)); at.g[gx] -= u; return u; }));
    }
    function payPick(ci, o) {
      var at2 = ords[ci].list.indexOf(o), need = at2 < 0 ? null : needs[ci][at2], x = s.c[ci];
      if (!need) return;
      for (var g2 = 0; g2 < GN; g2++) {
        if (!(need[g2] > 0)) continue;
        var rel = Math.min(hold[ci][g2], need[g2]); hold[ci][g2] -= rel; x.g[g2] += rel;
        var use = Math.min(Math.max(0, x.g[g2]), need[g2]), miss = need[g2] - use;
        x.g[g2] -= use; REP[ci].used[g2] += use; REP[ci].ordered[g2] += use;
        if (miss <= 1e-9) continue;
        var coin = g2 === IMP && boycottBlocks(s, x, year) ? homemadeCoin(s, g2, miss) : buyUnits(s, g2, miss);
        x.coin -= coin; REP[ci].orders += coin; REP[ci].bought[g2] += miss;
      }
    }
    // deals: need both sides to agree (a human target must send the mirror deal; a computer accepts by a fixed rule)
    var dealDone = {}, owe = [], expectB = [];
    for (i = 0; i < N; i++) { owe.push([0, 0, 0, 0, 0, 0]); expectB.push(expectedSurplus(s, i)); }
    // People's swaps go first, so a computer's own trading cannot spend goods it has already promised on a card.
    [true, false].forEach(function (people) { eachOrder("deal", function (ci, o) {
      if ((isHuman(s, R.COLONIES[ci].id) || isHuman(s, o.with)) !== people) return;
      var cj = IDX[o.with], key = ci < cj ? ci + "-" + cj : cj + "-" + ci;
      if (dealDone[key]) return;
      var a = s.c[ci], b = s.c[cj], gi = GOOD_IDX[o.give.good], gt = GOOD_IDX[o.get.good];
      var agreed = false, mirror = null;
      (ords[cj].list || []).forEach(function (q) { if (q.type === "deal" && q.with === R.COLONIES[ci].id) mirror = q; });
      if (isHuman(s, R.COLONIES[cj].id)) {
        agreed = !!mirror && mirror.give.good === o.get.good && mirror.give.amount === o.get.amount && mirror.get.good === o.give.good && mirror.get.amount === o.give.amount;
      } else if (isHuman(s, R.COLONIES[ci].id)) {
        // a person gets exactly the answer their card showed: judged from the state they planned from
        agreed = dealAnswer(upgrade(state), ci, cj, o).accept === true;
      } else {
        // a computer accepts if it can deliver (stock plus this year's expected surplus) and gets at least as much value as it gives
        agreed = (mirror ? mirror.give.good === o.get.good && mirror.give.amount === o.get.amount : true) &&
          standing(s, cj, ci) > R.REL.rival && b.g[gt] + expectB[cj][gt] >= o.get.amount && o.give.amount * R.GOODS[gi].basePrice >= o.get.amount * R.GOODS[gt].basePrice * dealRatio(s, cj, ci);
      }
      if (!agreed) { note(ev, ci, R.COLONIES[cj].name + " did not agree to your trade."); return; }
      // the harvest each side is counting on: for a person's swap, the one their card was worked out from
      var ha = expectB[ci][gi], hb = expectB[cj][gt];
      if (isHuman(s, R.COLONIES[ci].id) && !isHuman(s, R.COLONIES[cj].id)) { var was = upgrade(state); ha = Math.max(ha, expectedSurplus(was, ci)[gi]); hb = Math.max(hb, expectedSurplus(was, cj)[gt]); }
      // A computer partner's own picks give way to the swap it agreed to (it buys what its pick then lacks), so the card's promise holds.
      var kept = listed(cj, "deal", ci) || isHuman(s, R.COLONIES[cj].id) ? 0 : hold[cj][gt];
      if (a.g[gi] + ha - owe[ci][gi] < o.give.amount || b.g[gt] + kept + hb - owe[cj][gt] < o.get.amount) { note(ev, ci, "The trade with " + R.COLONIES[cj].name + " fell through: not enough goods."); return; }
      if ((gt === IMP && boycottBlocks(s, a, year)) || (gi === IMP && boycottBlocks(s, b, year))) { note(ev, ci, "The boycott stopped your swap of Imported Goods with " + R.COLONIES[cj].name + "."); return; }
      dealDone[key] = 1;
      // each side hands over what is in its storehouse and owes the rest out of this year's harvest (paid in the economy step below)
      var spare = Math.min(kept, Math.max(0, o.get.amount - b.g[gt])); if (spare > 0) { hold[cj][gt] -= spare; b.g[gt] += spare; }
      var fromA = Math.min(a.g[gi], o.give.amount), fromB = Math.min(b.g[gt], o.get.amount);
      a.g[gi] -= fromA; owe[ci][gi] += o.give.amount - fromA; b.g[gt] -= fromB; owe[cj][gt] += o.get.amount - fromB;
      b.g[gi] += o.give.amount; a.g[gt] += o.get.amount;
      if (!listed(cj, "deal", ci)) boughtY[cj][gt] -= fromB;
      // report only: what each side gave and got, so the storehouse can add up (a gives gi and gets gt; b the reverse)
      REP[ci].ordered[gi] += o.give.amount; REP[ci].traded[gi] -= o.give.amount; REP[ci].traded[gt] += o.get.amount;
      REP[cj].traded[gi] += o.give.amount; REP[cj].traded[gt] -= o.get.amount;
      var lackA = !canMake(s, cj, gi), lackB = !canMake(s, ci, gt), friends = standing(s, ci, cj) >= R.REL.friend ? R.REL.friendGw : 0;
      [ci, cj].forEach(function (x) { var given = x === ci ? lackA : lackB; s.c[x].sw++; s.c[x].gw += R.DEAL_GOODWILL * (given ? 2 : 1) + friends; addInfluence(s.c[x], R.DEAL_INFLUENCE); T[x].deals++; });
      addStanding(s, ci, cj, R.REL.deal + (lackA || lackB ? R.REL.lack : 0));
      note(ev, ci, "Trade with " + R.COLONIES[cj].name + ": gave " + o.give.amount + " " + R.GOODS[gi].name + ", got " + o.get.amount + " " + R.GOODS[gt].name + ".");
      note(ev, cj, "Trade with " + R.COLONIES[ci].name + ": got " + o.give.amount + " " + R.GOODS[gi].name + ", gave " + o.get.amount + " " + R.GOODS[gt].name + ".");
    }); });
    // Set aside what this year's orders burn or drink, exactly as the order check counted it: act Timber (the fort) and the Rum for a leader and a muster.
    var setT = [], rumUse = [], gifts = [];
    for (i = 0; i < N; i++) {
      var burnT = 0;
      (ords[i].list || []).forEach(function (q) { if (q.type === "act") burnT += actTimber(s.c[i], R.ACTS[ACT_IDX[q.act]]); });
      setT.push(Math.min(s.c[i].g[TIMB], burnT)); s.c[i].g[TIMB] -= setT[i];
      var at0 = upgrade(state).c[i];
      rumUse.push(rumPlan(at0, ords[i].list, rumForOrders(state, at0, ords[i].list)));
      gifts.push(giftsFor(state, at0, ords[i]));
    }
    function takeRum(ci, use) {
      var x = s.c[ci], u = rumUse[ci][use];
      if (!u || x.g[RUM] < u - 1e-9) return false;
      x.g[RUM] -= u; REP[ci].used[RUM] += u; REP[ci].ordered[RUM] += u; return true;
    }
    eachOrder("aid", function (ci, o) {
      c = s.c[ci]; if (c.coin < o.amount) return;
      if (o.to === "common") {
        payPick(ci, o); REP[ci].orders += o.amount; c.coin -= o.amount; c.au += o.amount; T[ci].aid += o.amount; addService(c, o.amount * R.AID_SERVICE / labour(c)); addInfluence(c, o.amount * R.AID_INFLUENCE / labour(c)); c.gw += 0.5;
        note(ev, ci, "Sent " + o.amount + " Coin to the common cause.");
      } else {
        var rj = IDX[o.to]; if (!s.c[rj].st) return;
        if (T[rj].sym + o.amount * R.SYMPATHY_EFFECT > R.SYMPATHY_CAP + 1e-9) { note(ev, ci, R.COLONIES[rj].name + " already has all the Sympathy Aid it can use this year; your Coin stays home."); return; }
        T[rj].sym += o.amount * R.SYMPATHY_EFFECT;
        payPick(ci, o);
        REP[ci].orders += o.amount; REP[rj].aidIn += o.amount * R.SYMPATHY_EFFECT; c.coin -= o.amount; s.c[rj].coin += o.amount * R.SYMPATHY_EFFECT; T[ci].aid += o.amount * 0.5; addService(c, o.amount * R.SYMPATHY_SERVICE / labour(c)); c.gw += 1;
        addStanding(s, ci, rj, R.REL.aid);
        note(ev, ci, "Sympathy Aid: sent " + o.amount + " Coin to " + R.COLONIES[rj].name + ".");
        note(ev, rj, R.COLONIES[ci].name + " sent Sympathy Aid: " + r2(o.amount * R.SYMPATHY_EFFECT) + " Coin.");
      }
    });
    // joint ventures (chunk J): both sides pay and both gain; a person's neighbour must send the same venture, a computer answers by the published rule
    var ventDone = {}, gvT = GOOD_IDX[R.VENTURE.good];
    eachOrder("venture", function (ci, o) {
      var cj = IDX[o.with], key = ci < cj ? ci + "-" + cj : cj + "-" + ci, a = s.c[ci], b = s.c[cj];
      if (ventDone[key]) return;
      if (a.jv.indexOf(cj) >= 0 || a.jv.length >= R.VENTURE.max) return;
      var agreed;
      if (isHuman(s, R.COLONIES[cj].id)) agreed = (ords[cj].list || []).some(function (q) { return q.type === "venture" && q.with === R.COLONIES[ci].id; }) && b.jv.length < R.VENTURE.max && b.jv.indexOf(ci) < 0;
      else agreed = ventureAnswer(s, ci, cj).accept === true;
      if (!agreed) { note(ev, ci, R.COLONIES[cj].name + " did not take part in your joint venture."); return; }
      var qa = ventureCost(s, a), qb = ventureCost(s, b);
      if (qa.units - a.g[gvT] > cap[ci] - boughtY[ci][gvT] + 1e-9) { note(ev, ci, "The joint venture with " + R.COLONIES[cj].name + " fell through: you could not buy enough " + R.GOOD_SHORT[gvT] + " this year."); return; }
      if (a.coin < qa.coin + qa.buyCoin - 1e-9 || b.coin < qb.coin + qb.buyCoin - 1e-9) { note(ev, ci, "The joint venture with " + R.COLONIES[cj].name + " fell through: not enough Coin."); return; }
      ventDone[key] = 1;
      addStanding(s, ci, cj, R.REL.venture);
      [[ci, cj, qa], [cj, ci, qb]].forEach(function (p) {
        var x = s.c[p[0]], q = p[2], fromStock = Math.min(x.g[gvT], q.units), missing = q.units - fromStock;
        REP[p[0]].orders += q.coin + q.buyCoin; x.coin -= q.coin + q.buyCoin; x.g[gvT] -= fromStock;
        REP[p[0]].used[gvT] += fromStock; REP[p[0]].ordered[gvT] += fromStock; if (missing > 0) REP[p[0]].bought[gvT] += missing;
        if (listed(p[0], "venture", p[1])) boughtY[p[0]][gvT] += missing; else boughtY[p[0]][gvT] -= fromStock;
        x.sw += 2; x.gw += R.VENTURE.gw; addInfluence(x, R.VENTURE.inf); x.jv.push(p[1]);
        note(ev, p[0], "Joint venture with " + R.COLONIES[p[1]].name + ": a road and bridge across the border, " + R.GOODS[gvT].name + " and Coin from both sides.");
      });
      s.un = clamp(s.un + R.VENTURE.un, 0, 100);
    });
    // Each colony's own scratch ladder, starting from the prices at the start of the orders phase and moved only by THIS colony's
    // buying. It re-prices the order exactly as validateOrders did ("what I would pay if I bought first"), so an order that was
    // accepted stays affordable; the real ladder (s.pr) may be higher because colonies earlier in market order bought first.
    // overrun[ci] = Coin this colony has already paid beyond its quotes (prices rose): that part is allowed debt, not a reason
    // to refuse its LATER orders, which were accepted against the quoted prices.
    var ownLadder = [], overrun = []; for (i = 0; i < N; i++) { ownLadder.push({ pr: s.pr.slice() }); overrun.push(0); }
    eachOrder("invest", function (ci, o) {
      c = s.c[ci]; k = SECTOR_IDX[o.sector];
      if (c.s[k] >= sectorMax(k) || noGround(ci, k)) return;
      if (unmetText(stepInfo(year, c.s, k, c.s[k], c.sa).needs)) { note(ev, ci, R.SECTORS[k].name + " could not grow: " + unmetText(stepInfo(year, c.s, k, c.s[k], c.sa).needs).toLowerCase() + "."); return; }
      var ic = investCost(s, c, k), quote = ic.coin, qg, lad = ownLadder[ci], saved = lad.pr.slice();
      for (qg = 0; qg < GN; qg++) if (ic.goods[qg] > c.g[qg]) quote += buyUnits(lad, qg, ic.goods[qg] - c.g[qg]);
      if (quote > c.coin + overrun[ci] + 1e-9) { lad.pr = saved; note(ev, ci, "Could not afford " + R.SECTORS[k].name + "."); return; }
      if (boycottBlocks(s, c, year) && ic.goods[IMP] > c.g[IMP]) { lad.pr = saved; note(ev, ci, "The boycott blocked the Imported Goods " + R.SECTORS[k].name + " needed."); return; }
      for (qg = 0; qg < GN; qg++) if (ic.goods[qg] - c.g[qg] > 1e-9 && boughtY[ci][qg] + ic.goods[qg] - c.g[qg] > cap[ci] + 1e-9) { lad.pr = saved; note(ev, ci, R.SECTORS[k].name + " could not grow: you could not buy enough " + R.GOOD_SHORT[qg] + " this year."); return; }
      var paid = ic.coin;
      for (g = 0; g < GN; g++) {
        var missing = ic.goods[g] - c.g[g];
        REP[ci].used[g] += Math.min(ic.goods[g], c.g[g]); REP[ci].ordered[g] += Math.min(ic.goods[g], c.g[g]); if (missing > 0) REP[ci].bought[g] += missing;
        if (missing > 0) { paid += buyUnits(s, g, missing); c.g[g] = 0; boughtY[ci][g] += missing; } else c.g[g] -= ic.goods[g];
      }
      REP[ci].orders += paid;
      c.coin -= paid; c.inv += Math.max(paid, ic.nominal); c.s[k]++;      // a rebuilding colony's cheaper price still builds the full level
      // If colonies ahead of us in market order bought the same goods first, the real price is above the quote we were accepted at.
      // The order still goes through; the extra is simply borrowed (negative Coin is allowed and pays interest later).
      if (paid > quote + 1e-9) overrun[ci] += paid - quote;
      if (paid > quote + 0.005 && c.coin < 0) note(ev, ci, "Prices rose before your order: you went " + r2(Math.min(paid - quote, -c.coin)) + " Coin into debt.");
      note(ev, ci, R.SECTORS[k].name + " grew to level " + c.s[k] + " (cost " + Math.round(paid) + " Coin).");
    });
    for (i = 0; i < N; i++) s.c[i].g[TIMB] += setT[i];      // the Timber set aside for acts comes back for them to burn
    eachOrder("recruit", function (ci, o) {
      c = s.c[ci]; var rcost = recruitCoin(c); if (c.ldr >= R.LEADER_MAX || c.coin < rcost || c.gw < R.RECRUIT_GOODWILL) return;
      payPick(ci, o);
      REP[ci].orders += rcost; c.coin -= rcost; c.gw -= R.RECRUIT_GOODWILL; c.ldr++; addInfluence(c, R.LEADER_INFLUENCE);
      var toast = takeRum(ci, "recruit");
      if (toast) addInfluence(c, R.RUM_USE.recruit.inf);
      note(ev, ci, "A new leader rises (now " + c.ldr + ")." + (toast ? " Toasts of Rum win them more friends." : ""));
    });
    function doMuster(ci, share, o) {
      c = s.c[ci]; var mcost = r2(orderCoin(c, R.MUSTER_COIN) * share); if (c.coin < mcost) return;
      payPick(ci, o);
      REP[ci].orders += mcost; c.coin -= mcost; c.def = Math.min(100, c.def + R.MUSTER_DEFENSE); c.sus += R.MUSTER_SUSPICION; c.fav = Math.max(0, c.fav - R.MUSTER_FAVOR); addService(c, R.MUSTER_SERVICE);
      var grog = takeRum(ci, "muster");
      if (grog) { c.def = Math.min(100, c.def + R.RUM_USE.muster.def); addService(c, R.RUM_USE.muster.svc); }
      note(ev, ci, "The militia musters and drills: Defense rises." + (grog ? " With Rum for the men, more turn out." : ""));
    }
    function doPetition(ci, extra, o) {
      payPick(ci, o); c = s.c[ci]; c.sus = Math.max(0, c.sus + R.PETITION_SUSPICION + extra); if (!westPushed(c)) c.fav += R.PETITION_FAVOR;      // no Favor while you settle past the King's Line
      T[ci].pet++;
      var G0 = R.PETITION_GIFT, gift = c.g[IMP] - (gifts[ci] || 0) >= G0.units - 1e-9;      // the envoys' gifts are spoken for first
      if (gift) { c.g[IMP] -= G0.units; REP[ci].used[IMP] += G0.units; REP[ci].ordered[IMP] += G0.units; if (!westPushed(c)) c.fav += G0.favor; addInfluence(c, G0.inf); }
      note(ev, ci, "A petition goes to the Crown: Suspicion falls." + (gift ? " A gift of Imported Goods goes with it, and it is better received." : ""));
    }
    eachOrder("muster", function (ci, o) { doMuster(ci, 1, o); });
    eachOrder("petition", function (ci, o) { doPetition(ci, 0, o); });
    eachOrder("mission", function (ci, o) {
      c = s.c[ci]; var scost = orderCoin(c, R.MISSION_COIN); if (c.coin < scost || c.ms >= R.MISSION_STEPS) return;
      payPick(ci, o);
      REP[ci].orders += scost; c.coin -= scost; c.ms++;
      note(ev, ci, "Mission step " + c.ms + " of " + R.MISSION_STEPS + ": " + R.COLONIES[ci].missions[c.mi].text + ".");
    });

    eachOrder("act", function (ci, o) { doAct(ci, o, 1, 1, o); });
    // susShare and patShare: a Council member's way of doing it (Mason draws less notice, Henry stirs more people).
    function doAct(ci, o, susShare, patShare, from) {
      c = s.c[ci]; var a = R.ACTS[ACT_IDX[o.act]], ai = ACT_IDX[o.act], cost = actCost(c, a), fx = a.now || {}, lab0 = labour(c);
      var skip = actWhy(s, c, a) || (c.coin < cost - 1e-9 ? "you could not afford it by then" : "");
      if (skip) { note(ev, ci, a.name + " did not go ahead: " + skip + "."); return; }
      var veto = crownWhy(s, c, a, susAtStart[ci]);
      if (veto) { c.gw = Math.max(0, c.gw - R.VETO_GOODWILL); note(ev, ci, a.name + ": the Crown strikes it down. " + veto.replace("The Crown will probably strike this down: ", "") + " It cost you a year and some Goodwill."); return; }
      payPick(ci, from);
      REP[ci].orders += cost; c.coin -= cost;
      if (a.id === "host") c.ht = (c.ht || 0) + 1;      // a key (R.UNLOCKS)
      if (a.timber) { var burnt = actTimber(c, a); c.g[TIMB] -= burnt; REP[ci].used[TIMB] += burnt; REP[ci].ordered[TIMB] += burnt; }
      var fade = 1;
      if (a.id === "resolves") { fade = Math.pow(R.RESOLVE_FADE, c.rv || 0); c.rv = (c.rv || 0) + 1; }      // resolves land softer each time they are passed
      if (a.gain) { var gn = payCoin(c, a.gain); c.coin += gn; REP[ci].acts += gn; }
      if (a.kind === "standing") c.sa[ai] = 1;
      if (fx.pat) c.pat = clamp(c.pat + fx.pat * fade * patShare, 0, 100);
      if (fx.con) c.con = clamp(c.con + fx.con, 0, 100);
      if (fx.sus) c.sus = clamp(c.sus + fx.sus * susShare, 0, 100);
      if (fx.fav) c.fav = clamp(c.fav + fx.fav, 0, 100);
      if (fx.gw) c.gw += fx.gw;
      if (fx.fp) c.fp = clamp(c.fp + fx.fp, 0, 100);
      if (fx.nt) c.nt = clamp(c.nt + fx.nt, 0, 100);
      if (fx.pl) c.pl += fx.pl;
      if (a.id === "envoys" && gifts[ci] && c.g[IMP] >= gifts[ci] - 1e-9) {      // gifts from the storehouse (chunk 5)
        c.g[IMP] -= gifts[ci]; REP[ci].used[IMP] += gifts[ci]; REP[ci].ordered[IMP] += gifts[ci];
        c.fp = clamp(c.fp + R.GIFTS.fp, 0, 100); c.nt = clamp(c.nt + R.GIFTS.nt, 0, 100); addInfluence(c, R.GIFTS.inf);
        note(ev, ci, "The envoys carried Imported Goods, and were better received.");
      }
      if (fx.un) s.un = clamp(s.un + fx.un * fade, 0, 100);
      if (fx.inf) addInfluence(c, fx.inf * fade);
      if (fx.food) { c.g[PROV] += fx.food * lab0; REP[ci].traded[PROV] += fx.food * lab0; }
      if (fx.popPct) c.pop = Math.max(c.p0 * R.POP_FLOOR, c.pop * (1 + fx.popPct / 100));
      if (fx.qt) c.qt = fx.qt;
      if (fx.rn) c.rn = 1;
      if (a.ev && c.ev[a.ev[0]] > 0) {
        c.ev[a.ev[0]] = Math.max(0, c.ev[a.ev[0]] - a.ev[1]); c.er[a.ev[0]] = 1;
        if (!c.ev[a.ev[0]]) { c.ea[a.ev[0]] = 0; c.ec[a.ev[0]] = R.EVENT_COOLDOWN + 1; }
        note(ev, ci, a.name + ": " + R.EVENTS[a.ev[0]].name + (c.ev[a.ev[0]] ? " eases to stage " + c.ev[a.ev[0]] + "." : " is over."));
      } else note(ev, ci, a.name + (a.kind === "standing" ? ": now in place." : ": done.") + (a.id === "resolves" && fade < 0.99 ? " (the crowds have heard it before: " + Math.round(fade * 100) + "% strength)" : ""));
    }
    eachOrder("job", function (ci, o) {
      var j = jobById(o.job); if (!j || j.colony !== R.COLONIES[ci].id) return;
      if (j.kind === "petition") return doPetition(ci, j.sus, o);
      if (j.kind === "muster") return doMuster(ci, j.coinShare, o);
      if (j.kind === "act") return doAct(ci, { act: j.act }, j.susShare === undefined ? 1 : j.susShare, j.patShare || 1, o);
      c = s.c[ci];
      if (j.kind === "aid") {
        if (c.coin < j.amount) return;
        payPick(ci, o);
        REP[ci].orders += j.amount; c.coin -= j.amount; c.au += j.amount; T[ci].aid += j.amount; addService(c, j.amount * R.AID_SERVICE * j.svcShare / labour(c)); addInfluence(c, j.amount * R.AID_INFLUENCE / labour(c)); c.gw += 0.5;
        note(ev, ci, "Sent " + j.amount + " Coin to the common cause.");
        return;
      }
      if (j.boycott && jobWhy(s, c, j)) return;
      var fx = j.fx, lab = labour(c);
      if (fx.gain) { var got = payCoin(c, fx.gain); c.coin += got; REP[ci].acts += got; }
      if (fx.food) { c.g[PROV] += fx.food * lab; REP[ci].traded[PROV] += fx.food * lab; }
      if (fx.pat) c.pat = clamp(c.pat + fx.pat, 0, 100);
      if (fx.con) c.con = clamp(c.con + fx.con, 0, 100);
      if (fx.sus) c.sus = clamp(c.sus + fx.sus, 0, 100);
      if (fx.fp) c.fp = clamp(c.fp + fx.fp, 0, 100);
      if (fx.gw) c.gw += fx.gw;
      if (fx.un) s.un = clamp(s.un + fx.un, 0, 100);
      if (fx.inf) addInfluence(c, fx.inf);
      if (fx.svc) addService(c, fx.svc);
      note(ev, ci, "A Council member's work is done.");
    });

    // Goods held for a pick that did not happen go back in the storehouse.
    for (i = 0; i < N; i++) for (g = 0; g < GN; g++) s.c[i].g[g] += hold[i][g];

    // d. the economy, colony by colony
    var stampOn = br.st === 1, hasWar = br.wa === 1;
    var mkU = [0, 0, 0, 0, 0, 0], mkN = [0, 0, 0, 0, 0, 0];     // this year's selling per good: units, and how many colonies sold (shown on the market strip next year)
    // Price Letters sells first: its holders go to market before the others (with none bought, the order is unchanged).
    order.filter(function (x) { return powerHas(s.c[x], "sellFirst"); }).concat(order.filter(function (x) { return !powerHas(s.c[x], "sellFirst"); })).forEach(function (ci) {
      c = s.c[ci]; var d = R.COLONIES[ci], t = T[ci], lab = labour(c), L = Math.sqrt(c.pop), rp = REP[ci], burnFromProd = [0, 0, 0, 0, 0, 0];
      rp.coinStart = c.coin;
      var coinBefore = c.coin, conF = 0.6 + 0.4 * c.con / 100, prod = [0, 0, 0, 0, 0, 0], coinIn = 0, tradeCoin = 0, joined = called && c.pol[P_BOYCOTT] === 1;
      t.joined = joined ? 1 : 0;
      for (g = 0; g < GN; g++) prod[g] = d.land[g] * L * R.LAND_YIELD * conF;
      prod[FURS] += fursTrade(c, ci); rp.fursTrade = fursTrade(c, ci);
      if (westPays(c, ci)) { prod[PROV] *= R.WEST_PAYS.food; prod[CASH] *= R.WEST_PAYS.cash; prod[FURS] += R.WEST_PAYS.furs * R.FRONTIER_EXPOSURE[d.id] * lab; rp.westPays = 1; }
      prod[FURS] += powerSum(c, "furs") * (R.FRONTIER_EXPOSURE[d.id] || 0) * lab;
      var upkeep = 0, evs = c.ev, fxE = R.EVENT_FX, inocF = c.sa[ACT_IDX.inoculate] ? fxE.smallpox.inoc : 1, granF = c.sa[ACT_IDX.granary] ? fxE.harvest.granary : 1;
      for (k = 0; k < SN; k++) {
        var lvl = c.s[k]; if (!lvl) continue;
        var sec = R.SECTORS[k], cur = CURVE[lvl], ratio = 1;
        upkeep += sec.upkeep * lvl;
        // sectors that burn goods (shipyards burn Timber) work only as far as they have the goods
        for (g = 0; g < GN; g++) if (sec.needs[g] > 0) {
          var need = sec.needs[g] * cur; var have = c.g[g] + prod[g];
          ratio = Math.min(ratio, need > 0 ? Math.min(1, have / need) : 1);
          var use = need * ratio; var fromStock = Math.min(c.g[g], use); c.g[g] -= fromStock; prod[g] -= (use - fromStock);
          rp.used[g] += use; burnFromProd[g] += use - fromStock;
        }
        var bs = rp.sec[k]; bs.level = lvl;      // report only: what this kind of building made this year (the Treasury's "What your buildings earn")
        var more = sec.id === "farms" ? 1 + powerSum(c, "farms") : 1;
        for (g = 0; g < GN; g++) { if (sec.out[g] > 0) { var made = sec.out[g] * cur * lab * conF * ratio * more; prod[g] += made; bs.made[g] = made; } if (sec.needs[g] > 0) bs.used[g] = sec.needs[g] * cur * ratio; }
        var sc = sec.coin * cur * lab * conF * ratio;
        bs.coin = sc;
        rp.buildings += sc;
        if (k === F_TRADE) tradeCoin += sc; else coinIn += sc;
      }
      if (joined) { rp.buildings -= tradeCoin * R.BOYCOTT_TRADE_LOSS; tradeCoin *= 1 - R.BOYCOTT_TRADE_LOSS; }
      // trouble (events): smallpox slows trade (and a quarantine slows it more this year); a poor harvest shrinks the Food grown; raids cost Coin
      var tradeCut = fxE.smallpox.trade * evs[0] * inocF + c.qt;
      if (tradeCut > 0) { rp.buildings -= tradeCoin * Math.min(1, tradeCut); tradeCoin *= 1 - Math.min(1, tradeCut); }
      if (evs[1]) { prod[PROV] *= 1 - fxE.harvest.food * evs[1] * granF; }
      if (evs[0]) c.pop = Math.max(c.p0 * R.POP_FLOOR, c.pop * (1 - fxE.smallpox.pop * evs[0] * inocF / 100));
      if (evs[2]) { c.pop = Math.max(c.p0 * R.POP_FLOOR, c.pop * (1 - fxE.raids.pop * evs[2] / 100)); var rl = fxE.raids.coin * evs[2] * lab; coinIn -= rl; rp.acts -= rl; }
      if (evs[0] || evs[1] || evs[2]) c.con = clamp(c.con - fxE.smallpox.con * evs[0] * inocF - fxE.harvest.con * evs[1] * granF - fxE.raids.con * evs[2], 0, 100);
      rp.sec[F_TRADE].coin = tradeCoin;      // report only: the trading houses' Coin after a boycott or smallpox cut it
      coinIn += tradeCoin;
      // news card
      if (card.region === "all" || (ci >= R.NEWS_REGIONS[card.region][0] && ci < R.NEWS_REGIONS[card.region][1])) {
        if (card.goodMult) prod[GOOD_IDX[card.goodMult[0]]] *= card.goodMult[1];
        if (card.coin) { coinIn += card.coin; rp.news += card.coin; }
        if (card.con) c.con = clamp(c.con + card.con, 0, 100);
        if (card.popPct) c.pop = Math.max(c.p0 * R.POP_FLOOR, c.pop * (1 + card.popPct / 100));
        if (card.pat) c.pat = clamp(c.pat + card.pat, 0, 100);
      }
      // taxes and land sales
      for (g = 0; g < GN; g++) rp.made[g] = prod[g] + burnFromProd[g];     // made this year, before the news card's change is counted twice
      // the Crown's bounty (chunk J): a colony in good standing is paid Coin for the Timber it cuts (and the cash crop where that was paid)
      var bounty = 0;
      if (c.fav >= R.CROWN.bountyAt) bounty += R.CROWN.bountyTimber * rp.made[TIMB];
      if (c.fav >= R.CROWN.cashAt && R.CROWN.cashColonies.indexOf(d.id) >= 0) bounty += R.CROWN.bountyCash * rp.made[CASH];
      coinIn += bounty; rp.bounty = bounty;
      rp.taxes = L * R.TAX_RATE[c.pol[P_TAX]]; rp.land = L * R.LAND_INCOME[c.pol[P_LAND]]; rp.frontier = c.pol[P_WEST] ? L * westCoin(c) : 0;
      coinIn += L * (R.TAX_RATE[c.pol[P_TAX]] + R.LAND_INCOME[c.pol[P_LAND]] + (c.pol[P_WEST] ? westCoin(c) : 0));
      // the Crown's burdens
      var burden = 0;
      if (stampOn) { burden += L * R.STAMP_RATE * m; rp.stamp = L * R.STAMP_RATE * m; }
      if (br.te && c.pol[P_STANCE] === 0) { coinIn += L * R.TEA_COMPLY_COIN; rp.tea = L * R.TEA_COMPLY_COIN; }
      // Navigation Acts: the Crown's cut of enumerated goods (and rum under the Sugar Act) unless smuggled
      var enumUnits = prod[CASH] + prod[TIMB] + prod[FURS] + (br.su ? prod[RUM] : 0);
      var wantSmug = R.SMUGGLE_FRACTION[c.pol[P_TRADE]] * enumUnits;
      var stopped = wantSmug * Math.min(1, br.cs[ci] * R.SMUGGLE_SEIZE_ODDS), passed = wantSmug - stopped;    // customs catch a share of what you try to slip through, more when they watch you closely
      var rate = duty * (ci === richest ? R.DUTY_RICHEST : 1) * (1 - dutyCutOf(c));
      var legalShare = enumUnits > 0 ? (enumUnits - wantSmug) / enumUnits : 0;
      var dutyUnits = enumUnits * legalShare * rate;
      // take proportional shares out of each enumerated good
      var enumGoods = [CASH, TIMB, FURS].concat(br.su ? [RUM] : []);
      var passedValue = 0;
      if (enumUnits > 0) {
        enumGoods.forEach(function (gg) {
          var share = prod[gg] / enumUnits;
          prod[gg] -= share * (stopped + passed + dutyUnits);
          passedValue += share * passed * R.GOODS[gg].basePrice;
          rp.dutyGoods += share * dutyUnits * R.GOODS[gg].basePrice;      // the value of the goods Britain takes (they never reach the market)
          rp.dutyUnits[gg] += share * (stopped + passed + dutyUnits);
        });
      }
      coinIn += passedValue * R.SMUGGLE_PRICE; rp.smuggled = passedValue * R.SMUGGLE_PRICE;
      t.seized = stopped; t.passed = passed; t.paid = dutyUnits; c.sm = r2(wantSmug);
      // goods promised in a trade deal that were not in the storehouse come out of this year's harvest now (what cannot be found is forgiven)
      for (g = 0; g < GN; g++) if (owe[ci][g] > 0) {
        var pay = Math.min(Math.max(0, prod[g]), owe[ci][g]);
        prod[g] -= pay; if (owe[ci][g] - pay > 1e-9) rp.traded[g] += owe[ci][g] - pay;
      }
      if (wantSmug > 0) note(ev, ci, "Smuggling: " + r2(passed) + " units got through, " + r2(stopped) + " units were seized by customs.");
      if (burden > 0) note(ev, ci, "The Stamp Act cost " + r2(burden) + " Coin.");
      // suspended colonies pay Britain extra
      if (c.st) { var extra = Math.max(0, coinIn) * R.SUSPENDED_TAX; burden += extra; rp.suspended = extra; note(ev, ci, "Charter Suspended: Britain takes " + r2(extra) + " extra Coin."); }
      coinIn -= burden;
      upkeep *= c.pl / R.PRICE_LEVEL_REST;
      for (k = 0; k < SN; k++) rp.sec[k].upkeep = R.SECTORS[k].upkeep * c.s[k] * c.pl / R.PRICE_LEVEL_REST;
      coinIn -= upkeep; rp.upkeep = upkeep;
      // eat
      var foodNeed = c.pop * R.FOOD_NEED * (c.rn ? 0.9 : 1); c.fr = foodNeed > 1e-9 ? clamp(prod[PROV] / foodNeed, 0, 3) : 1;
      var eat = Math.min(foodNeed, c.g[PROV] + prod[PROV]);
      var fromS = Math.min(c.g[PROV], eat); c.g[PROV] -= fromS; prod[PROV] -= (eat - fromS);
      rp.used[PROV] += eat;
      var foodShort = foodNeed - eat;
      for (g = 0; g < GN; g++) c.g[g] += Math.max(0, prod[g]);
      // market days take their Rum before anything is sold (chunk 4)
      if (c.sa[ACT_IDX.market] && c.g[RUM] >= rumUnits(c, "market") - 1e-9) { var mr = rumUnits(c, "market"); c.g[RUM] -= mr; rp.used[RUM] += mr; t.fair = 1; }
      c.fs = 0;
      if (rebuilding(c)) { rp.relief += payCoin(c, R.RELIEF_GRANT); coinIn += payCoin(c, R.RELIEF_GRANT); note(ev, ci, "Rebuilding: a relief grant of " + payCoin(c, R.RELIEF_GRANT) + " Coin arrives and investments cost less."); }
      c.coin += coinIn; t.income = coinIn;
      // the market, in market order
      if (foodShort > 1e-9) { rp.bought[PROV] += foodShort; var bc = buyUnits(s, PROV, foodShort); rp.foodBought = bc; c.coin -= bc; foodShort = 0; }
      var impNeed = c.pop * R.IMPORT_NEED, impShort = 0;
      rp.used[IMP] += Math.min(c.g[IMP], impNeed);
      if (joined) { var useI = Math.min(c.g[IMP], impNeed); c.g[IMP] -= useI; impShort = (impNeed - useI) / Math.max(impNeed, 1e-9); }
      else { var haveI = Math.min(c.g[IMP], impNeed); c.g[IMP] -= haveI; var needBuy = impNeed - haveI; if (needBuy > 0) { var cost = buyUnits(s, IMP, needBuy); c.coin -= cost * (br.tw === 1 ? 1.25 : 1) * c.pl / R.PRICE_LEVEL_REST; rp.importsBought = cost * (br.tw === 1 ? 1.25 : 1) * c.pl / R.PRICE_LEVEL_REST; rp.bought[IMP] += needBuy; } }
      t.short = impShort; t.met = impNeed > 0 ? 1 - impShort : 1;
      for (g = 0; g < GN; g++) {
        var mode = holdMode(c, g), usual = g === PROV ? foodNeed * 0.7 : R.GOODS[g].keep;
        var cap = storageCap(c, g);
        var keep = keepAmount(s, c, g);      // crates that stay in the store; the rest goes on the ship
        var sell = c.g[g] - keep;
        // a route (R.ROADS): one shipload of the named good sells at double or triple the price it opened at
        var rk = c.rt.indexOf(g), mult = rk >= 0 ? routeMults(c)[rk] || 1 : 1;
        if (mult > 1 && sell > 1e-9) {
          var shut = routeClosed(s, c, g);
          if (shut) note(ev, ci, "Your " + R.GOODS[g].name + " route is shut: " + shut + ".");
          else {
            var extra2 = Math.min(sell, shipload(c)) * priceNow(s, g) * (mult - 1); c.coin += extra2; rp.sold += extra2; rp.soldCoin[g] += extra2;
            if (rk === 0 && sell >= 1) c.ru++;
            note(ev, ci, "Your " + R.GOODS[g].name + " route to " + R.ROUTES[R.GOODS[g].id].to + " earned " + r2(extra2) + " extra Coin.");
          }
        }
        if (g === FURS && sell > 0) t.furs = sell;      // what reached London honestly (smuggled Furs left before the market)
        if (sell > 0) { var rev = sellUnits(s, g, sell) * (1 + Math.min(R.TRADE_MARGIN_MAX, R.TRADE_MARGIN * CURVE[c.s[F_TRADE]])) * (1 + (focusFx(c).sales || 0)); c.coin += rev; c.g[g] -= sell; rp.sold += rev; rp.soldCoin[g] += rev; rp.soldUnits[g] += sell; mkU[g] += sell; if (sell >= 1) mkN[g]++; }
        if (c.g[g] > cap) { rp.lost[g] += c.g[g] - cap; c.g[g] = cap; }   // report only: what the storehouse could not hold
        if (g === PROV && foodNeed > 0 && c.g[g] >= foodNeed - 0.005) { c.fs = 1; note(ev, ci, "Full storehouse: a year of Food is put by, and families grow."); }
        // the price of holding: held Food rots, and any held goods are a target when the frontier is unquiet
        var held = heldGood(c, g) ? Math.max(0, c.g[g] - usual) : 0;
        if (held > 0) {
          var rot = g === PROV && !powerHas(c, "noRot") ? held * R.SPOIL_FOOD : 0, raid = c.fp < R.FRONTIER.raidsBelow ? (held - rot) * R.RAID_LOSS : 0;
          if (rot + raid > 0.05) {
            c.g[g] -= rot + raid; rp.lost[g] += rot + raid;
            note(ev, ci, (rot > 0.05 ? r2(rot) + " " + R.GOODS[g].name + " spoiled in the storehouse. " : "") + (raid > 0.05 ? "Raiders carried off " + r2(raid) + " " + R.GOODS[g].name + " from the storehouse (Frontier Peace is low)." : ""));
          }
        }
      }
      // (what this autumn brought in is noted after the boycott has taken its share)
      // the boycott hurts: a joiner keeps less of what it earned this year (stopping British imports hurts all trade a little)
      if (joined && c.coin > coinBefore) { var lossShare = R.BOYCOTT_INCOME_LOSS * (1 - R.BOYCOTT_STORED_CUT * t.met) * (c.pat >= R.PATRIOT_ENDS.high ? 1 - R.PATRIOT_ENDS.boycottCut : 1); rp.boycottLoss = (c.coin - coinBefore) * lossShare; c.coin -= rp.boycottLoss; }
      c.iy = r2(Math.max(0, c.coin - coinBefore));
    });

    // Debt grows with interest but has a floor, so a broke colony always keeps playing. A colony deep in debt
    // cannot feed everyone well: that is hunger (0 to 1), which hurts Contentment and growth.
    for (i = 0; i < N; i++) {
      c = s.c[i];
      if (c.coin < 0) { REP[i].interest = c.coin * R.DEBT_INTEREST; c.coin *= 1 + R.DEBT_INTEREST; }
      if (c.coin < R.DEBT_FLOOR) REP[i].relief += R.DEBT_FLOOR - c.coin;
      c.coin = Math.max(R.DEBT_FLOOR, c.coin);
      c.hg = c.coin < R.HUNGER_DEBT_START ? clamp((R.HUNGER_DEBT_START - c.coin) / R.HUNGER_DEBT_SPAN, 0, 1) : 0;
    }

    // e. appeal, migration and growth
    var totPop = 0, meanA = 0, sumImm = 0, imm = [], newPop = [];
    for (i = 0; i < N; i++) {
      c = s.c[i];
      var A = R.APPEAL_BASE + R.TAX_APPEAL[c.pol[P_TAX]] + R.LAND_APPEAL[c.pol[P_LAND]] + R.TOL_APPEAL[c.pol[P_TOL]] + (westNewcomers(c) ? R.WEST_APPEAL : 0) +
        0.1 * (c.def - 30) + 0.15 * (c.con - 50) - 20 * c.hg - (c.st ? 6 : 0);
      c.ap = A; totPop += c.pop; meanA += A * c.pop;
    }
    meanA /= totPop;
    var flows = [], flowSum = 0;
    for (i = 0; i < N; i++) { c = s.c[i]; var fl = c.pop * R.MIGRATION_RATE * (c.ap - meanA) / 10; flows.push(fl); flowSum += fl; }
    for (i = 0; i < N; i++) { var w = s.c[i].pop * (rebuilding(s.c[i]) ? R.RELIEF_IMMIGRANTS : 1) * Math.pow(Math.max(1, s.c[i].ap - 25), R.IMMIGRANT_POWER); imm.push(w); sumImm += w; }   // newcomers go where Appeal is high, in proportion to room
    for (i = 0; i < N; i++) {
      c = s.c[i];
      var growth = growthParts(c).direct;
      var np = c.pop * (1 + growth) + (flows[i] - flowSum * c.pop / totPop) + R.IMMIGRANTS * imm[i] / sumImm;
      if (hasWar && c.def < R.WAR_DEFENSE_LINE) np *= 1 - R.WAR_POP_LOSS;
      newPop.push(Math.max(c.p0 * R.POP_FLOOR, np));
    }
    for (i = 0; i < N; i++) {
      var dp = newPop[i] - s.c[i].pop; s.c[i].pop = newPop[i];
      note(ev, i, "People: " + r2(start[i].pop) + "k to " + r2(newPop[i]) + "k (" + (dp >= 0 ? "+" : "") + r2(dp) + "k).");
    }

    // f. meters: Patriot sentiment, Contentment, Crown Suspicion, Crown Favor, Defense
    var avgPat = avg(s, "pat"), joinCount = 0, extraVotes = 0, congressCount = 0, aidTotal = 0, petTotal = 0, dealTotal = 0;
    for (i = 0; i < N; i++) { joinCount += T[i].joined; if (T[i].joined && powerHas(s.c[i], "twoVotes")) extraVotes++; aidTotal += T[i].aid; petTotal += T[i].pet; dealTotal += T[i].deals; }
    var bw = called && joinCount + extraVotes >= R.BOYCOTT_NEEDED;
    var actPat = 0, actCon = 0;
    if (br.su) { actPat += R.ACT_PATRIOT.sugar; actCon += R.ACT_CONTENT.sugar; }
    if (stampOn) { actPat += R.ACT_PATRIOT.stamp; actCon += R.ACT_CONTENT.stamp; }
    if (br.tw === 1) { actPat += R.ACT_PATRIOT.townshend; actCon += R.ACT_CONTENT.townshend; }
    else if (br.tw === 2) { actPat += R.ACT_PATRIOT.townshend * 0.3; }
    if (br.te) { actPat += R.ACT_PATRIOT.tea; actCon += R.ACT_CONTENT.tea; }
    if (hasWar) actPat += R.ACT_PATRIOT.war;
    var attends = [];
    for (i = 0; i < N; i++) {
      c = s.c[i]; var t2 = T[i], stance = c.pol[P_STANCE];
      var congress = R.CONGRESS_YEARS.indexOf(year) >= 0 && (stance !== 0 || (c.st && c.path === 1)) && c.path !== 2;
      attends.push(congress); if (congress) congressCount++;
      // Patriot sentiment
      var dpat = actPat * m + R.STANCE_PATRIOT[stance] + (t2.joined ? R.PATRIOT_BOYCOTT : 0) + c.ldr * R.LEADER_PATRIOT * 0.25 + CURVE[c.s[F_SCHOOL]] * R.SCHOOL_PATRIOT +
        (focusFx(c).pat || 0) + R.PATRIOT_DRIFT * (avgPat - c.pat) - R.PATRIOT_DECAY * (c.pat - R.PATRIOT_REST) - R.PATRIOT_FAVOR * c.fav + (c.st && c.path === 1 ? R.SHADOW_PATRIOT : 0) + (c.st && c.path === 2 ? R.LOYALIST_PATRIOT : 0);
      if (year === 1774) dpat += R.COERCIVE_BACKLASH * m;
      if (br.te && stance === 2 && year === 1773) dpat += R.TEA_DEFY_PATRIOT;
      var troopsHere = c.sus > R.TROOPS_LINE && !powerHas(c, "noTroops") ? 1 : 0;
      // what the powers give every year (chunks 12 to 14)
      c.coin += powerSum(c, "coin") * labour(c); c.def = Math.min(100, c.def + powerSum(c, "def")); c.gw += powerSum(c, "gw"); REP[i].acts += powerSum(c, "coin") * labour(c);
      addInfluence(c, powerSum(c, "inf")); addService(c, powerSum(c, "svc"));
      dpat += troopsHere * 0.8 + (c.fav >= R.CROWN.troopsAt ? R.CROWN.troopsPat : 0);
      c.pat = clamp(c.pat + dpat, 0, 100);
      // Crown Suspicion and Crown Favor
      var calm = westPushed(c) ? Math.max(0, R.STANCE_SUSPICION[stance]) : R.STANCE_SUSPICION[stance];      // obeying calms nobody while you settle past the Line
      if (stance === 2 && powerHas(c, "defyHalf")) calm *= 0.5;
      var dsus = (focusFx(c).sus || 0) + calm + (t2.joined ? R.SUSPICION_BOYCOTT : 0) + (t2.seized * R.SUSPICION_SMUGGLE_SEIZED + t2.passed * R.SUSPICION_SMUGGLE_PASSED) / labour(c) + R.COLONIES[i].crownWatch + (c.pol[P_WEST] ? R.WEST_SUSPICION : 0) +
        (br.te && year === 1773 && stance === 2 ? R.TEA_DEFY_SUSPICION : 0) + (c.st && c.path === 2 ? R.LOYALIST_SUSPICION : 0);
      c.sus = clamp(c.sus * R.SUSPICION_KEEP + dsus - powerSum(c, "calm"), 0, 100);
      var dfav = R.STANCE_FAVOR[stance] + (t2.paid > 0 ? 0.5 : 0) + (called && !t2.joined ? 1 : 0) + (br.te && year === 1773 && stance === 0 ? R.TEA_COMPLY_FAVOR : 0) + (c.st && c.path === 2 ? R.LOYALIST_FAVOR : 0) + (focusFx(c).fav || 0);
      var furFav = westPushed(c) ? 0 : Math.min(R.FURS_FAVOR.cap, (t2.furs || 0) * R.FURS_FAVOR.perUnit / labour(c));
      c.ff = r2(furFav); dfav += furFav;
      if (furFav >= 0.05) note(ev, i, "Furs sold honestly: Crown Favor +" + r2(furFav) + ".");
      if (westPushed(c)) dfav = Math.min(0, dfav);      // pushing west: Favor can only fade
      c.fav = clamp(c.fav * R.FAVOR_KEEP + dfav, 0, 100);
      // Contentment
      var match = stance === 2 ? (c.pat >= 55 ? 1 : c.pat < 30 ? -1 : 0) : stance === 0 ? (c.pat < 30 ? 1 : c.pat >= 55 ? -1 : 0) : 0;
      var target = R.CONTENT_TARGET + R.TAX_CONTENT[c.pol[P_TAX]] + match * R.STANCE_CONTENT_MATCH - R.CONTENT_HUNGER * c.hg - R.CONTENT_IMPORT_SHORT * t2.short -
        actCon * m - R.CONTENT_FAVOR * c.fav - troopsHere * R.CONTENT_TROOPS - (c.pol[P_TOL] === 0 ? R.TOL_FRICTION * R.COLONIES[i].faithTight : 0) - (c.st ? 4 : 0) +
        (c.pol[P_LAND] === 0 ? 2 : 0) + (focusFx(c).conTarget || 0);
      if (stance === 0 && c.pat < R.PATRIOT_ENDS.low) target += R.PATRIOT_ENDS.lowContent;
      if (hasWar && c.def < R.WAR_DEFENSE_LINE) target -= R.WAR_CONTENT_LOSS;
      c.con = clamp(c.con + (target - c.con) * R.CONTENT_SPEED, 0, 100);
      // Defense
      c.def = clamp(c.def * R.DEFENSE_KEEP + R.MILITIA_DEFENSE * CURVE[c.s[F_MIL]] + (c.fav >= R.CROWN.troopsAt ? R.CROWN.troopsDef : 0) - (c.pol[P_WEST] ? R.WEST_DEFENSE * (c.sa[ACT_IDX.fort] ? R.FORT.westDefenseKept : 1) : 0) - R.EVENT_FX.raids.def * c.ev[2] + (focusFx(c).def || 0), 0, 100);
      // Legacy from boycott and congress
      if (t2.joined) { addService(c, R.BOYCOTT_SERVICE * (c.pat >= R.PATRIOT_ENDS.high ? R.PATRIOT_ENDS.service : 1)); c.gw += R.BOYCOTT_GOODWILL; c.ys++; note(ev, i, "You joined the boycott (" + joinCount + " of " + N + " joined" + (extraVotes ? ", counting as " + (joinCount + extraVotes) : "") + ")."); }
      if (congress) { addService(c, R.CONGRESS_SERVICE); addInfluence(c, R.CONGRESS_INFLUENCE); c.cn++; }
    }
    // h. standing acts pay or cost every year; Frontier Peace and the price level move; troubles grow, fade, start (chunk C and D)
    var ports = [];
    for (i = 0; i < N; i++) if (s.c[i].s[F_TRADE] >= 1) ports.push(i);
    ports.sort(function (a, b) { return (s.c[b].s[F_TRADE] * s.c[b].pop - s.c[a].s[F_TRADE] * s.c[a].pop) || (a - b); });
    var cardRegion = function (ci) { return card.region === "all" || (card.region && ci >= R.NEWS_REGIONS[card.region][0] && ci < R.NEWS_REGIONS[card.region][1]); };
    var startNow = [[], [], []], ccount = committeeCount(s), ventSides = 0;
    for (i = 0; i < N; i++) {
      c = s.c[i]; var labY = labour(c);
      if (c.s[F_TRADE] > 0) addInfluence(c, R.TRADE_INFLUENCE * CURVE[c.s[F_TRADE]]);      // the great ports speak loudest (chunk J)
      c.jv.forEach(function () { var yv = R.VENTURE.yearlyCoin * labY; c.coin += yv; REP[i].acts += yv; addInfluence(c, R.VENTURE.yearlyInf); ventSides++; });
      R.ACTS.forEach(function (a, ai) {
        if (!c.sa[ai] || !a.yearly) return;
        if (a.net && ccount > 1) addInfluence(c, a.net.inf * (ccount - 1));      // each other Committee makes yours worth more
        var y = a.yearly, mult = 1;
        if (a.id === "loan" && (c.ev[1] > 0 || c.hg > 0.2)) { mult = 0; note(ev, i, "The loan office collects nothing this year: a hard year, and the loans go unpaid."); }
        if (y.coin) { var yc = y.coin * labY * mult; c.coin += yc; REP[i].acts += yc; }
        if (y.food && mult) { c.g[PROV] += y.food * labY; REP[i].traded[PROV] += y.food * labY; }
        if (y.con) c.con = clamp(c.con + y.con, 0, 100);
        if (y.pat) c.pat = clamp(c.pat + y.pat, 0, 100);
        if (y.def) c.def = clamp(c.def + y.def, 0, 100);
        if (y.inf) addInfluence(c, y.inf);
        if (y.popPct) c.pop = Math.max(c.p0 * R.POP_FLOOR, c.pop * (1 + y.popPct / 100));
        if (a.id === "market" && T[i].fair) { c.con = clamp(c.con + R.RUM_USE.market.con, 0, 100); addInfluence(c, R.RUM_USE.market.inf); note(ev, i, "Rum at the fair: market days lift spirits and bring friends."); }
      });
      // the focus a player chose (R.FOCUS): the small yearly gains and costs not handled elsewhere
      var ff = focusFx(c);
      if (ff.svc) addService(c, ff.svc);
      if (ff.inf) addInfluence(c, ff.inf);
      if (ff.coin) { var fc = ff.coin * labY; c.coin = Math.max(R.DEBT_FLOOR, c.coin + fc); REP[i].acts += fc; }
      if (ff.nt) c.nt = clamp(c.nt + ff.nt, 0, 100);
      // Native trust: it wears down on its own, a treaty tends it, and settling west erodes it
      c.nt = clamp(c.nt * R.NATIVE.keep + (c.sa[ACT_IDX.treaty] ? R.NATIVE.treaty : 0) - (c.pol[P_WEST] ? R.NATIVE.push : 0), 0, 100);
      // Frontier Peace and prices
      c.fp = clamp(c.fp + (frontierTarget(c, i) - c.fp) * R.FRONTIER.speed, 0, 100);
      if (c.pl > R.PRICE_LEVEL_REST) c.pl = Math.max(R.PRICE_LEVEL_REST, c.pl - R.PRICE_LEVEL_DRIFT);
      // events: a trouble that was answered stays at its new stage (or ends); an ignored one grows; each ends by age
      for (k = 0; k < EVN; k++) {
        if (c.ev[k] > 0) {
          c.ea[k]++;
          if (!c.er[k]) c.ev[k] = Math.min(3, c.ev[k] + 1);
          if (c.ea[k] >= R.EVENT_AGE_MAX) { note(ev, i, R.EVENTS[k].name + " burns itself out."); c.ev[k] = 0; c.ea[k] = 0; c.ec[k] = R.EVENT_COOLDOWN; }
          else if (!c.er[k]) note(ev, i, R.EVENTS[k].name + " is getting worse: stage " + c.ev[k] + ". Answer it on " + ({ people: "The People", trade: "Trade and Works", frontier: "The Frontier" }[R.EVENTS[k].where] || "its") + " board.");
          if (k === 0 && c.ev[0] >= R.SMALLPOX_SPREAD_AT && !c.er[0]) [i - 1, i + 1].forEach(function (nb) { if (nb >= 0 && nb < N && s.c[nb].s[F_TRADE] >= 1) startNow[0].push(nb); });
        } else if (c.ec[k] > 0) c.ec[k]--;
        else {
          if (k === 0 && ((card.id === "smallpox" && cardRegion(i) && ports.slice(0, R.SMALLPOX_PORTS).indexOf(i) >= 0) ||
              (c.s[F_TRADE] >= R.SMALLPOX_BUSY_TRADE && c.pop >= c.p0 * R.SMALLPOX_BUSY_GROWTH))) startNow[0].push(i);
          if (k === 1 && ((cardRegion(i) && (card.id === "hardwinter" || card.id === "blight")) || c.hg > 0.3)) startNow[1].push(i);
          if (k === 2 && c.fp < R.FRONTIER.raidsBelow) startNow[2].push(i);
        }
        c.er[k] = 0;
      }
      c.qt = 0; c.rn = 0;
    }
    for (k = 0; k < EVN; k++) startNow[k].forEach(function (ci) {
      var cc = s.c[ci]; if (cc.ev[k] > 0 || cc.ec[k] > 0) return;
      cc.ev[k] = 1; cc.ea[k] = 0;
      note(ev, ci, "NEWS: " + R.EVENTS[k].name + " begins (stage 1). " + R.EVENTS[k].why[0] + " Answer it before it grows.");
    });
    if (called) {
      br.bj = []; for (i = 0; i < N; i++) br.bj.push(T[i].joined);
      br.jl = joinCount;
      if (bw) br.bw.push(year);
      else pwChange += R.RESOLVE_FAILED_BOYCOTT;
      if (bw) for (i = 0; i < N; i++) for (var q2 = i + 1; q2 < N; q2++) if (T[i].joined || T[q2].joined) addStanding(s, i, q2, T[i].joined && T[q2].joined ? R.REL.together : R.REL.freeRide / 3);
      if (bw) for (i = 0; i < N; i++) if (!T[i].joined) { s.c[i].gw = Math.max(0, s.c[i].gw + R.FREE_RIDER_GOODWILL); note(ev, i, "Free-rider: the boycott worked without you. Goodwill falls."); }
    }
    // old friendships and quarrels fade
    for (i = 0; i < N; i++) for (var q3 = i + 1; q3 < N; q3++) { var sv = standing(s, i, q3); if (sv && !(sv > 0 && (powerHas(s.c[i], "loyal") || powerHas(s.c[q3], "loyal")))) addStanding(s, i, q3, sv > 0 ? -Math.min(sv, R.REL.fade) : Math.min(-sv, R.REL.fade)); }
    br.np = petTotal;
    if (R.CONGRESS_YEARS.indexOf(year) >= 0) {
      var host = -1, hv = -1e9;
      // the host is the attendee with the most Influence among those who have hosted the fewest times (so hosting rotates)
      for (i = 0; i < N; i++) if (attends[i]) {
        if (host < 0 || s.c[i].hs < s.c[host].hs || (s.c[i].hs === s.c[host].hs && s.c[i].inf > hv)) { hv = s.c[i].inf; host = i; }
      }
      if (host >= 0) {
        var hc = s.c[host], hr = rumUnits(hc, "host"), poured = hc.g[RUM] >= hr - 1e-9;
        if (poured) { hc.g[RUM] -= hr; REP[host].used[RUM] += hr; addInfluence(hc, R.RUM_USE.host.inf); }
        hc.hs++; addInfluence(hc, R.CONGRESS_HOST_INFLUENCE); note(ev, host, "You hosted the Congress." + (poured ? " Your Rum made the delegates welcome: more Influence." : ""));
      }
    }

    // g. Unity, Britain, Charter Suspended, cleanup
    var un = s.un * R.UNITY_KEEP;
    if (called) un += R.UNITY_BOYCOTT * joinCount / N;
    if (R.CONGRESS_YEARS.indexOf(year) >= 0) un += R.CONGRESS_UNITY * congressCount / N;
    for (i = 0; i < N; i++) un += T[i].aid * R.AID_UNITY;
    un += R.COMMITTEE_UNITY * ccount + R.VENTURE.yearlyUn * ventSides / 2;
    un += petTotal * R.PETITION_UNITY + dealTotal * R.DEAL_UNITY * 0.5;
    un += R.UNITY_PEER * (avgPat - 30);
    if (year === 1774) un += R.UNITY_COERCIVE;
    if (called && bw) { var fr = N - joinCount; un -= fr * R.FREE_RIDER_UNITY * 0.3; }
    un += cardUnity;
    s.un = clamp(un, 0, 100);

    // Britain's troops go where the trouble is; its resolve moves with the year's events
    var troublemakers = 0; for (i = 0; i < N; i++) if (s.c[i].sus > R.TROOPS_LINE) troublemakers++;
    br.tp += R.TROOPS_PER_YEAR + troublemakers * R.TROOPS_STEP + (year === 1774 ? R.COERCIVE_TROOPS : 0);
    br.pw = clamp(br.pw + pwChange, 0, 100);
    // customs follow the money
    for (i = 0; i < N; i++) {
      var sm = s.c[i].sm;
      var share = R.CUSTOMS_BASE + R.CUSTOMS_SUSPICION * s.c[i].sus + (br.tw === 1 ? R.CUSTOMS_TOWNSHEND : br.tw === 2 ? R.CUSTOMS_TOWNSHEND * 0.4 : 0) + (sm > 0 ? R.CUSTOMS_SMUGGLED * Math.min(1, sm / Math.max(1, sm + 6)) : 0);
      br.cs[i] = clamp(share, 0, R.CUSTOMS_MAX);
    }
    // Coercive Acts 1774: the most suspected colony loses its charter (ties go north to south)
    if (year === 1774) {
      var tgt = -1, tv = -1;
      for (i = 0; i < N; i++) if (!s.c[i].st && s.c[i].sus > tv) { tv = s.c[i].sus; tgt = i; }
      if (tgt >= 0) { s.c[tgt].st = 1; note(ev, tgt, "CHARTER SUSPENDED. Britain takes over your government. Choose a comeback path: Shadow Assembly or Loyalist Turn."); for (i = 0; i < N; i++) if (i !== tgt) note(ev, i, R.COLONIES[tgt].name + "'s charter is suspended. Sympathy Aid can help."); }
    }
    for (i = 0; i < N; i++) if (s.c[i].st === 2) s.c[i].st = 1;
    s.mk = []; for (g = 0; g < GN; g++) s.mk.push([mkN[g], r2(mkU[g])]);
    // prices move to next year's usual rung; what was sold or bought this year still pushes them a little (it fades by PRICE_REFILL a year)
    var thisY = priceYear(s.seed, year), nextY = priceYear(s.seed, year + 1), up = [], down = [];
    for (g = 0; g < GN; g++) {
      var off = s.pr[g] - thisY.rung[g];
      off = Math.abs(off) <= R.PRICE_REFILL ? 0 : off - (off > 0 ? R.PRICE_REFILL : -R.PRICE_REFILL);
      s.pr[g] = clamp(nextY.rung[g] + off, 0, R.PRICE_STEPS.length - 1);
      if (nextY.rung[g] > thisY.rung[g]) up.push(R.GOODS[g].name); else if (nextY.rung[g] < thisY.rung[g]) down.push(R.GOODS[g].name);
    }
    if (year < R.YEAR_END) {
      var after = priceYear(s.seed, year + 2), lines = [];
      if (up.length || down.length) lines.push("Prices in " + (year + 1) + ":" + (up.length ? " " + up.join(", ") + " up" : "") + (up.length && down.length ? ";" : "") + (down.length ? " " + down.join(", ") + " down" : "") + ".");
      if (year + 1 < R.YEAR_END && after.big >= 0) lines.push("Word from the ships: " + R.GOODS[after.big].name + " should fetch " + (after.dir > 0 ? "much more" : "much less") + " in " + (year + 2) + ".");
      for (i = 0; i < N; i++) lines.forEach(function (t) { note(ev, i, t); });
    }
    // end-of-year report and rounding (keeps the state small and identical everywhere)
    for (i = 0; i < N; i++) {
      c = s.c[i];
      note(ev, i, "Coin: " + r2(start[i].coin) + " to " + r2(c.coin) + " (" + (c.coin - start[i].coin >= 0 ? "+" : "") + r2(c.coin - start[i].coin) + ").");
      var shift = [];
      if (Math.abs(c.pat - start[i].pat) >= 3) shift.push("Patriot feeling " + (c.pat > start[i].pat ? "rose" : "fell"));
      if (Math.abs(c.sus - start[i].sus) >= 5) shift.push("Crown Suspicion " + (c.sus > start[i].sus ? "rose" : "fell"));
      if (Math.abs(c.con - start[i].con) >= 4) shift.push("Contentment " + (c.con > start[i].con ? "rose" : "fell"));
      if (shift.length) note(ev, i, shift.join("; ") + ".");
      ["pop", "coin", "gw", "pat", "con", "def", "sus", "fav", "svc", "inf", "inv", "ap", "hg", "sm", "fp", "pl"].forEach(function (key) { c[key] = r2(c[key]); });
      for (g = 0; g < GN; g++) c.g[g] = r2(c.g[g]);
    }
    s.un = r2(s.un); br.tp = r2(br.tp); br.pw = r2(br.pw);
    for (i = 0; i < N; i++) br.cs[i] = r2(br.cs[i]);
    for (g = 0; g < GN; g++) s.pr[g] = r2(s.pr[g]);
    s.year = year + 1;
    // THE KEYS are checked at year end: what was done this year opens next year's cards.
    var opened = {};
    for (i = 0; i < N; i++) {
      c = s.c[i];
      if (c.pol[P_TRADE] !== 0) c.sq = (c.sq || 0) + 1;
      if (T[i].aid > 0 || T[i].sym > 0) c.ad = (c.ad || 0) + 1;
      var fresh = openKeys(s, i).filter(function (id) { return keyShown(s, i, UNLOCK[id]); });
      opened[R.COLONIES[i].id] = fresh;
      if (fresh.length) note(ev, i, "Now open: " + fresh.map(function (id) { return UNLOCK[id].name; }).join(", ") + ".");
    }
    var report = {};
    for (i = 0; i < N; i++) report[R.COLONIES[i].id] = finishReport(REP[i], start[i].coin, s.c[i].coin);
    return { state: s, events: ev, report: report, opened: opened };
  }

  // THE REPORT'S SHAPE. One per colony per year. Coin amounts are signed (income +, spending -). Goods are units.
  function newReport() {
    var z = function () { return [0, 0, 0, 0, 0, 0]; };
    return { taxes: 0, land: 0, frontier: 0, buildings: 0, news: 0, tea: 0, smuggled: 0, sold: 0, foodBought: 0, importsBought: 0, upkeep: 0, stamp: 0, suspended: 0,
      dutyGoods: 0, bounty: 0, acts: 0, orders: 0, interest: 0, relief: 0, aidIn: 0, boycottLoss: 0, coinStart: 0, sec: R.SECTORS.map(function () { return { level: 0, coin: 0, upkeep: 0, made: z(), used: z() }; }), made: z(), used: z(), bought: z(), soldUnits: z(), soldCoin: z(), dutyUnits: z(), ordered: z(), traded: z(), lost: z() };
  }
  // Turns the raw numbers into ledger lines (rounded to 2 places, like the state) plus per-good made/used. Lines that
  // are not Coin (the goods Britain takes) say coin:false and are not in the total. "other" is whatever small Coin
  // movement is left (for example a boycott's income loss and the rounding), so the lines always add up to the change.
  function finishReport(r, coinStart, coinEnd) {
    var lines = [
      { key: "taxes", label: "Taxes", amount: r.taxes },
      { key: "land", label: "Land sales", amount: r.land },
      { key: "frontier", label: "Frontier land", amount: r.frontier },
      { key: "buildings", label: "Income from buildings", amount: r.buildings },
      { key: "news", label: "News of the year", amount: r.news },
      { key: "tea", label: "Tea Act reward", amount: r.tea },
      { key: "smuggled", label: "Smuggled goods sold", amount: r.smuggled },
      { key: "bounty", label: "Crown bounty", amount: r.bounty },
      { key: "sold", label: "Goods sold at market", amount: r.sold },
      { key: "relief", label: "Relief", amount: r.relief + r.aidIn },
      { key: "foodBought", label: "Food bought (shortfall)", amount: -r.foodBought },
      { key: "importsBought", label: "Imported Goods bought", amount: -r.importsBought },
      { key: "upkeep", label: "Upkeep of buildings", amount: -r.upkeep },
      { key: "britain", label: "Duties to Britain", amount: -(r.stamp + r.suspended) },
      { key: "acts", label: "Laws, loans and trouble", amount: r.acts },
      { key: "orders", label: "Orders", amount: -r.orders },
      { key: "interest", label: "Debt interest", amount: r.interest }
    ];
    var sum = 0; lines.forEach(function (l) { sum += l.amount; });
    var other = (coinEnd - coinStart) - sum;
    if (Math.abs(other) > 0.005) lines.push({ key: "other", label: "Other", amount: other });
    lines.forEach(function (l) { l.amount = r2(l.amount); l.coin = true; });
    lines.push({ key: "dutyGoods", label: "Goods taken by Britain's duties (worth about)", amount: -r2(r.dutyGoods), coin: false });
    var goods = {};
    // "used" counts goods bought and then used up too (a Food shortfall that was bought and eaten), so made + bought - used - sold - taken + traded - lost = the change in stock.
    // "ordered" is the part of it your orders took out of the stock (buildings, deals), which the resource bar subtracts as you plan.
    R.GOODS.forEach(function (gd, g) {
      goods[gd.id] = { made: r2(r.made[g]), used: r2(r.used[g] + r.bought[g]), ordered: r2(r.ordered[g]), traded: r2(r.traded[g]), lost: r2(r.lost[g]), sold: r2(r.soldUnits[g]), earned: r2(r.soldCoin[g]), bought: r2(r.bought[g]), taken: r2(r.dutyUnits[g]) }; });
    // bySector (report only): for each kind of building you have, what it made this year. Coin and goods are plain numbers;
    // goods are keyed by the engine's good id (provisions, cash, timber, furs, rum, imports). upkeep is the Coin it cost to run.
    var bySector = [];
    R.SECTORS.forEach(function (sd, k) {
      var b = r.sec[k]; if (!b.level) return;
      var made = {}, used = {};
      R.GOODS.forEach(function (gd, g) { if (b.made[g] > 0) made[gd.id] = r2(b.made[g]); if (b.used[g] > 0) used[gd.id] = r2(b.used[g]); });
      bySector.push({ sector: sd.id, level: b.level, coin: r2(b.coin), upkeep: r2(b.upkeep), made: made, used: used });
    });
    return { coinStart: r2(coinStart), coinEnd: r2(coinEnd), lines: lines, goods: goods, bySector: bySector };
  }

  function giveRepealCredit(s, ev, boycottYear) {
    // everyone who joined the boycott that worked earns Service and Influence
    for (var i = 0; i < N; i++) {
      var c = s.c[i];
      if (c.ys > 0 && s.br.bj[i] === 1) { addService(c, R.BOYCOTT_REPEAL_SERVICE); addInfluence(c, R.BOYCOTT_REPEAL_INFLUENCE); note(ev, i, "Your boycott helped force the repeal: Service and Influence rise."); }
    }
  }

  // ==========================================================================================================
  // 7. THE VOTE, THE ENDINGS AND THE FINAL RANKING
  // ==========================================================================================================
  // finalVote: roll call north to south. Humans pass their vote; computers vote by personality and feeling.
  function finalVote(state, humanVotes) {
    var t = tally(state, humanVotes);
    var s = clone(state);
    s.res = { e: t.ending, y: t.yes, u: r2(t.unity), d: r2(t.defense), b: r2(t.britain), v: t.votes.map(function (x) { return x[0]; }).join("") };
    var votes = {}; for (var i = 0; i < N; i++) votes[R.COLONIES[i].id] = t.votes[i];
    return { state: s, votes: votes, yes: t.yes, unity: r2(t.unity), defense: r2(t.defense), britain: r2(t.britain), strength: r2(t.strength),
      ending: t.ending, endingName: R.ENDINGS[t.ending].name };
  }

  function legacyOf(s, i, ending) {
    var c = s.c[i], L = R.LEGACY, E = R.ENDINGS[ending];
    var wealth = L.wealthPts * Math.pow(Math.max(0, wealthValue(c, s)) / c.w0, L.wealthExponent) + L.absoluteWealth * Math.max(0, wealthValue(c, s));
    var people = L.peoplePts * Math.pow(c.pop / c.p0, L.popExponent) + L.schoolPts * CURVE[c.s[F_SCHOOL]];
    var service = c.svc, influence = c.inf + L.goodwillInfluence * c.gw + L.schoolInfluence * CURVE[c.s[F_SCHOOL]];
    var mission = c.ms * R.MISSION_STEP_POINTS + (missionOK(s, i) ? R.MISSION_POINTS : 0);
    var favor = L.favorAlways * c.fav;                                  // chunk J: Favor counts a little in every ending
    if (E.favor) favor += L.favorPts * c.fav * E.favor;
    if (c.st && c.path === 2) favor = Math.max(favor, L.favorAlways * c.fav + Math.min(R.COMEBACK_CAP, R.LOYALIST_FAVOR_MULT) * L.favorPts * c.fav);
    // Defense counts a little in EVERY ending; an ending that prizes it (A House Divided) counts it more.
    var defenseBonus = Math.max(L.defenseAlways, E.defenseBonus ? L.defenseBonusPts : 0) * c.def;
    var W = R.SCORE.weight;
    wealth *= W.wealth; people *= W.people; service *= W.service; influence *= W.influence; mission *= W.mission;
    var total = wealth * E.mult.wealth + people * E.mult.people + service * E.mult.service + influence * E.mult.influence + mission * E.mult.mission + favor + defenseBonus;
    return { wealth: r2(wealth), people: r2(people), service: r2(service), influence: r2(influence), mission: r2(mission), favor: r2(favor), defenseBonus: r2(defenseBonus), total: r2(total) };
  }

  // THE SEVEN PILES of one colony, in points as they count in the score today (every year is judged as Declaration Day would be).
  function piles(state, colonyId) {
    var i = IDX[colonyId], g = legacyOf(state, i, "declaration"), m = R.ENDINGS.declaration.mult;
    return { wealth: g.wealth * m.wealth, people: g.people * m.people, service: g.service * m.service, influence: g.influence * m.influence,
      mission: g.mission * m.mission, crown: g.favor, defense: g.defenseBonus, total: g.total };
  }

  // Ranking 1 to 13. Ties: fewer towns first, then smaller population, then lower Legacy, then map order (north to south).
  function finalScores(state) {
    var s = state.res ? state : finalVote(state, null).state;
    var ending = s.res.e, rows = [];
    for (var i = 0; i < N; i++) {
      var lg = legacyOf(s, i, ending);
      rows.push({ id: R.COLONIES[i].id, name: R.COLONIES[i].name, index: i, human: isHuman(s, R.COLONIES[i].id), towns: towns(s.c[i]), pop: s.c[i].pop,
        wealth: lg.wealth, people: lg.people, service: lg.service, influence: lg.influence, mission: lg.mission, favor: lg.favor, defenseBonus: lg.defenseBonus, total: lg.total });
    }
    rows.sort(function (a, b) {
      return (b.total - a.total) || (a.towns - b.towns) || (a.pop - b.pop) || (a.index - b.index);
    });
    rows.forEach(function (r, n) { r.rank = n + 1; });
    return { ending: ending, endingName: R.ENDINGS[ending].name, yes: s.res.y, unity: s.res.u, defense: s.res.d, britain: s.res.b, scores: rows };
  }

  // THE BUYING LIMIT for a screen: the limit (the same for every good), what the draft buys and what is left. orders is optional.
  function buyLimit(state, colonyId, orders) {
    upgrade(state);
    var c = state.c[IDX[colonyId]], v = orders ? validateOrders(state, colonyId, orders) : null, lim = buyCap(c), used = {}, left = {};
    R.GOODS.forEach(function (gd, g) { used[gd.id] = r2(v && v.bought ? v.bought[g] : 0); left[gd.id] = r2(Math.max(0, lim - used[gd.id])); });
    return { limit: lim, used: used, left: left };
  }
  // WHAT THIS YEAR NEEDS of each good, and who needs it: { goodId: { have, made, needed, spare, by: [{ what, units }] } }.
  // made = what the land and buildings are expected to make (before the Crown's cut and the news); orders (optional) adds what the draft takes.
  function goodUses(state, colonyId, orders) {
    upgrade(state);
    var i = IDX[colonyId], c = state.c[i], d = R.COLONIES[i], L = Math.sqrt(c.pop), lab = labour(c), conF = 0.6 + 0.4 * c.con / 100, out = {}, g, k;
    R.GOODS.forEach(function (gd, gx) {
      var made = d.land[gx] * L * R.LAND_YIELD * conF;
      for (var s2 = 0; s2 < SN; s2++) if (c.s[s2]) made += R.SECTORS[s2].out[gx] * CURVE[c.s[s2]] * lab * conF;
      if (gx === FURS) made += fursTrade(c, i);
      out[gd.id] = { have: r2(c.g[gx]), made: r2(made), needed: 0, spare: 0, by: [] };
    });
    function need(gx, what, units) {
      if (!(units > 0)) return;
      var e = out[R.GOODS[gx].id], row = e.by.filter(function (x) { return x.what === what; })[0];
      if (row) row.units = r2(row.units + units); else e.by.push({ what: what, units: r2(units) });
    }
    need(PROV, "your people eat", c.pop * R.FOOD_NEED * (c.rn ? 0.9 : 1));
    need(IMP, "your people use", c.pop * R.IMPORT_NEED);
    for (k = 0; k < SN; k++) if (c.s[k]) for (g = 0; g < GN; g++) need(g, R.SECTORS[k].name + " burn", R.SECTORS[k].needs[g] * CURVE[c.s[k]]);
    var list = orders && orders.list ? orders.list : [], lvl = c.s.slice(), market = !!c.sa[ACT_IDX.market];
    var ship = londonOf(state, c, orders), giftN = giftsFor(state, c, orders);
    if (ship.amount) { need(CASH, "sent to London", ship.amount); out.imports.made = r2(out.imports.made + ship.units); }
    need(IMP, "gifts with the envoys", giftN);
    list.forEach(function (o) {
      if (o.type === "invest" && own(SECTOR_IDX, o.sector)) {
        var kk = SECTOR_IDX[o.sector]; if (lvl[kk] >= sectorMax(kk)) return;
        var goods = investCost(state, c, kk, lvl[kk]).goods; lvl[kk]++;
        for (var gg = 0; gg < GN; gg++) need(gg, "new buildings", goods[gg]);
      } else if (o.type === "venture") need(GOOD_IDX[R.VENTURE.good], "joint venture", ventureCost(state, c).units);
      else if (o.type === "deal" && o.give) need(GOOD_IDX[o.give.good], "swaps you give", o.give.amount);
      else if (o.type === "act") { if (o.act === "market") market = true; need(TIMB, "the fort", actTimber(c, R.ACTS[ACT_IDX[o.act]] || {})); }
      else if (o.type === "recruit") need(RUM, "inviting a leader", rumUnits(c, "recruit"));
      else if (o.type === "muster" || (o.type === "job" && (jobById(o.job) || {}).kind === "muster")) need(RUM, "the muster", rumUnits(c, "muster"));
    });
    if (market) need(RUM, "market days", rumUnits(c, "market"));
    R.GOODS.forEach(function (gd) {
      var e = out[gd.id]; e.by.forEach(function (x) { e.needed += x.units; });
      e.needed = r2(e.needed); e.spare = r2(Math.max(0, e.have + e.made - e.needed));
    });
    return out;
  }

  // WHERE A GOOD COMES FROM (chunk 5, for the map): the share the land gives and the share each kind of building gives, in a year.
  function goodMakers(state, colonyId, goodId) {
    upgrade(state);
    var i = IDX[colonyId], c = state.c[i], g = GOOD_IDX[goodId], conF = 0.6 + 0.4 * c.con / 100, out = { land: 0, sectors: [] };
    out.land = r2(R.COLONIES[i].land[g] * Math.sqrt(c.pop) * R.LAND_YIELD * conF + (g === FURS ? fursTrade(c, i) : 0));
    for (var k = 0; k < SN; k++) if (c.s[k] && R.SECTORS[k].out[g] > 0) out.sectors.push({ id: R.SECTORS[k].id, units: r2(R.SECTORS[k].out[g] * CURVE[c.s[k]] * labour(c) * conF) });
    return out;
  }

  // A compact string for saving or sending. Everything in the state is already rounded to 2 decimals.
  function snapshot(state) { return JSON.stringify(state); }
  function restore(text) { return JSON.parse(text); }

  return {
    rules: R,
    newGame: newGame, resolveYear: resolveYear, computerOrders: computerOrders, planOrders: planOrders, legalOrders: legalOrders,
    buyLimit: buyLimit, goodUses: goodUses, goodMakers: goodMakers, standing: standing, standWord: standWord, neighbors: function (state, colonyId) { return neighbors(upgrade(state), IDX[colonyId]); }, canMake: canMake, rumInfo: function (state, colonyId, use) { return rumInfo(state.c[IDX[colonyId]], use); },
    priceRumor: priceRumor, priceYear: priceYear, validateOrders: validateOrders, roadReport: function (state, colonyId, road) { upgrade(state); return roadReport(state, IDX[colonyId], road); }, buildsToward: buildsToward, powerCount: function (state, colonyId, road) { return powerCount(state.c[IDX[colonyId]], road); }, dealAnswer: function (state, colonyId, deal) { return dealAnswer(state, IDX[colonyId], IDX[deal.with], deal); }, marketReport: marketReport, goodsReport: goodsReport, ventureAnswer: function (state, colonyId, withId) { return ventureAnswer(state, IDX[colonyId], IDX[withId]); }, favorReport: function (state, colonyId) { return favorReport(state, IDX[colonyId]); }, growthReport: function (state, colonyId) { return growthReport(state, IDX[colonyId]); }, frontierReport: function (state, colonyId) { return frontierReport(state, IDX[colonyId]); }, committeeCount: committeeCount, forecast: forecast, finalVote: finalVote, finalScores: finalScores, piles: piles, snapshot: snapshot, restore: restore, upgrade: upgrade, acts: R.ACTS,
    ids: R.COLONIES.map(function (c) { return c.id; }), investQuote: function (state, colonyId, sectorId, level) { var c = state.c[IDX[colonyId]], k = SECTOR_IDX[sectorId]; return investCost(state, c, k, level); },
    unlocks: unlocks, keys: keysOf, isOpen: function (state, colonyId, id) { upgrade(state); return openId(state, IDX[colonyId], id); }, openAll: openAll, opensBy: opensBy,
    tabShown: function (state, colonyId, place, tab) { upgrade(state); return tabShown(state, IDX[colonyId], place, tab); }, orderLock: function (state, colonyId, o) { upgrade(state); return orderLock(state, IDX[colonyId], o); },
    lockWords: function (state, colonyId, id) { return lockWords(state, IDX[colonyId], id); }, lawLock: function (state, colonyId, key, value) { upgrade(state); return lawLock(state, IDX[colonyId], key, value); },
    tabOf: tabOf, tabFor: function (state, colonyId, o) { return pickTabFor(state.c[IDX[colonyId]], o); }, pickGoods: function (state, colonyId, o) { return pickGoods(state.c[IDX[colonyId]], o); }, pickCost: pickCost,
    picksLeft: function (state, colonyId, orders) { upgrade(state); return pickCount(state.c[IDX[colonyId]], orders && orders.list); }, slotInfo: slotInfo, sectorYield: sectorYield, goodPrice: function (state, goodId) { return priceNow(state, GOOD_IDX[goodId]); }, sectorOf: function (k) { return R.SECTORS[k].id; }, sectorMax: sectorMax, tierAt: tierAt, stepInfo: stepInfo, tierNeeds: tierNeeds, needText: needText, towns: towns, wealthValue: wealthValue
  };
})();

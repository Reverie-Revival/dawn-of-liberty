// DAWN OF LIBERTY: the player mat's rules (chunk K2): how far along each of the six plans a colony is, and this year's three goals.
// One global object, `DolPlans`, for the browser and the terminal tests (needs rules-data.js and sim.js). It only READS the game: nothing here
// changes a number in the state, so it can never change who wins. The step and goal tables live in rules-data.js (R.PLAN_TRACKS, R.GOALS).
var DolPlans = (function () {
  "use strict";
  var R = DolRules, S = DolSim;
  var F_FISH = 2;
  function idx(id) { return S.ids.indexOf(id); }
  function sector(id) { return R.SECTORS.map(function (x) { return x.id; }).indexOf(id); }
  function actAt(id) { return R.ACTS.map(function (x) { return x.id; }).indexOf(id); }
  function clamp(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  var NUM = typeof Intl !== "undefined" && Intl.NumberFormat ? new Intl.NumberFormat("en-US") : { format: function (n) { return String(n); } };
  var TRADE_SECTORS = ["fisheries", "shipyards", "mills", "trading"];
  function copy(x) { return JSON.parse(JSON.stringify(x)); }

  // ---- 1. The six tracks ---------------------------------------------------------------------------------------------
  // { have, from, at } for one step: `from` is the colony's starting mark, so a step's bar begins empty.
  function measure(s, i, step) {
    var c = s.c[i], def = R.COLONIES[i], k, have = 0, from = 0, at = step.at || 1, n;
    switch (step.kind) {
      case "level": k = sector(step.sector); have = c.s[k]; break;
      case "newLevel": k = sector(step.sector); have = c.s[k] - def.sectors[k]; break;
      case "tradeLevels": TRADE_SECTORS.forEach(function (id) { n = sector(id); have += c.s[n] - def.sectors[n]; }); break;
      case "wealth": have = S.wealthValue(c, s) / Math.max(1, c.w0); from = 1; break;
      case "care": have = c.sa[actAt("relief")] || c.sa[actAt("market")] ? 1 : 0; break;
      case "content": have = c.con; from = 45; break;
      case "grown": have = c.pop / c.p0 - 1; break;
      case "favor": have = c.fav; from = 8; break;
      case "act": have = c.sa[actAt(step.act)] ? 1 : 0; break;
      case "resolves": have = c.rv || 0; break;
      case "boycotts": have = c.ys || 0; break;
      case "leaders": have = c.ldr; break;
      case "aid": have = c.au || 0; break;
      case "ventures": have = (c.jv || []).length; break;
      case "congress": have = c.cn || 0; break;
      case "influence": have = c.inf; break;
      case "trust": have = c.nt; from = R.NATIVE.start; at = R.NATIVE.start + step.at; break;
      case "west": have = c.pol[R.POLICY_KEYS.indexOf("west")] === 1 ? 1 : 0; break;
    }
    var done = have >= at - 1e-9;
    return { have: have, at: at, done: done, frac: done ? 1 : clamp((have - from) / (at - from)) };
  }
  // The words beside a step's bar: "3 of 4", "Favor 9 of 12", "" for a plain yes/no.
  function progressWords(step, m) {
    if (m.done) return "Done";
    var r = function (v) { return String(Math.floor(v + 1e-9)); };
    if (step.kind === "act" || step.kind === "care" || step.kind === "west" || (m.at === 1 && step.kind !== "grown")) return "Not yet";
    if (step.kind === "grown") return Math.max(0, Math.round(m.have * 100)) + "% of " + Math.round(m.at * 100) + "%";
    if (step.kind === "wealth") return (Math.floor(m.have * 10) / 10) + "x of " + m.at + "x";
    return r(Math.max(0, m.have)) + " of " + m.at;
  }
  function tracks(state, colonyId) {
    S.upgrade(state);
    var i = idx(colonyId), focus = R.FOCUS[state.c[i].pol[R.POLICY_KEYS.indexOf("focus")] || 0].id;
    return R.PLAN_TRACKS.map(function (t) {
      var steps = t.steps.map(function (st) {
        var m = measure(state, i, st);
        // a boycott can only be joined in the years one is called: say when the next one is instead of sending the player there
        var closed = "";
        if (st.kind === "boycotts" && !m.done && R.BOYCOTT_YEARS.indexOf(state.year) < 0) {
          var later = R.BOYCOTT_YEARS.filter(function (y) { return y > state.year; })[0];
          closed = later ? "Not yet" : "No more boycotts";
        }
        return { name: st.name, gives: st.gives, desk: st.desk, from: st.from && state.year < st.from ? st.from : 0, closed: closed, done: m.done, frac: m.frac, words: progressWords(st, m) };
      });
      var sum = 0, done = 0, next = null;
      steps.forEach(function (x) { sum += x.frac; if (x.done) done++; else if (!next) next = x; });
      return { id: t.id, name: t.name, idea: t.idea, pays: t.pays, roads: t.roads.slice(), steps: steps, done: done, of: steps.length, at: sum / steps.length, next: next, focus: focus === t.id };
    });
  }

  // ---- 2. This year's three goals --------------------------------------------------------------------------------------
  // A goal is one number that must be at least a target after the year is played: {id, cat, plan, key, target, from, text, desk, how, pile, gain}.
  // It is only offered when a "witness" order set, played through the real engine together with the other goals' witnesses, meets all of them:
  // so the three can always be done in the same year. Each idea is also scored by the POINTS it gains, and the three picked are:
  //   "pile"   the best gain for your weakest pile,
  //   "door"   the one that opens (or gets closest to opening) your next locked card,
  //   "event"  something this year is about (a boycott, trouble, a Congress), else the best gain left.
  var LAWS = ["tax", "land", "tol", "stance", "west", "trade", "boycott"];
  var PILES = ["wealth", "people", "service", "influence", "mission", "crown", "defense"];
  var PILE_NAMES = { wealth: "Wealth", people: "People", service: "Service", influence: "Influence", mission: "Mission", crown: "Crown", defense: "Defense" };
  function polAt(c, key) { return R.POLICY_NAMES[key][c.pol[R.POLICY_KEYS.indexOf(key)]]; }
  function progress(state, id, unlockId) {
    var k = S.keys(state, id).filter(function (x) { return x.id === unlockId; })[0];
    if (!k) return 0;
    if (k.open) return 1000;
    return k.parts.reduce(function (n, p) { return n + Math.min(p.need, p.have) / (p.need || 1); }, 0);
  }
  function value(state, i, key) {
    var c = state.c[i], p = key.split(":");
    if (p[0] === "lvl") return c.s[sector(p[1])];
    if (p[0] === "levels") return c.s.reduce(function (a, b) { return a + b; }, 0);
    if (p[0] === "pop") return c.pop;
    if (p[0] === "con") return c.con;
    if (p[0] === "coin") return c.coin;
    if (p[0] === "food") return c.fr === undefined ? 1 : c.fr;
    if (p[0] === "def") return c.def;
    if (p[0] === "pat") return c.pat;
    if (p[0] === "fav") return c.fav;
    if (p[0] === "ldr") return c.ldr;
    if (p[0] === "gw") return c.gw;
    if (p[0] === "nt") return c.nt;
    if (p[0] === "ms") return c.ms;
    if (p[0] === "au") return c.au || 0;
    if (p[0] === "jv") return (c.jv || []).length;
    if (p[0] === "sa") return c.sa[actAt(p[1])] ? 1 : 0;
    if (p[0] === "pol") return polAt(c, p[1]) === p[2] ? 1 : 0;
    if (p[0] === "svc") return c.svc;
    if (p[0] === "inf") return c.inf;
    if (p[0] === "calm") return -(c.ev[+p[1]] || 0);
    if (p[0] === "cn") return c.cn || 0;
    if (p[0] === "ys") return c.ys || 0;
    if (p[0] === "pw") return (c.pw && c.pw[p[1]]) || 0;
    if (p[0] === "key") return progress(state, S.ids[i], key.slice(4));
    return 0;
  }
  // Met? `after` is the state once the year is played.
  function check(goal, after, colonyId) { return value(after, idx(colonyId), goal.key) >= goal.target - 1e-6; }

  var BUILD_WORDS = { farms: "a farm", plantations: "a plantation", fisheries: "a fishery", lumber: "a lumber camp", shipyards: "a shipyard", mills: "a mill", trading: "a trading house", schools: "a school", militia: "the militia" };
  var BUILD_DESK = { schools: "people", militia: "militia" };
  var BUILD_PLAN = { farms: "grower", plantations: "merchant", fisheries: "merchant", lumber: "merchant", shipyards: "merchant", mills: "merchant", trading: "merchant", schools: "grower", militia: "patriot" };
  var LAW_WORDS = {
    tax: { low: ["Set low taxes", "treasury"], normal: ["Set normal taxes", "treasury"], high: ["Set high taxes", "treasury"] },
    land: { cheap: ["Sell land cheaply", "people"], normal: ["Set land prices to normal", "people"], strict: ["Sell land strictly", "people"] },
    tol: { open: ["Open your doors to every faith", "people"], tight: ["Limit who may settle", "people"], normal: ["Set who may settle to normal", "people"] },
    stance: { comply: ["Answer Britain by obeying", "assembly"], petition: ["Answer Britain by asking politely", "assembly"], defy: ["Answer Britain by defying", "assembly"] }
  };
  var ACT_DESK = { envoys: "frontier", survey: "frontier", treaty: "frontier", fort: "frontier", rangers: "frontier", grant: "letters" };

  // Every idea for this year: { id, order?, pol?, key, text, desk, how, plan, event }.
  function ideas(state, i) {
    var c = state.c[i], id = S.ids[i], L = S.legalOrders(state, id), out = [];
    var add = function (o) { out.push(o); };
    L.invest.forEach(function (x) {
      if (!x.legal) return;
      add({ id: "build:" + x.sector, order: { type: "invest", sector: x.sector }, key: "lvl:" + x.sector, plan: BUILD_PLAN[x.sector], desk: BUILD_DESK[x.sector] || "trade",
        text: "Build or improve " + BUILD_WORDS[x.sector], how: "Build it in one of your towns." });
    });
    if (L.muster.legal) add({ id: "muster", order: { type: "muster" }, key: "def", plan: "patriot", desk: "militia", text: "Muster the militia", how: "Call a muster on the Militia board." });
    if (L.petition.legal) add({ id: "petition", order: { type: "petition" }, key: "fav", plan: "courtier", desk: "letters", text: "Petition the King", how: "Send a petition in Diplomacy." });
    var aid = L.aid.filter(function (x) { return x.legal; })[0];
    if (aid) add({ id: "aid", order: { type: "aid", to: "common", amount: aid.amount }, key: "au", plan: "statesman", desk: "letters", text: "Send Coin to the common cause", how: "Use the common cause card in Diplomacy." });
    if (L.recruit.legal) add({ id: "leader", order: { type: "recruit" }, key: "ldr", plan: "statesman", desk: "assembly", text: "Invite a leader to your Council", how: "Invite one on the Assembly board." });
    var deal = L.deals.filter(function (d) { return d.legal && d.answer && d.answer.accept !== false; })[0];
    if (deal) add({ id: "swap", order: { type: "deal", with: deal.with, give: deal.give, get: deal.get }, key: "gw", plan: "merchant", desk: "trade", text: "Swap goods with a neighbour", how: "Swap on Trade and Works." });
    var vent = L.ventures.filter(function (v) { return v.legal && v.answer && v.answer.accept !== false; })[0];
    if (vent) add({ id: "venture", order: { type: "venture", with: vent.with }, key: "jv", plan: "statesman", desk: "letters", text: "Start a joint venture", how: "Join a neighbour in Diplomacy." });
    if (L.mission.legal) add({ id: "mission", order: { type: "mission" }, key: "ms", plan: "merchant", desk: "mission", text: "Take a step on your secret Mission", how: "Work on it on the Secret Mission board." });
    if (L.london.legal) add({ id: "london", order: { type: "london", amount: L.london.amount }, key: "coin", plan: "merchant", desk: "trade", text: "Send a shipment to London", how: "Ship it on Trade and Works." });
    L.powers.forEach(function (x) {
      if (!x.legal) return;
      var o = { type: "power", road: x.road }; if (x.choices && x.choices.length) o.route = x.choices[0].id || x.choices[0];
      add({ id: "power:" + x.road, order: o, key: "pw:" + x.road, plan: "merchant", desk: x.road === "trade" ? "trade" : x.road === "crown" || x.road === "liberty" ? "assembly" : "treasury",
        text: "Take up " + x.name, how: "Open the Powers tab." });
    });
    L.acts.forEach(function (a) {
      if (!a.legal) return;
      var trouble = a.ev >= 0 && c.ev[a.ev] > 0;
      add({ id: a.act, order: { type: "act", act: a.act }, key: a.inPlace ? "" : trouble ? "calm:" + a.ev : { envoys: "nt", resolves: "pat", host: "pat" }[a.act] || "sa:" + a.act,
        plan: { resolves: "patriot", committee: "patriot", printer: "patriot", envoys: "frontiersman", survey: "frontiersman", treaty: "frontiersman", fort: "frontiersman", relief: "grower", market: "grower" }[a.act] || "statesman",
        desk: ACT_DESK[a.act] || "people", event: trouble, text: (trouble ? "Answer the trouble: " : "Choose ") + a.name, how: "You will find it on its board." });
    });
    ["tax", "land", "tol", "stance"].forEach(function (k) {
      var P = L.policies[k];
      P.options.forEach(function (v) {
        if (v === P.current || P.locked.indexOf(v) >= 0 || !LAW_WORDS[k][v]) return;
        add({ id: "law:" + k + ":" + v, pol: [k, v], key: "pol:" + k + ":" + v, plan: k === "stance" ? (v === "comply" ? "courtier" : "patriot") : "grower",
          desk: LAW_WORDS[k][v][1], text: LAW_WORDS[k][v][0], how: "Change the law; it stays until you change it back." });
      });
    });
    var called = R.BOYCOTT_YEARS.indexOf(state.year) >= 0;
    if (called && L.policies.boycott.options.indexOf("join") >= 0 && polAt(c, "boycott") !== "join")
      add({ id: "boycott", pol: ["boycott", "join"], key: "ys", plan: "patriot", desk: "assembly", event: true, text: "Join the boycott", how: "Answer the call in the Assembly." });
    if (R.CONGRESS_YEARS.indexOf(state.year) >= 0) {
      var st = polAt(c, "stance") === "comply" ? "petition" : polAt(c, "stance");
      add({ id: "congress", pol: ["stance", st], key: "cn", plan: "statesman", desk: "assembly", event: true, text: "Attend the Congress", how: "Answer Britain with Ask politely or Defy." });
    }
    return out;
  }
  function ordersOf(list) {
    var o = { list: [], pol: {} };
    list.forEach(function (x) { if (x.order) o.list.push(x.order); if (x.pol) o.pol[x.pol[0]] = x.pol[1]; });
    return o;
  }
  // `others` = the computer colonies' orders for this year, if the caller already has them (saves working them out again).
  function goals(state, colonyId, others) {
    S.upgrade(state);
    if (state.year > R.YEAR_END) return [];
    var i = idx(colonyId), comp = others;
    if (!comp) { comp = {}; S.ids.forEach(function (id) { if (id !== colonyId) comp[id] = S.computerOrders(state, id); }); }
    var quiet = {}; S.ids.forEach(function (id) { quiet[id] = { list: [] }; });
    var run = function (mine) { var o = {}; S.ids.forEach(function (id) { o[id] = id === colonyId ? mine : comp[id]; }); return S.resolveYear(state, o).state; };
    // the colony a few quiet years on: what the choice is worth once it has had time to pay
    var later = function (s) { for (var n = 0; n < R.GOALS.horizon && s.year <= R.YEAR_END; n++) s = S.resolveYear(s, quiet).state; return S.piles(s, colonyId); };
    var emptyAfter = run({ list: [] }), base = later(emptyAfter);
    var all = ideas(state, i), live = [];
    all.forEach(function (x) {
      if (!x.key) return;
      var o = ordersOf([x]);
      if (!S.validateOrders(state, colonyId, o).ok) return;
      var after = run(o), end = later(after), gain = {};
      PILES.forEach(function (p) { gain[p] = end[p] - base[p]; });
      x.after = after; x.gain = gain; x.total = end.total - base.total;
      live.push(x);
    });
    // the weakest pile: your worst place among the thirteen (a pile nobody has anything in yet does not count)
    var rows = S.ids.map(function (id) { return S.piles(state, id); }), mine = rows[i];
    var places = PILES.map(function (p) {
      var above = rows.filter(function (r) { return r[p] > mine[p] + 1e-9; }).length;
      return { pile: p, above: above };
    }).sort(function (a, b) { return b.above - a.above; });

    var chosen = [], witness = [];
    // take the first idea on the list whose goal holds beside the ones already chosen
    function take(list, cat, make) {
      for (var n = 0; n < list.length; n++) {
        var x = list[n];
        if (witness.indexOf(x) >= 0) continue;
        var g = make(x); if (!g) continue;
        if (chosen.some(function (o) { return o.key === g.key || o.id === g.id; })) continue;
        var o = ordersOf(witness.concat([x]));
        if (!S.validateOrders(state, colonyId, o).ok) continue;
        var after = witness.length ? run(o) : x.after;
        if (!check(g, after, colonyId) || !chosen.every(function (h) { return check(h, after, colonyId); })) continue;
        g.cat = cat; chosen.push(g); witness.push(x); return true;
      }
      return false;
    }
    function goalOf(x) {
      var from = value(state, i, x.key), to = value(x.after, i, x.key);
      if (to <= from + 1e-9 || value(emptyAfter, i, x.key) >= to - 1e-9) return null;
      var best = PILES.slice().sort(function (a, b) { return x.gain[b] - x.gain[a]; })[0];
      // counts move by whole steps; a meter only has to get most of the way the idea takes it (the other goals' spending can trim it)
      var whole = Math.abs(to - from - Math.round(to - from)) < 1e-9, target = whole ? to : Math.floor((from + (to - from) * 0.6) * 100) / 100;
      return { id: x.id, plan: x.plan, key: x.key, target: target, from: from, desk: x.desk, text: x.text, how: x.how, pile: x.gain[best] > 0.05 ? best : "", gain: Math.round(x.total * 10) / 10 };
    }
    var gaining = function (p) { return function (a, b) { return (b.total + 2 * b.gain[p]) - (a.total + 2 * a.gain[p]); }; };
    function pileGoal() {
      for (var n = 0; n < places.length; n++) {
        var p = places[n].pile;
        var list = live.filter(function (x) { return x.gain[p] > 0.2 && x.total > 0; }).sort(gaining(p));
        if (take(list, "pile", function (x) { var g = goalOf(x); if (g) { g.pile = p; g.how += " Your " + PILE_NAMES[p] + " is where you trail most."; } return g; })) return true;
      }
      return false;
    }
    function doorGoal() {
      var doors = S.keys(state, colonyId).filter(function (k) { return !k.open && !k.closed && (!k.road || k.rung === ((state.c[i].pw && state.c[i].pw[k.road]) || 0) + 1); })
        .concat(S.keys(state, colonyId).filter(function (k) { return !k.open && k.closed; }));
      // closed parts first (they hold the most), then the card you are closest to
      doors.sort(function (a, b) { return (b.closed ? 1 : 0) - (a.closed ? 1 : 0) || b.near - a.near; });
      for (var n = 0; n < doors.length; n++) {
        var d = doors[n], from = progress(state, colonyId, d.id), idle = progress(emptyAfter, colonyId, d.id);
        var list = live.filter(function (x) { return x.total > -0.5 && progress(x.after, colonyId, d.id) > Math.max(from, idle) + 1e-9; })
          .sort(function (a, b) { return progress(b.after, colonyId, d.id) - progress(a.after, colonyId, d.id) || b.total - a.total; });
        if (take(list, "door", function (x) {
          var to = progress(x.after, colonyId, d.id), opens = to >= 1000;
          return { id: "open:" + d.id, plan: x.plan, key: "key:" + d.id, target: to, from: from, desk: x.desk, pile: "", gain: Math.round(x.total * 10) / 10,
            text: (opens ? "Open " : "Work toward ") + d.name, how: x.text + "." };
        })) return true;
      }
      return false;
    }
    function eventGoal() {
      var list = live.filter(function (x) { return x.event && x.total > -1; }).sort(function (a, b) { return b.total - a.total; });
      return take(list, "event", goalOf);
    }
    function bestGoal() { return take(live.slice().sort(function (a, b) { return b.total - a.total; }), "best", goalOf); }
    pileGoal(); doorGoal(); if (!eventGoal()) bestGoal();
    while (chosen.length < R.GOALS.count && bestGoal()) { /* fill the empty places */ }
    // a broke or boxed-in colony: keeping your people growing is always a goal
    if (chosen.length < R.GOALS.count) {
      var people = Math.floor(emptyAfter.c[i].pop * 10) / 10;
      if (people > state.c[i].pop) chosen.push({ id: "keep", cat: "best", plan: "grower", key: "pop", target: people, from: state.c[i].pop, desk: "people", pile: "people", gain: 0,
        text: "Grow to " + NUM.format(Math.round(people * 1000)) + " people", how: "Keep your people fed and content." });
    }
    return copy(chosen);
  }

  return { tracks: tracks, goals: goals, check: check, value: value, ideas: ideas };
})();

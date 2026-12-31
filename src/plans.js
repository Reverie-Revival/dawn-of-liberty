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
  // A goal is one number that must be at least a target after the year is played: {id, cat, plan, key, target, from, text, desk, how}.
  // It is only offered when a "witness" order set, played through the real engine together with the other goals' witnesses, meets all of them:
  // so the three can always be done in the same year.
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
    return 0;
  }
  // Met? `after` is the state once the year is played.
  function check(goal, after, colonyId) { return value(after, idx(colonyId), goal.key) >= goal.target - 1e-6; }

  var NUM = typeof Intl !== "undefined" && Intl.NumberFormat ? new Intl.NumberFormat("en-US") : { format: function (n) { return String(n); } };
  function merge(a, b) {
    var out = { list: (a.list || []).concat(b.list || []), pol: {} };
    [a.pol, b.pol].forEach(function (p) { Object.keys(p || {}).forEach(function (k) { out.pol[k] = p[k]; }); });
    return out;
  }
  var BUILD_WORDS = { farms: "a farm", plantations: "a plantation", fisheries: "a fishery", lumber: "a lumber camp", shipyards: "a shipyard", mills: "a mill", trading: "a trading house", schools: "a school", militia: "the militia" };
  var BUILD_DESK = { schools: "people", militia: "militia" };
  var BUILD_PLAN = { farms: "grower", plantations: "merchant", fisheries: "merchant", lumber: "merchant", shipyards: "merchant", mills: "merchant", trading: "merchant", schools: "grower", militia: "patriot" };
  // The candidates of one category, best-rotated first. Each: { goal, orders, make(afterWitness) } where make sets the target from the witness run (or returns false).
  function candidates(state, i, cat, plan, emptyAfter) {
    var c = state.c[i], id = S.ids[i], L = S.legalOrders(state, id), out = [], rot = state.year + i;
    var turn = function (list) { if (!list.length) return list; var n = rot % list.length; return list.slice(n).concat(list.slice(0, n)); };
    var add = function (o) { o.goal.cat = cat; o.goal.from = value(state, i, o.goal.key); out.push(o); };
    if (cat === "works") {
      // a goal should be a GOOD building: rank by yearly return for the cost (not cheapness), and rotate through the best three
      var payback = function (x) {
        var k = sector(x.sector), sec = R.SECTORS[k], gain = sec.coin;
        R.GOODS.forEach(function (g, n) { gain += (sec.out[n] - sec.needs[n]) * g.basePrice; });
        var burnt = 0; R.GOODS.forEach(function (g, n) { burnt += sec.goods[n] * g.basePrice; });
        return (gain * Math.pow(R.DIMINISHING, c.s[k]) - sec.upkeep) / Math.max(1, x.cost + burnt);
      };
      // a building that also opens a locked card counts double: a goal is a good way to open the next thing
      var worth = function (x) { var v = payback(x), o = S.opensBy(state, id, { type: "invest", sector: x.sector }); return o.length ? v + Math.abs(v) : v; };
      var legal = L.invest.filter(function (x) { return x.legal; }).sort(function (a, b) { return worth(b) - worth(a); });
      turn(legal.slice(0, 3)).concat(legal.slice(3)).forEach(function (x) {
        add({ goal: { id: "build:" + x.sector, plan: BUILD_PLAN[x.sector], key: "lvl:" + x.sector, target: c.s[sector(x.sector)] + 1, desk: BUILD_DESK[x.sector] || "trade",
          text: "Build or improve " + BUILD_WORDS[x.sector], how: "Build it in one of your towns." }, orders: { list: [{ type: "invest", sector: x.sector }] } });
      });
    } else if (cat === "people") {
      var opts = [
        function () { add({ goal: { id: "grow", plan: "grower", key: "pop", desk: "people" }, orders: R.GOALS.growthBy, make: function (w, g) {
          var t = Math.floor(w * 10) / 10; if (t < emptyAfter.c[i].pop + c.pop * R.GOALS.minPeople) return false;
          g.target = t; g.text = "Reach " + NUM.format(Math.round(t * 1000)) + " people"; g.how = "Low taxes, cheap land and open tolerance help growth."; return true; } }); },
        function () { add({ goal: { id: "content", plan: "grower", key: "con", desk: "treasury" }, orders: { pol: { tax: "low" } }, make: function (w, g) {
          var t = Math.floor(w); if (t < emptyAfter.c[i].con + 0.5 || t <= c.con) return false;
          g.target = t; g.text = "Lift Contentment to " + t; g.how = "Lower taxes, or give poor relief."; return true; } }); },
        function () { add({ goal: { id: "coin", plan: "merchant", key: "coin", desk: "treasury" }, orders: R.GOALS.taxBy, make: function (w, g) {
          var t = Math.floor(w); if (t <= Math.max(c.coin, emptyAfter.c[i].coin)) return false;
          g.target = t; g.text = "End the year with " + NUM.format(t) + " Coin"; g.how = "Spend less, sell your goods, or raise taxes."; return true; } }); },
        function () { add({ goal: { id: "food", plan: "grower", key: "food", desk: "trade" }, orders: { list: [{ type: "invest", sector: "farms" }] }, make: function (w, g) {
          if (w < 1.05 || (c.fr === undefined ? 1 : c.fr) >= 1.05) return false;
          g.target = 1.05; g.text = "Grow more Food than your people eat"; g.how = "Build farms or fisheries."; return true; } }); }
      ];
      turn(opts).forEach(function (f) { f(); });
      // the plain fallback: keep the people you have growing (met by doing nothing harmful)
      add({ goal: { id: "keep", plan: "grower", key: "pop", desk: "people" }, orders: {}, make: function (w, g) {
        var t = Math.floor(emptyAfter.c[i].pop * 10) / 10; if (t <= c.pop) return false;
        g.target = t; g.text = "Grow to " + NUM.format(Math.round(t * 1000)) + " people"; g.how = "Keep your people fed and content."; return true; } });
    } else {
      var rs = function (p, gid, key, desk, order, text, how, by) {
        return { plan: p, make: function () {
          add({ goal: { id: gid, plan: p, key: key, desk: desk, text: text, how: how }, orders: order, make: function (w, g) {
            var from = value(state, i, key), t = by === "exact" ? from + 1 : Math.floor(w);
            if (t <= from || value(emptyAfter, i, key) >= t) return false;
            g.target = t; g.text = text.replace("{n}", NUM.format(t)); return true; } });
        } };
      };
      var vent = (L.ventures || []).filter(function (v) { return v.legal && v.answer && v.answer.accept !== false; })[0];
      var table = [
        rs("statesman", "leader", "ldr", "assembly", { list: [{ type: "recruit" }] }, "Invite a leader to your Council", "Invite one on the Assembly desk.", "exact"),
        rs("patriot", "resolves", "pat", "assembly", { list: [{ type: "act", act: "resolves" }] }, "Raise Patriot feeling to {n}", "Pass resolves in the Assembly."),
        rs("courtier", "favor", "fav", "letters", { list: [{ type: "petition" }] }, "Win Crown Favor {n}", "Petition the King, or obey his laws."),
        rs("frontiersman", "envoys", "nt", "frontier", { list: [{ type: "act", act: "envoys" }] }, "Win Native trust {n}", "Send envoys on the Frontier desk."),
        rs("frontiersman", "survey", "sa:survey", "frontier", { list: [{ type: "act", act: "survey" }] }, "Survey the west", "Survey on the Frontier desk.", "exact"),
        rs("patriot", "muster", "def", "militia", { list: [{ type: "muster" }] }, "Raise Defense to {n}", "Muster the militia."),
        rs("statesman", "aid", "au", "letters", { list: [{ type: "aid", to: "common", amount: R.AID_AMOUNTS[0] }] }, "Send Coin to the common cause", "Use the common cause card in Diplomacy.", "exact"),
        rs("grower", "relief", "sa:relief", "people", { list: [{ type: "act", act: "relief" }] }, "Start poor relief", "Choose poor relief on The People desk.", "exact"),
        rs("grower", "market", "sa:market", "people", { list: [{ type: "act", act: "market" }] }, "Open fair market days", "Choose market days on The People desk.", "exact"),
        rs("courtier", "comply", "fav", "assembly", { pol: { stance: "comply" } }, "Win Crown Favor {n}", "Answer Britain by obeying."),
        rs("patriot", "defy", "pat", "assembly", { pol: { stance: "defy" } }, "Raise Patriot feeling to {n}", "Answer Britain by defying."),
        rs("merchant", "goodwill", "gw", "trade", { list: (L.deals || []).filter(function (d) { return d.legal && d.answer && d.answer.accept !== false; }).slice(0, 1).map(function (d) { return { type: "deal", with: d.with, give: d.give, get: d.get }; }) }, "Win Goodwill {n}", "Swap goods with another colony on Trade and Works.")
      ];
      if (vent) table.push(rs("statesman", "venture", "jv", "letters", { list: [{ type: "venture", with: vent.with }] }, "Start a joint venture", "Join a neighbour in Diplomacy.", "exact"));
      table.push(rs("merchant", "mission", "ms", "mission", { list: [{ type: "mission" }] }, "Take a step on your secret Mission", "Work on your mission on the Secret Mission board.", "exact"));
      // the chosen plan first, then the other plans from this year's turn; within a plan in the table's order
      var order = R.PLAN_TRACKS.map(function (t) { return t.id; }), start = plan ? order.indexOf(plan) : rot % order.length;
      order = order.slice(start).concat(order.slice(0, start));
      order.forEach(function (p) { turn(table.filter(function (x) { return x.plan === p; })).forEach(function (x) { x.make(); }); });
    }
    return out;
  }
  // `others` = the computer colonies' orders for this year, if the caller already has them (saves working them out again).
  function goals(state, colonyId, others) {
    S.upgrade(state);
    if (state.year > R.YEAR_END) return [];
    var i = idx(colonyId), c = state.c[i], comp = others;
    if (!comp) { comp = {}; S.ids.forEach(function (id) { if (id !== colonyId) comp[id] = S.computerOrders(state, id); }); }
    var run = function (mine) { var o = {}; S.ids.forEach(function (id) { o[id] = id === colonyId ? mine : comp[id]; }); return S.resolveYear(state, o).state; };
    var emptyAfter = run({ list: [] }), chosen = [], witness = { list: [], pol: {} };
    var focus = R.FOCUS[c.pol[R.POLICY_KEYS.indexOf("focus")] || 0].id;
    var tryCat = function (cat) {
      var list = candidates(state, i, cat, focus === "none" ? null : focus, emptyAfter);
      for (var n = 0; n < list.length; n++) {
        var x = list[n], g = x.goal;
        if (chosen.some(function (o) { return o.key === g.key || o.id === g.id; })) continue;
        var all = merge(witness, x.orders);
        if (!S.validateOrders(state, colonyId, all).ok) continue;
        var after = run(all);
        if (x.make && !x.make(value(after, i, g.key), g)) continue;
        if (!check(g, after, colonyId) || value(state, i, g.key) >= g.target - 1e-6) continue;
        if (!chosen.every(function (o) { return check(o, after, colonyId); })) continue;
        chosen.push(g); witness = all; return true;
      }
      return false;
    };
    ["works", "people", "plan"].forEach(tryCat);
    // a broke or boxed-in colony: fill the empty places from the other categories
    ["plan", "people", "works", "plan", "people"].forEach(function (cat) { if (chosen.length < R.GOALS.count) tryCat(cat); });
    return copy(chosen);
  }

  return { tracks: tracks, goals: goals, check: check, value: value };
})();

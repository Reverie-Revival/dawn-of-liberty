// The player mat (chunk K2): the six plan tracks, this year's three goals and the stars, set-your-focus, old saves.
//   jsc tools/tests/mat.js -- "$PWD"
const ROOT = arguments[0] || ".";
["rules-data", "sim", "plans", "data", "play", "actions"].forEach((f) => load(ROOT + "/src/" + f + ".js"));
const R = DolRules, S = DolSim, M = DolPlans, P = DolPlay;
let problems = 0;
function check(ok, msg) { if (!ok) { problems++; print("  BUG: " + msg); } }
const copy = (x) => JSON.parse(JSON.stringify(x));
const PREFS = { stance: "petition", boycott: "follow", followN: 3, joinPat: 30, smuggle: 0, tax: "normal", land: "normal", tol: "open", west: "honour",
  aid: 0.8, aidAmount: 10, muster: 0.8, petition: 0.8, leader: 0.9, mission: 1, deals: 0.8, sympathy: 0.8, reserve: 6, path: "shadow",
  invest: [1.1, 1.0, 0.9, 0.9, 1.0, 1.0, 1.2, 1.1, 0.9] };

// 1. Shape: six tracks of five real steps, every act and sector named is real, and a new colony starts near empty.
{
  const s = S.newGame(5, { humans: ["virginia"] }), t = M.tracks(s, "virginia");
  check(t.length === 6 && t.map((x) => x.id).join() === "merchant,grower,courtier,patriot,statesman,frontiersman", "six tracks, one for each plan");
  R.PLAN_TRACKS.forEach((tr) => tr.steps.forEach((st) => {
    if (st.act) check(R.ACTS.some((a) => a.id === st.act), "unknown act on a track: " + st.act);
    if (st.sector) check(R.SECTORS.some((x) => x.id === st.sector), "unknown sector on a track: " + st.sector);
  }));
  check(t.every((x) => x.steps.length === 5 && x.done === 0 && x.at < 0.35 && x.next && x.roads.length), "a new colony starts with no step done: " + t.map((x) => x.id + " " + x.done + "/" + x.at.toFixed(2)).join(", "));
}

// 2. All six tracks fill from real play: for each plan, a player who does that plan's orders reaches its later steps, through the engine only.
{
  const PLAY = {
    merchant: { b: ["trading", "trading", "trading", "mills", "shipyards", "fisheries"] },
    grower: { b: ["farms", "farms"], acts: ["relief", "market"], pol: { tax: "low", land: "cheap", tol: "open" } },
    courtier: { pol: { stance: "comply" }, orders: [{ type: "petition" }], acts: ["grant"] },
    patriot: { pol: { stance: "defy", boycott: "join" }, acts: ["resolves", "printer", "committee"], b: ["schools", "schools"] },
    statesman: { orders: [{ type: "recruit" }, { type: "aid", to: "common", amount: 10 }, { type: "venture" }], b: ["trading"] },
    frontiersman: { acts: ["envoys", "survey", "treaty", "fort"], pol: { west: "push" }, b: ["militia", "militia"] }
  };
  Object.keys(PLAY).forEach((plan) => {
    let best = 0;
    ["virginia", "newyork"].forEach((id) => {
      const plays = PLAY[plan], i = S.ids.indexOf(id);
      let s = S.newGame(5, { humans: [id] }), peak = 0;
      S.openAll(s, id);      // the keys have their own test (tools/tests/unlocks.js)
      for (let y = 0; y < 13; y++) {
        const c = s.c[i], o = { pol: plays.pol || {}, list: [] };
        if (plan === "frontiersman" && !c.sa[R.ACTS.findIndex((a) => a.id === "fort")]) o.pol = {};
        c.coin += 40;      // a generous purse: this test asks whether the steps can be done, not whether they are cheap
        const want = [].concat((plays.b || []).map((sector) => ({ type: "invest", sector })), plays.orders || [], (plays.acts || []).map((act) => ({ type: "act", act })));
        want.forEach((w) => {
          let q = w;
          if (w.type === "venture") { const v = S.legalOrders(s, id).ventures.filter((x) => x.legal && x.answer.accept)[0]; if (!v) return; q = { type: "venture", with: v.with }; }
          const next = { pol: o.pol, list: o.list.concat([q]) };
          if (S.validateOrders(s, id, next).ok) o.list.push(q);
        });
        const orders = {}; S.ids.forEach((x) => { orders[x] = x === id ? o : S.computerOrders(s, x); });
        s = S.resolveYear(s, orders).state;
        const tr = M.tracks(s, id).filter((x) => x.id === plan)[0]; peak = Math.max(peak, tr.done);
      }
      best = Math.max(best, peak);
    });
    check(best >= 4, "the " + plan + " track should fill from real play (only " + best + " of 5 steps done)");
  });
}

// 3. Goals: three every year, all three reachable together, and judged by fixed rules (the same state always gives the same goals).
{
  let checked = 0;
  ["virginia", "massachusetts", "rhodeisland", "georgia"].forEach((id) => {
    let s = S.newGame(9, { humans: [id] });
    const i = S.ids.indexOf(id);
    while (s.year <= R.YEAR_END) {
      const g = M.goals(s, id);
      check(g.length === 3, id + " " + s.year + " should have three goals (" + g.map((x) => x.text) + ")");
      check(new Set(g.map((x) => x.id)).size === g.length, id + " " + s.year + " has the same goal twice");
      check(JSON.stringify(M.goals(s, id)) === JSON.stringify(g), id + " " + s.year + ": goals should be the same each time they are asked");
      check(g.every((x) => x.text && x.how && x.desk && M.value(s, i, x.key) < x.target), id + " " + s.year + ": a goal must not already be met: " + JSON.stringify(g));
      checked++;
      s = S.resolveYear(s, { [id]: S.planOrders(s, id, PREFS) }).state;
    }
  });
  check(checked === 52, "goals were checked in every year");
  // a broke colony still gets goals it can meet
  const poor = S.newGame(3, { humans: ["georgia"] }); poor.c[S.ids.indexOf("georgia")].coin = 0;
  check(M.goals(poor, "georgia").length >= 2, "a colony with no Coin still gets goals");
}

// 4. Through DolPlay: doing what the goals ask earns the stars; stars and goals are saved; a save from before the mat still opens.
{
  const BOX = {};
  P.configure({ store: { store: (k, v) => { BOX[k] = JSON.stringify(v); }, load: (k, f) => (k in BOX ? JSON.parse(BOX[k]) : f), remove: (k) => { delete BOX[k]; } } });
  P.start("virginia", 7);
  const g = P.goals();
  check(g.list.length === 3 && g.stars === 0 && g.last === null && g.list.every((x) => !x.onTrack), "1763: three goals, none on track, no stars yet");
  // the first goal is a building: build what it names, in a town that takes it
  const sector = R.SECTORS.map((x) => x.id).filter((id) => g.list[0].text.toLowerCase().indexOf(id === "farms" ? "farm" : id === "trading" ? "trading" : id === "fisheries" ? "fishery" : id.slice(0, 4)) >= 0)[0];
  check(!!sector && P.addOrder({ type: "invest", sector }).ok, "the first goal names a building that can be ordered: " + g.list[0].text);
  check(P.goals().list[0].onTrack, "the building goal should show as on track once ordered");
  check(P.plans().length === 6 && P.plans().every((t) => t.after >= 0 && t.after <= 1), "plans() gives six tracks with a marker after the year");
  const r = P.done();
  check(r.ok && r.goals.length === 3 && r.goals[0].done && r.stars === r.goals.filter((x) => x.done).length && r.stars >= 1, "the met goal earns a star: " + JSON.stringify(r.goals));
  check(P.goals().stars === r.stars && P.goals().last.year === 1763 && P.goals().year === 1764, "the stars are kept and last year is remembered");
  P.save(); check(P.load() && P.goals().stars === r.stars, "stars survive a reload");
  // an old save: no goals, no stars, no focus law
  const rec = JSON.parse(BOX["dawn-of-liberty-game"]); delete rec.goals; delete rec.stars;
  const st = JSON.parse(rec.snap); st.c.forEach((c) => { c.pol.length = 13; }); rec.snap = JSON.stringify(st);
  BOX["dawn-of-liberty-game"] = JSON.stringify(rec);
  check(P.load() && P.goals().stars === 0 && P.goals().list.length === 3 && P.focus().current === "none" && P.plans().length === 6, "a save from before the mat opens, with no focus and no stars");
  check(P.done().ok, "and it plays on");
}

// 5. Focus: optional, one plan at a time, each with a bonus and a drawback that really happen; computers never set it.
{
  check(R.FOCUS.length === 7 && R.FOCUS.slice(1).every((f) => f.bonus && f.drawback && Object.keys(f.fx).length >= 2), "six focus choices, each with a bonus and a drawback");
  const at = (focus) => {
    const s = S.newGame(5, { humans: ["virginia"] }); const i = S.ids.indexOf("virginia"); s.c[i].coin = 100; s.c[i].g[1] = 60;
    const o = {}; S.ids.forEach((x) => { o[x] = x === "virginia" ? { pol: focus ? { focus } : {}, list: [] } : S.computerOrders(s, x); });
    return S.resolveYear(s, o).state.c[i];
  };
  const none = at(null);
  const m = at("merchant"); check(m.coin > none.coin && m.con < none.con, "merchant: more Coin, less Contentment");
  const gr = at("grower"); check(gr.pop > none.pop && gr.coin < none.coin, "grower: more people, less Coin");
  const co = at("courtier"); check(co.fav > none.fav && co.pat < none.pat, "courtier: more Favor, less Patriot feeling");
  const pa = at("patriot"); check(pa.pat > none.pat && pa.svc > none.svc && pa.sus > none.sus, "patriot: more feeling and Service, more Suspicion");
  const sm = at("statesman"); check(sm.inf > none.inf && sm.coin < none.coin, "statesman: more Influence, less Coin");
  const fr = at("frontiersman"); check(fr.nt > none.nt && fr.def > none.def && fr.fav < none.fav, "frontiersman: trust and Defense, less Favor");
  let s = S.newGame(5, { humans: [] });
  for (let y = 0; y < 6; y++) s = S.resolveYear(s, {}).state;
  check(s.c.every((c) => c.pol[R.POLICY_KEYS.indexOf("focus")] === 0), "computers never set a focus");
}

// 6. The building goal must be worth chasing (Fun Tester K2): a builder that puts the goal's building first ends within 1 point of one that ignores it.
{
  const T = readFile(ROOT + "/tools/tests/sim.js");      // the plan robots' own builder (buys the best payback first)
  globalThis.IDS = S.ids;
  const buildBest = (0, eval)(T.slice(T.indexOf("function buildBest("), T.indexOf("function planOrdersFor(")) + "; buildBest");
  const play = (chase) => {
    let pts = 0, n = 0;
    for (let sd = 1; sd <= 3; sd++) S.ids.forEach((seat) => {
      let s = S.newGame(sd, { humans: [seat] });
      for (let y = 0; y < 13; y++) {
        const orders = {}; S.ids.forEach((x) => { if (x !== seat) orders[x] = S.computerOrders(s, x); });
        const list = [];
        const g = chase && M.goals(s, seat, orders).filter((q) => q.id.indexOf("build:") === 0)[0];
        const first = g && { type: "invest", sector: g.id.slice(6) };
        if (first && S.validateOrders(s, seat, { pol: {}, list: [first] }).ok) list.push(first);
        buildBest(s, seat, list, {}, 4);
        orders[seat] = { pol: {}, list };
        s = S.resolveYear(s, orders).state;
      }
      pts += S.finalScores(S.finalVote(s, null).state).scores.filter((r) => r.id === seat)[0].total; n++;
    });
    return pts / n;
  };
  const plain = play(false), chasing = play(true);
  print("  builder " + plain.toFixed(1) + ", building-goal chaser " + chasing.toFixed(1));
  check(chasing >= plain - 1, "chasing the building goal should not lose more than 1 point (" + chasing.toFixed(1) + " against " + plain.toFixed(1) + ")");
}

print(problems ? "Dawn of Liberty mat: " + problems + " problem(s)" : "Dawn of Liberty mat: ok");

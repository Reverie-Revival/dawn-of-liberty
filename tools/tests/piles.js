// The seven score piles: Defense counts in every ending, "Score" on a choice is exactly what the engine does, the forecast is sensible,
// the three yearly goals are chosen by points, and every year's scores are kept.
//   jsc tools/tests/piles.js -- "$PWD"
const ROOT = arguments[0] || ".";
["rules-data", "sim", "plans", "data", "play", "actions", "board"].forEach((f) => load(ROOT + "/src/" + f + ".js"));
const R = DolRules, S = DolSim, P = DolPlay;
let problems = 0;
function check(ok, msg) { if (!ok) { problems++; if (problems < 25) print("  BUG: " + msg); } }
const BOX = {};
P.configure({ store: { store: (k, v) => { BOX[k] = JSON.stringify(v); }, load: (k, f) => (k in BOX ? JSON.parse(BOX[k]) : f), remove: (k) => { delete BOX[k]; } } });

// 1. Defense counts in every ending, and the piles add up to the total the standings use.
{
  const s = S.newGame(4, { humans: ["virginia"] }), t = JSON.parse(JSON.stringify(s));
  const i = S.ids.indexOf("virginia");
  t.c[i].def = s.c[i].def + 50;
  Object.keys(R.ENDINGS).forEach((e) => {
    const row = (st) => { st.res = { e: e, y: 0, u: 0, d: 0, b: 0, v: "" }; return S.finalScores(st).scores.filter((r) => r.id === "virginia")[0]; };
    const gain = row(JSON.parse(JSON.stringify(t))).total - row(JSON.parse(JSON.stringify(s))).total;
    check(gain >= 50 * R.LEGACY.defenseAlways - 0.02, e + ": 50 more Defense should count at least " + 50 * R.LEGACY.defenseAlways + " (got " + gain + ")");
  });
  const p = S.piles(s, "virginia"), sum = p.wealth + p.people + p.service + p.influence + p.mission + p.crown + p.defense;
  check(Math.abs(sum - p.total) < 0.1, "the seven piles add up to the total: " + sum + " against " + p.total);
}

// 2. "Score" matches the engine exactly, for every kind of choice, and the forecast only ever shows -3 to 3 arrows.
{
  P.start("virginia", 7);
  P.openAll();
  const kinds = {};
  for (let year = 0; year < 3; year++) {
    const L = P.legal(), choices = [];
    L.invest.filter((x) => x.legal).slice(0, 3).forEach((x) => choices.push({ type: "invest", sector: x.sector }));
    ["muster", "petition", "mission"].forEach((k) => { if (L[k] && L[k].legal) choices.push({ type: k }); });
    L.aid.filter((x) => x.legal).slice(0, 1).forEach((x) => choices.push({ type: "aid", to: "common", amount: x.amount }));
    L.acts.filter((x) => x.legal).forEach((x) => choices.push({ type: "act", act: x.act }));
    L.deals.filter((x) => x.legal && x.answer && x.answer.accept !== false).slice(0, 1).forEach((x) => choices.push({ type: "deal", with: x.with, give: x.give, get: x.get }));
    L.powers.filter((x) => x.legal).forEach((x) => choices.push({ type: "power", road: x.road }));
    choices.push({ key: "tax", value: "high" }, { key: "stance", value: "defy" }, { key: "land", value: "cheap" });
    choices.forEach((c) => {
      const got = P.effect(c, false, { now: true });
      if (!got.ok) return;
      kinds[c.key !== undefined ? "law" : c.type] = true;
      // the engine's own answer: the same year played with and without it
      const run = (withIt) => {
        const d = { pol: {}, list: [] }; if (withIt) { if (c.key !== undefined) d.pol[c.key] = c.value; else d.list.push(c); }
        const state = JSON.parse(BOX["dawn-of-liberty-game"] || "null"), s0 = S.restore(state.snap), me = S.ids.indexOf("virginia");
        const v = S.validateOrders(s0, "virginia", d); if (!v.ok && v.cost > s0.c[me].coin) s0.c[me].coin += Math.ceil(v.cost - s0.c[me].coin) + 1;
        const o = {}; S.ids.forEach((id) => { o[id] = id === "virginia" ? d : S.computerOrders(S.restore(state.snap), id); });
        return S.piles(S.resolveYear(s0, o).state, "virginia");
      };
      P.save();
      const a = run(false), b = run(true);
      Object.keys(a).forEach((k) => check(Math.abs(got.now[k] - (b[k] - a[k])) < 1e-6, "year " + year + " " + JSON.stringify(c) + " " + k + ": shows " + got.now[k] + ", the engine does " + (b[k] - a[k])));
      const full = P.effect(c, false);
      check(full.ok && full.later && Object.keys(full.later).every((k) => Number.isInteger(full.later[k]) && Math.abs(full.later[k]) <= 3), "forecast arrows for " + JSON.stringify(c));
      check(P.effect(c, false, { peek: true }).ok, "an answer is remembered");
    });
    P.done();
  }
  ["invest", "muster", "petition", "act", "law", "mission", "aid", "deal"].forEach((k) => check(kinds[k], "no " + k + " choice was checked"));
  // yearly scores are kept, and survive a save
  const h = P.history();
  check(h.length === 3 && h.every((y) => y.rows.length === 13) && h[0].year === 1763, "one row of thirteen scores a year: " + JSON.stringify(h.map((y) => y.year)));
  check(h[2].rows.filter((r) => r.id === P.player())[0].total === P.standings().mine.total, "the latest history row is the standings");
  P.save(); P.load();
  check(JSON.stringify(P.history()) === JSON.stringify(h), "history survives save and load");
}

// 3. Goals: one helps your weakest pile, one is about a locked card, and each says which pile it feeds.
{
  let doors = 0, piles = 0, years = 0;
  ["virginia", "newjersey", "georgia"].forEach((id) => {
    const s = S.newGame(2, { humans: [id] });
    const g = DolPlans.goals(s, id);
    check(g.length === 3, id + " has three goals");
    years++; doors += g.some((x) => x.cat === "door") ? 1 : 0; piles += g.some((x) => x.cat === "pile") ? 1 : 0;
  });
  check(doors === years && piles === years, "every first year has a weakest-pile goal and a locked-card goal: " + piles + ", " + doors + " of " + years);
}

// 4. A robot that only does the three goals each year finishes in the top half on average (all thirteen colonies, one seed).
{
  let total = 0;
  S.ids.forEach((seat) => {
    let s = S.newGame(1, { humans: [seat] });
    const i = S.ids.indexOf(seat);
    while (s.year <= R.YEAR_END) {
      const ideas = DolPlans.ideas(s, i), mine = { pol: {}, list: [] };
      DolPlans.goals(s, seat).forEach((g) => {
        const x = ideas.filter((c) => g.id === c.id || (g.cat === "door" && g.how === c.text + "."))[0];
        if (!x) return;
        const next = { pol: Object.assign({}, mine.pol), list: mine.list.slice() };
        if (x.order) next.list.push(x.order); if (x.pol) next.pol[x.pol[0]] = x.pol[1];
        if (S.validateOrders(s, seat, next).ok) { mine.pol = next.pol; mine.list = next.list; }
      });
      const o = {}; S.ids.forEach((x) => { o[x] = x === seat ? mine : S.computerOrders(s, x); });
      s = S.resolveYear(s, o).state;
    }
    total += S.finalScores(S.finalVote(s, null).state).scores.filter((r) => r.id === seat)[0].rank;
  });
  check(total / 13 <= 6.5, "a robot that follows the goals should average in the top half, got rank " + (total / 13).toFixed(2));
  print("  following only the goals: average rank " + (total / 13).toFixed(2));
}
print(problems ? "PROBLEMS: " + problems + " BUG(s)" : "Dawn of Liberty piles: ok");

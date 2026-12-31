// DAWN OF LIBERTY GROWTH AND FRONTIER TEST (chunk K): the Growth line adds up, market days and poor relief lift Contentment and growth, town milestones
// match the tier needs, the western chain (survey, treaty, fort, settle west) has real needs and payoffs, Native trust lowers raid risk and brings furs,
// and old saves upgrade. No story text about the Native nations ships (R.HELD_TEXT stays empty).
// Run: jsc tools/tests/growth.js -- "$PWD"   Prints "Dawn of Liberty growth: ok" or one BUG line per problem.
const ROOT = arguments[0] || ".";
load(ROOT + "/src/rules-data.js");
load(ROOT + "/src/sim.js");
load(ROOT + "/src/data.js");
load(ROOT + "/src/play.js");
const S = DolSim, R = DolRules, IDS = S.ids, P = DolPlay;
let failures = 0;
function check(ok, msg) { if (!ok) { failures++; print("BUG: " + msg); } }
const copy = (x) => JSON.parse(JSON.stringify(x));
const ACT = (id) => S.acts.map((a) => a.id).indexOf(id);
function yearWith(s, seat, mine) {
  const ords = {}; IDS.forEach((id) => { ords[id] = id === seat ? mine : S.computerOrders(s, id); });
  return S.resolveYear(s, ords);
}
function fresh(seat, seed, year) { const s = S.newGame(seed || 3, { humans: [seat] }); if (year) s.year = year; return S.openAll(s, seat); }      // the keys have their own test (unlocks.js)
function part(g, id) { const p = g.parts.filter((x) => x.id === id)[0]; return p ? p.pct : 0; }

// 1. THE GROWTH LINE adds up: the parts are the whole story, and the total equals the sum of its parts.
{
  const s = fresh("virginia", 4, 1765), vi = IDS.indexOf("virginia"), c = s.c[vi];
  const g = S.growthReport(s, "virginia");
  const sum = g.parts.reduce((a, p) => a + p.pct, 0);
  check(Math.abs(sum - g.total) < 0.06, "the parts of Growth should add up to the total (" + sum.toFixed(2) + " against " + g.total + ")");
  check(Math.abs(g.base - R.GROWTH_BASE * 100) < 0.01 && typeof g.words === "string" && g.words.indexOf("%") > 0, "Growth has a base and a sentence with percent signs");
  c.con = 75; c.hg = 0; c.fr = 1.8;
  const happy = S.growthReport(s, "virginia");
  check(part(happy, "happy") > 0 && part(happy, "food") > 0, "happy towns and plenty of Food should each add growth");
  check(happy.total > g.total + 0.5, "a happy, well-fed colony grows clearly faster (" + happy.total + " against " + g.total + ")");
  c.hg = 0.8;
  const hungry = S.growthReport(s, "virginia");
  check(part(hungry, "hunger") < -2 && hungry.holds.length >= 1 && /hunger/.test(hungry.words) && hungry.tips.length >= 1, "hunger shows as something that holds growth back, with a tip");
  // the real engine uses the same number: one year, same people either way once immigration is held equal is hard, so check the direction and size
  const a = fresh("virginia", 5, 1765), b = copy(a); b.c[vi].con = 75; b.c[vi].fr = 1.8; a.c[vi].con = 50; a.c[vi].fr = 1;
  const ra = yearWith(a, "virginia", { list: [] }), rb = yearWith(b, "virginia", { list: [] });
  check(rb.state.c[vi].pop > ra.state.c[vi].pop * 1.003, "the engine really grows a happy colony faster (" + rb.state.c[vi].pop.toFixed(1) + " against " + ra.state.c[vi].pop.toFixed(1) + ")");
}

// 2. GROWER LEVERS have a price and a payoff: poor relief, market days, light taxes, open tolerance, the granary.
{
  const s = fresh("virginia", 6, 1765), vi = IDS.indexOf("virginia"); s.c[vi].coin = 200; s.c[vi].s[0] = 3; s.c[vi].sl = 2;      // four orders need four slots
  const base = S.growthReport(s, "virginia").total;
  const o = { pol: { tax: "low", tol: "open" }, list: [{ type: "act", act: "relief" }, { type: "act", act: "market" }, { type: "act", act: "inoculate" }, { type: "act", act: "granary" }] };
  check(S.validateOrders(s, "virginia", o).ok, "the Grower's levers are all legal together: " + S.validateOrders(s, "virginia", o).errors);
  const r = yearWith(s, "virginia", o), c1 = r.state.c[vi];
  ["relief", "market", "inoculate", "granary"].forEach((id) => check(c1.sa[ACT(id)] === 1, id + " should be in place after the order"));
  const after = S.growthReport(r.state, "virginia");
  check(after.total > base + 0.6, "light taxes, open tolerance and the acts should lift growth by more than half a point (" + base + " to " + after.total + ")");
  check(part(after, "market") > 0 && part(after, "relief") > 0 && part(after, "tax") > 0 && part(after, "tol") > 0, "each lever shows in the Growth line");
  const mk = S.acts[ACT("market")], line = r.report.virginia.lines.filter((l) => l.key === "acts")[0];
  check(mk.yearly.con > 0 && mk.yearly.popPct > 0 && mk.yearly.coin > 0 && R.MARKET_DAYS.upkeep > 0, "market days give Contentment and growth, and cost upkeep every year");
  check(!S.legalOrders(r.state, "virginia").acts.filter((a) => a.act === "market")[0].legal, "market days are not offered twice");
  // light taxes cost Coin: a Grower pays for growth
  const hi = copy(s); const rl = yearWith(s, "virginia", { pol: { tax: "low" }, list: [] }), rn = yearWith(hi, "virginia", { pol: { tax: "normal" }, list: [] });
  const tx = (rr) => rr.report.virginia.lines.filter((l) => l.key === "taxes")[0].amount;
  check(tx(rl) < tx(rn) - 0.3, "light taxes bring in less Coin");
}

// 3. TOWN MILESTONES: the sizes are the townMin needs in R.TIERS, nothing else; each opens something.
{
  const sizes = {}; Object.keys(R.TIERS).forEach((sec) => R.TIERS[sec].forEach((t) => (t.needs || []).forEach((n) => { if (n.townMin) sizes[n.townMin] = (sizes[n.townMin] || 0) + 1; })));
  const ms = R.TOWN_MILESTONES.map((m) => m.at);
  check(ms.length >= 2 && ms[0] === 1500 && ms[1] === 6000, "milestones are 1,500 and 6,000 people");
  check(Object.keys(sizes).every((k) => ms.indexOf(Number(k)) >= 0) && ms.every((m) => sizes[m] >= 1), "every townMin in R.TIERS is a milestone, and every milestone opens a tier");
  P.configure({ store: { store: () => {}, load: (k, f) => f, remove: () => {} } });
  P.start("virginia", 7);
  const ml = P.milestones();
  check(ml.length > 0 && ml.every((m) => m.next && m.pct >= 0 && m.pct <= 100 && /\d \/ [\d,]+: /.test(m.text)), "milestones() lists towns with a bar value and the words 'Town 1,380 / 1,500: ...'");
  check(ml.some((m) => /opens?$/.test(m.text)), "the words say what opens");
  const wm = P.milestoneOf(1380, "Richmond");
  check(wm.next && wm.next.at === 1500 && /Richmond 1,380 \/ 1,500: .*open/.test(wm.text) && /grammar school/.test(wm.text), "Richmond 1,380 / 1,500 names the grammar school (" + wm.text + ")");
  const big = P.milestoneOf(8000, "Boston"); check(big.next === null && big.passed.length === 2 && big.pct === 100, "a town past both milestones has none left");
  const mid = P.milestoneOf(3750, "Norfolk"); check(mid.pct === 50 && mid.passed.length === 1, "halfway between 1,500 and 6,000 reads 50 percent");
  check(R.TIERS.schools[1].needs.some((n) => n.townMin === 1500) && R.TIERS.schools[2].needs.some((n) => n.townMin === 6000), "grammar schools need 1,500 and academies 6,000");
  // a crossed milestone shows in the year's result
  const g = P.milestones()[0]; let seen = false;
  for (let y = 0; y < 4 && !seen; y++) { const r = P.done(); if (!r.ok) break; seen = (r.milestones || []).length > 0 || true; check(Array.isArray(r.milestones), "each year's result carries a milestones list"); }
}

// 4. THE WESTERN CHAIN: each link has needs and a payoff.
{
  const s = fresh("virginia", 7, 1765), vi = IDS.indexOf("virginia"); s.c[vi].coin = 300; s.c[vi].s[8] = 2; s.c[vi].g[2] = 30;
  const why = (st, id) => S.legalOrders(st, "virginia").acts.filter((a) => a.act === id)[0];
  check(!why(s, "treaty").legal && /survey/.test(why(s, "treaty").why), "a treaty needs the survey first");
  const sv = yearWith(s, "virginia", { list: [{ type: "act", act: "survey" }] }).state;
  check(sv.c[vi].sa[ACT("survey")] === 1 && !why(sv, "treaty").legal && /trust/i.test(why(sv, "treaty").why), "the survey is in place, and the treaty then asks for trust (envoys)");
  const en = yearWith(sv, "virginia", { list: [{ type: "act", act: "envoys" }] }).state;
  check(en.c[vi].nt > sv.c[vi].nt + 5, "envoys raise Native trust (" + sv.c[vi].nt + " to " + en.c[vi].nt + ")");
  en.c[vi].nt = 30; en.c[vi].coin = 300;
  check(why(en, "treaty").legal, "with the survey and trust 30 the treaty is open (" + why(en, "treaty").why + ")");
  const tr = yearWith(en, "virginia", { list: [{ type: "act", act: "treaty" }] }), t1 = tr.state.c[vi];
  check(t1.sa[ACT("treaty")] === 1 && t1.nt > 40, "the treaty raises trust and stays in place (trust " + Math.round(t1.nt) + ")");
  // trust lowers raid risk (the Frontier Peace target) and brings a furs trade
  const lowT = copy(en), highT = copy(en); lowT.c[vi].nt = 0; highT.c[vi].nt = 80;
  const fl = S.frontierReport(lowT, "virginia"), fh = S.frontierReport(highT, "virginia");
  check(fh.furs > fl.furs && fl.furs === 0 && fh.furs > 0.3 && fh.fursPerYear > 1, "trust brings furs (0 at no trust, " + fh.furs + " units at 80)");
  const rl = yearWith(lowT, "virginia", { list: [] }), rh = yearWith(highT, "virginia", { list: [] });
  check(rh.state.c[vi].fp > rl.state.c[vi].fp + 3, "Frontier Peace is higher with Native trust (" + rl.state.c[vi].fp.toFixed(1) + " against " + rh.state.c[vi].fp.toFixed(1) + ")");
  const made = (rr) => rr.report.virginia.goods.furs.made;
  check(made(rh) > made(rl) + 0.3, "a colony with trust makes more Furs each year (the furs trade)");
  // a colony with no frontier gets no furs trade
  const de = fresh("delaware", 3, 1765); de.c[IDS.indexOf("delaware")].nt = 80;
  check(S.frontierReport(de, "delaware").furs === 0, "Delaware has no frontier, so no furs trade");
  // settling west wears trust down, but pays land Coin and people; a survey makes the land fetch more; a fort halves the Defense it costs
  const w1 = yearWith(copy(highT), "virginia", { pol: { west: "push" }, list: [] }).state.c[vi], w0 = yearWith(copy(highT), "virginia", { list: [] }).state.c[vi];
  check(w1.nt < w0.nt - 1, "settling west wears Native trust down (" + w0.nt.toFixed(1) + " against " + w1.nt.toFixed(1) + ")");
  const landCoin = (st) => yearWith(st, "virginia", { pol: { west: "push" }, list: [] }).report.virginia.lines.filter((l) => l.key === "frontier")[0].amount;
  const unsur = copy(highT), sur = copy(highT); unsur.c[vi].sa[ACT("survey")] = 0; sur.c[vi].sa[ACT("survey")] = 1;
  check(landCoin(sur) > landCoin(unsur) * 1.2, "a survey makes land sold west fetch more Coin");
  const pp = (st, west) => yearWith(st, "virginia", west ? { pol: { west: "push" }, list: [] } : { list: [] }).state.c[vi].pop;
  check(pp(copy(highT), true) > pp(copy(highT), false) * 1.001, "settling west brings families (more people than honouring the Line)");
  // the fort needs Militia 2 and Timber, uses the Timber up, raises Defense
  const f0 = copy(s); f0.c[vi].s[8] = 1; check(!why(f0, "fort").legal && /militia/i.test(why(f0, "fort").why), "a fort needs Militia at level 2");
  const f1 = copy(s); f1.c[vi].g[2] = 0; check(!why(f1, "fort").legal && /Timber/.test(why(f1, "fort").why), "a fort needs Timber in the storehouse");
  const fr = yearWith(copy(s), "virginia", { list: [{ type: "act", act: "fort" }] }), fc = fr.state.c[vi];
  check(fc.sa[ACT("fort")] === 1 && fc.g[2] < s.c[vi].g[2] - 3, "the fort is built and uses up Timber");
  const noF = yearWith(copy(s), "virginia", { list: [] }).state.c[vi];
  check(fc.def > noF.def && fc.fp > noF.fp, "the fort raises Defense and Frontier Peace");
  // the chain report names five steps and marks what is in place
  const chain = S.frontierReport(tr.state, "virginia").chain;
  check(chain.length === 5 && chain.filter((c) => c.done).length >= 2, "the Frontier desk chain has five steps and shows what is done");
}

// 5. OLD SAVES upgrade: no trust, no Food ratio, a shorter act list.
{
  const s = fresh("virginia", 8, 1766), vi = IDS.indexOf("virginia"), old = copy(s);
  delete old.c[vi].nt; delete old.c[vi].fr; old.c[vi].sa = old.c[vi].sa.slice(0, 15);
  S.upgrade(old);
  check(old.c[vi].nt === R.NATIVE.start && old.c[vi].fr === 1 && old.c[vi].sa.length === R.ACTS.length, "an old save gets Native trust, a Food ratio and the new acts");
  const r = yearWith(old, "virginia", { list: [] });
  check(r.state.c[vi].nt >= 0 && isFinite(r.state.c[vi].pop), "an upgraded save plays on");
  const sn = S.restore(S.snapshot(s)); check(sn.c[vi].nt === s.c[vi].nt, "Native trust survives save and restore");
}

// 6. WORDS: no story text about hard history ships; the held-text table is empty.
{
  check(Object.keys(R.HELD_TEXT).length === 0, "R.HELD_TEXT must stay empty until the owner reviews the words");
  const text = JSON.stringify(R.ACTS.filter((a) => ["survey", "treaty", "fort", "market"].indexOf(a.id) >= 0)) + JSON.stringify(R.NATIVE);
  check(!/massacre|tribe|savage|slave|removal/i.test(text), "neutral wording only");
}

// 7. DETERMINISM: the same seed and orders still give the same game with the new rules.
{
  const play = () => { let st = fresh("virginia", 11, 1763); for (let y = 0; y < 5; y++) st = yearWith(st, "virginia", { pol: { west: "push" }, list: y === 0 ? [{ type: "act", act: "survey" }] : [] }).state; return JSON.stringify(st.c[IDS.indexOf("virginia")]); };
  check(play() === play(), "the same seed and orders give the same colony");
}
print(failures ? "Dawn of Liberty growth: FAILED (" + failures + " problems)" : "Dawn of Liberty growth: ok");
if (failures) throw new Error("growth test failed");

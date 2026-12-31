// Powers (R.ROADS): deed, then pay; rungs in order; permanent; no order slot. The Trade road: next year's prices, a route at double, then triple.
//   jsc tools/tests/powers.js -- "$PWD"
const ROOT = arguments[0] || ".";
load(ROOT + "/src/rules-data.js"); load(ROOT + "/src/sim.js");
const S = DolSim, R = S.rules, IDS = S.ids, vi = IDS.indexOf("virginia"), CASH = 1, TRADE = 6, YARD = 4;
let problems = 0;
function check(ok, msg) { if (!ok) { problems++; print("  BUG: " + msg); } }
const copy = (x) => JSON.parse(JSON.stringify(x));
function fresh() { const s = S.newGame(5, { humans: ["virginia"] }); s.c[vi].coin = 1000; return s; }
const ok = (s, o) => S.validateOrders(s, "virginia", o).ok;
const year = (s, o) => S.resolveYear(s, { virginia: o });
const rep = (s) => S.roadReport(s, "virginia", "trade");
const buy = (road, route) => route ? { type: "power", road: road, route: route } : { type: "power", road: road };

// 1. No deed, no Power. With the deed it costs its price, uses no order slot and stays.
{
  const s = fresh();
  check(!ok(s, { list: [buy("trade")] }), "Price Letters needs two swaps");
  s.c[vi].sw = 2; s.c[vi].s[TRADE] = 1;
  check(ok(s, { list: [buy("trade"), { type: "petition" }, { type: "muster" }] }), "a Power should not use another tab's pick");
  const cost = rep(s).rungs[0].cost, a = year(s, { list: [buy("trade")] }).state, b = year(s, { list: [] }).state;
  check(a.c[vi].pw.trade === 1 && b.c[vi].coin - a.c[vi].coin <= cost + 1 && b.c[vi].coin - a.c[vi].coin > 0, "buying should cost the price, less what selling first earns back (" + cost + ", " + (b.c[vi].coin - a.c[vi].coin) + ")");
  check(rep(a).rungs[0].owned && rep(a).rungs[1].next, "rung II should be next");
  const poor = copy(s); poor.c[vi].coin = 1; check(!ok(poor, { list: [buy("trade")] }), "not without the Coin");
  check(S.marketReport(s, vi).every((m) => m.next === null) && S.marketReport(a, vi).every((m) => m.next > 0), "only Price Letters shows next year's prices");
}
// 2. Rungs in order; the route needs a good; the Named route doubles one shipload and counts its years.
{
  const s = fresh(), c = s.c[vi]; c.sw = 2; c.s[TRADE] = 3; c.s[YARD] = 1;
  check(!ok(s, { list: [buy("trade", "cash")] }), "rung I takes no route");
  check(!ok(s, { list: [buy("trade"), buy("trade", "cash")] }), "one pick a year in the Powers tab: a second rung needs an Extra hand");
  c.sl = 1;
  check(ok(s, { list: [buy("trade"), buy("trade", "cash")] }), "with an Extra hand, two rungs in one year, in order");
  check(!ok(s, { list: [buy("trade", "cash"), buy("trade")] }), "not out of order");
  c.pw = { trade: 1 };
  check(!ok(s, { list: [buy("trade")] }) && ok(s, { list: [buy("trade", "cash")] }), "the Named route needs a good");
  const r = year(s, { list: [buy("trade", "cash")] }), plain = year(s, { list: [] });
  const said = r.events.virginia.filter((t) => /route to Britain earned/.test(t))[0];
  check(said, "the route should ship the first autumn");
  const extra = said ? +/earned ([\d.]+) extra/.exec(said)[1] : 0, max = R.SHIPLOAD * 2.2 * R.GOODS[CASH].basePrice * 1.8;
  check(extra > 0 && extra <= max, "one shipload is the cap (" + extra + ")");
  check(r.state.c[vi].ru === 1 && r.state.c[vi].rt[0] === CASH && plain.state.c[vi].ru === 0, "the route's years should be counted");
  // 3. Great route needs three years' use and a slipway.
  const g = copy(r.state); g.c[vi].coin = 1000; g.c[vi].s[YARD] = 3;
  check(!ok(g, { list: [buy("trade", "rum")] }), "not before three years' use");
  g.c[vi].ru = 3;
  check(!ok(g, { list: [buy("trade", "cash")] }), "the second route must be another good");
  check(ok(g, { list: [buy("trade", "timber")] }), "the Great route should open");
  const top = year(g, { list: [buy("trade", "timber")] }).state;
  check(top.c[vi].pw.trade === 3 && top.c[vi].rt.length === 2 && rep(top).rungs.every((x) => x.owned), "both routes should be held");
  // a route to Britain is shut in a boycott you join
  const boy = copy(top); boy.year = 1768;
  check(year(boy, { pol: { boycott: "join" }, list: [] }).events.virginia.some((t) => /route is shut/.test(t)), "a joined boycott should close the road to Britain");
}
// 4. What an order builds toward.
{
  const s = fresh();
  const t = S.buildsToward(s, "virginia", { type: "invest", sector: "trading" });
  check(S.buildsToward(s, "virginia", { type: "mission" }).some((x) => /First extra hand \(Mission steps 1 of 2\)/.test(x.text)), "a Mission step builds toward the first Extra hand");
  s.c[vi].s[TRADE] = 2; s.c[vi].pw = { trade: 1 };
  check(S.buildsToward(s, "virginia", { type: "invest", sector: "trading" }).some((x) => x.done && /Named route \(trading house 3 of 3\)/.test(x.text)), "the last level completes the deed: " + JSON.stringify(t));
}
// 5. Old saves (no Powers fields) upgrade, and computers never buy.
{
  const old = fresh(); old.c.forEach((c) => { delete c.pw; delete c.rt; delete c.ru; delete c.sw; });
  check(rep(old).owned === 0 && old.c[vi].sw === 0 && year(old, { list: [] }).state.c[vi].rt.length === 0, "an old save should upgrade");
  let st = S.newGame(9, { humans: [] });
  for (let y = 0; y < 13; y++) st = S.resolveYear(st, {}).state;
  check(st.c.some((c) => Object.keys(c.pw).length), "computer colonies should buy Powers too (chunk 14)");
}
// 6. Through DolPlay: the draft shows next prices at once, the buy shows as ordered, and What happened announces the deed.
{
  load(ROOT + "/src/data.js"); load(ROOT + "/src/play.js");
  const box = {}; DolPlay.configure({ store: { load: (k, d) => (k in box ? JSON.parse(box[k]) : d), store: (k, v) => { box[k] = JSON.stringify(v); } } });
  DolPlay.start("virginia", 5);
  let told = 0;
  for (let y = 0; y < 3; y++) {
    DolPlay.legal().deals.filter((d) => d.legal && d.answer.accept !== false).slice(0, 2).forEach((d) => DolPlay.addOrder({ type: "deal", with: d.with, give: d.give, get: d.get }));
    told += DolPlay.done().slotNews.filter((t) => /may now buy Price Letters/.test(t)).length;
  }
  check(told === 1, "the deed should be announced once (" + told + ")");
  check(DolPlay.addOrder({ type: "power", road: "trade" }).ok, "Price Letters should go in the draft");
  check(DolPlay.road("trade").rungs[0].ordered && DolPlay.market().every((m) => m.next > 0), "ordered, and next year's prices show at once");
  check(DolPlay.slotsUsed().normal === 0, "a Power uses no slot");
  check(DolPlay.done().slotNews.every((t) => !/may now buy Price Letters/.test(t)) && DolPlay.road("trade").owned === 1, "it should be owned");
}
print("Dawn of Liberty powers: " + (problems ? "FAILED (" + problems + " problems)" : "ok"));
if (problems) throw new Error("powers test failed");

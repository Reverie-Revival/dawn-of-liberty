// Home goods (chunk 4): Timber in every building, the buying limit, the full storehouse, Rum, new-game keep laws, goodUses.
//   jsc tools/tests/goods.js -- "$PWD"
const ROOT = arguments[0] || ".";
["rules-data", "sim", "plans", "data", "play", "actions"].forEach((f) => load(ROOT + "/src/" + f + ".js"));
const R = DolRules, S = DolSim, P = DolPlay, A = DolActions;
let problems = 0;
function check(ok, msg) { if (!ok) { problems++; print("  BUG: " + msg); } }
const copy = (x) => JSON.parse(JSON.stringify(x));
const G = (id) => R.GOODS.findIndex((g) => g.id === id);
const PROV = G("provisions"), TIM = G("timber"), RUM = G("rum"), IMP = G("imports");
const sec = (id) => R.SECTORS.findIndex((s) => s.id === id);
const vi = S.ids.indexOf("virginia");
function game(seed, id) { return S.newGame(seed || 7, { humans: [id || "virginia"] }); }
function year(s, orders) { return S.resolveYear(s, { virginia: orders || { list: [] } }); }

// 1. Every building but the lumber camp takes Timber, bigger ones more.
{
  const want = { farms: 2, plantations: 2, fisheries: 2, lumber: 0, shipyards: 5, mills: 3, trading: 3, schools: 2, militia: 2 };
  R.SECTORS.forEach((s) => check(s.goods[TIM] === want[s.id], s.id + " should take " + want[s.id] + " Timber (base), takes " + s.goods[TIM]));
  const s = game(), q = S.investQuote(s, "virginia", "farms");
  check(q.goods[TIM] === Math.ceil(2 * (1 + R.COST_GROWTH * s.c[vi].s[sec("farms")]) * 1.9235 - 1e-9), "farm Timber is scaled like other goods costs: " + q.goods[TIM]);
}
// 2. The buying limit: (4 + 2 x trading house level) x size; refusals say what to do; the year agrees with the check.
{
  const s = game(), c = s.c[vi];
  c.coin = 2000; c.g = [50, 0, 0, 0, 30, 30];
  const lim = S.buyLimit(s, "virginia").limit;
  check(lim === Math.ceil((4 + 2 * c.s[sec("trading")]) * Math.sqrt(c.pop) / 10 - 1e-9), "buy limit formula: " + lim);
  const list = [];
  let refused = null;
  for (let n = 0; n < 8 && !refused; n++) {
    const next = list.concat([{ type: "invest", sector: "farms" }]), v = S.validateOrders(s, "virginia", { list: next });
    if (v.ok) list.push(next[next.length - 1]); else refused = v;
  }
  check(!!refused && /you can buy only \d+ Timber a year/.test(refused.errors[0]) && /lumber camp/.test(refused.errors[0]) && /trading house/.test(refused.errors[0]), "the refusal says what to do: " + (refused && refused.errors[0]));
  const used = S.buyLimit(s, "virginia", { list }).used.timber;
  check(used > 0 && used <= lim, "used is counted and never over the limit: " + used + " of " + lim);
  const r = year(s, { list }), rep = r.report.virginia.goods.timber;
  check(r.state.c[vi].s[sec("farms")] === c.s[sec("farms")] + list.length, "every accepted building is built (" + list.length + ")");
  check(Math.abs(rep.bought - used) < 0.02, "the year buys what the check counted: " + rep.bought + " vs " + used);
  // goods you have are not bought, so they are outside the limit
  const stocked = copy(s); stocked.c[vi].g[TIM] = 200;
  check(S.validateOrders(stocked, "virginia", { list: list.concat([{ type: "invest", sector: "farms" }]) }).ok, "stored Timber is not limited");
  // food and imports the people use are never limited
  const hungry = game(); hungry.c[vi].g[PROV] = 0; hungry.c[vi].g[IMP] = 0; hungry.c[vi].pop = 3000; hungry.c[vi].coin = 900;
  check(year(hungry).report.virginia.goods.provisions.bought >= 0, "eating is not limited");
  // a bigger trading house raises it
  const big = copy(s); big.c[vi].s[sec("trading")] += 2;
  check(S.buyLimit(big, "virginia").limit > lim, "a trading house raises the limit");
}
// 3. Full storehouse: a year of Food still in store after the autumn adds growth; selling it does not.
{
  const s = game(); s.c[vi].g[PROV] = 60;
  const keep = year(s, { pol: { hold_provisions: "keep" }, list: [] }), sell = year(s, { pol: { hold_provisions: "sell" }, list: [] });
  check(keep.state.c[vi].fs === 1 && sell.state.c[vi].fs === 0, "keep leaves a full storehouse, sell does not");
  check(keep.state.c[vi].pop > sell.state.c[vi].pop, "a full storehouse grows more families");
  check(S.growthReport(keep.state, "virginia").parts.some((p) => p.id === "store" && p.pct > 0), "the growth report names it");
}
// 4. Rum: muster, leader, market days and hosting work without it and clearly better with it; never a block.
{
  const base = game(); base.c[vi].coin = 900; base.c[vi].gw = 9;
  [["muster", (x) => x.def, "def"], ["recruit", (x) => x.inf, "inf"]].forEach(([type, read]) => {
    const dry = copy(base); dry.c[vi].g[RUM] = 0;
    const wet = copy(base); wet.c[vi].g[RUM] = 20;
    const o = { pol: { hold_rum: "keep" }, list: [{ type }] };
    check(S.validateOrders(dry, "virginia", o).ok, type + " must work without Rum");
    const vw = S.validateOrders(wet, "virginia", o);
    check(vw.ok && vw.rum[type] > 0 && S.validateOrders(dry, "virginia", o).rum[type] === 0, type + ": the check knows whether it gets Rum");
    const a = year(wet, o), b = year(dry, o);
    check(read(a.state.c[vi]) > read(b.state.c[vi]), type + " is better with Rum: " + read(a.state.c[vi]) + " vs " + read(b.state.c[vi]));
    check(a.report.virginia.goods.rum.used >= vw.rum[type] && a.report.virginia.goods.rum.ordered === vw.rum[type], type + " takes the Rum the check said (" + a.report.virginia.goods.rum.ordered + ")");
  });
  // the muster job too
  const j = copy(base); j.c[vi].g[RUM] = 20;
  check(S.validateOrders(j, "virginia", { list: [{ type: "job", job: "drill" }] }).rum.muster > 0, "the drill job gets Rum like a muster");
  // buildings take their Rum first, so Rum for a muster can never block a mill
  const m = copy(base); m.c[vi].g = [50, 0, 99, 0, 0, 30];
  const need = S.investQuote(m, "virginia", "mills").goods[RUM];
  m.c[vi].g[RUM] = need;
  const vm = S.validateOrders(m, "virginia", { list: [{ type: "muster" }, { type: "invest", sector: "mills" }] });
  check(vm.ok && vm.rum.muster === 0 && vm.bought[RUM] === 0, "the mill takes the Rum first and the muster still goes ahead");
  // market days every year
  const fair = copy(base); fair.c[vi].sa[R.ACTS.findIndex((a) => a.id === "market")] = 1;
  const wet = copy(fair), dry = copy(fair); wet.c[vi].g[RUM] = 20; dry.c[vi].g[RUM] = 0; dry.c[vi].s[sec("mills")] = 0;
  const w = year(wet, { pol: { hold_rum: "keep" }, list: [] }), d = year(dry, { list: [] });
  check(w.state.c[vi].con > d.state.c[vi].con && w.state.c[vi].inf > d.state.c[vi].inf, "market days are better with Rum");
  // hosting a Congress
  const host = copy(base); host.year = 1765; host.c[vi].inf = 80;
  const h1 = copy(host), h0 = copy(host); h1.c[vi].g[RUM] = 30; h0.c[vi].g[RUM] = 0; h0.c[vi].s[sec("mills")] = 0;
  const o = { pol: { stance: "petition", hold_rum: "keep" }, list: [] }, r1 = year(h1, o), r0 = year(h0, o);
  check(r1.state.c[vi].hs === 1 && r1.state.c[vi].inf - r0.state.c[vi].inf >= R.RUM_USE.host.inf - 0.02, "a hosted Congress is worth more with Rum: " + r1.state.c[vi].inf + " vs " + r0.state.c[vi].inf);
}
// 5. Act Timber (the fort) is counted before buildings, so the check and the year agree.
{
  const s = game(); const c = s.c[vi];
  c.coin = 2000; c.s[sec("militia")] = 2;
  const fort = R.ACTS.find((a) => a.id === "fort"), t = Math.ceil(fort.timber * Math.sqrt(c.pop) / 10 - 1e-9);
  c.g = [50, 0, t, 0, 30, 30];
  const list = [{ type: "invest", sector: "farms" }, { type: "act", act: "fort" }];
  const v = S.validateOrders(s, "virginia", { list });
  check(v.ok && v.bought[TIM] === S.investQuote(s, "virginia", "farms").goods[TIM], "the fort's Timber is set aside, so the farm buys its own");
  const r = year(s, { list });
  check(r.state.c[vi].sa[R.ACTS.indexOf(fort)] === 1, "the fort is built");
}
// 6. New games keep what they need; old saves keep their settings; computers play by the same rules; all deterministic.
{
  const s = game(), PK = R.POLICY_KEYS, mode = (c, id) => c.pol[PK.indexOf("hold_" + id)];
  check(s.c.every((c) => mode(c, "provisions") === 1 && mode(c, "timber") === 1 && mode(c, "rum") === 1 && mode(c, "imports") === 1 && mode(c, "cash") === 0 && mode(c, "furs") === 0), "new games keep Food, Timber, Rum and Imported Goods, and sell the rest");
  const old = copy(s); old.c.forEach((c) => { c.pol = c.pol.slice(0, 7); delete c.fs; });
  S.upgrade(old);
  check(old.c.every((c) => mode(c, "timber") === 0 && c.fs === 0), "an old save keeps selling, as it did");
  const set = copy(s); set.c[vi].pol[PK.indexOf("hold_timber")] = 2;
  check(mode(S.upgrade(set).c[vi], "timber") === 2, "an upgrade leaves a player's laws alone");
  let a = S.newGame(21, { humans: [] });
  const play = () => { let x = copy(S.newGame(21, { humans: [] })), bad = 0, dropped = 0;
    for (let y = 0; y < 13; y++) {
      const o = {}; S.ids.forEach((id) => { o[id] = S.computerOrders(x, id); if (!S.validateOrders(x, id, o[id]).ok) bad++; });
      const r = S.resolveYear(x, o); x = r.state;
      S.ids.forEach((id) => { r.events[id].forEach((t) => { if (/could not buy enough|not accepted/.test(t)) dropped++; }); });
    }
    return { x, bad, dropped }; };
  const one = play(), two = play();
  check(one.bad === 0, "computer orders are always legal (" + one.bad + ")");
  check(one.dropped === 0, "no accepted order is dropped by the buying limit (" + one.dropped + ")");
  check(S.snapshot(one.x) === S.snapshot(two.x), "deterministic");
  check(a.year === R.YEAR_START, "setup");
}
// 7. goodUses and buyLimit, and the words on the cards.
{
  const s = game();
  const u = S.goodUses(s, "virginia", { list: [{ type: "invest", sector: "farms" }, { type: "muster" }] });
  check(Object.keys(u).join() === R.GOODS.map((g) => g.id).join(), "goodUses lists the six goods");
  Object.keys(u).forEach((k) => { const e = u[k]; check(e.have >= 0 && e.made >= 0 && e.spare >= 0 && Math.abs(e.needed - e.by.reduce((t, x) => t + x.units, 0)) < 0.02 && e.by.every((x) => x.what && x.units > 0), "goodUses shape for " + k + ": " + JSON.stringify(e)); });
  check(u.timber.by.some((x) => x.what === "new buildings") && u.rum.by.some((x) => x.what === "the muster") && u.provisions.by.some((x) => /eat/.test(x.what)), "goodUses names who needs what");
  P.start("virginia", 7);
  check(P.goodUses().timber.have >= 0 && P.buyLimit().limit > 0 && P.buyLimit().left.timber === P.buyLimit().limit, "the join passes them on with plain keys");
  const list = A.list({ level: "colony" }), text = (id) => { const e = list.find((x) => x.id === id); return e ? e.pros.join(" ") : ""; };
  check(/Rum/.test(text("muster")) && /Rum/.test(text("act:market")), "muster and market day cards mention Rum");
  check(list.some((x) => x.kind === "invite" && /Rum/.test(x.pros.join(" "))), "the leader card mentions Rum");
}
print(problems ? "Dawn of Liberty goods: " + problems + " problem(s)" : "Dawn of Liberty goods: ok");

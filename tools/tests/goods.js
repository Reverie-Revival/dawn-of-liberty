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
function game(seed, id) { return S.openAll(S.newGame(seed || 7, { humans: [id || "virginia"] }), id || "virginia"); }      // the keys have their own test (unlocks.js)
function year(s, orders) { return S.resolveYear(s, { virginia: orders || { list: [] } }); }

// 1. Every building but the lumber camp takes Timber, bigger ones more.
{
  const want = { farms: 2, plantations: 2, fisheries: 1, lumber: 0, shipyards: 4, mills: 3, trading: 3, schools: 2, militia: 2 };   // fisheries and shipyards eased in chunk 5: a plain builder had fallen to 2% wins
  R.SECTORS.forEach((s) => check(s.goods[TIM] === want[s.id], s.id + " should take " + want[s.id] + " Timber (base), takes " + s.goods[TIM]));
  const s = game(), q = S.investQuote(s, "virginia", "farms");
  check(q.goods[TIM] === Math.ceil(2 * (1 + R.COST_GROWTH * s.c[vi].s[sec("farms")]) * 1.9235 - 1e-9), "farm Timber is scaled like other goods costs: " + q.goods[TIM]);
}
// 2. The buying limit: (4 + 2 x trading house level) x size; refusals say what to do; the year agrees with the check.
{
  const s = game(), c = s.c[vi];
  c.coin = 2000; c.g = [50, 0, 0, 0, 30, 30]; c.sl = 8;     // many buildings in one year need Extra hands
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
    check(a.report.virginia.goods.rum.used >= vw.rum[type] && a.report.virginia.goods.rum.ordered === vw.rum[type] + S.pickGoods(base, "virginia", { type })[RUM], type + " takes the Rum the check said (" + a.report.virginia.goods.rum.ordered + ")");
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
// CHUNK 5: overseas goods.
const CASH = G("cash"), FURS = G("furs");
// 8. London: cash crop from store becomes Imported Goods, no markup, no slot, once a year; the check and the year agree.
{
  const s = game(); const c = s.c[vi]; c.g[CASH] = 30; c.g[IMP] = 0; c.coin = 900;
  const o = { list: [{ type: "london", amount: 10 }] }, v = S.validateOrders(s, "virginia", o);
  check(v.ok && v.london.units > 0, "a London shipment is legal: " + v.errors.join());
  const want = 10 * S.goodPrice(s, "cash") / S.goodPrice(s, "imports");
  check(v.london.units <= want && v.london.units > want * 0.8, "priced at today's prices less the duty: " + v.london.units + " of " + want.toFixed(2));
  check(S.validateOrders(s, "virginia", { pol: { trade: "smuggleLot" }, list: o.list }).london.units > v.london.units, "smuggling pays less duty");
  const r = year(s, o), g = r.report.virginia.goods;
  check(g.cash.ordered === 10 && Math.abs(g.imports.traded - v.london.units) < 0.02, "the year trades what the check said: " + g.imports.traded + " vs " + v.london.units);
  const used = { list: [{ type: "petition" }, { type: "muster" }, { type: "london", amount: 5 }] };
  check(S.validateOrders(s, "virginia", used).ok, "it uses no order slot");
  check(!S.validateOrders(s, "virginia", { list: [{ type: "london", amount: 2 }, { type: "london", amount: 2 }] }).ok, "once a year");
  check(!S.validateOrders(s, "virginia", { list: [{ type: "london", amount: 31 }] }).ok, "only what is in store");
  check(!S.validateOrders(s, "virginia", { list: [{ type: "london", amount: 2.5 }] }).ok, "whole units");
  // usable by a later order in the same draft, even listed after it
  const need = S.investQuote(s, "virginia", "schools").goods[IMP];
  const withSchool = { list: [{ type: "invest", sector: "schools" }, { type: "london", amount: 25 }] };
  const ws = S.validateOrders(s, "virginia", withSchool);
  check(ws.ok && ws.bought[IMP] === 0 && ws.london.units >= need, "the shipment feeds this year's building: " + ws.errors.join() + " bought " + ws.bought[IMP]);
  check(year(s, withSchool).report.virginia.goods.imports.bought < S.legalOrders(s, "virginia").boycottStore.need + 0.01, "and nothing for the school is bought");
  // shut: a boycott you join, and from 1775
  const boy = copy(s); boy.year = 1765;
  check(!S.validateOrders(boy, "virginia", { pol: { boycott: "join" }, list: o.list }).ok, "shut in a boycott you join");
  check(S.validateOrders(boy, "virginia", { pol: { boycott: "no" }, list: o.list }).ok, "open if you stay out");
  const war = copy(s); war.year = 1775;
  check(!S.validateOrders(war, "virginia", o).ok && !S.legalOrders(war, "virginia").london.legal, "shut from 1775");
}
// 9. Imported Goods prepare you: a stocked boycott hurts about half as much; envoys work better with gifts and still go without.
{
  const s = game(); s.year = 1765; s.c[vi].coin = 100;
  const full = copy(s), empty = copy(s); full.c[vi].g[IMP] = 30; empty.c[vi].g[IMP] = 0;
  const o = { pol: { boycott: "join" }, list: [] };
  const loss = (x) => -year(x, o).report.virginia.lines.filter((l) => l.key === "other")[0].amount;
  const lf = S.legalOrders(full, "virginia").boycottStore, le = S.legalOrders(empty, "virginia").boycottStore;
  check(Math.abs(lf.loss - le.loss * (1 - R.BOYCOTT_STORED_CUT)) < 0.01 && le.loss === R.BOYCOTT_INCOME_LOSS, "a stocked joiner loses about half: " + lf.loss + " vs " + le.loss);
  check(year(full, o).state.c[vi].coin > year(empty, o).state.c[vi].coin, "and ends richer");
  const e = game(); e.c[vi].coin = 100;
  const wet = copy(e), dry = copy(e); wet.c[vi].g[IMP] = 30; dry.c[vi].g[IMP] = 0;
  const act = { list: [{ type: "act", act: "envoys" }] };
  check(S.validateOrders(dry, "virginia", act).ok && S.validateOrders(wet, "virginia", act).gifts > 0 && S.validateOrders(dry, "virginia", act).gifts === 0, "envoys never blocked; gifts when in store");
  const a = year(wet, act), b = year(dry, act);
  check(a.state.c[vi].nt > b.state.c[vi].nt && a.state.c[vi].fp > b.state.c[vi].fp, "gifts work better");
}
// 10. Furs win the Crown: honest sales raise Favor, capped, smuggled ones less.
{
  const s = game(3, "virginia"); s.c[vi].g[FURS] = 8; s.c[vi].fav = 0;
  const none = copy(s); none.c[vi].g[FURS] = 0;
  const a = year(s), b = year(none);
  check(a.state.c[vi].fav > b.state.c[vi].fav && a.state.c[vi].ff > 0 && a.state.c[vi].ff <= R.FURS_FAVOR.cap, "selling Furs raises Favor: " + a.state.c[vi].fav + " vs " + b.state.c[vi].fav);
  check(a.events.virginia.some((t) => /Furs sold honestly/.test(t)) && S.favorReport(a.state, "virginia").furs.last > 0, "the year's result and favorReport say so");
  const lots = copy(s); lots.c[vi].g[FURS] = 30;
  check(year(lots).state.c[vi].ff === R.FURS_FAVOR.cap, "capped a year");
  const smug = copy(s); check(year(smug, { pol: { trade: "smuggleLot" }, list: [] }).state.c[vi].ff <= a.state.c[vi].ff, "smuggled Furs never count more");
}
// 11. Favor is worth real points; computers use London and stock up before a boycott they will join.
{
  check(R.LEGACY.favorAlways >= 0.4, "Favor counts in every ending");
  let x = S.newGame(5, { humans: [] }), shipped = 0, bad = 0;
  for (let y = 0; y < 13; y++) {
    const o = {}; S.ids.forEach((id) => { o[id] = S.computerOrders(x, id); if (!S.validateOrders(x, id, o[id]).ok) bad++; shipped += o[id].list.filter((q) => q.type === "london").length; });
    x = S.resolveYear(x, o).state;
  }
  check(shipped > 5 && bad === 0, "computers ship to London, legally (" + shipped + ")");
  P.start("virginia", 7); P.done();
  check(A.list({ level: "colony" }).some((e) => e.kind === "london" && /London/.test(e.label)), "there is a London card");
  P.setPolicy("hold_cash", "keep"); P.done();
  const card = A.list({ level: "colony" }).find((e) => e.kind === "london");
  check(card && card.legal && P.addOrder(card.order).ok && P.slotsUsed().normal === 0 && P.done(), "the card can be ordered and uses no slot: " + (card && card.why));
}
// CHUNK 5: one store-or-ship number per good replaces Sell, Keep, Hold.
// 12. Over 13 years, with a new number for every good every year: have + harvest (and buying, swaps) = used + taken + lost + shipped + stored,
// the store never holds more than the number asked, and Auto, a number and the old laws all come out as they should.
{
  const pick = [0, null, 3, 999, 12, null, 1];
  let off = 0, over = 0, shippedShort = 0;
  [7, 21].forEach((seed) => {
    let x = game(seed);
    for (let y = 0; y < 13; y++) {
      const keep = {}; R.GOODS.forEach((gd, g) => { keep[gd.id] = pick[(y + g + seed) % pick.length]; });
      const r = S.resolveYear(x, { virginia: { keep, list: [] } }), rep = r.report.virginia.goods, c = r.state.c[vi];
      R.GOODS.forEach((gd, g) => {
        const q = rep[gd.id], have = x.c[vi].g[g], stored = c.g[g];
        if (Math.abs(have + q.made + q.bought + q.traded - q.used - q.taken - q.lost - q.sold - stored) > 0.1) off++;
        if (typeof keep[gd.id] === "number" && stored > keep[gd.id] + 0.02) over++;
        if (typeof keep[gd.id] === "number" && q.sold > 0.02 && stored < keep[gd.id] * (1 - R.SPOIL_FOOD - R.RAID_LOSS) - 0.02) shippedShort++;
        if (q.earned < 0 || (q.sold > 0.5 && q.earned <= 0)) off++;
        check(c.kp[gd.id] === keep[gd.id], "the number is remembered for " + gd.id);
      });
      x = r.state;
    }
    check(S.computerOrders(x, "newyork").keep === undefined && x.c[S.ids.indexOf("newyork")].kp === undefined, "computers keep today's settings");
  });
  check(off === 0, "the storehouse adds up every year (" + off + " wrong)");
  check(over === 0, "never more stored than asked (" + over + ")");
  check(shippedShort === 0, "nothing ships while the store is below the number asked (" + shippedShort + ")");
}
// 13. Old laws carry over: sell = the small usual keep (nothing, for cash and furs), keep = Auto, hold = store all that fits. A number beats the law,
// an old-style law order clears the number, and bad numbers are refused.
{
  const s = game(); s.c[vi].g = [30, 30, 30, 8, 8, 8]; s.c[vi].coin = 500;
  const after = (o) => year(s, o).state.c[vi];
  const sell = after({ pol: { hold_cash: "sell", hold_furs: "sell" }, list: [] }), zero = after({ keep: { cash: 0, furs: 0 }, list: [] });
  check(sell.g[CASH] === zero.g[CASH] && sell.g[CASH] < 0.01 && sell.coin === zero.coin, "sell is store 0");
  const kept = after({ pol: { hold_timber: "keep" }, list: [] }), auto = after({ keep: { timber: null }, list: [] });
  check(kept.g[TIM] === auto.g[TIM] && kept.coin === auto.coin, "keep is Auto: " + kept.g[TIM] + " and " + auto.g[TIM]);
  const held = after({ pol: { hold_timber: "hold" }, list: [] }), all = after({ keep: { timber: 999 }, list: [] });
  check(held.g[TIM] === all.g[TIM] && held.coin === all.coin, "hold is store all that fits");
  const num = year(s, { keep: { timber: 2 }, list: [] }).state;
  check(num.c[vi].g[TIM] <= 2.01 && S.goodsReport(num, vi)[TIM].keeps === 2, "the number is in force the next year too");
  check(year(num, { pol: { hold_timber: "hold" }, list: [] }).state.c[vi].kp.timber === undefined, "an old-style law replaces the number");
  check(!S.validateOrders(s, "virginia", { keep: { gold: 1 } }).ok && !S.validateOrders(s, "virginia", { keep: { timber: -1 } }).ok && !S.validateOrders(s, "virginia", { keep: { timber: "all" } }).ok && !S.validateOrders(s, "virginia", { keep: [1] }).ok, "bad numbers are refused");
  check(R.POLICY_KEYS.indexOf("hold_timber") >= 0, "the old laws still exist");
}
// 14. The screen's facts: what the card says is what End the year does, and every town figure adds up to the total.
{
  P.start("virginia", 7); P.done();
  check(P.setKeep("cash", 3).ok && P.setKeep("timber", null).ok && P.draft().keep.cash === 3, "the slider writes a number");
  const rows = P.storehouse(), cash = rows.find((r) => r.good === "cash"), food = rows.find((r) => r.good === "provisions");
  check(rows.length === 6 && rows.every((r) => r.have >= 0 && r.makes >= 0 && r.need >= 0 && r.short >= 0 && r.spare >= 0), "six cards with sensible numbers");
  check(Math.abs(cash.store - Math.min(3, cash.store + cash.ship)) < 0.02 && cash.coin > 0, "the cellar and ship split: " + cash.store + " + " + cash.ship);
  check(food.usedBy.some((u) => u.place === "people"), "Food says the people use it");
  R.GOODS.forEach((gd) => {
    const src = P.goodSources(gd.id), sum = src.towns.reduce((t, x) => t + x.units, 0);
    check(Math.abs(sum - src.total) < 0.06 * (src.towns.length + 1), "town figures add up for " + gd.id + ": " + sum + " of " + src.total);
  });
  P.getMore("provisions").forEach((m) => check(m.units > 0 && m.townName, "a Get more button names a town and a gain"));
  check(P.getMore("provisions").length > 0, "Food can be built");
  P.done();
  check(Math.abs(P.goods().find((g) => g.id === "cash").stock - cash.store) < 0.05, "what stayed is what the card said: " + cash.store);
  P.setPolicy("hold_cash", "sell"); check(P.draft().keep.cash === undefined, "an old-style law clears the draft's number");
}
print(problems ? "Dawn of Liberty goods: " + problems + " problem(s)" : "Dawn of Liberty goods: ok");

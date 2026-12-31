// DAWN OF LIBERTY CROWN AND COLONIES TEST (chunk J): Crown Favor pays (bounty, duty relief, troops, the royal grant, a share of the score),
// joint ventures with a neighbour, Committees of Correspondence, resolves that land softer, the common cause that is not a trap, and old saves.
// Run: jsc tools/tests/crown.js -- "$PWD"   Prints "Dawn of Liberty crown: ok" or one BUG line per problem.
const ROOT = arguments[0] || ".";
load(ROOT + "/src/rules-data.js");
load(ROOT + "/src/sim.js");
const S = DolSim, R = DolRules, IDS = S.ids;
let failures = 0;
function check(ok, msg) { if (!ok) { failures++; print("BUG: " + msg); } }
const copy = (x) => JSON.parse(JSON.stringify(x));
const ACT = (id) => S.acts.map((a) => a.id).indexOf(id);
function yearWith(s, seat, mine, seatOnly) {
  const ords = {}; IDS.forEach((id) => { ords[id] = id === seat ? mine : S.computerOrders(s, id); });
  return S.resolveYear(s, ords);
}
function fresh(seat, seed, year) { const s = S.newGame(seed || 3, { humans: [seat] }); if (year) s.year = year; return S.openAll(s, seat); }      // the keys have their own test (unlocks.js)
function line(r, seat, key) { return r.report[seat].lines.filter((l) => l.key === key)[0]; }

// 1. THE CROWN'S BOUNTY: paid only from Favor 12, on the Timber a colony makes; the ledger shows it as its own line.
{
  const lo = fresh("northcarolina", 5); lo.c[IDS.indexOf("northcarolina")].fav = 8;
  const hi = copy(lo); hi.c[IDS.indexOf("northcarolina")].fav = 35;
  const rl = yearWith(lo, "northcarolina", { list: [] }), rh = yearWith(hi, "northcarolina", { list: [] });
  check(line(rl, "northcarolina", "bounty").amount === 0, "no bounty below Favor 12");
  check(line(rh, "northcarolina", "bounty").amount > 1, "a bounty should be paid at Favor 35 (got " + line(rh, "northcarolina", "bounty").amount + ")");
  const f = S.favorReport(hi, "northcarolina"); check(f.bountyTimber > 0 && f.bountyCash > 0 && f.cashColony, "North Carolina at Favor 35 gets the Timber and cash-crop bounty");
  const fv = S.favorReport(fresh("virginia", 5), "virginia"); check(fv.cashColony === false && fv.tiers.filter((t) => t.id === "cash")[0].applies === false, "the cash-crop bounty does not apply to Virginia");
}

// 2. DUTY RELIEF and TROOPS: a colony in good standing keeps more of its enumerated goods, and British troops lift Frontier Peace and Defense but cool Patriot feeling.
{
  const base = fresh("virginia", 4, 1766); const vi = IDS.indexOf("virginia");
  base.c[vi].s[1] = 4; base.c[vi].fav = 5;
  const good = copy(base); good.c[vi].fav = 60;     // (Favor is judged after the year's own change, so start well above 40)
  const rb = yearWith(base, "virginia", { list: [] }), rg = yearWith(good, "virginia", { list: [] });
  const taken = (r) => -r.report.virginia.lines.filter((l) => l.key === "dutyGoods")[0].amount;
  check(taken(rg) < taken(rb) * 0.75, "duty relief should cut the goods Britain takes (" + taken(rg) + " against " + taken(rb) + ")");
  check(rg.state.c[vi].fp > rb.state.c[vi].fp && rg.state.c[vi].def > rb.state.c[vi].def, "British troops should lift Frontier Peace and Defense");
  const patB = rb.state.c[vi].pat, patG = rg.state.c[vi].pat;
  check(patG < patB, "a colony loyal enough for troops should have less Patriot feeling (" + patG + " against " + patB + ")");
}

// 3. THE ROYAL GRANT: needs Favor 20 and Goodwill, spends both, pays Coin now and rents, opens the top tier; the Crown may veto when Suspicion is high.
{
  const s = fresh("virginia", 6, 1766), vi = IDS.indexOf("virginia"); s.c[vi].fav = 12; s.c[vi].gw = 5; s.c[vi].coin = 100;
  check(!S.validateOrders(s, "virginia", { list: [{ type: "act", act: "grant" }] }).ok, "the grant should be refused below Favor 20");
  s.c[vi].fav = 36; s.c[vi].sus = 8;
  const L = S.legalOrders(s, "virginia"), g = L.acts.filter((a) => a.act === "grant")[0];
  check(g && g.legal, "the grant should be offered at Favor 36 (" + (g && g.why) + ")");
  s.c[vi].s[1] = 5; s.c[vi].coin = 300;
  check(!S.legalOrders(s, "virginia").invest.filter((e) => e.sector === "plantations")[0].legal, "plantations level 6 needs the grant first");
  const r = yearWith(s, "virginia", { list: [{ type: "act", act: "grant" }] }), c1 = r.state.c[vi];
  check(c1.sa[ACT("grant")] === 1 && c1.gw < s.c[vi].gw && c1.fav < 36 * R.FAVOR_KEEP, "the grant is in place and cost Goodwill and Favor");
  check(S.legalOrders(r.state, "virginia").invest.filter((e) => e.sector === "plantations")[0].legal, "the grant opens plantations level 6");
  const poor = copy(s); poor.c[vi].gw = 1;
  check(!S.validateOrders(poor, "virginia", { list: [{ type: "act", act: "grant" }] }).ok, "the grant should need Goodwill");
  const hot = copy(s); hot.c[vi].sus = 60; const rv = yearWith(hot, "virginia", { list: [{ type: "act", act: "grant" }] });
  check(rv.state.c[vi].sa[ACT("grant")] === 0, "the Crown strikes the grant down when Suspicion is above 40");
}

// 4. FAVOR COUNTS IN THE SCORE in every ending, at a real weight (chunk 5: it was 0.04 a point; now 0.5, so the Crown's road can win).
{
  const s = fresh("virginia", 8), vi = IDS.indexOf("virginia");
  for (let y = 0; y < 13; y++) { const o = {}; IDS.forEach((id) => { o[id] = S.computerOrders(s.year === undefined ? s : s, id); }); break; }
  let st = S.newGame(8, { humans: [] }); for (let y = 0; y < 13; y++) { const o = {}; IDS.forEach((id) => { o[id] = S.computerOrders(st, id); }); st = S.resolveYear(st, o).state; }
  const a = copy(st), b = copy(st); a.c[vi].fav = 10; b.c[vi].fav = 40;
  const fa = S.finalScores(S.finalVote(a, null).state).scores.filter((r) => r.id === "virginia")[0], fb = S.finalScores(S.finalVote(b, null).state).scores.filter((r) => r.id === "virginia")[0];
  const gain = fb.total - fa.total;
  check(fb.favor > fa.favor && gain > 0.5 && gain > 12 && gain < 22, "30 more Favor should add about 15 points in any ending (got " + gain.toFixed(2) + ")");
}

// 5. JOINT VENTURES: neighbours only, two at most, both pay and both gain, a computer answers by the published rule, a person must send the same order.
{
  const s = fresh("virginia", 9, 1766), vi = IDS.indexOf("virginia"), mi = IDS.indexOf("maryland"); s.c[vi].coin = 80; s.c[mi].coin = 60; s.c[vi].g[2] = 10; s.c[mi].g[2] = 10;
  check(!S.validateOrders(s, "virginia", { list: [{ type: "venture", with: "georgia" }] }).ok, "a venture with a colony that is not a neighbour is refused");
  check(S.validateOrders(s, "virginia", { list: [{ type: "venture", with: "maryland" }] }).ok, "a venture with Maryland is allowed");
  const L = S.legalOrders(s, "virginia"); check(L.ventures.length === R.NEIGHBOURS.virginia.length && L.ventures.every((v) => v.answer && typeof v.answer.text === "string"), "every neighbour gets a card with its answer");
  check(S.ventureAnswer(s, "virginia", "maryland").accept === true, "Maryland, with Coin to spare, would accept");
  const poor = copy(s); poor.c[mi].coin = 6;
  check(S.ventureAnswer(poor, "virginia", "maryland").accept === false && /cannot pay/.test(S.ventureAnswer(poor, "virginia", "maryland").text), "a poor neighbour refuses and says why");
  const r = yearWith(s, "virginia", { list: [{ type: "venture", with: "maryland" }] }), a = r.state.c[vi], b = r.state.c[mi];
  check(a.jv.indexOf(mi) >= 0 && b.jv.indexOf(vi) >= 0, "both colonies record the venture");
  const none = yearWith(s, "virginia", { list: [] }).state.c[vi];
  check(a.gw > none.gw && a.inf > none.inf, "the venture raises Goodwill and Influence");
  const again = S.validateOrders(r.state, "virginia", { list: [{ type: "venture", with: "maryland" }] }); check(!again.ok, "the same venture cannot be made twice");
  const full = copy(s); full.c[vi].jv = [mi, IDS.indexOf("northcarolina")]; check(!S.validateOrders(full, "virginia", { list: [{ type: "venture", with: "maryland" }] }).ok, "only two joint ventures at a time");
  const refused = yearWith(poor, "virginia", { list: [{ type: "venture", with: "maryland" }] }).state.c[vi]; check(refused.jv.length === 0, "a refusing neighbour means no venture (and no cost beyond nothing)");
  // two people: only a matching pair of orders makes it happen
  const two = S.newGame(9, { humans: ["virginia", "maryland"] }); two.year = 1766; S.openAll(two, "virginia"); S.openAll(two, "maryland"); two.c[vi].coin = 80; two.c[mi].coin = 80;
  const lone = yearWith(two, "virginia", { list: [{ type: "venture", with: "maryland" }] }); check(lone.state.c[vi].jv.length === 0, "a person's neighbour must send the same venture");
  const o2 = {}; IDS.forEach((id) => { o2[id] = S.computerOrders(two, id); }); o2.virginia = { list: [{ type: "venture", with: "maryland" }] }; o2.maryland = { list: [{ type: "venture", with: "virginia" }] };
  const pair = S.resolveYear(two, o2).state; check(pair.c[vi].jv.length === 1 && pair.c[mi].jv.length === 1, "matching orders from two people make the venture");
  // the yearly yield
  const y1 = yearWith(r.state, "virginia", { list: [] }); check(line(y1, "virginia", "acts").amount > 0, "a venture pays Coin every year");
}

// 6. COMMITTEES OF CORRESPONDENCE: from 1772, with a tally; each one makes the others worth more.
{
  const s = fresh("massachusetts", 3, 1771), mi = IDS.indexOf("massachusetts");
  check(!S.validateOrders(s, "massachusetts", { list: [{ type: "act", act: "committee" }] }).ok, "no Committee before 1772");
  s.year = 1772; s.c[mi].coin = 50;
  check(S.validateOrders(s, "massachusetts", { list: [{ type: "act", act: "committee" }] }).ok, "a Committee is allowed in 1772");
  const L = S.legalOrders(s, "massachusetts"); check(L.committees.of === 13 && L.committees.count === S.committeeCount(s), "the tally is part of the legal list");
  const alone = yearWith(s, "massachusetts", { list: [{ type: "act", act: "committee" }] });
  const more = copy(s); ["pennsylvania", "newyork", "southcarolina"].forEach((id) => { more.c[IDS.indexOf(id)].sa[ACT("committee")] = 1; });
  const withMany = yearWith(more, "massachusetts", { list: [{ type: "act", act: "committee" }] });
  check(withMany.state.c[mi].inf > alone.state.c[mi].inf + 0.1, "more Committees should be worth more Influence (" + withMany.state.c[mi].inf + " against " + alone.state.c[mi].inf + ")");
  check(withMany.state.un > alone.state.un, "more Committees should add Unity");
  check(S.committeeCount(withMany.state) === S.committeeCount(alone.state) + 3, "the tally counts every colony with a Committee");
}

// 7. RESOLVES LAND SOFTER EACH TIME; THE CROWN HOUNDS A DEFIANT COLONY'S FRIENDS.
{
  const s = fresh("virginia", 2, 1766), vi = IDS.indexOf("virginia"); s.c[vi].coin = 60;
  const first = yearWith(s, "virginia", { list: [{ type: "act", act: "resolves" }] }).state.c[vi].inf - yearWith(s, "virginia", { list: [] }).state.c[vi].inf;
  const again = copy(s); again.c[vi].rv = 4;
  const later = yearWith(again, "virginia", { list: [{ type: "act", act: "resolves" }] }).state.c[vi].inf - yearWith(again, "virginia", { list: [] }).state.c[vi].inf;
  check(first > 0.3 && later < first * 0.6, "resolves passed before should land softer (" + later.toFixed(2) + " against " + first.toFixed(2) + ")");
  const calm = copy(s), hot = copy(s); calm.c[vi].sus = 10; hot.c[vi].sus = 55;
  const sv = (st) => yearWith(st, "virginia", { list: [{ type: "recruit" }] }).state.c[vi].inf;
  check(sv(hot) < sv(calm), "a very suspected colony gains less Influence");
}

// 8. THE COMMON CAUSE IS NOT A TRAP: 10 Coin buys more Service than the old rule and a little Unity.
{
  const s = fresh("virginia", 2, 1766), vi = IDS.indexOf("virginia"); s.c[vi].coin = 60;
  const aid = yearWith(s, "virginia", { list: [{ type: "aid", to: "common", amount: 10 }] }), none = yearWith(s, "virginia", { list: [] });
  const svc = aid.state.c[vi].svc - none.state.c[vi].svc; check(Math.abs(svc - 10 * R.AID_SERVICE / Math.max(R.LABOUR_MIN, Math.min(R.LABOUR_MAX, Math.sqrt(s.c[vi].pop) / 10))) < 0.05, "10 Coin of aid earns Service by the published rate (got " + svc.toFixed(2) + ")");
  check(aid.state.un > none.state.un, "aid adds Unity");
}

// 9. OLD SAVES: a game saved before this chunk (no ventures, no resolves count, a shorter act list) upgrades and plays on.
{
  const s = S.newGame(7, { humans: ["virginia"] }), old = copy(s);
  old.c.forEach((c) => { delete c.jv; delete c.rv; c.sa = c.sa.slice(0, R.ACTS.length - 2); });
  const r = yearWith(old, "virginia", { list: [] });
  check(!r.error && r.state.c[0].jv && r.state.c[0].sa.length === R.ACTS.length && r.state.c[0].rv === 0, "an old save should be padded and play on");
  check(S.legalOrders(old, "virginia").ventures.length === R.NEIGHBOURS.virginia.length, "an old save can be asked for ventures");
}

// 11. OPPOSITES (Fun Tester, chunks I to K): pushing west stops Favor rising and the calm that obeying brings; with strict land the newcomers stay away;
// a muster costs Favor; Coin counts for less in Wealth while prices are high.
{
  const s = fresh("virginia", 4, 1766), vi = IDS.indexOf("virginia"); s.c[vi].coin = 80; s.c[vi].fav = 10; s.c[vi].sus = 30;
  const home = yearWith(s, "virginia", { pol: { stance: "comply" }, list: [{ type: "petition" }] }).state.c[vi];      // the same petition both times, so only the west differs
  const west = yearWith(s, "virginia", { pol: { stance: "comply", west: "push" }, list: [{ type: "petition" }] }).state.c[vi];
  check(home.fav > 10 && west.fav <= 10 * R.FAVOR_KEEP + 1e-9, "Favor cannot rise while pushing west (" + west.fav + ")");
  check(west.sus > home.sus + R.WEST_SUSPICION, "obeying should not calm Britain while pushing west");
  const open = yearWith(s, "virginia", { pol: { west: "push" }, list: [] }).state.c[vi], strict = yearWith(s, "virginia", { pol: { west: "push", land: "strict" }, list: [] }).state.c[vi];
  check(strict.ap <= open.ap - R.WEST_APPEAL, "strict land sales lose the western newcomers");
  const calm = yearWith(s, "virginia", { list: [] }).state.c[vi], drill = yearWith(s, "virginia", { list: [{ type: "muster" }] }).state.c[vi];
  check(drill.fav < calm.fav, "a muster costs Crown Favor");
  const cheap = copy(s), dear = copy(s); dear.c[vi].pl = 200;
  check(S.wealthValue(dear.c[vi], dear) < S.wealthValue(cheap.c[vi], cheap) - 30, "Coin counts for less while prices are high");
}

// 10. Computers form Committees and keep playing legal games (the robot test plays whole games; here just the tally across a computers-only game).
{
  let st = S.newGame(5, { humans: [] }); let maxTally = 0;
  for (let y = 0; y < 13; y++) { const o = {}; IDS.forEach((id) => { o[id] = S.computerOrders(st, id); }); st = S.resolveYear(st, o).state; maxTally = Math.max(maxTally, S.committeeCount(st)); }
  check(maxTally >= 1, "at least one computer colony should form a Committee by 1775");
}

print(failures ? "Dawn of Liberty crown: FAILED (" + failures + " problems)" : "Dawn of Liberty crown: ok");
if (failures) throw new Error("crown test failed");

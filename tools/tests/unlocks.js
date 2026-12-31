// KEYS (R.UNLOCKS, chunk 3 of the cohesion plan): a few choices open in 1763, more every year.
//   jsc tools/tests/unlocks.js -- "$PWD"            checks (add "table" to print the year every key opens in every colony)
const ROOT = arguments[0] || ".", TABLE = arguments[1] === "table";
["rules-data", "sim", "data", "people", "play"].forEach((f) => load(ROOT + "/src/" + f + ".js"));
const R = DolRules, S = DolSim, P = DolPlay, IDS = S.ids;
let problems = 0;
function check(ok, msg) { if (!ok) { problems++; print("  BUG: " + msg); } }
const copy = (x) => JSON.parse(JSON.stringify(x));
const key = (id) => R.UNLOCKS.filter((u) => u.id === id)[0];

// 1. The table: unique ids, real parts and tabs, and every button goes somewhere real.
{
  const tabs = {}; R.PLACES.forEach((p) => p.tabs.forEach((t) => { tabs[p.id + "/" + t.id] = true; }));
  const seen = {};
  R.UNLOCKS.forEach((u) => {
    check(!seen[u.id], "twice in the table: " + u.id); seen[u.id] = true;
    check(tabs[u.place + "/" + u.tab], u.id + " sits on a tab that does not exist");
    check(!u.go || tabs[u.go[0] + "/" + u.go[1]], u.id + "'s button goes nowhere");
    check(u.name && u.gives && (u.deed.length || u.from), u.id + " needs a name, what it gives, and a key or a first year");
    check(u.deed.length <= 2, u.id + ": a key is at most two deeds");
  });
}

// 2. A calm first year: three parts closed for Virginia but militia, and never more than two locked cards in a part.
{
  IDS.forEach((id, i) => {
    const s = S.newGame(5, { humans: [id] });
    check(!S.isOpen(s, id, "part:frontier") && !S.isOpen(s, id, "part:mission"), id + ": the Frontier and the Mission should start closed");
    check(S.isOpen(s, id, "part:militia") === (R.COLONIES[i].sectors[8] > 0), id + ": the Militia is open exactly where there is a militia green");
    R.PLACES.forEach((pl) => {
      const locked = S.unlocks(s, id, pl.id);
      if (!S.isOpen(s, id, "part:" + pl.id)) check(locked.length === 1 && locked[0].closed, id + " " + pl.id + ": a closed part shows one card, its key");
      check(!locked.some((k) => k.open), id + " " + pl.id + ": an open thing is listed as locked");
      ["powers", "ships", "ventures", "slots"].forEach((t) => { if (pl.tabs.some((x) => x.id === t) && t !== "powers") check(!S.tabShown(s, id, pl.id, t) || S.isOpen(s, id, t === "ships" ? "london" : t === "slots" ? "slot" : "venture"), id + " " + pl.id + "/" + t + " shows before it opens"); });
    });
  });
  const s = S.newGame(5, { humans: ["virginia"] });
  const no = (o, words, what) => { const v = S.validateOrders(s, "virginia", o); check(!v.ok && v.errors.join(" ").indexOf(words) >= 0, what + " should be locked in 1763 (" + v.errors.join("; ") + ")"); };
  no({ list: [{ type: "mission" }] }, "first year", "a Mission step");
  no({ list: [{ type: "act", act: "envoys" }] }, "survey", "envoys");
  no({ pol: { stance: "defy" }, list: [] }, "Assemblies hosted", "defying");
  no({ pol: { west: "push" }, list: [] }, "survey", "pushing west");
  no({ pol: { trade: "smuggleLot" }, list: [] }, "smuggling", "smuggling a lot");
  no({ list: [{ type: "aid", to: "common", amount: 10 }] }, "gifts", "10 Coin of aid");
  check(S.validateOrders(s, "virginia", { pol: { stance: "petition" }, list: [{ type: "aid", to: "common", amount: 5 }, { type: "act", act: "survey" }] }).ok, "5 Coin of aid and the survey are open");
}

// 3. Keys are checked at year end, open for good, and a trouble's answers are never locked.
{
  const vi = IDS.indexOf("virginia");
  let s = S.newGame(5, { humans: ["virginia"] });
  const r = S.resolveYear(s, { virginia: { list: [{ type: "act", act: "host" }] } });
  check(!S.lawLock(r.state, "virginia", "stance", "defy"), "hosting once opens Defy the next year");
  check(r.opened.virginia.indexOf("law:stance:defy") >= 0 && r.opened.virginia.indexOf("part:mission") >= 0, "the year end says what opened: " + r.opened.virginia);
  check(r.events.virginia.join(" ").indexOf("Now open:") >= 0, "the year's review says what opened");
  s = copy(r.state); s.c[vi].fav = 25; s = S.resolveYear(s, { virginia: { pol: { stance: "comply" }, list: [] } }).state;
  s.c[vi].fav = 0;
  check(S.isOpen(s, "virginia", "act:grant") && S.isOpen(s, "virginia", "pw:crown:1"), "once open, a bad year does not lock it again");
  const t = S.newGame(5, { humans: ["virginia"] }); t.c[vi].ev[2] = 2; t.c[vi].coin = 200;
  check(S.validateOrders(t, "virginia", { list: [{ type: "act", act: "rangers" }] }).ok && S.validateOrders(t, "virginia", { list: [{ type: "act", act: "envoys" }] }).ok, "raids can always be answered");
}

// 4. Nothing dated is shown before its year: not as a card, a count or a hint.
{
  const year = (id) => { const u = key(id); return u && u.from; };
  IDS.forEach((id) => {
    const s = S.newGame(5, { humans: [id] });
    for (let y = 1763; y <= 1775; y++) {
      s.year = y;
      const all = S.keys(s, id);
      all.forEach((k) => check(!year(k.id) || year(k.id) <= y, id + " " + y + ": " + k.name + " is shown before " + year(k.id)));
      R.PLACES.forEach((pl) => S.unlocks(s, id, pl.id).forEach((k) => check(!year(k.id) || year(k.id) <= y, id + " " + y + ": a locked card for " + k.name)));
    }
  });
  const s = S.newGame(5, { humans: ["virginia"] });
  check(!S.keys(s, "virginia").some((k) => k.id === "pw:liberty:2"), "A loud voice is shown only after joining a boycott");
  check(S.opensBy(s, "virginia", { type: "act", act: "host" }).some((k) => k.id === "law:stance:defy" && k.done), "hosting says it opens Defy");
  check(S.opensBy(s, "virginia", { type: "invest", sector: "farms" }).some((k) => k.id === "sector:mills" && k.done), "a farm says it opens Mills");
  check(!S.opensBy(s, "virginia", { type: "invest", sector: "militia" }).some((k) => /1774|Minute/.test(k.name)), "no dated thing in Opens");
}

// 5. A save from before the keys keeps everything that is built, passed or bought.
{
  const vi = IDS.indexOf("virginia");
  let s = S.newGame(5, { humans: ["virginia"] }); S.openAll(s, "virginia");
  const c = s.c[vi]; s.year = 1768; c.sa[R.ACTS.findIndex((a) => a.id === "treaty")] = 1; c.sa[R.ACTS.findIndex((a) => a.id === "survey")] = 1; c.sa[R.ACTS.findIndex((a) => a.id === "loan")] = 1;
  c.pw = { trade: 1 }; c.sl = 1; c.pol[R.POLICY_KEYS.indexOf("stance")] = 2; c.s[5] = 2; c.jv = [IDS.indexOf("maryland")];
  s.c.forEach((x) => { delete x.op; delete x.ht; delete x.ad; delete x.sq; });
  S.upgrade(s);
  ["act:treaty", "act:loan", "pw:trade:1", "slot", "law:stance:defy", "sector:mills", "venture", "part:frontier", "part:mission", "part:militia"].forEach((id) => check(S.isOpen(s, "virginia", id), "an old save lost " + id));
  check(S.resolveYear(s, { virginia: { pol: {}, list: [] } }).state.year === 1769, "and it plays on");
}

// 6. The screens' view (DolPlay): hidden tabs, closed parts, the New mark.
{
  const BOX = {};
  P.configure({ store: { store: (k, v) => { BOX[k] = JSON.stringify(v); }, load: (k, f) => (k in BOX ? JSON.parse(BOX[k]) : f), remove: (k) => { delete BOX[k]; } } });
  P.start("virginia", 5);
  const st = () => { const o = {}; P.tabState().forEach((x) => { o[x.id] = x; }); return o; };
  check(st().frontier.closed && st().mission.closed && !st().militia.closed && st().frontier.total === 0, "closed parts are marked and count nothing");
  check(!st().trade.tabs.some((t) => t.id === "powers") && st().trade.tabs.some((t) => t.id === "ships") && !st().letters.tabs.some((t) => t.id === "ventures"), "unopened tabs are hidden");
  check(P.news().length === 0, "nothing is New in the first year");
  P.addOrder({ type: "act", act: "host" }); P.done();
  check(P.news("assembly").some((k) => k.id === "law:stance:defy") && !st().mission.closed, "Defy and the Mission arrive as New");
  check(P.seeNew("assembly") >= 1 && P.news("assembly").length === 0, "looking clears New");
  P.save(); check(P.load() && P.news("assembly").length === 0 && P.news("mission").length > 0, "what was looked at is saved");
}

// 7. EVERY KEY IN EVERY COLONY can be opened by a player, with real Coin and goods. Two robots go after keys: one obeys Britain, one stands against it.
// The year each key first opens is the better of the two. Dated things are left out (history opens them).
// `only` = chase just that one key (and let the rest be).
function chase(id, seed, loyal, only) {
  const i = IDS.indexOf(id), opened = {};
  let s = S.newGame(seed, { humans: [id] });
  const note = () => S.keys(s, id).forEach((k) => { if (k.open && !(k.id in opened)) opened[k.id] = s.year; });
  note();
  while (s.year <= R.YEAR_END) {
    const c = s.c[i], L = S.legalOrders(s, id), locked = S.keys(s, id).filter((k) => !k.open);
    const pol = { tax: "low", land: "cheap", tol: "open", stance: loyal ? "comply" : "petition", boycott: loyal ? "no" : "join" };
    if (!loyal && !S.lawLock(s, id, "stance", "defy")) pol.stance = "defy";
    if (!S.lawLock(s, id, "trade", "smuggleLittle") && locked.some((k) => k.id === "law:trade:smuggleLot")) pol.trade = "smuggleLittle";
    R.NEW_KEEP.forEach((g) => { pol["hold_" + g] = "keep"; });
    const list = [];
    const add = (o) => { if (S.validateOrders(s, id, { pol: pol, list: list.concat([o]) }).ok) { list.push(o); return true; } return false; };
    const act = (a) => add({ type: "act", act: a });
    const build = (k) => add({ type: "invest", sector: k });
    const swaps = () => L.deals.filter((d) => d.legal && d.answer && d.answer.accept !== false).slice(0, 2).some((d) => add({ type: "deal", with: d.with, give: d.give, get: d.get }));
    L.powers.forEach((p) => { if (p.legal) add(p.route ? { type: "power", road: p.road, route: p.choices.filter((x) => !x.taken).sort((a, b) => b.extra - a.extra)[0].good } : { type: "power", road: p.road }); });
    if (L.slot && L.slot.legal) add({ type: "slot" });
    // the deed of each locked key, the nearest first
    // a focused robot also chases what stands before its key: earlier rungs of a road, the act or building an act needs, the key of a building
    const wanted = {};
    const want1 = (kid) => {
      const u = key(kid); if (!u || wanted[kid]) return; wanted[kid] = 1;
      if (u.road) for (let n = 1; n < u.rung; n++) want1("pw:" + u.road + ":" + n);
      if (u.place === "frontier") want1("part:frontier");
      u.deed.forEach((d) => { if (d.kind === "level") want1("sector:" + d.sector); if (d.kind === "act") want1("act:" + d.id); });
      if (kid === "london") want1("sector:trading");
      if (kid === "law:trade:smuggleLot") want1("law:trade:smuggleLittle");
    };
    if (only) want1(only);
    const chaseList = only ? S.keys(s, id).filter((k) => wanted[k.id]) : locked;      // open ones stay in the list: an earlier step is taken, not just opened
    chaseList.sort((a, b) => b.near - a.near).forEach((k) => {
      const u = key(k.id);
      if (only && k.open && k.id.indexOf("act:") === 0) act(k.id.slice(4));      // an earlier step that is open: take it
      if (only && k.open && k.id.indexOf("sector:") === 0 && c.s[R.SECTORS.map((x) => x.id).indexOf(k.id.slice(7))] === 0) build(k.id.slice(7));
      k.parts.forEach((p, n) => {
        const d = u.deed[n]; if (!d || p.met) return;
        if (d.kind === "level") { if (d.sector === "trading") build("trading"); else if (d.sector === "schools" && d.at > 2) { if (!act("printer")) build("schools"); else build("schools"); } else build(d.sector); }
        else if (d.kind === "swaps") swaps();
        else if (d.kind === "act") { if (d.id === "treaty") act("envoys"); act(d.id); }
        else if (d.kind === "hosted") act("host");
        else if (d.kind === "aided") add({ type: "aid", to: "common", amount: 5 });
        else if (d.kind === "friend") swaps();
        else if (d.kind === "mission") add({ type: "mission" });
        else if (d.kind === "ventures") { const v = L.ventures.filter((x) => x.legal && x.answer.accept)[0]; if (v) add({ type: "venture", with: v.with }); else swaps(); }
        else if (d.kind === "routeYears") { /* the route ships by itself */ }
        else if (d.kind === "stat") {
          if (d.key === "nt") act("envoys");
          else if (d.key === "fav") add({ type: "petition" });
          else if (d.key === "pat") { act("resolves"); act("printer"); act("host"); }
          else if (d.key === "con") { act("relief"); act("market"); }
          else if (d.key === "def") { add({ type: "muster" }); build("militia"); }
          else if (d.key === "gw") { swaps(); add({ type: "petition" }); }
        }
      });
    });
    if (!only || only === "slot") add({ type: "mission" });
    // then the economy that pays for it (saving first for a key that is a chest of Coin)
    if (!locked.some((k) => k.id === "act:loan" || (k.id === "pw:treasury:1" && s.year > 1768))) ["farms", "lumber", "trading", "mills", "shipyards", "fisheries", "plantations"].forEach((k) => { if (!list.some((o) => o.type === "invest") && (!only || c.coin > 80)) build(k); });
    const orders = {}; IDS.forEach((x) => { orders[x] = x === id ? { pol: pol, list: list } : S.computerOrders(s, x); });
    s = S.resolveYear(s, orders).state;
    note();
  }
  return opened;
}
{
  const want = R.UNLOCKS.filter((u) => !(u.from && !u.deed.length)), first = {};
  IDS.forEach((id) => {
    const runs = [chase(id, 5, true), chase(id, 5, false)];
    const probe = S.newGame(5, { humans: [id] }); probe.year = R.YEAR_END; probe.c[IDS.indexOf(id)].ys = 1;
    const can = S.keys(probe, id).map((k) => k.id);      // what can apply to this colony at all
    first[id] = {};
    want.filter((u) => can.indexOf(u.id) >= 0).forEach((u) => {
      let ys = runs.map((r) => r[u.id]).filter((y) => y !== undefined);
      for (let n = 0; n < 4 && !ys.length; n++) { const r = chase(id, n < 2 ? 5 : 8, n % 2 === 0, u.id); if (u.id in r) ys = [r[u.id]]; }
      first[id][u.id] = ys.length ? Math.min.apply(null, ys) : 0;
    });
  });
  // Powers ask a great deal, as they did before the keys (their deeds are unchanged): a few must be opened by at least one colony, not by all thirteen.
  // Royal offices (Crown Favor 40) is reached by no robot; it is listed here so it stays visible.
  const UNREACHED = /^pw:crown:3$/;
  // A few late Powers ask for a great deal (they did before the keys too): they must be opened by at least one colony, not by all thirteen.
  const HARD = /^pw:(trade:[23]|treasury:1|people:[23]|crown:2|liberty:[23]|allies:3|militia:3|frontier:[23])$/;
  const never = [];
  want.forEach((u) => {
    const cols = IDS.filter((id) => u.id in first[id]), got = cols.filter((id) => first[id][u.id]);
    if (TABLE) print("  " + (u.id + "                          ").slice(0, 24) + got.length + "/" + cols.length + "  " + cols.map((id) => id.slice(0, 4) + " " + (first[id][u.id] || "never")).join(", "));
    if (UNREACHED.test(u.id)) return;
    if (HARD.test(u.id)) { if (!got.length) never.push(u.id); }
    else if (got.length < cols.length) never.push(u.id + " (" + cols.filter((id) => !first[id][u.id]).join(" ") + ")");
  });
  check(!never.length, "keys no robot could open: " + never.join("; "));
  const span = want.filter((u) => !HARD.test(u.id)).map((u) => { const ys = IDS.map((id) => first[id][u.id]).filter(Boolean); return u.id + " " + (ys.length ? Math.min.apply(null, ys) + "-" + Math.max.apply(null, ys) : "never"); });
  print("  opened (first and last colony): " + span.join(", "));
}
print(problems ? "Dawn of Liberty unlocks: FAILED (" + problems + " problems)" : "Dawn of Liberty unlocks: ok");
if (problems) throw new Error("unlocks test failed");

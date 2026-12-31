// One pick a year in each tab, one shared pot, and Extra hands (which replace the old order slots; chunk 2 of the cohesion plan).
//   jsc tools/tests/slots.js -- "$PWD"
const ROOT = arguments[0] || ".";
load(ROOT + "/src/rules-data.js"); load(ROOT + "/src/sim.js");
const S = DolSim, R = S.rules, IDS = S.ids;
let problems = 0;
function check(ok, msg) { if (!ok) { problems++; print("  BUG: " + msg); } }
const copy = (x) => JSON.parse(JSON.stringify(x));
const vi = IDS.indexOf("virginia");
const GI = {}; R.GOODS.forEach((g, i) => { GI[g.id] = i; });
function fresh() { const s = S.newGame(5, { humans: ["virginia"] }); s.c[vi].coin = 1000; R.GOODS.forEach((g, i) => { s.c[vi].g[i] = 100; }); return S.openAll(s, "virginia"); }
function year(s, o) { return S.resolveYear(s, { virginia: o }).state; }
const ok = (s, list, pol) => S.validateOrders(s, "virginia", { pol: pol || {}, list: list });
const refused = (s, list, words) => { const v = ok(s, list); return !v.ok && v.errors.join(" ").indexOf(words) >= 0; };

// 1. The table: every part has a Powers tab or is the Mission, look tabs come last, every pick names a real tab.
{
  const keys = {}; R.PLACES.forEach((p) => p.tabs.forEach((t, i) => { keys[p.id + "/" + t.id] = t.kind; check(t.kind !== "look" || p.tabs.slice(i).every((x) => x.kind === "look"), p.id + ": a look tab should be last"); }));
  check(R.PLACES.length === 8, "eight parts");
  Object.keys(R.PICK).forEach((k) => { const p = R.PICK[k]; check(keys[p.place + "/" + p.tab] !== undefined, k + " names a tab that does not exist"); });
}

// 2. One pick a year in each tab. A second in the same tab needs an Extra hand; picks in different tabs do not.
{
  const s = fresh();
  check(refused(s, [{ type: "invest", sector: "farms" }, { type: "invest", sector: "lumber" }], "one pick a year in each tab: Trade and Works, Build"), "two buildings are two picks of one tab");
  check(ok(s, [{ type: "invest", sector: "farms" }, { type: "invest", sector: "militia" }, { type: "petition" }, { type: "muster" }, { type: "mission" }, { type: "recruit" }, { type: "act", act: "host" }]).ok, "one in each tab should all fit");
  check(refused(s, [{ type: "petition" }, { type: "petition" }], "only one petition"), "no thing twice");
  check(S.picksLeft === undefined || S.picksLeft(s, "virginia", { list: [] }) !== undefined, "picksLeft");
  const h = copy(s); h.c[vi].sl = 1;
  check(ok(h, [{ type: "invest", sector: "farms" }, { type: "invest", sector: "lumber" }]).ok, "an Extra hand gives one more pick anywhere");
  check(!ok(h, [{ type: "invest", sector: "farms" }, { type: "invest", sector: "lumber" }, { type: "invest", sector: "fisheries" }]).ok, "one Extra hand is one more pick, not two");
  // answering a trouble never uses the tab's pick
  const t = copy(s); t.c[vi].ev[2] = 1;
  check(ok(t, [{ type: "act", act: "rangers" }, { type: "act", act: "survey" }]).ok, "answering a trouble should not use the Frontier Acts pick");
}

// 3. Picks take goods from the one pot; what is missing is bought; in a boycott you join, Imported Goods are homemade and cost double.
{
  const s = fresh(), c = s.c[vi], need = S.pickGoods(s, "virginia", { type: "muster" });
  const food = need[GI.provisions];
  check(food > 0, "a muster should take Food");
  const full = ok(s, [{ type: "muster" }]), bare = copy(s); bare.c[vi].g[GI.provisions] = 0;
  const short = ok(bare, [{ type: "muster" }]);
  check(full.spent[0].goods[GI.provisions] >= food && short.ok && short.cost > full.cost && short.bought[GI.provisions] >= food, "short of Food, the muster buys it (" + full.cost + " / " + short.cost + ")");
  const used = (list) => S.resolveYear(s, { virginia: { list: list } }).report.virginia.goods.provisions.used;
  check(Math.abs(used([{ type: "muster" }]) - used([]) - food) < 0.02, "the Food should leave the storehouse");
  // the pot adds up: what each order spent is the whole cost
  const many = ok(bare, [{ type: "muster" }, { type: "petition" }, { type: "invest", sector: "farms" }, { type: "mission" }]);
  check(many.ok && Math.abs(many.spent.reduce((n, x) => n + x.coin, 0) - many.cost) < 0.02, "the pot's Coin should add up to the cost");
  const b = copy(s); b.year = 1768; b.c[vi].g[GI.imports] = 0;
  const home = S.pickCost(b, "virginia", { type: "petition" }, undefined, true), shop = S.pickCost(b, "virginia", { type: "petition" }, undefined, false);
  check(home.home && !shop.home && home.buyCoin > shop.buyCoin * 1.5, "homemade goods should cost about double (" + home.buyCoin + " / " + shop.buyCoin + ")");
  check(ok(b, [{ type: "petition" }], { boycott: "join" }).ok, "a boycott should not block a pick");
}

// 4. Every colony, however poor and with an empty storehouse, can still end every year.
IDS.forEach((id) => {
  let s = S.newGame(2, { humans: [id] });
  const i = IDS.indexOf(id); s.c[i].coin = 0; s.c[i].g = [0, 0, 0, 0, 0, 0];
  check(S.validateOrders(s, id, { list: [] }).ok, id + " could not end a year with nothing");
  check(S.validateOrders(s, id, { list: [{ type: "petition" }] }).cost >= 0, id + " petition cost");
});

// 5. Extra hands: the deed, then the price. It works the same year, costs Coin and stays.
IDS.forEach((id) => {
  const s = S.newGame(3, { humans: [id] }); s.c[IDS.indexOf(id)].coin = 9999;
  const info = S.slotInfo(s, id);
  check(info.open === 0 && info.max === 3 && info.locked.length === 3 && info.locked.every((x) => !x.met), id + " should start with no Extra hands");
  check(!S.validateOrders(s, id, { list: [{ type: "slot" }] }).ok, id + " could open a hand before doing the deed");
});
{
  const s = fresh(), c = s.c[vi]; c.ms = R.SLOTS.steps[0].steps;
  const info = S.slotInfo(s, "virginia"), list = [{ type: "slot" }, { type: "invest", sector: "farms" }, { type: "invest", sector: "lumber" }];
  check(info.locked[0].met && !info.locked[1].met && ok(s, list).ok, "two Mission steps should open the first hand and let it be used at once (" + ok(s, list).errors + ")");
  check(!ok(s, list.slice(1)).ok, "without it, two buildings should not fit");
  const without = year(s, { list: [{ type: "slot" }] }), plain = year(s, { list: [] });
  check(without.c[vi].sl === 1 && Math.abs(plain.c[vi].coin - without.c[vi].coin - info.locked[0].cost) < 1.5, "opening a hand should cost its price (" + info.locked[0].cost + ")");
  check(S.slotInfo(without, "virginia").open === 1, "the hand should stay");
  const goal = copy(s); goal.c[vi].sl = 2; goal.c[vi].ms = 4; goal.c[vi].mi = 0; goal.c[vi].ldr = 2; check(!ok(goal, [{ type: "slot" }]).ok, "the third hand needs the goal met"); goal.c[vi].ldr = 3; check(ok(goal, [{ type: "slot" }]).ok, "the third hand should open once the goal is met");
  const poor = copy(s); poor.c[vi].coin = 1; check(!ok(poor, [{ type: "slot" }]).ok, "a hand cannot be opened without the Coin");
  const full = copy(s); full.c[vi].sl = 3; full.c[vi].ms = 4;
  check(S.slotInfo(full, "virginia").open === 3 && S.legalOrders(full, "virginia").slot === null && !ok(full, [{ type: "slot" }]).ok, "three hands is the most");
  const old = fresh(); old.c.forEach((x) => delete x.sl); check(S.slotInfo(old, "virginia").open === 0 && old.c[vi].sl === 0, "an old save should upgrade");
}

// 6. Computers follow the same rule and open hands themselves.
{
  let opened = 0;
  for (let seed = 1; seed <= 6; seed++) {
    let st = S.newGame(seed, { humans: [] });
    for (let y = 0; y < 13; y++) {
      const orders = {};
      IDS.forEach((id) => { const o = S.computerOrders(st, id); orders[id] = o; const v = S.validateOrders(st, id, o); check(v.ok, id + " planned orders the rules refuse: " + v.errors); });
      st = S.resolveYear(st, orders).state;
    }
    opened += st.c.filter((c) => c.sl > 0).length;
  }
  check(opened > 0, "no computer opened an Extra hand in six games");
}

// 7. The screens (through DolPlay): the reason, swapping a pick, the pot, the tab marks, settling and Same again.
{
  load(ROOT + "/src/data.js"); load(ROOT + "/src/play.js");
  const box = {}; DolPlay.configure({ store: { load: (k, d) => (k in box ? JSON.parse(box[k]) : d), store: (k, v) => { box[k] = JSON.stringify(v); } } });
  DolPlay.start("virginia", 5);
  check(DolPlay.addOrder({ type: "invest", sector: "farms" }).ok, "a first building");
  check(DolPlay.canAdd({ type: "invest", sector: "lumber" }).why === "Not now: Trade and Works, Build already has its pick this year.", "a second should say why: " + DolPlay.canAdd({ type: "invest", sector: "lumber" }).why);
  const sw = DolPlay.pickOrder({ type: "invest", sector: "lumber" });
  check(sw.ok && sw.swapped.length === 1 && sw.swapped[0].sector === "farms" && DolPlay.draft().list.length === 1, "choosing another should swap the pick");
  check(DolPlay.pickOrder({ type: "muster" }).ok, "a muster");
  const pot = DolPlay.pot(), chk = DolPlay.check();
  check(Math.abs(pot.coin.had - pot.coin.left - chk.cost) < 0.02 && pot.coin.by.length === 2, "the pot's Coin adds up");
  Object.keys(pot).forEach((k) => check(pot[k].left >= -0.01 && pot[k].left <= pot[k].had + 100, "the pot " + k + " is out of range"));
  check(pot.provisions.left < pot.provisions.had && pot.provisions.by.some((x) => x.place === "militia"), "the Militia should show its Food");
  const tabs = DolPlay.tabState(), trade = tabs.filter((p) => p.id === "trade")[0];
  check(tabs.length === 8 && trade.tabs[0].state === "picked" && trade.started && trade.done >= 1 && trade.total >= trade.done, "tab marks and counts");
  check(DolPlay.crowdsOut({ type: "mission" }) instanceof Array, "crowdsOut");
  check(!DolPlay.isSettled("trade"), "not settled yet"); DolPlay.settle("trade"); check(DolPlay.isSettled("trade"), "settled");
  DolPlay.done();
  check(!DolPlay.isSettled("trade") && DolPlay.draft().list.length === 0, "a new year starts unsettled");
  const again = DolPlay.lastPicksFor("militia"); check(again.length === 1 && again[0].type === "muster", "Same again should offer last year's muster");
  check(DolPlay.sameAgain("militia").ok && DolPlay.draft().list.length === 1, "Same again adds it");
  DolPlay.carryOnRest(); check(R.PLACES.every((p) => DolPlay.isSettled(p.id)), "Carry on with the rest");
  // an old save with two picks of one tab keeps what fits
  const key = Object.keys(box)[0], saved = JSON.parse(box[key]); saved.draft.list.push({ type: "muster" }); box[key] = JSON.stringify(saved);
  check(DolPlay.load() && DolPlay.draft().list.length === 1 && DolPlay.check().ok, "a crowded old draft should be trimmed");
  // Mission steps until the first hand can be opened: the year's news says so once
  DolPlay.start("virginia", 5);
  let told = 0, guard = 0;
  while (!DolPlay.slotsUsed().locked[0].met && guard++ < 10) { DolPlay.addOrder({ type: "mission" }); told += DolPlay.done().slotNews.filter((t) => /You may now buy First extra hand/.test(t)).length; }
  check(told === 1, "the deed news should be told exactly once (" + told + ")");
  check(DolPlay.addOrder({ type: "slot" }).ok && DolPlay.slotsUsed().slots === 1, "opening in the draft gives the hand at once");
  if (DolPlay.addOrder({ type: "invest", sector: "farms" }).ok && DolPlay.addOrder({ type: "invest", sector: "lumber" }).ok) {
    check(DolPlay.slotsUsed().used === 1, "the hand is in use");
    const rm = DolPlay.removeOrder(0); check(rm.ok && rm.removed.length === 1, "undoing the hand should drop the pick that needed it");
    DolPlay.addOrder({ type: "slot" });
  }
  check(DolPlay.done().slotNews.some((t) => /new Extra hand/.test(t)), "What happened should announce the new hand");
}

print("Dawn of Liberty slots: " + (problems ? "FAILED (" + problems + " problems)" : "ok"));
if (problems) throw new Error("slots test failed");

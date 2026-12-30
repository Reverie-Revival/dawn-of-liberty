// Order slots (the owner's ruling, 2026-12-28): two one-off orders a year to start, up to five; each extra slot needs a Secret Mission deed, then a price.
//   jsc tools/tests/slots.js -- "$PWD"
const ROOT = arguments[0] || ".";
load(ROOT + "/src/rules-data.js"); load(ROOT + "/src/sim.js");
const S = DolSim, R = S.rules, IDS = S.ids;
let problems = 0;
function check(ok, msg) { if (!ok) { problems++; print("  BUG: " + msg); } }
const copy = (x) => JSON.parse(JSON.stringify(x));
const vi = IDS.indexOf("virginia");
function fresh() { const s = S.newGame(5, { humans: ["virginia"] }); s.c[vi].coin = 1000; return s; }
function year(s, o) { return S.resolveYear(s, { virginia: o }).state; }

// 1. No colony can buy a slot at the start, whatever its Coin, and each starts with two.
IDS.forEach((id) => {
  const s = S.newGame(3, { humans: [id] }); s.c[IDS.indexOf(id)].coin = 9999;
  const info = S.slotInfo(s, id);
  check(info.open === 2 && info.max === 5 && info.locked.length === 3 && info.locked.every((x) => !x.met), id + " should start with two slots and three shut ones");
  check(!S.validateOrders(s, id, { list: [{ type: "slot" }] }).ok, id + " could open a slot before doing the deed");
});

// 2. The limit: two one-off orders fit, a third does not; buildings and laws use no slot.
{
  const s = fresh(), two = [{ type: "petition" }, { type: "muster" }];
  check(S.validateOrders(s, "virginia", { list: two }).ok, "two orders should fit");
  const v = S.validateOrders(s, "virginia", { list: two.concat([{ type: "mission" }]) });
  check(!v.ok && v.errors.join(" ").indexOf("No order slots left this year") >= 0, "a third order should be refused (" + v.errors + ")");
  check(S.validateOrders(s, "virginia", { pol: { tax: "low", west: "push" }, list: two.concat([{ type: "invest", sector: "farms" }, { type: "invest", sector: "fisheries" }, { type: "invest", sector: "lumber" }]) }).ok, "buildings and laws should need no slot");
}

// 3. The deed, then the price: the slot works the same year, uses no slot itself, costs Coin and stays.
{
  const s = fresh(), c = s.c[vi]; c.ms = R.SLOTS.steps[0].steps;
  const info = S.slotInfo(s, "virginia"), o = { list: [{ type: "slot" }, { type: "petition" }, { type: "muster" }, { type: "mission" }] };
  const v = S.validateOrders(s, "virginia", o), bare = S.validateOrders(s, "virginia", { list: o.list.slice(1, 3).concat([{ type: "mission" }]) });
  check(info.locked[0].met && !info.locked[1].met && v.ok, "a colony with two Mission steps should open slot 3 and use it at once (" + v.errors + ")");
  check(!bare.ok, "without opening it, three orders should not fit");
  const without = year(s, { list: [{ type: "slot" }] }), plain = year(s, { list: [] });
  check(without.c[vi].sl === 1 && Math.abs(plain.c[vi].coin - without.c[vi].coin - info.locked[0].cost) < 1.5, "opening a slot should cost its price (" + info.locked[0].cost + ")");
  check(S.slotInfo(without, "virginia").open === 3, "the slot should stay open");
  check(!S.validateOrders(s, "virginia", { list: [{ type: "slot" }, { type: "slot" }] }).ok, "slot 4 needs all the Mission steps");
  const big = copy(s); big.c[vi].ms = 0; big.c[vi].pop = c.p0 * 3; check(!S.validateOrders(big, "virginia", { list: [{ type: "slot" }] }).ok, "population alone must not open a slot");
  const goal = copy(s); goal.c[vi].sl = 2; goal.c[vi].ms = 4; goal.c[vi].mi = 0; goal.c[vi].ldr = 2; check(!S.validateOrders(goal, "virginia", { list: [{ type: "slot" }] }).ok, "slot 5 needs the goal met"); goal.c[vi].ldr = 3; check(S.validateOrders(goal, "virginia", { list: [{ type: "slot" }] }).ok, "slot 5 should open once the goal is met");
  const poor = copy(s); poor.c[vi].coin = 1; check(!S.validateOrders(poor, "virginia", { list: [{ type: "slot" }] }).ok, "a slot cannot be opened without the Coin");
  const full = copy(s); full.c[vi].sl = 3; full.c[vi].ms = 4;
  check(S.slotInfo(full, "virginia").open === 5 && S.legalOrders(full, "virginia").slot === null && !S.validateOrders(full, "virginia", { list: [{ type: "slot" }] }).ok, "five slots is the most");
}

// 4. Old saves have no c.sl: they upgrade to two slots.
{
  const old = fresh(); old.c.forEach((c) => delete c.sl);
  check(S.slotInfo(old, "virginia").open === 2 && old.c[vi].sl === 0, "an old save should upgrade to two slots");
}

// 5. Computers follow the same rule, open slots themselves, and never plan more one-off orders than they have room for.
{
  let st = S.newGame(5, { humans: [] });
  for (let y = 0; y < 13; y++) {
    const orders = {};
    IDS.forEach((id) => {
      const o = S.computerOrders(st, id); orders[id] = o;
      const oneOff = o.list.filter((q) => q.type !== "invest" && q.type !== "slot" && q.type !== "london" && q.type !== "power").length, room = S.slotInfo(st, id).open + o.list.filter((q) => q.type === "slot").length;
      check(oneOff <= room && S.validateOrders(st, id, o).ok, id + " planned " + oneOff + " orders with " + room + " slots");
    });
    st = S.resolveYear(st, orders).state;
  }
  check(st.c.some((c) => c.sl > 0), "no computer opened a slot in a whole game");
}

// 6. The screens: the greyed reason, the slot counts, undo, and the news when a slot opens (through DolPlay).
{
  load(ROOT + "/src/data.js"); load(ROOT + "/src/play.js");
  const box = {}; DolPlay.configure({ store: { load: (k, d) => (k in box ? JSON.parse(box[k]) : d), store: (k, v) => { box[k] = JSON.stringify(v); } } });
  DolPlay.start("virginia", 5);
  check(DolPlay.addOrder({ type: "petition" }).ok && DolPlay.addOrder({ type: "muster" }).ok, "two orders should go into the draft");
  check(DolPlay.canAdd({ type: "mission" }).why === "No order slots left this year.", "a third card should say why: " + DolPlay.canAdd({ type: "mission" }).why);
  const u = DolPlay.slotsUsed(); check(u.normal === 2 && u.slots === 2 && u.locked.length === 3 && !u.locked[0].met, "slotsUsed should count and list the shut slots");
  // an old save with more orders than slots keeps the ones that fit
  const saved = JSON.parse(box[Object.keys(box)[0]]); saved.draft.list.push({ type: "mission" }); box[Object.keys(box)[0]] = JSON.stringify(saved);
  check(DolPlay.load() && DolPlay.draft().list.length === 2 && DolPlay.check().ok, "a crowded old draft should be trimmed");
  // take Mission steps until slot 3 can be opened: the year's news says so once
  DolPlay.start("virginia", 5);
  let told = 0, guard = 0;
  while (!DolPlay.slotsUsed().locked[0].met && guard++ < 8) { DolPlay.addOrder({ type: "mission" }); told += DolPlay.done().slotNews.filter((t) => /You may now buy Third order slot/.test(t)).length; }
  check(told === 1, "the deed news should be told exactly once (" + told + ")");
  check(DolPlay.addOrder({ type: "slot" }).ok && DolPlay.slotsUsed().slots === 3, "opening in the draft should give a third slot at once");
  check(DolPlay.addOrder({ type: "petition" }).ok && DolPlay.addOrder({ type: "muster" }).ok && DolPlay.addOrder({ type: "mission" }).ok, "three orders should fit");
  const rm = DolPlay.removeOrder(0); check(rm.ok && rm.removed.length === 1 && DolPlay.draft().list.length === 2, "undoing the slot should drop the order that needed it");
  DolPlay.addOrder({ type: "slot" });
  check(DolPlay.done().slotNews.some((t) => /opened a new order slot: 3/.test(t)), "What happened should announce the new slot");
}

print("Dawn of Liberty slots: " + (problems ? "FAILED (" + problems + " problems)" : "ok"));
if (problems) throw new Error("slots test failed");

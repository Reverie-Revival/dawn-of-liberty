// Powers do what their cards say (chunks 12 to 14, after the independent check): the storehouse really grows, a power accepted in the orders is really
// owned after the year, and Good Credit never shrinks money coming in.
const ROOT = arguments[0]; load(ROOT + "/src/rules-data.js"); load(ROOT + "/src/sim.js");
const S = DolSim, R = DolRules; let bad = 0;
const check = (ok, m) => { if (!ok) { bad++; print("BUG: " + m); } };
const V = S.ids.indexOf("virginia"), TIM = R.GOODS.findIndex((g) => g.id === "timber");
const game = () => S.newGame(7, { humans: ["virginia"] });
const year = (s, o) => S.resolveYear(s, { virginia: o });
const a = game(); a.c[V].g[TIM] = 300; const b = S.restore(S.snapshot(a)); b.c[V].pw = { treasury: 1 };
const hold = { pol: { hold_timber: "hold" }, list: [] };
check(year(b, hold).state.c[V].g[TIM] > year(a, hold).state.c[V].g[TIM] * 1.5, "the Great Storehouse should keep much more Timber");
const c = game(); c.c[V].coin = 294; c.c[V].sw = 9;
const orders = { pol: {}, list: [{ type: "power", road: "treasury" }, { type: "power", road: "allies" }] };
check(S.validateOrders(c, "virginia", orders).ok, "two powers should be a valid order: " + S.validateOrders(c, "virginia", orders).errors);
const after = year(c, orders).state.c[V];
check(after.pw.treasury === 1 && after.pw.allies === 1, "every accepted power is owned after the year: " + JSON.stringify(after.pw));
const d = game(); d.c[V].coin = 200; const e = S.restore(S.snapshot(d)); e.c[V].pw = { treasury: 3 };
const paper = { pol: {}, list: [{ type: "act", act: "paper" }] };
d.year = e.year = 1764;
check(year(e, paper).state.c[V].coin >= year(d, paper).state.c[V].coin - 1e-6, "Good Credit must not shrink what paper money brings in");
print(bad ? "Dawn of Liberty power effects: FAIL" : "Dawn of Liberty power effects: ok");

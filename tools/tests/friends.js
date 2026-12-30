// Friends and rivals (chunk 6): trading builds standing, rivals refuse, old saves get zeros, everything is repeatable.
const ROOT = arguments[0]; load(ROOT + "/src/rules-data.js"); load(ROOT + "/src/sim.js");
const S = DolSim, R = DolRules; let bad = 0;
const check = (ok, m) => { if (!ok) { bad++; print("BUG: " + m); } };
const V = S.ids.indexOf("virginia"), M = S.ids.indexOf("massachusetts");
let s = S.newGame(7, { humans: ["virginia"] });
check(S.standing(s, V, M) === 0 && S.standWord(0) === "neutral", "a new game starts neutral");
const deal = S.legalOrders(s, "virginia").deals.filter((d) => d.legal && d.answer.accept)[0];
check(!!deal, "there is a swap to take in 1763");
const s2 = S.resolveYear(s, { virginia: { pol: {}, list: [{ type: "deal", with: deal.with, give: deal.give, get: deal.get }] } }).state;
const j = S.ids.indexOf(deal.with);
check(S.standing(s2, V, j) > 0 && S.standing(s2, V, j) === S.standing(s2, j, V), "a swap raises standing on both sides: " + S.standing(s2, V, j));
s.c[V].rel[j] = -3; s.c[j].rel[V] = -3;
const no = S.dealAnswer ? null : null;
const d2 = S.legalOrders(s, "virginia").deals.filter((d) => d.with === deal.with)[0];
check(!d2 || (d2.answer.accept === false && /rival/.test(d2.answer.text)), "a rival refuses a swap: " + (d2 && d2.answer.text));
const old = S.restore(S.snapshot(S.newGame(7, {}))); old.c.forEach((c) => delete c.rel); S.upgrade(old);
check(old.c[0].rel.length === 13 && old.c[0].rel.every((x) => x === 0), "an old save gets zeros");
let a = S.newGame(3, {}), b = S.newGame(3, {});
while (a.year <= 1775) { a = S.resolveYear(a, {}).state; b = S.resolveYear(b, {}).state; }
check(S.snapshot(a) === S.snapshot(b), "same seed, same standing");
let friends = 0, rivals = 0, worst = 0;
for (let i = 0; i < 13; i++) for (let k = i + 1; k < 13; k++) { const v = S.standing(a, i, k); if (v >= R.REL.friend) friends++; if (v <= R.REL.rival) rivals++; worst = Math.max(worst, Math.abs(v)); }
check(worst <= R.REL.max, "standing stays in bounds");
print("  computers only, 1775: friend pairs " + friends + ", rival pairs " + rivals);
// What a swap card promises is what happens.
let shown = 0, kept = 0;
for (let seed = 1; seed <= 6; seed++) ["virginia", "massachusetts", "newhampshire"].forEach((id) => {
  let t = S.newGame(seed, { humans: [id] });
  for (let y = 0; y < 6; y++) {
    const d = S.legalOrders(t, id).deals.filter((x) => x.legal && x.answer.accept)[0];
    const r = S.resolveYear(t, { [id]: { pol: {}, list: d ? [{ type: "deal", with: d.with, give: d.give, get: d.get }] : [] } });
    if (d) { shown++; if (r.events[id].some((e) => e.indexOf("Trade with ") === 0)) kept++; }
    t = r.state;
  }
});
print("  swaps promised " + shown + ", kept " + kept);
check(kept >= shown * 0.95, "a swap the card says they accept happens: " + kept + " of " + shown);
print(bad ? "Dawn of Liberty friends: FAIL" : "Dawn of Liberty friends: ok");

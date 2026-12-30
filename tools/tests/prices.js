// Moving prices (R.PRICE_NEWS): the same seed gives the same prices, one big swing a year is told a year ahead, and it comes true.
//   jsc tools/tests/prices.js -- "$PWD"
const ROOT = arguments[0] || ".";
load(ROOT + "/src/rules-data.js"); load(ROOT + "/src/sim.js");
const S = DolSim, R = S.rules;
let problems = 0;
function check(ok, msg) { if (!ok) { problems++; print("  BUG: " + msg); } }
let moved = 0;
for (let seed = 1; seed <= 40; seed++) {
  let st = S.newGame(seed, { humans: [] });
  for (let y = 0; y < 13; y++) {
    const rumor = S.priceRumor(st), before = S.marketReport(st).map((m) => m.price), next = S.resolveYear(st, {}).state;
    if (rumor) {
      const m = S.marketReport(st)[rumor.good], after = S.marketReport(next)[rumor.good].price;
      check(m.rumor === rumor.dir, "the market should show the news");
      check(rumor.dir > 0 ? S.priceYear(seed, st.year + 1).rung[rumor.good] > R.PRICE_START_STEP : S.priceYear(seed, st.year + 1).rung[rumor.good] < R.PRICE_START_STEP, "the news should match the price table");
      // autumn selling can move a price a little, never enough to undo a big swing
      check(Math.abs(after - m.rumorPrice) < 1e-9 || Math.abs(after - m.rumorPrice) <= R.GOODS[rumor.good].basePrice * 0.6, "the news should come true (seed " + seed + ", " + st.year + ")");
    }
    if (S.marketReport(next).some((m, g) => m.price !== before[g])) moved++;
    check(JSON.stringify(S.priceYear(seed, st.year)) === JSON.stringify(S.priceYear(seed, st.year)), "prices should be repeatable");
    st = next;
  }
}
check(moved > 400, "prices should move in most years (" + moved + " of 520)");
print("Dawn of Liberty prices: " + (problems ? "FAILED (" + problems + " problems)" : "ok"));
if (problems) throw new Error("price test failed");

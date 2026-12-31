// DAWN OF LIBERTY EVENTS TEST: trouble (smallpox, poor harvest, raids), the extra acts, the Crown's visible veto and old saves.
// Run: jsc tools/tests/events.js -- "$PWD"   Prints "Dawn of Liberty events: ok" or one BUG line per problem.
const ROOT = arguments[0] || ".";
load(ROOT + "/src/rules-data.js");
load(ROOT + "/src/sim.js");
const S = DolSim, R = DolRules;
let failures = 0;
function check(ok, msg) { if (!ok) { failures++; print("BUG: " + msg); } }
const VA = S.ids.indexOf("virginia");
const copy = (x) => JSON.parse(JSON.stringify(x));
function playYear(s, mine) {
  const ords = {}; S.ids.forEach((id) => { ords[id] = id === "virginia" && mine ? mine : S.computerOrders(s, id); });
  return S.resolveYear(s, ords);
}

// 1. Every kind of trouble starts somewhere in a handful of computer games (the triggers are visible rules, not dice), and games stay deterministic.
{
  const seen = { smallpox: 0, harvest: 0, raids: 0 };
  for (let seed = 1; seed <= 8; seed++) {
    let s = S.newGame(seed, { humans: [] });
    for (let y = 1763; y <= 1775; y++) {
      const r = playYear(s, null); s = r.state;
      S.ids.forEach((id) => r.events[id].forEach((t) => R.EVENTS.forEach((e) => { if (t.indexOf("NEWS: " + e.name + " begins") === 0) seen[e.id]++; })));
      s.c.forEach((c) => { check(c.ev.every((v) => v >= 0 && v <= 3), "an event stage left 0..3"); check(c.fp >= 0 && c.fp <= 100 && c.pl >= 100, "Frontier Peace or Prices out of range"); });
    }
  }
  // A colony that never musters on the exposed frontier still draws raids (computers now have the picks to muster early, so they often hold them off).
  { let s = S.newGame(1, { humans: ["georgia"] }); const r = S.resolveYear(s, { georgia: { list: [] } });
    R.EVENTS.forEach((e) => { if (r.events.georgia.some((t) => t.indexOf("NEWS: " + e.name + " begins") === 0)) seen[e.id]++; }); }
  R.EVENTS.forEach((e) => check(seen[e.id] > 0, e.name + " never started in 8 games"));
}

// 2. Answering trouble shrinks it; ignoring it grows it; a standing act cannot be ordered twice; a response needs its trouble.
{
  let s = S.newGame(3, { humans: ["virginia"] });
  s.c[VA].ev[2] = 2; s.c[VA].coin = 200;
  const v0 = S.validateOrders(s, "virginia", { list: [{ type: "act", act: "rangers" }, { type: "act", act: "envoys" }] });
  check(v0.ok, "rangers and envoys should be allowed: " + v0.errors);
  const none = S.validateOrders(s, "virginia", { list: [{ type: "act", act: "quarantine" }] });
  check(!none.ok, "quarantine with no smallpox should be refused");
  const twice = S.validateOrders(s, "virginia", { list: [{ type: "act", act: "envoys" }, { type: "act", act: "envoys" }] });
  check(!twice.ok, "the same act twice in a year should be refused");
  const bogus = S.validateOrders(s, "virginia", { list: [{ type: "act", act: "nothing" }] });
  check(!bogus.ok, "an unknown act should be refused");
  const extra = S.validateOrders(s, "virginia", { list: [{ type: "act", act: "envoys", sneaky: 1 }] });
  check(!extra.ok, "an act with a stray field should be refused");
  const answered = playYear(s, { list: [{ type: "act", act: "rangers" }] }).state;
  check(answered.c[VA].ev[2] === 0 && answered.c[VA].sa[S.acts.map((a) => a.id).indexOf("rangers")] === 1, "rangers should end stage-2 raids and stay in place");
  const ignored = playYear(s, { list: [] }).state;
  check(ignored.c[VA].ev[2] === 3, "ignored raids should grow to stage 3 (got " + ignored.c[VA].ev[2] + ")");
  const again = S.validateOrders(answered, "virginia", { list: [{ type: "act", act: "rangers" }] });
  check(!again.ok, "rangers are already in place, so a second order should be refused");
}

// 3. The Crown's veto is visible and never random: paper money after 1764 with Suspicion over 30 is struck down (no Coin, less Goodwill).
{
  let s = S.newGame(5, { humans: ["virginia"] }); s.year = 1766; s.c[VA].sus = 45; s.c[VA].gw = 5;
  const L = S.legalOrders(s, "virginia"), paper = L.acts.filter((a) => a.act === "paper")[0];
  check(paper && paper.veto.indexOf("Crown will probably strike this down") >= 0, "the paper money card should warn of the veto");
  const r = playYear(s, { list: [{ type: "act", act: "paper" }] }).state;
  check(r.c[VA].pl <= 100 && r.c[VA].gw < s.c[VA].gw + 0.5, "a vetoed law should give no prices change and cost Goodwill");
  let s2 = S.newGame(5, { humans: ["virginia"] }); s2.year = 1766; s2.c[VA].sus = 10;
  const r2 = playYear(s2, { list: [{ type: "act", act: "paper" }] }).state;
  check(r2.c[VA].pl > 100, "an allowed paper money law should raise Prices");
  const clean = playYear(s2, null).state;
  check(r2.c[VA].coin > clean.c[VA].coin + 5, "paper money should bring Coin now");
}

// 4. Old saves (made before events existed) are upgraded and keep playing.
{
  let s = S.newGame(7, { humans: ["virginia"] });
  const old = copy(s); old.c.forEach((c) => { ["sa", "ev", "ea", "ec", "er", "pl", "qt", "rn", "fp"].forEach((k) => delete c[k]); }); delete old.sp;
  const r = playYear(old, null);
  check(!r.error && r.state.c[VA].ev && r.state.c[VA].sa.length === R.ACTS.length, "an old save should upgrade and play");
}

// 5. The school's second tier needs a public printer.
{
  let s = S.newGame(9, { humans: ["virginia"] }); s.c[VA].s[7] = 2; s.c[VA].coin = 300;
  const L = S.legalOrders(s, "virginia"), sch = L.invest.filter((o) => o.sector === "schools")[0];
  check(!sch.legal && /printer/i.test(sch.why), "grammar school should need a public printer (" + sch.why + ")");
  s.c[VA].sa[S.acts.map((a) => a.id).indexOf("printer")] = 1;
  check(S.legalOrders(s, "virginia").invest.filter((o) => o.sector === "schools")[0].legal, "a printer should open the grammar school");
}
print(failures ? "Dawn of Liberty events: FAILED (" + failures + " problems)" : "Dawn of Liberty events: ok");
if (failures) throw new Error("events test failed");

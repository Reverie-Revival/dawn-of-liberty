// Game feel (chunk Q): the next-step chip, the boycott tally (which must tell the truth) and the trouble markers.
//   jsc tools/tests/juice.js -- "$PWD"
const ROOT = arguments[0] || ".";
["rules-data", "sim", "data", "people", "play", "juice"].forEach((f) => load(ROOT + "/src/" + f + ".js"));
const R = DolRules, P = DolPlay, J = DolJuice;
let problems = 0;
function check(ok, msg) { if (!ok) { problems++; print("  BUG: " + msg); } }
const BOX = {};
P.configure({ store: { store: (k, v) => { BOX[k] = JSON.stringify(v); }, load: (k, f) => (k in BOX ? JSON.parse(BOX[k]) : f), remove: (k) => { delete BOX[k]; } } });

// The chip: one step is "now", and it moves on as each is done.
const now = (s) => J.steps(s).filter((x) => x.now).map((x) => x.id).join();
check(now({ unread: 2, orders: 0 }) === "letters", "letters first");
check(now({ unread: 0, orders: 0 }) === "orders", "then orders");
check(now({ unread: 0, orders: 1 }) === "end", "then end the year");
check(J.steps({ unread: 2 })[0].text.indexOf("(2)") > 0, "the chip counts the letters");

// The tally: what it says the computers will do is what they then do.
let seen = 0;
[1, 5, 7].forEach((seed) => {
  P.start("virginia", seed);
  for (let y = 1763; y <= 1775; y++) {
    const t = P.boycottTally();
    check(!!t === (R.BOYCOTT_YEARS.indexOf(y) >= 0), "a tally only in boycott years: " + y);
    if (t && seen % 2 === 0) P.setPolicy("boycott", "join");
    const t2 = P.boycottTally();
    check(P.done().ok, "year resolves");
    if (t2) {
      seen++; P.save();
      const joined = JSON.parse(BOX[Object.keys(BOX)[0]]).snap, after = DolSim.restore(joined), br = after.br;
      // the tally counts votes: a colony with "A loud voice" counts twice
      const extra = DolSim.ids.filter((id, k) => br.bj[k] && R.ROADS.some((r) => (r.rungs || []).slice(0, (after.c[k].pw || {})[r.id] || 0).some((g) => g.twoVotes))).length;
      check(br.jl + extra === t2.others + (t2.mine ? 1 : 0), "seed " + seed + " " + y + ": the tally said " + t2.others + " (+" + (t2.mine ? 1 : 0) + "), " + br.jl + " joined");
    }
  }
});
check(seen >= 12, "boycott years were tested: " + seen);
check(J.tallyWords({ others: 6, mine: false, needed: 7, of: 13 }).tail === "If you join, it works.", "six others: you decide it");
check(J.tallyWords({ others: 8, mine: false, needed: 7, of: 13 }).tail.indexOf("with or without") >= 0, "eight others: it works anyway");
check(J.tallyWords({ others: 3, mine: true, needed: 7, of: 13 }).joined === 4, "your flag counts");

// Trouble: raids on the westernmost town, smallpox on the biggest, never both on one when there is another.
const towns = [{ id: "port", people: 9000, lon: -76 }, { id: "west", people: 100, lon: -81 }];
let m = J.troubleTowns([{ id: "smallpox" }, { id: "raids" }], towns);
check(m.port.id === "smallpox" && m.west.id === "raids", "markers go to the port and the frontier");
m = J.troubleTowns([{ id: "smallpox" }, { id: "raids" }], [towns[0]]);
check(!!m.port && !J.troubleTowns([], towns).port, "one town still works, no trouble no mark");
check(J.coinCount(1) === 1 && J.coinCount(-999) <= 8, "a sensible handful of coins");
print(problems ? problems + " problem(s)" : "  ok: game feel");

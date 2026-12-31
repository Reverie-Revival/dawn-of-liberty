// The boards: eight places, ranks in words, meters, the law-to-board table, and what each good is needed for.
//   jsc tools/tests/board.js -- "$PWD"
const ROOT = arguments[0] || ".";
["rules-data", "sim", "data", "play", "actions", "board"].forEach((f) => load(ROOT + "/src/" + f + ".js"));
let problems = 0;
function check(ok, msg) { if (!ok) { problems++; print("  BUG: " + msg); } }
const B = DolBoard;

const KEYS = ["treasury", "trade", "people", "assembly", "letters", "militia", "frontier", "mission"];
check(Object.keys(B.places).join() === KEYS.join(), "the eight places are wrong: " + Object.keys(B.places).join());
KEYS.forEach((k) => check(/\?$/.test(B.places[k].question) && B.places[k].fills.length >= 1, k + ": needs a question and a pile it fills"));

const rows = [{ you: false, wealth: 9, people: 1 }, { you: true, wealth: 5, people: 5 }, { you: false, wealth: 5, people: 7 }];
check(B.pileRank(rows, "wealth") === 2, "a tie shares the place");
check(B.pileRank([], "wealth") === null, "no rows, no rank");
check(B.rankWords(["wealth"], rows, true) === "You are 2nd of 3", "rank words: " + B.rankWords(["wealth"], rows, true));
check(B.rankWords(["people", "wealth"], rows, true) === "People 2nd, Wealth 2nd of 3", "two piles: " + B.rankWords(["people", "wealth"], rows, true));
check(B.rankWords(["wealth"], rows, false) === "Not ranked yet", "no rank before a year is played");
check(B.meterAt(100, 50, 150) === 50 && B.meterAt(-5, 0, 100) === 0 && B.meterAt(500, 0, 100) === 100, "the meter marker stays on the bar");

// every law and place in panels.js has a board or desk to live on
const panels = read(ROOT + "/src/panels.js");
const table = (name) => { const t = {}; panels.match(new RegExp("const " + name + " = \\{([^}]*)\\}"))[1].replace(/(\w+): "(\w+)"/g, (m, k, d) => { t[k] = d; }); return t; };
const LAW = table("LAW_DESK"), ORDER = table("ORDER_DESK");
[LAW, ORDER].forEach((t) => Object.keys(t).forEach((k) => check(KEYS.indexOf(t[k]) >= 0, k + " is on no place: " + t[k])));
DolRules.GOODS.forEach((g) => { if (DolRules.POLICY_NAMES["hold_" + g.id]) check(LAW["hold_" + g.id] === "treasury", "hold_" + g.id + " belongs in the storehouse"); });
check(ORDER.mission === "mission", "the Mission step belongs on the Mission board");

// what each good is needed for
const BOX = {};
DolPlay.configure({ store: { store: (k, v) => { BOX[k] = JSON.stringify(v); }, load: (k, f) => (k in BOX ? JSON.parse(BOX[k]) : f), remove: (k) => { delete BOX[k]; } } });
T13.COLONIES.forEach((c, i) => {
  DolPlay.start(c.id, 7 + i);
  const u = DolPlay.goodUses();
  DolRules.GOODS.forEach((g) => {
    const x = u[g.id];
    check(!!x, c.id + ": no entry for " + g.id);
    if (!x) return;
    check([x.have, x.made, x.needed, x.spare].every((n) => typeof n === "number" && isFinite(n) && n >= -1e-9), c.id + " " + g.id + ": bad numbers " + JSON.stringify(x));
    check(Array.isArray(x.by), c.id + " " + g.id + ": needs a list of who needs it");
  });
});

// The locked card: how far a key is, when its edge turns gold, and where its gold button leads.
{
  const k = (parts, any) => ({ parts: parts, any: any });
  check(DolBoard.needWords({ kind: "act", have: 0, need: 1 }) === "not yet" && DolBoard.needWords({ kind: "swaps", have: 1, need: 2 }) === "1 of 2", "need words");
  check(DolBoard.oneStep(k([{ kind: "swaps", have: 1, need: 2 }])) && !DolBoard.oneStep(k([{ kind: "stat", have: 8, need: 20 }])) && DolBoard.oneStep(k([{ kind: "stat", have: 16, need: 20 }])), "one step away: one more, or three quarters of a number");
  check(!DolBoard.oneStep(k([{ kind: "level", have: 0, need: 3 }])) && DolBoard.oneStep(k([{ kind: "level", have: 0, need: 3 }, { kind: "level", have: 0, need: 1 }], true)), "either key is enough where either opens it");
  DolRules.UNLOCKS.forEach((u) => {
    if (!u.go) return;
    const pl = DolRules.PLACES.filter((x) => x.id === u.go[0])[0];
    check(!!pl && pl.tabs.some((x) => x.id === u.go[1]), u.id + ": the gold button leads to a tab that does not exist: " + u.go.join("/"));
  });
}

print(problems ? "Dawn of Liberty boards: " + problems + " problem(s)" : "Dawn of Liberty boards: ok");
if (problems) quit(1);

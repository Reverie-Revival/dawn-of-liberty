// Every year's letter from London has all its parts, and every button leads somewhere real.
//   jsc tools/tests/letter-words.js -- "$PWD"
const ROOT = arguments[0] || ".";
["rules-data", "letter-words"].forEach((f) => load(ROOT + "/src/" + f + ".js"));
let problems = 0;
function check(ok, msg) { if (!ok) { problems++; print("  BUG: " + msg); } }
const R = DolRules, W = DolLetterWords;
const panels = read(ROOT + "/src/panels.js"), play = read(ROOT + "/src/play.js");
const DESKS = ["treasury", "trade", "people", "assembly", "letters", "militia", "frontier"];
const LAW_DESK = {};
panels.match(/const LAW_DESK = \{([^}]*)\}/)[1].replace(/(\w+): "(\w+)"/g, (m, k, d) => { LAW_DESK[k] = d; });

const base = { c: "Virginia", cash: "Tobacco", west: true, def: 20, worked: false, stampOn: false, law: { west: "honour" } };
const variants = [{}, { worked: true }, { stampOn: true }, { west: false }, { law: { west: "push" } }];
for (let y = R.YEAR_START; y <= R.YEAR_END; y++) {
  variants.forEach((v) => {
    const l = W.get(y, Object.assign({}, base, v));
    check(!!l, "no letter for " + y);
    if (!l) return;
    ["title", "news", "means", "story"].forEach((k) => check(typeof l[k] === "string" && l[k].length > 8 && !/undefined|NaN|\[object/.test(l[k]), y + ": bad " + k));
    check(l.actions.length >= 1 && l.actions.length <= 3, y + ": one to three things to do");
    l.actions.forEach((a) => {
      check(!!a.label && !!a.why, y + ": an action without words");
      check(DESKS.indexOf(a.desk) >= 0, y + ": no desk " + a.desk);
      if (!a.law) return;
      check(R.POLICY_NAMES[a.law[0]] && R.POLICY_NAMES[a.law[0]].indexOf(a.law[1]) >= 0, y + ": no law choice " + a.law.join(":"));
      check(LAW_DESK[a.law[0]] === a.desk, y + ": " + a.law[0] + " is not on the " + a.desk + " desk");
    });
    // a boycott button only in a year the rules call one
    if (l.actions.some((a) => a.law && a.law[0] === "boycott")) check(R.BOYCOTT_YEARS.indexOf(y) >= 0, y + ": offers a boycott that is not called");
  });
  if (R.BOYCOTT_YEARS.indexOf(y) >= 0) check(W.get(y, base).actions.some((a) => a.law && a.law[0] === "boycott"), y + ": a boycott year with no button to join");
}
// The facts a letter reads from the game's own news lines must still be worded that way.
["earlier boycott worked", "Stamp Act is in force", "Troops in the colonies"].forEach((t) => check(play.indexOf(t) >= 0, "play.js no longer says: " + t));
print(problems ? problems + " problem(s)" : "  ok: every year's letter has its parts and every button a target");

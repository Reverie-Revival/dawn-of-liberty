// DAWN OF LIBERTY: the screens never say what is coming. In 1763, 1766 and 1770, no words the screens ask for may name a
// later year or a later Act. (1776 is the one exception: the player is told from the start that the vote is that year.)
//   jsc tools/tests/future.js -- "$PWD"
const ROOT = arguments[0] || ".";
["rules-data", "sim", "plans", "data", "play", "actions", "letter-words", "people"].forEach((f) => load(ROOT + "/src/" + f + ".js"));
const P = DolPlay;
let problems = 0;
function check(ok, msg) { if (!ok) { problems++; print("  BUG: " + msg); } }

const NAMES = [["Sugar Act", 1764], ["Stamp Act", 1765], ["Townshend", 1767], ["Massacre", 1770], ["Tea Act", 1773], ["Tea Party", 1773],
  ["Coercive", 1774], ["Intolerable", 1774], ["Lexington", 1775]];
function late(text, year) {
  const yr = (text.match(/\b17[6-9]\d\b/g) || []).map(Number).filter((y) => y > year && y !== 1776);
  return yr.length > 0 || NAMES.some((n) => n[1] > year && text.indexOf(n[0]) >= 0);
}
function scan(value, year, where, seen) {
  if (typeof value === "string") { check(!late(value, year), year + " " + where + ": " + value); return; }
  if (value && typeof value === "object") Object.keys(value).forEach((k) => scan(value[k], year, where + "." + k, seen));
}
// The checker itself must notice a leak, or a clean run means nothing.
check(late("Opens in 1774", 1766) && late("The Tea Act", 1766) && !late("The vote of 1776", 1763) && !late("The Stamp Act", 1765), "the checker is wrong");

["virginia", "massachusetts", "georgia"].forEach((colony) => {
  P.start(colony, 7);
  [1763, 1766, 1770].forEach((year) => {
    while (P.year() < year) { const r = P.done(); if (!r.ok) { check(false, "could not play " + (P.year()) + ": " + r.errors); return; } }
    const look = (name, fn) => scan(fn(), year, colony + " " + name);
    look("almanac", () => P.almanac());
    look("pins", () => P.pinChoices().map((p) => { P.pin(p.id); const got = P.pins(); P.unpin(p.id); return got; }));
    look("plans", () => P.plans());
    look("legal", () => P.legal());
    look("goals", () => P.goals());
    look("britain", () => P.britain());
    look("actions", () => DolActions.list("colony", {}));
    T13.TOWNS.filter((t) => t.colony === colony).forEach((t) => {
      look("town actions " + t.id, () => DolActions.list("town", { town: t.id }));
      look("coming soon " + t.id, () => P.comingSoon(t.id));
      look("town fact " + t.id, () => P.soFar(t.didYouKnow));
    });
    T13.COLONIES.forEach((c) => look("colony fact " + c.id, () => P.soFar(c.didYouKnow)));
    DolPeople.list(colony).filter((p) => p.from <= year).forEach((p) => look("person " + p.id, () => [P.soFar(p.bio), P.soFar(p.dyk), p.role, p.name]));
  });
});

print(problems ? "Nothing about the future: " + problems + " problem(s)" : "Nothing about the future: ok");

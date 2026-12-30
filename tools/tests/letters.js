// The mailbox (chunk L): letters are read one at a time, and the advisor waits his turn.
//   jsc tools/tests/letters.js -- "$PWD"
const ROOT = arguments[0] || ".";
["letters", "advisor-script"].forEach((f) => load(ROOT + "/src/" + f + ".js"));
let problems = 0;
function check(ok, msg) { if (!ok) { problems++; print("  BUG: " + msg); } }
const L = DolLetters;

let done = 0;
const q = L.queue(() => done++);
q.deliver([{ id: "note", kind: "note" }, { id: "news:1763", kind: "news", spec: { kind: "news", id: 1763 } }]);
check(q.unread() === 2 && done === 0, "two sealed letters");
check(q.closed("note") && q.unread() === 1 && done === 0, "reading one leaves one");
check(!q.closed("note") && !q.closed("treasury") && q.unread() === 1, "rereading or another card changes nothing");
check(q.closed("news") && q.unread() === 0 && done === 1, "all read is said once");
q.closed("news"); check(done === 1, "not said again on a reread");
q.deliver([{ id: "news:1763", kind: "news" }]); check(q.list().length === 2 && q.unread() === 1, "the same letter delivered again does not pile up");
q.clear(); check(q.list().length === 0 && q.unread() === 0, "the post is emptied at year end");

const quiet = { opening: false, unread: 0, sweeping: false, card: null, cardStep: false, modal: false, modalStep: false, mat: false, matStep: false };
const may = (o) => L.mayAdvise(Object.assign({}, quiet, o));
check(may({}), "a clear screen: he may speak");
check(!may({ opening: true }) && !may({ unread: 1 }) && !may({ sweeping: true }), "not during the opening, with sealed letters, or while the year plays out");
check(may({ unread: 1, overPost: true }) && !may({ unread: 1, overPost: true, card: "news" }) && !may({ opening: true, overPost: true }), "the introduction speaks beside sealed envelopes, never over an open letter");
check(!may({ card: "letterlist", cardStep: true }), "never over the list of letters");
check(!may({ card: "treasury" }) && may({ card: "treasury", cardStep: true }), "over a card only when the step is about it");
check(!may({ card: "news", cardStep: true }) && !may({ card: "note", cardStep: true }), "never over a letter");
check(!may({ modal: true }) && may({ modal: true, modalStep: true }), "What happened");
check(!may({ mat: true }) && may({ mat: true, matStep: true }), "the player mat");

// The words that were bubbles are now in the letters: no step speaks about the news or the old goal card.
const ids = DolAdvisorScript.steps.map((s) => s.id);
["welcome", "goal", "news", "y64-news", "y65-news"].forEach((id) => check(ids.indexOf(id) < 0 && ids.indexOf(DolAdvisorScript.aliases[id]) >= 0, "old step " + id + " should be gone and aliased"));
check(!DolAdvisorScript.steps.some((s) => s.target && s.target.tut === "news-card"), "no bubble points at a news card");
check([1763, 1764, 1765].every((y) => DolAdvisorScript.letterLines[y]), "a line at the foot of the first three letters");
print(problems ? problems + " problem(s)" : "letters: all ok");

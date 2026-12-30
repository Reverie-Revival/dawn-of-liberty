// The introduction: every new game starts it from the top with the advisor on; a carried-on game keeps the choice.
//   jsc tools/tests/advisor.js -- "$PWD"
const ROOT = arguments[0] || ".";
let problems = 0;
function check(ok, msg) { if (!ok) { problems++; print("  BUG: " + msg); } }

// A very small pretend page: enough for the advisor to build its bubble and for us to read what it says.
const timers = [];
globalThis.setTimeout = (fn) => { timers.push(fn); return timers.length; };
globalThis.clearTimeout = () => {};
const run = () => { for (let i = 0; i < 50 && timers.length; i++) timers.shift()(); };
function node() {
  const n = { children: [], dataset: {}, style: {}, hidden: false, textContent: "", offsetWidth: 300, offsetHeight: 200,
    classList: { add() {}, remove() {}, toggle() {} }, appendChild(c) { this.children.push(c); return c; }, insertBefore(c) { this.children.push(c); return c; },
    setAttribute() {}, addEventListener(t, fn) { this["on" + t] = fn; }, querySelectorAll: () => [], remove() {}, getBoundingClientRect: () => ({ left: 0, top: 0, width: 0, height: 0 }), contains: () => false };
  return n;
}
const made = [];
globalThis.window = globalThis;
window.addEventListener = () => {};
window.innerWidth = 1280; window.innerHeight = 800;
globalThis.document = { createElement() { const n = node(); made.push(n); return n; }, getElementById: () => null, querySelector: () => null, addEventListener() {}, body: node() };
window.location = { search: "" };
globalThis.URLSearchParams = function () { return { get: () => null }; };
let store = { on: false, step: "(done)" };   // a browser where the advisor was turned off once
globalThis.GameKit = { save: { store: (k, v) => { store = v; }, load: () => store } };

["bus", "data", "people", "advisor-script", "advisor"].forEach((f) => load(ROOT + "/src/" + f + ".js"));
const said = () => { const s = made.filter((n) => n.className === "adv-say")[0]; return s ? s.textContent : ""; };
const bubble = () => made.filter((n) => n.className === "adv-bubble")[0];

DolAdvisor.init();
check(!DolAdvisor.isOn(), "the saved choice is read");
DolBus.emit("game:start", { colony: "virginia", loaded: true }); run();
check(!DolAdvisor.isOn(), "a carried-on game keeps the advisor off");
DolBus.emit("game:start", { colony: "virginia", loaded: false }); run();
check(DolAdvisor.isOn() && store.on === true, "a new game turns the advisor on");
check(!bubble().hidden && /You lead Virginia/.test(said()) && /1776/.test(said()), "the introduction starts from the top: " + said());
DolBus.emit("game:start", { colony: "new-york", loaded: false }); run();
check(/Clerk of your Assembly. You lead New York/.test(said()), "a colony with no named advisor is introduced by its Clerk: " + said());

const S = DolAdvisorScript.steps;
check(S[0].id === "intro-win" && S[1].id === "intro-letter", "the introduction comes first");
const endings = /independence|reconciliation|crushed|divided|the four/i;
S.filter((s) => s.any).forEach((s) => check(!endings.test(typeof s.say === "function" ? s.say({ name: "x", colony: "y" }) : s.say), s.id + " names an ending"));
print(problems ? problems + " problem(s)" : "  ok: the introduction starts with every new game");

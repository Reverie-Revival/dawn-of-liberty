// Town lots (chunk O): flipping between towns, and "build here" pins that never cover each other. Pure data, no page needed.
//   jsc tools/tests/lots.js -- "$PWD"
const ROOT = arguments[0] || ".";
var window = globalThis, document = {};
load(ROOT + "/src/cards.js");
load(ROOT + "/src/markers.js");
let problems = 0;
function check(ok, msg) { if (!ok) { problems++; print("  BUG: " + msg); } }

const f = DolCards._flipList;
check(f(["a", "b", "c"], "a").prev === "c" && f(["a", "b", "c"], "a").next === "b", "arrows go round the towns");
check(f(["a"], "a") === null && f(["a", "b"], "z") === null, "no arrows with nowhere to go");

const W = 88, H = 56, box = { l: 0, t: 100, r: 820, b: 900 };
const clash = (l) => l.some((a, i) => l.some((b, j) => j > i && W - Math.abs(a.x - b.x) > 0.5 && H - Math.abs(a.y - b.y) > 0.5));
const inside = (l) => l.every((p) => p.x >= box.l + W / 2 && p.x <= box.r - W / 2 && p.y >= box.t + H / 2 && p.y <= box.b - H / 2);
[[400, 500], [0, 100], [820, 900]].forEach(([x, y]) => {   // in the open, and crammed into two corners
  const l = DolMarkers._spreadPins(Array.from({ length: 7 }, (_, i) => ({ x: x + i, y: y })), W, H, box);
  check(!clash(l), "seven pins at " + x + "," + y + " still overlap");
  check(inside(l), "a pin left the free part of the screen at " + x + "," + y);
});
const badge = { l: 0, t: 100, r: 200, b: 300 };
const k = DolMarkers._spreadPins([{ x: 100, y: 200 }], W, H, box, [badge])[0];
check(k.x - W / 2 >= badge.r || k.y - H / 2 >= badge.b || k.y + H / 2 <= badge.t, "a pin sits on a floating button");
print(problems ? problems + " problem(s)" : "  ok: town lots and pins");

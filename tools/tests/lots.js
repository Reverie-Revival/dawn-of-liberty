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

// Town badges (the mood face): never on a town name or symbol, its own or a neighbour's, and never on each other.
{
  const boxes = [], towns = [];
  [[400, 400], [440, 418], [380, 440], [600, 200]].forEach(([x, y], i) => {
    boxes.push({ id: "t" + i, part: "glyph", l: x - 12, t: y - 12, r: x + 12, b: y + 11 }, { id: "t" + i, part: "name", l: x - 40, t: y + 13, r: x + 40, b: y + 30 });
    towns.push({ id: "t" + i, x: x, y: y, w: i ? 24 : 70 });
  });
  const at = DolMarkers._placeFaces(towns, boxes, 24);
  // A face with no room beside its own town is left off; one carrying news (must) is always there.
  if (Object.keys(at).length < 3) { problems++; print("  BUG: too many faces left off: " + Object.keys(at).length + " of 4 shown"); }
  const all = DolMarkers._placeFaces(towns.map((t) => Object.assign({ must: true }, t)), boxes, 24);
  if (towns.some((t) => !all[t.id])) { problems++; print("  BUG: a face with news was left off"); }
  const rects = towns.filter((t) => at[t.id]).map((t) => ({ x: t.x, y: t.y, l: at[t.id].x, t: at[t.id].y, r: at[t.id].x + t.w, b: at[t.id].y + 24, w: t.w }));
  const hit = (a, b) => a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t;
  rects.forEach((r, i) => {
    if (boxes.some((b) => hit(r, b))) { problems++; print("  BUG: face " + i + " covers a town or its name"); }
    if (rects.some((q, j) => j > i && hit(r, q))) { problems++; print("  BUG: two faces overlap"); }
    if (Math.hypot((r.l + r.r) / 2 - r.x, (r.t + r.b) / 2 - r.y) > r.w / 2 + 34) { problems++; print("  BUG: face " + i + " strayed from its town"); }
  });
  print(problems ? problems + " problem(s)" : "  ok: town faces");
}

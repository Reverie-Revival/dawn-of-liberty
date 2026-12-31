// DAWN OF LIBERTY: the boards and the post tabs (contract sections 1 to 3).
//
// A BOARD is one of the eight places (or, later, a town): the thing on the LEFT that you press. Every board is drawn by the one
// function here (DolBoard.draw) from plain data, so all eight look and behave the same:
//   header   title, the question in italics, the score pile it fills and your true place in that pile
//   meter    (only if the place has one) a bar with coloured bands, a marker and one line about now
//   tabs     at most four
//   body     whatever the place puts there (tiles, rows, or a long desk that scrolls)
//   road     (only if its power road exists) three medals and the next deed in one line
// The POST tabs on the right edge (Playbook, Overview, Letters, Almanac, History) open the things you step back to read; they are built at the bottom.
//
// This file keeps no game state and decides no rules. All text goes on the page with textContent, never innerHTML.
var DolBoard = (function () {
  "use strict";

  // ---- 1. The eight places (contract section 2) ---------------------------------------------------------------------------
  // pile names are the score piles of sim.js finalScores; two piles = the board fills both.
  var PLACES = [
    { key: "treasury", question: "What do we store, ship and spend?", fills: ["wealth"] },
    { key: "trade", question: "What do we build, and where do we ship?", fills: ["wealth"] },
    { key: "people", question: "How do we grow and keep folks happy?", fills: ["people"] },
    { key: "assembly", question: "Do we obey, ask or defy?", fills: ["service"] },
    { key: "letters", question: "Who are our friends?", fills: ["influence"] },
    { key: "militia", question: "Can we protect ourselves and others?", fills: ["service"] },
    { key: "frontier", question: "Peace in the west, or push past the Line?", fills: ["people", "wealth"] },
    { key: "mission", question: "What is our own path?", fills: ["mission"] }
  ];
  var BY_KEY = {}; PLACES.forEach(function (p) { BY_KEY[p.key] = p; });
  var PILE = { wealth: "Wealth", people: "People", service: "Service", influence: "Influence", mission: "Mission" };

  // ---- 2. Pure helpers (tested in tools/tests/board.js) ----------------------------------------------------------------------
  // Your place among the thirteen in one pile: one more than the number of colonies with more of it (ties share a place).
  function pileRank(rows, pile) {
    var mine = (rows || []).filter(function (r) { return r.you; })[0];
    if (!mine) return null;
    return 1 + rows.filter(function (r) { return r[pile] > mine[pile] + 1e-9; }).length;
  }
  function ordinal(n) { var v = n % 100, s = ["th", "st", "nd", "rd"]; return n + (s[(v - 20) % 10] || s[v] || s[0]); }
  // "You are 9th of 13", or "People 6th, Wealth 9th of 13". Before a year has been played the order only reflects where each colony started.
  function rankWords(fills, rows, ranked) {
    if (!ranked || !rows || !rows.length) return "Not ranked yet";
    if (fills.length === 1) { var n = pileRank(rows, fills[0]); return n ? "You are " + ordinal(n) + " of " + rows.length : ""; }
    return fills.map(function (f) { return PILE[f] + " " + ordinal(pileRank(rows, f)); }).join(", ") + " of " + rows.length;
  }
  function fillsWords(fills) { return fills.map(function (f) { return PILE[f]; }).join(" and "); }
  // Where a value sits on a meter, 0 to 100.
  function meterAt(value, min, max) { return Math.max(0, Math.min(100, 100 * (value - min) / (max - min))); }

  // ---- 3. Drawing ------------------------------------------------------------------------------------------------------------
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function button(label, cls, fn) { var b = el("button", cls, label); b.type = "button"; if (fn) b.addEventListener("click", fn); return b; }
  function safe(fn, d) { try { var v = fn(); return v === undefined || v === null ? d : v; } catch (e) { return d; } }

  // The fills-and-rank corner of the header, from the game's own standings.
  function scoreLine(place) {
    var st = safe(function () { return DolPlay.standings(); }, null), sb = safe(function () { return DolPlay.scoreboard(); }, null);
    var box = el("div", "bd-fills");
    var a = el("span", null, "Fills "); a.appendChild(el("b", null, fillsWords(place.fills))); box.appendChild(a);
    box.appendChild(el("span", "bd-rank", rankWords(place.fills, st && st.rows, !!sb && sb.ranked)));
    return box;
  }

  // meter: { label, text (the value in words), note (what is happening now), value, min, max, bands: [{ to, cls: "bad"|"mid"|"good", label }] }
  function meterNode(m) {
    var box = el("div", "bd-meter"), min = m.min || 0, max = m.max || 100, from = min;
    if (m.key) { box.dataset.meter = m.key; box.dataset.min = min; box.dataset.max = max; }
    var head = el("div", "bd-mhead"); head.appendChild(el("b", null, m.label + " " + m.text)); head.appendChild(el("span", null, m.note || "")); box.appendChild(head);
    var bar = el("div", "bd-bar"), words = el("div", "bd-bands");
    m.bands.forEach(function (band) {
      var share = (band.to - from) / (max - min) * 100; from = band.to;
      var seg = el("i", band.cls); seg.style.width = share + "%"; bar.appendChild(seg);
      var w = el("span", null, band.label || ""); w.style.width = share + "%"; words.appendChild(w);
    });
    var mark = el("u"); mark.style.left = meterAt(m.value, min, max) + "%"; bar.appendChild(mark);
    box.setAttribute("role", "img"); box.setAttribute("aria-label", m.label + " " + m.text + ". " + (m.note || ""));
    box.appendChild(bar); box.appendChild(words);
    return box;
  }

  var STATE_WORDS = { picked: "picked for this year", set: "set (you may change it)", could: "you could pick something here", broke: "nothing here you can pay for", look: "just to look at" };
  // tabs: [{ id, name, state? }]; arrows move between them (the usual keyboard way for tabs).
  function tabsNode(tabs, current, onTab) {
    var row = el("div", "bd-tabs"); row.setAttribute("role", "tablist");
    tabs.forEach(function (t, i) {
      var b = button(t.name, "bd-tab" + (t.id === current ? " on" : ""), function () { onTab(t.id); });
      if (t.state && t.state !== "none") {
        var mk = el("i", "bd-mk st-" + t.state, t.state === "picked" || t.state === "set" ? "\u2713" : t.state === "broke" ? "!" : ""); b.appendChild(mk);
        b.title = t.name + ": " + STATE_WORDS[t.state]; b.setAttribute("aria-label", b.title);
      }
      b.dataset.key = "tab:" + t.id; b.setAttribute("role", "tab"); b.setAttribute("aria-selected", t.id === current ? "true" : "false");
      b.tabIndex = t.id === current ? 0 : -1;
      b.addEventListener("keydown", function (e) {
        var d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
        if (!d) return;
        e.preventDefault(); e.stopPropagation();
        onTab(tabs[(i + d + tabs.length) % tabs.length].id);
        var on = row.ownerDocument.querySelector("#decide .bd-tab.on"); if (on) on.focus({ preventScroll: true });
      });
      row.appendChild(b);
    });
    return row;
  }

  // road: a road report from DolPlay.road(id). Three medals, then the next deed and price; tapping it calls onOpen.
  function roadNode(road, onOpen) {
    if (!road || !road.rungs) return null;
    var next = road.rungs.filter(function (r) { return !r.owned; })[0];
    var b = button("", "bd-road", onOpen); b.dataset.key = "road"; b.setAttribute("data-tut", "road");
    road.rungs.forEach(function (r, i) { b.appendChild(el("span", "bd-medal" + (r.owned ? " owned" : r === next && r.met ? " ready" : ""), r.owned ? "\u2713" : ["I", "II", "III"][i])); });
    var words = el("span", "bd-roadwords");
    if (next) {
      words.appendChild(document.createTextNode("Next: ")); words.appendChild(el("b", null, next.name));
      var deed = safe(function () { return DolActions.rungDeed(next); }, next.deed);
      words.appendChild(document.createTextNode(next.ordered ? ". In your orders." : next.met ? ". Deed done: " + Math.round(next.cost) + " Coin." : ". " + deed + ", then pay " + Math.round(next.cost) + " Coin."));
    } else words.textContent = "All three powers are yours.";
    b.appendChild(words);
    b.setAttribute("aria-label", words.textContent + " Open the powers.");
    return b;
  }

  // THE ONE FUNCTION. spec: { key, title, icon (node), blurb?, tabs?, tab?, onTab?, meter?, body (node), road? (node), notice?, extras? ([buttons]), onClose }
  function draw(host, spec) {
    var place = BY_KEY[spec.key];
    host.textContent = "";
    host.dataset.board = spec.key;
    host.setAttribute("aria-label", spec.title);
    var head = el("div", "bd-head");
    var left = el("div", "bd-titles");
    var h = el("h2", null, spec.title); left.appendChild(h);
    left.appendChild(el("p", "bd-q", place.question));
    head.appendChild(left);
    var right = el("div", "bd-right");
    var btns = el("div", "bd-btns");
    (spec.extras || []).forEach(function (x) { btns.appendChild(x); });
    var x = button("\u00d7", "dclose bd-close", spec.onClose); x.setAttribute("aria-label", "Close " + spec.title); x.dataset.key = "close"; btns.appendChild(x);
    right.appendChild(btns);
    right.appendChild(scoreLine(place));
    head.appendChild(right);
    host.appendChild(head);
    if (spec.meter) host.appendChild(meterNode(spec.meter));
    if (spec.tabs && spec.tabs.length) host.appendChild(tabsNode(spec.tabs, spec.tab, spec.onTab));
    if (spec.above) host.appendChild(spec.above);
    var body = spec.body; body.classList.add("dbody", "bd-body"); host.appendChild(body);
    if (spec.notice) { var n = el("p", "dnotice", spec.notice); n.setAttribute("role", "status"); host.appendChild(n); }
    if (spec.road) host.appendChild(spec.road);
    if (spec.foot) host.appendChild(spec.foot);
    return body;
  }

  // ---- 3b. THE ONE TILE (contract section 3): every order, law choice, building, act, swap and power is drawn by this ----------------
  // lines(f): f = DolActions.facts(entry). Costs (red where you lack it), Now (good first, then bad in red), then Toward, or why not.
  function lines(f) {
    var box = el("span", "tl-lines");
    function row(label, cls, parts) {
      var r = el("span", "tl-row " + cls); r.appendChild(el("span", "tl-k", label));
      var v = el("span", "tl-v"); parts.forEach(function (p) {
        var chip = el("span", "tl-chip" + (p.bad || p.lack ? " bad" : "") + (p.good ? " good" : ""), p.good ? null : p.text);
        // a good is a picture and a number; pointing at it lights the towns that make it, and a red one opens its card
        if (p.good) { chip.dataset.good = p.good; chip.title = p.text; chip.setAttribute("aria-label", p.text); if (typeof DolArt !== "undefined") chip.appendChild(DolArt.icon(p.good, 18)); chip.appendChild(el("b", null, p.short)); }
        v.appendChild(chip);
      }); r.appendChild(v); box.appendChild(r);
    }
    row("Costs", "costs", f.costs);
    row("Now", "now", f.now);
    if (f.why) box.appendChild(el("span", "tl-why", f.why));
    else if (f.toward) row("Opens", "toward", [{ text: f.toward }]);
    return box;
  }
  // WHAT IT DOES TO YOUR SCORE: two rows of pile pictures. "Score" is exact (this year, in points); "By 1776" is one to three arrows.
  var PILE_ICONS = { wealth: ["coin", "Wealth"], people: ["people", "People"], service: ["muster", "Service"], influence: ["unity", "Influence"],
    mission: ["mission", "Mission"], crown: ["britain", "Crown"], defense: ["militia", "Defense"] };
  function pileIcon(id, px) { var d = PILE_ICONS[id]; return d && typeof DolMarkers !== "undefined" ? DolMarkers.icon(d[0], px) : el("span", "dolicon"); }
  function scoreRow(label, parts) {
    var r = el("span", "tl-row tl-sc"); r.appendChild(el("span", "tl-k", label));
    var v = el("span", "tl-v"); r.appendChild(v);
    if (!parts) v.appendChild(el("span", "tl-wait", "\u2026"));
    else if (!parts.length) v.appendChild(el("span", "tl-wait", "no change"));
    else parts.forEach(function (p) {
      var c = el("span", "tl-pile" + (p.bad ? " bad" : "")); c.appendChild(pileIcon(p.id, 14)); c.appendChild(el("b", null, p.text));
      c.title = PILE_ICONS[p.id][1] + " " + p.say; v.appendChild(c);
    });
    return r;
  }
  // result: DolPlay.effect(). null = still being worked out.
  function scoreInto(box, result) {
    box.textContent = "";
    var ids = Object.keys(PILE_ICONS), min = safe(function () { return DolRules.NOW_MIN; }, 0.05);
    var now = result && result.now ? ids.filter(function (k) { return Math.abs(result.now[k]) >= min; }).map(function (k) {
      var x = result.now[k], t = (x > 0 ? "+" : "\u2212") + (Math.abs(x) >= 9.95 ? Math.round(Math.abs(x)) : Math.max(0.1, Math.round(Math.abs(x) * 10) / 10));
      return { id: k, text: t, bad: x < 0, say: t + " this year" }; }) : null;
    var later = result && result.later ? ids.filter(function (k) { return result.later[k]; }).map(function (k) {
      var n = result.later[k];
      return { id: k, text: new Array(Math.abs(n) + 1).join(n > 0 ? "\u25B2" : "\u25BC"), bad: n < 0, say: (n > 0 ? "up" : "down") + " by 1776" }; }) : null;
    box.appendChild(scoreRow("Score", now));
    box.appendChild(scoreRow("By 1776", later));
  }

  // PREVIEW: pointing at a tile shows ghost numbers (panels.js draws them on the goods bar and the board's meter). A finger has no hover,
  // so the first tap previews and shows "Add this order"; a mouse click acts at once.
  var lastPointer = "mouse", armed = null;
  if (typeof document !== "undefined" && document.addEventListener) document.addEventListener("pointerdown", function (e) { lastPointer = e.pointerType || "mouse"; }, true);
  function ghostOf(o) { if (api.onGhost) api.onGhost(o && o.ghost ? o.ghost : null, !!(o && o.added)); }
  function disarm() { if (armed) { var a = armed; armed = null; if (a.node.parentNode) a.node.parentNode.removeChild(a.node); a.tile.classList.remove("armed"); } }
  // o: { key, name, tag, sub, facts, on, off, radio, press, nav (a press only opens something), arm (the touch button's words),
  //      ghost (order or { key, value }), added, extra ([nodes under the button]) }
  function tile(o) {
    var t = el("div", "tl" + (o.on ? " on" : "") + (o.off ? " off" : ""));
    var b = button("", "tl-btn"); if (o.key) b.dataset.key = o.key;
    var top = el("span", "tl-top"); top.appendChild(el("b", null, o.name)); if (o.tag) top.appendChild(el("em", null, o.tag)); b.appendChild(top);
    if (o.sub) b.appendChild(el("span", "tl-sub", o.sub));
    if (o.facts) b.appendChild(lines(o.facts));
    var choice = o.score !== undefined ? o.score : o.ghost, score = null;
    if (choice && api.onScore) { score = el("span", "tl-lines tl-score"); b.appendChild(score); api.onScore(score, choice, !!o.added, false); }
    if (o.radio) { b.setAttribute("role", "radio"); b.setAttribute("aria-checked", o.on ? "true" : "false"); }
    else if (!o.nav) b.setAttribute("aria-pressed", o.on ? "true" : "false");
    if (o.off) b.setAttribute("aria-disabled", "true");
    b.addEventListener("click", function () {
      var finger = lastPointer !== "mouse";
      if (finger && !o.nav && !o.off && !(o.on && !o.added) && !(armed && armed.tile === t)) {
        disarm(); ghostOf(o);
        var go = button(o.added ? "Take it back" : o.arm || "Add this order", "tl-add", function () { disarm(); ghostOf(null); o.press(); });
        t.classList.add("armed"); t.insertBefore(go, b.nextSibling); armed = { tile: t, node: go };
        return;
      }
      disarm(); ghostOf(null); o.press();
    });
    b.addEventListener("pointerenter", function (e) { if (e.pointerType !== "touch") { ghostOf(o); if (score) api.onScore(score, choice, !!o.added, true); } });
    b.addEventListener("pointerleave", function (e) { if (e.pointerType !== "touch") ghostOf(null); });
    b.addEventListener("focus", function () { if (lastPointer === "mouse" && safe(function () { return b.matches(":focus-visible"); }, false)) ghostOf(o); });
    b.addEventListener("blur", function () { if (lastPointer === "mouse") ghostOf(null); });
    t.appendChild(b);
    (o.extra || []).forEach(function (n) { if (n) t.appendChild(n); });
    return t;
  }

  // ---- 3c. THE ONE LOCKED CARD: closed parts, "Next to open", and anything else still shut are all drawn by this -----------------
  // How far a key is, in words. An act is done or not; everything else is a count.
  function needWords(p) { return p.kind === "act" ? (p.have >= p.need ? "done" : "not yet") : Math.floor(p.have) + " of " + p.need; }
  // One step away: nothing left needs more than one more thing (or, for a number like Favor, three quarters there).
  function oneStep(info) {
    var parts = info.parts || []; if (!parts.length) return false;
    var close = function (p) { return p.need - p.have <= 1 || (p.kind === "stat" && p.have >= 0.75 * p.need); };
    return info.any ? parts.some(close) : parts.every(close);
  }
  // info: one entry of DolPlay.unlocks(part). opts: { onGo } adds the gold button that takes you to the deed.
  function lockedCard(info, opts) {
    var o = opts || {}, c = el("div", "lk" + (oneStep(info) ? " near" : ""));
    c.dataset.key = "lock:" + info.id;
    var top = el("span", "lk-top"); top.appendChild(el("i", "lk-icon")); top.appendChild(el("b", null, info.name)); c.appendChild(top);
    if (info.gives) { var g = el("p", "lk-get"); g.appendChild(el("span", "lk-k", "You would get")); g.appendChild(document.createTextNode(info.gives)); c.appendChild(g); }
    var need = el("div", "lk-need"); need.appendChild(el("span", "lk-k", "To open"));
    (info.parts || []).forEach(function (p, i) {
      if (i && info.any) need.appendChild(el("span", "lk-or", "or"));
      var r = el("span", "lk-row"); r.appendChild(el("span", "lk-word", cap(p.word)));
      var bar = el("span", "lk-bar"), fill = el("i"); fill.style.width = meterAt(p.have, 0, p.need || 1) + "%"; bar.appendChild(fill); r.appendChild(bar);
      r.appendChild(el("span", "lk-n", needWords(p))); need.appendChild(r);
    });
    if (info.hint) need.appendChild(el("span", "lk-hint", info.hint));
    c.appendChild(need);
    if (o.onGo && info.goWord) { var go = button(info.goWord, "lk-go", o.onGo); go.dataset.key = "go:" + info.id; c.appendChild(go); }
    return c;
  }
  function cap(t) { return t ? t.charAt(0).toUpperCase() + t.slice(1) : t; }

  // ---- 4. The post tabs on the right edge: things you only read ------------------------------------------------------------------
  // One open at a time; pressing the open tab again closes it. Last year's news lives inside Letters.
  var TABS = [
    { id: "playbook", name: "Playbook", tut: "mat-button" },      // the player mat: how you plan to win
    { id: "overview", name: "Overview", kind: "overview", tut: "overview-tab" },
    { id: "letters", name: "Letters", kind: "letterlist", also: ["note", "news", "trouble", "yearnews"] },
    { id: "almanac", name: "Almanac", kind: "almanac" },
    { id: "history", name: "History", kind: "history" }
  ];
  var bar = null;
  function openKind() { var c = document.querySelector(".dolcard"); return c && !c.hidden ? c.dataset.kind : null; }
  function playing() { return document.body.dataset.state !== "title" && safe(function () { return !!DolPlay.player(); }, false); }
  function refreshPosts() {
    if (typeof document === "undefined" || !document.body) return;
    if (!bar) { bar = el("nav", "posttabs"); bar.id = "posttabs"; bar.setAttribute("aria-label", "Things to read"); bar.setAttribute("data-tut", "post-tabs"); document.body.appendChild(bar); }
    var tray = document.getElementById("tray");
    bar.hidden = !playing() || !tray || tray.hidden;
    bar.classList.toggle("away", !!tray && tray.classList.contains("away"));
    if (bar.hidden) return;
    var had = document.activeElement && bar.contains(document.activeElement) ? document.activeElement.dataset.post : null;
    var cur = openKind(), unread = typeof DolLetters !== "undefined" ? DolLetters.unread() : 0;
    bar.textContent = "";
    TABS.forEach(function (t) {
      var on = !!t.kind && (cur === t.kind || (t.also || []).indexOf(cur) >= 0);
      var b = button(t.name, "posttab" + (on ? " on" : ""), function () {
        if (t.id === "playbook") { if (typeof DolMat !== "undefined") DolMat.open(); return; }
        if (on) DolCards.close(); else DolCards.open({ kind: t.kind, id: t.kind });
      });
      b.dataset.post = t.id; b.setAttribute("aria-pressed", on ? "true" : "false");
      if (t.tut) b.setAttribute("data-tut", t.tut);
      if (t.id === "letters" && unread) { b.appendChild(el("i", "pcount", String(unread))); b.setAttribute("aria-label", "Letters, " + unread + " not yet read"); }
      bar.appendChild(b);
    });
    if (had) { var again = bar.querySelector('[data-post="' + had + '"]'); if (again) again.focus({ preventScroll: true }); }
  }
  // A town or lot card is a board too: while one is open the Council, rank and mat buttons tuck away (CSS reads this class).
  function markTownCard() {
    var k = openKind();
    if (document.body.classList) document.body.classList.toggle("towncard-open", k === "town" || k === "building");
    refreshPosts();
  }
  if (typeof DolBus !== "undefined") {
    DolBus.on("card:open", markTownCard);
    DolBus.on("card:close", markTownCard);
    ["news:open", "news:close", "changed:close", "game:start"].forEach(function (n) { DolBus.on(n, function () { setTimeout(refreshPosts, 0); }); });
  }

  var api = { places: BY_KEY, draw: draw, tile: tile, lines: lines, onGhost: null, onScore: null, scoreInto: scoreInto, pileIcon: pileIcon, pileRank: pileRank, rankWords: rankWords, fillsWords: fillsWords, meterAt: meterAt, roadNode: roadNode, lockedCard: lockedCard, oneStep: oneStep, needWords: needWords, refreshPosts: refreshPosts };
  return api;
})();

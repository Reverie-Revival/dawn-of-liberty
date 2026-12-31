// DAWN OF LIBERTY: game feel (chunk Q). Small things that make an order feel like a move in a board game: coins that fly between the
// chest and the order cards, a bounce on the newest card, the rank flipping, coins counting up at year's end, the "next step" chip with
// this year's boycott flags, and which town wears a trouble marker. Decoration only: nothing here changes the rules, and every
// movement is skipped when the device asks for reduced motion. All text goes on the page with textContent.
var DolJuice = (function () {
  "use strict";

  // ---- 1. Settings -------------------------------------------------------------------------------------------------------
  var FLY_MS = 400, THUNK_MS = 500, FLIP_MS = 900, COUNT_MS = 1100, MAX_COINS = 8, COIN_EACH = 12;   // one flying coin stands for about COIN_EACH Coin

  // ---- 2. Pure rules (tested in tools/tests/juice.js) ----------------------------------------------------------------------
  // The three things every year asks of you, in order. s: { unread, orders (anything chosen this year) }. now = the step to do next.
  function steps(s) {
    var list = [
      { id: "letters", text: s.unread > 0 ? "Read your letters (" + s.unread + ")" : "Read your letters", done: !(s.unread > 0) },
      { id: "orders", text: "Give your orders", done: !!s.orders },
      { id: "end", text: "End the year", done: false }
    ];
    var now = list.filter(function (x) { return !x.done; })[0].id;
    list.forEach(function (x) { x.now = x.id === now; });
    return list;
  }
  // The boycott tally in words. t: { others (colonies besides you that are joining), mine, needed, of }.
  function tallyWords(t) {
    var joined = t.others + (t.mine ? 1 : 0), head = "Boycott: " + joined + " of " + t.of + " joining, " + t.needed + " needed.";
    var tail = t.others >= t.needed ? "It works with or without you." : t.others + 1 >= t.needed ? (t.mine ? "Your flag makes it work." : "If you join, it works.")
      : "Too few this year, but joining can bring in more next time.";
    return { joined: joined, head: head, tail: tail };
  }
  // One town per trouble. events: [{ id, name, stage, desk }]; towns: [{ id, people, lon }]. Raids wear on the westernmost town, anything
  // else (smallpox comes in through the busiest port) on the biggest. Returns { townId: event }; two troubles never share a town if another is free.
  function troubleTowns(events, towns) {
    var out = {};
    (events || []).forEach(function (e) {
      var order = towns.slice().sort(function (a, b) { return e.id === "raids" ? a.lon - b.lon : b.people - a.people; });
      var t = order.filter(function (x) { return !out[x.id]; })[0] || order[0];
      if (t) out[t.id] = e;
    });
    return out;
  }
  function coinCount(amount) { return Math.max(1, Math.min(MAX_COINS, Math.round(Math.abs(amount) / COIN_EACH))); }

  // ---- 3. Page helpers ------------------------------------------------------------------------------------------------------
  var hasPage = typeof document !== "undefined" && !!document.body;
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function still() { return !hasPage || !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches); }
  function safe(fn, fallback) { try { var v = fn(); return v === undefined ? fallback : v; } catch (e) { return fallback; } }
  function middle(r) { return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }

  // A handful of coins from one point to another, one after the other.
  function fly(from, to, n) {
    if (still()) return;
    for (var i = 0; i < n; i++) (function (i) {
      var c = el("i", "flycoin"); c.style.left = from.x + "px"; c.style.top = from.y + "px";
      c.style.transitionDelay = (i * 60) + "ms"; document.body.appendChild(c); void c.offsetWidth;
      c.style.transform = "translate(" + Math.round(to.x - from.x) + "px," + Math.round(to.y - from.y) + "px)"; c.classList.add("go");
      setTimeout(function () { c.remove(); }, FLY_MS + i * 60 + 60);
    })(i);
  }

  // ---- 4. The tray: coins and the bounce ------------------------------------------------------------------------------------
  var last = null, thunk = null;     // what the tray showed last time: { key, cost, n }
  // Called every time the tray has been rebuilt. A dearer draft sends coins out of the chest; a cheaper one (an order taken back) returns them.
  function tray(node, draft, cost) {
    if (!hasPage) return;
    var key = safe(function () { return DolPlay.player() + "|" + DolPlay.year(); }, ""), n = draft.list.length;
    var before = last && last.key === key ? last : null;
    last = { key: key, cost: cost, n: n };
    if (before && n > before.n) {
      var newest = draft.list[n - 1], builds = draft.list.filter(function (o) { return o.type === "invest"; }).length;
      if (newest.type !== "slot" && newest.type !== "power") thunk = { key: key, build: newest.type === "invest" ? builds - 1 : -1, at: Date.now() };
    } else if (before && n < before.n) thunk = null;
    var age = thunk && thunk.key === key ? Date.now() - thunk.at : THUNK_MS;
    if (age < THUNK_MS && !still()) {      // the tray may be rebuilt twice for one order, so the bounce carries on from where it was
      var full = node.querySelectorAll(".tslot.full"), card = full[full.length - 1];      // cards follow the order of picking
      if (card) { card.classList.add("thunk"); card.style.animationDelay = -age + "ms"; }
    }
    if (!before || Math.abs(cost - before.cost) < 0.5 || node.classList.contains("away")) return;
    var chest = node.querySelector(".tcoin b"), slots = node.querySelector(".tslots");
    if (!chest || !slots) return;
    var a = middle(chest.getBoundingClientRect()), b = middle(slots.getBoundingClientRect()), out = cost > before.cost;
    fly(out ? a : b, out ? b : a, coinCount(cost - before.cost));
  }

  // ---- 5. The "next step" chip and the boycott flags -------------------------------------------------------------------------
  function row() {
    var box = el("div", "tnext"); box.id = "tnext";
    var draft = safe(function () { return DolPlay.draft(); }, { list: [], pol: {} });
    var chip = el("div", "tchip"); chip.setAttribute("data-tut", "next-chip"); chip.setAttribute("aria-label", "What to do now");
    steps({ unread: typeof DolLetters !== "undefined" ? DolLetters.unread() : 0, orders: draft.list.length || Object.keys(draft.pol || {}).length }).forEach(function (s, i) {
      var tap = s.id === "letters" && !s.done ? openLetter : s.id === "orders" && typeof DolMat !== "undefined" ? function () { DolMat.open(); } : null;
      var b = el(tap ? "button" : "span", "tstep" + (s.done ? " done" : "") + (s.now ? " now" : ""));
      if (tap) { b.type = "button"; b.addEventListener("click", tap); }
      b.appendChild(el("i", null, s.done ? "\u2713" : String(i + 1))); b.appendChild(el("span", null, s.text));
      chip.appendChild(b);
    });
    box.appendChild(chip);
    var t = safe(function () { return DolPlay.boycottTally(); }, null);
    if (t) box.appendChild(flags(t));
    return box;
  }
  function openLetter() {
    var l = DolLetters.list().filter(function (x) { return !x.read; })[0];
    if (l) DolLetters.open(l.id);
  }
  function flags(t) {
    var w = tallyWords(t), b = el("button", "tboycott" + (w.joined >= t.needed ? " works" : "")); b.type = "button"; b.setAttribute("data-tut", "boycott-tally");
    var line = el("span", "tflags"); for (var i = 0; i < t.of; i++) line.appendChild(el("i", (i < w.joined ? "up" : "") + (t.mine && i === w.joined - 1 ? " mine" : "") + (i === t.needed - 1 ? " mark" : "")));
    b.appendChild(line); b.appendChild(el("span", "twords", w.joined + " of " + t.of + " \u00b7 " + t.needed + " needed. " + w.tail));
    b.title = w.head + " " + w.tail + " Tap to choose at The Assembly."; b.setAttribute("aria-label", b.title);
    b.addEventListener("click", function () { if (typeof DolPanels !== "undefined") DolPanels.showDecisions("assembly"); });
    return b;
  }
  function refreshRow() {
    var old = hasPage && document.getElementById("tnext");
    if (old && old.parentNode) old.parentNode.replaceChild(row(), old);
  }

  // ---- 6. The rank badge flips ------------------------------------------------------------------------------------------------
  var shown = null, flip = null;     // the rank last seen on the badge: { player, rank }
  // top = the badge's big line, already holding the new rank. The flip waits until the badge can be seen (not during the sweep or a card).
  function rank(top, badge, value, player, word) {
    var modal = document.getElementById("modal");
    if (value == null || badge.classList.contains("away") || (modal && !modal.hidden)) return;
    if (shown && shown.player === player && shown.rank !== value) flip = { player: player, from: shown.rank, to: value, at: Date.now() };
    shown = { player: player, rank: value };
    var age = flip && flip.player === player && flip.to === value ? Date.now() - flip.at : FLIP_MS;
    if (age >= FLIP_MS || still()) return;
    var box = el("span", "rankflip " + (value < flip.from ? "up" : "down")), old = el("span", "rfold", word(flip.from)), fresh = el("span", "rfnew");
    while (top.firstChild) fresh.appendChild(top.firstChild);
    old.style.animationDelay = fresh.style.animationDelay = -age + "ms";
    box.appendChild(old); box.appendChild(fresh); top.appendChild(box);
  }

  // ---- 7. Year's end: coins fly from the towns into the chest while the number counts up ----------------------------------------
  function yearCoins(cell, before, after, words) {
    var num = cell && cell.querySelector("b");
    if (!num || still() || Math.abs(after - before) < 0.5) return;
    var put = function (v) { num.textContent = words(before) + " \u2192 " + words(v); };
    put(before);
    setTimeout(function () {
      var chest = middle(num.getBoundingClientRect()), towns = document.querySelectorAll(".badgelayer .tbadge"), gain = after > before;
      var spots = Array.prototype.map.call(towns, function (e) { return e.getBoundingClientRect(); }).filter(function (r) { return r.width > 0; }).map(middle);
      if (!spots.length) spots = [{ x: window.innerWidth * 0.2, y: window.innerHeight * 0.6 }, { x: window.innerWidth * 0.8, y: window.innerHeight * 0.6 }];
      var n = coinCount(after - before);
      for (var i = 0; i < n; i++) { var s = spots[i % spots.length]; setTimeout(fly.bind(null, gain ? s : chest, gain ? chest : s, 1), i * 90); }
      var t0 = Date.now();
      var tick = setInterval(function () {
        var k = Math.min(1, (Date.now() - t0) / COUNT_MS); put(before + (after - before) * k);
        if (k >= 1 || !num.isConnected) clearInterval(tick);
      }, 50);
    }, 300);
  }

  if (typeof DolBus !== "undefined") {
    DolBus.on("game:start", function () { last = thunk = shown = flip = null; });
    ["card:close", "news:open", "news:close"].forEach(function (n) { DolBus.on(n, function () { setTimeout(refreshRow, 0); }); });
    DolBus.on("changed:close", function () { setTimeout(function () { if (typeof DolPanels !== "undefined") DolPanels.refreshTray(); }, 60); });
  }
  return { steps: steps, tallyWords: tallyWords, troubleTowns: troubleTowns, coinCount: coinCount, tray: tray, row: row, rank: rank, yearCoins: yearCoins };
})();

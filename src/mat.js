// DAWN OF LIBERTY: the player mat (chunk K2). One board-game mat for your colony: this year's three goals, the six ways to play as six tracks with a
// marker on each, your Coin and goods as token stacks, your rank and your Extra hands. It shows and sets things through DolPlay only; the track and
// goal rules are in plans.js. On screen it is called the Playbook; the "Playbook" tab on the right edge opens it (src/board.js). All text goes on the page with textContent, never innerHTML.
(function () {
  "use strict";

  // ---- 1. Settings and word tables --------------------------------------------------------------------------------------
  var PLAN_ICON = { merchant: "trading", grower: "farms", courtier: "britain", patriot: "mission", statesman: "unity", frontiersman: "frontier" };
  var DESK_NAMES = { treasury: "Treasury", trade: "Trade and Works", people: "The People", assembly: "The Assembly", letters: "Diplomacy", militia: "Militia", frontier: "Frontier", mission: "Secret Mission" };
  var COIN_PER_TOKEN = 25, GOOD_PER_TOKEN = 3, MAX_TOKENS = 10;     // how many units one token in a stack stands for, and the tallest stack drawn

  // ---- 2. Small helpers ----------------------------------------------------------------------------------------------------
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function button(label, cls, fn) { var b = el("button", cls, label); b.type = "button"; if (fn) b.addEventListener("click", fn); return b; }
  function icon(kind, px) { return typeof DolMarkers !== "undefined" && DolMarkers.icon ? DolMarkers.icon(kind, px) : el("span"); }
  function ordinal(n) { var v = n % 100, s = ["th", "st", "nd", "rd"]; return n + (s[(v - 20) % 10] || s[v] || s[0]); }
  function safe(fn, fallback) { try { var v = fn(); return v === undefined ? fallback : v; } catch (e) { return fallback; } }
  function say(name, data) { if (typeof DolBus !== "undefined") DolBus.emit(name, data); }
  var NUM = new Intl.NumberFormat("en-US");

  var layer = null, fresh = false, open = false, openTrack = null, seen = null;      // seen = amounts last shown, so changes can float up

  function playing() { return typeof DolPlay !== "undefined" && safe(function () { return !!DolPlay.player(); }, false) && document.body.dataset.state !== "title"; }

  // ---- 4. The mat ----------------------------------------------------------------------------------------------------------------
  function ensureLayer() {
    if (layer) return layer;
    layer = el("div", "matlayer"); layer.id = "mat"; layer.hidden = true;
    layer.addEventListener("click", function (e) { if (e.target === layer) close(); });
    document.body.appendChild(layer);
    document.addEventListener("keydown", function (e) { if (open && e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); } }, true);
    return layer;
  }
  function goDesk(key) {
    close();
    if (typeof DolPanels !== "undefined") DolPanels.showDecisions(key);
  }
  function setFocus(id) {
    var r = safe(function () { return DolPlay.setPolicy("focus", id); }, { ok: false });
    if (r && r.ok !== false) say("policy:set", { key: "focus", value: id });
    render();
  }

  // The one line that says what to do now.
  function nextStep(g, slots, foc) {
    if (safe(function () { return DolPlay.isOver(); }, false)) return { text: "The years are over: time for the vote." };
    var miss = g.list.filter(function (x) { return !x.onTrack; })[0];
    if (miss) return { text: "Next: " + miss.text + ". " + miss.how, desk: miss.desk };
    if (slots && slots.used < slots.slots) return { text: "All your goals are on track, and you have an Extra hand free. Tap a plan below to see its next step." };
    if (foc && foc.current === "none") return { text: "Your goals are on track. You may also lean on one plan: tap it below and set your focus." };
    return { text: "All your goals are on track. Close the Playbook and end the year." };
  }

  function goalsBox(g) {
    var box = el("section", "mt-box mt-goals"); box.setAttribute("data-tut", "mat-goals");
    var head = el("div", "mt-head"); head.appendChild(el("h3", null, "This year's goals")); head.appendChild(el("span", "mt-total", "★ " + g.stars + " won")); box.appendChild(head);
    g.list.forEach(function (x) {
      var card = el("div", "mt-goal" + (x.onTrack ? " on" : ""));
      card.appendChild(el("span", "mt-star", x.onTrack ? "✓" : "☆"));
      if (x.pile && typeof DolBoard !== "undefined") card.appendChild(DolBoard.pileIcon(x.pile, 18));
      var words = el("div", "mt-gwords"); words.appendChild(el("b", null, x.text)); words.appendChild(el("small", null, x.onTrack ? "On track with this year's orders." : x.how)); card.appendChild(words);
      if (!x.onTrack && x.desk) card.appendChild(button("Go", "mt-go", function () { goDesk(x.desk); })).setAttribute("aria-label", "Open " + DESK_NAMES[x.desk]);
      box.appendChild(card);
    });
    if (!g.list.length) box.appendChild(el("p", "mt-note", "No more goals: the years are over."));
    if (g.last) {
      var won = g.last.list.filter(function (x) { return x.done; }).length;
      var p = el("p", "mt-note", "In " + g.last.year + " you won " + won + " of " + g.last.list.length + ": "); p.appendChild(el("span", "mt-last", g.last.list.map(function (x) { return x.done ? "★" : "☆"; }).join(""))); box.appendChild(p);
    }
    box.appendChild(el("p", "mt-note", "Stars are for fun: they add no points."));
    return box;
  }

  function trackRow(t, foc) {
    var isOpen = openTrack === t.id, row = el("div", "mt-track" + (isOpen ? " open" : "") + (foc && foc.current === t.id ? " focus" : "")); row.dataset.plan = t.id;
    var head = button("", "mt-thead", function () { openTrack = isOpen ? null : t.id; render(); });
    head.setAttribute("aria-expanded", isOpen ? "true" : "false");
    head.setAttribute("aria-label", t.name + ": " + t.done + " of " + t.of + " steps. " + (t.next ? "Next: " + t.next.name : "All steps done"));
    var line1 = el("span", "mt-l1"); line1.appendChild(icon(PLAN_ICON[t.id], 22)); line1.appendChild(el("b", null, t.name)); line1.appendChild(el("small", null, t.idea));
    if (foc && foc.current === t.id) line1.appendChild(el("span", "mt-flag", "Your focus"));
    line1.appendChild(el("em", null, t.done + " of " + t.of));
    head.appendChild(line1);
    var rail = el("span", "mt-rail");      // one segment per step, each filled by that step's own bar, so "0 of 5" agrees with what is drawn
    t.steps.forEach(function (s) {
      var seg = el("i", "mt-seg" + (s.done ? " done" : ""));
      if (!s.done && s.after > s.frac + 0.004) { var ghost = el("i", "mt-fill ghost"); ghost.style.width = (100 * s.after) + "%"; seg.appendChild(ghost); seg.title = s.name + ": the faint part is after this year, with your orders"; }
      else seg.title = s.name + ": " + s.words;
      var fill = el("i", "mt-fill"); fill.style.width = (100 * s.frac) + "%"; seg.appendChild(fill);
      if (s.done) seg.appendChild(el("b", null, "\u2713"));
      rail.appendChild(seg);
    });
    head.appendChild(rail);
    head.appendChild(el("span", "mt-next", t.next ? "Next: " + t.next.name + ". " + t.next.gives + "." + (t.next.closed ? " " + t.next.closed + "." : "") : "Every step is done."));
    row.appendChild(head);
    row.appendChild(typeof DolPowers !== "undefined" ? DolPowers.medals(t.roads, goDesk) : el("div", "mt-medals"));      // the Powers earned on this track's roads
    if (isOpen) row.appendChild(trackDetail(t, foc));
    return row;
  }
  function trackDetail(t, foc) {
    var box = el("div", "mt-detail");
    box.appendChild(el("p", "mt-pays", "This plan pays off in: " + t.pays + "."));
    var ol = el("ol", "mt-steps");
    t.steps.forEach(function (s) {
      var li = el("li", s.done ? "done" : t.next === s || (t.next && t.next.name === s.name) ? "next" : "");
      li.appendChild(el("span", "mt-tick", s.done ? "✓" : ""));
      var w = el("div"); w.appendChild(el("b", null, s.name)); w.appendChild(el("small", null, s.gives + (s.from ? ". Not yet" : "") + "."));
      li.appendChild(w);
      li.appendChild(el("em", null, s.done ? "" : s.closed || s.words));
      if (!s.done && !s.from && !s.closed) li.appendChild(button(DESK_NAMES[s.desk], "mt-go", function () { goDesk(s.desk); }));
      ol.appendChild(li);
    });
    box.appendChild(ol);
    var ch = foc && foc.choices.filter(function (c) { return c.id === t.id; })[0];
    if (ch) {
      var f = el("div", "mt-focus"); f.setAttribute("data-tut", "mat-focus");
      f.appendChild(el("b", null, "Set your focus on the " + t.name + " plan"));
      f.appendChild(el("p", "up", "You get: " + ch.bonus + "."));
      f.appendChild(el("p", "down", "It costs: " + ch.drawback + "."));
      var on = foc.current === t.id;
      f.appendChild(button(on ? "Focused. Tap to drop it" : "Focus on this plan", "mt-set" + (on ? " on" : ""), function () { setFocus(on ? "none" : t.id); }));
      f.appendChild(el("p", "mt-note", "Free, for one plan at a time. It starts this year and stays until you change it."));
      box.appendChild(f);
    }
    return box;
  }

  function stack(id, iconName, name, amount, per, before) {
    var box = el("div", "mt-stack"); box.dataset.good = id;
    var pile = el("span", "mt-pile"), n = Math.max(0, Math.min(MAX_TOKENS, Math.ceil(amount / per - 1e-9)));
    for (var k = 0; k < n; k++) pile.appendChild(el("i"));
    box.appendChild(pile);
    var lab = el("span", "mt-slab"); lab.appendChild(icon(iconName, 20)); lab.appendChild(el("b", null, NUM.format(Math.round(amount)))); box.appendChild(lab);
    box.appendChild(el("small", null, name));
    var d = before == null ? 0 : Math.round(amount - before);
    if (d) box.appendChild(el("span", "mt-float " + (d > 0 ? "up" : "down"), (d > 0 ? "+" : "−") + Math.abs(d) + " " + name));
    box.title = name + ": " + Math.round(amount) + ". One token is about " + per + ".";
    return box;
  }
  function storesBox(slots) {
    var box = el("section", "mt-box mt-stores"); box.setAttribute("data-tut", "mat-stores");
    var head = el("div", "mt-head"); head.appendChild(el("h3", null, "Coin and goods")); box.appendChild(head);
    var e = typeof DolCards !== "undefined" && DolCards.economy ? safe(function () { return DolCards.economy(); }, null) : null;
    if (e) {
      var key = safe(function () { return DolPlay.player(); }, ""), before = seen && seen.player === key ? seen : null, now = { player: key, coin: e.coin.left };
      var row = el("div", "mt-stacks");
      row.appendChild(stack("coin", "coin", "Coin", e.coin.left, COIN_PER_TOKEN, before ? before.coin : null));
      e.goods.forEach(function (g) { if (g.shown == null || g.never) return; now[g.id] = g.shown; row.appendChild(stack(g.id, g.icon, g.name, g.shown, GOOD_PER_TOKEN, before ? before[g.id] : null)); });
      box.appendChild(row); seen = now;
      box.appendChild(el("p", "mt-note", "What you have left after this year's orders."));
    }
    if (slots && safe(function () { return DolPlay.tabShown("mission", "slots"); }, true)) {
      var sl = el("div", "mt-slots"); sl.appendChild(el("b", null, "Extra hands"));
      for (var k = 0; k < slots.slots; k++) sl.appendChild(el("span", "mt-slot " + (k < slots.used ? "full" : "open"), k < slots.used ? "✓" : ""));
      slots.locked.forEach(function (info) { var s = el("span", "mt-slot locked", String(info.slot)); s.title = info.met ? "Open Extra hand " + info.slot + " for " + Math.round(info.cost) + " Coin in This Year" : "Extra hand " + info.slot + " needs " + info.deed; sl.appendChild(s); });
      sl.appendChild(el("small", null, Math.max(0, slots.slots - slots.used) + " free. Each tab takes one pick a year; an Extra hand is one more."));
      box.appendChild(sl);
      if (slots.locked[0]) box.appendChild(nextSlotLine(slots.locked[0]));
    }
    return box;
  }

  // THE WHOLE TREE: every key by part, open or how to open it. Dated things are not listed before their year.
  var PART_ORDER = ["treasury", "trade", "people", "assembly", "letters", "militia", "frontier", "mission"];
  var openPart = null;
  function treeBox() {
    var keys = safe(function () { return DolPlay.keys(); }, []); if (!keys.length) return null;
    var box = el("section", "mt-box mt-tree"); box.setAttribute("data-tut", "mat-tree");
    var head = el("div", "mt-head"); head.appendChild(el("h3", null, "What opens what")); head.appendChild(el("span", "mt-hint", "Tap a part")); box.appendChild(head);
    PART_ORDER.forEach(function (place) {
      var list = keys.filter(function (k) { return k.place === place; }); if (!list.length) return;
      var got = list.filter(function (k) { return k.open; }).length;
      var row = button("", "mt-part" + (openPart === place ? " on" : ""), function () { openPart = openPart === place ? null : place; render(); });
      row.appendChild(el("b", null, DESK_NAMES[place])); row.appendChild(el("span", null, got + " of " + list.length + " open \u25be"));
      row.setAttribute("aria-expanded", openPart === place ? "true" : "false"); box.appendChild(row);
      if (openPart !== place) return;
      var ol = el("ul", "mt-keys");
      list.forEach(function (k) {
        var li = el("li", k.open ? "open" : "shut");
        li.appendChild(el("i", "lk-icon" + (k.open ? " open" : "")));
        var w = el("div"); w.appendChild(el("b", null, k.name)); w.appendChild(el("small", null, k.gives)); li.appendChild(w);
        var words = k.open ? "Open" : (k.parts || []).length ? k.parts.map(function (p) { return p.word + " " + DolBoard.needWords(p); }).join(k.any ? " or " : " and ") : k.hint;
        li.appendChild(el("em", null, words + (!k.open && k.hint && (k.parts || []).length ? ". " + k.hint : "")));
        ol.appendChild(li);
      });
      box.appendChild(ol);
    });
    return box;
  }

  // What opens the next shut slot, in words (an iPad has no hover tips), as a button when it can be bought now.
  function nextSlotLine(info) {
    var name = "Extra hand " + info.slot + ": open it for " + Math.round(info.cost) + " Coin";
    if (!info.met) return el("p", "mt-slotline", "Extra hand " + info.slot + " needs " + info.deed + " (now " + info.progress + "), then " + Math.round(info.cost) + " Coin.");
    if (!safe(function () { return DolPlay.canAdd({ type: "slot" }).ok; }, false)) return el("p", "mt-slotline", name + ". You need more Coin.");
    return button(name, "mt-go mt-slotbuy", function () {
      var r = safe(function () { return DolPlay.addOrder({ type: "slot" }); }, { ok: false });
      if (r && r.ok !== false) say("order:add", { order: r.order });
      render();
    });
  }

  function render() {
    if (!open) return;
    var keep = layer.firstChild ? layer.firstChild.scrollTop : 0;
    var g = safe(function () { return DolPlay.goals(); }, null), tracks = safe(function () { return DolPlay.plans(); }, []);
    var st = safe(function () { return DolPlay.standings(); }, null), slots = safe(function () { return DolPlay.slotsUsed(); }, null), foc = safe(function () { return DolPlay.focus(); }, null);
    if (!g) { close(); return; }
    layer.textContent = "";
    var board = el("div", "mat" + (fresh ? " in" : "")); fresh = false; board.setAttribute("role", "dialog"); board.setAttribute("aria-modal", "true"); board.setAttribute("aria-label", "Your Playbook"); board.setAttribute("data-tut", "mat");
    var head = el("header", "mt-top");
    var title = el("div", "mt-title"); title.appendChild(el("small", null, "Year " + g.year)); title.appendChild(el("h2", null, safe(function () { return DolPlay.colonyName(DolPlay.player()); }, "Your colony") + ": your Playbook")); head.appendChild(title);
    if (st) {      // the rank links to the Overview (chunk M); no place is shown before a year has been played
      var sb = safe(function () { return DolPlay.scoreboard(); }, null), ranked = !sb || sb.ranked;
      var rank = button("", "mt-rank", function () { close(); if (typeof DolCards !== "undefined") DolCards.open({ kind: "overview", id: "overview" }); });
      rank.appendChild(el("b", null, ranked ? ordinal(st.rank) : "\u2013")); rank.appendChild(el("small", null, ranked ? "of " + st.of + " \u25b8" : "not ranked \u25b8"));
      rank.setAttribute("aria-label", "Open your Overview"); head.appendChild(rank);
    }
    var x = button("×", "mt-close", close); x.setAttribute("aria-label", "Close your Playbook"); head.appendChild(x);
    board.appendChild(head);
    var step = nextStep(g, slots, foc), ns = el("div", "mt-nextstep"); ns.setAttribute("data-tut", "mat-next"); ns.appendChild(el("span", null, step.text));
    if (step.desk) ns.appendChild(button("Open " + DESK_NAMES[step.desk], "mt-go", function () { goDesk(step.desk); }));
    board.appendChild(ns);
    var grid = el("div", "mt-grid");
    grid.appendChild(goalsBox(g));
    var tb = el("section", "mt-box mt-tracks"); tb.setAttribute("data-tut", "mat-tracks");
    var th = el("div", "mt-head"); th.appendChild(el("h3", null, "Six ways to play")); th.appendChild(el("span", "mt-hint", "Tap a plan to see its steps")); tb.appendChild(th);
    tracks.forEach(function (t) { tb.appendChild(trackRow(t, foc)); });
    grid.appendChild(tb);
    grid.appendChild(storesBox(slots));
    board.appendChild(grid);
    var tree = treeBox(); if (tree) board.appendChild(tree);
    layer.appendChild(board);
    board.scrollTop = keep;
  }

  function show(plan) {
    if (!playing()) return;
    ensureLayer();
    if (typeof DolCards !== "undefined" && DolCards.isOpen && DolCards.isOpen()) DolCards.close();
    if (typeof DolPanels !== "undefined" && DolPanels.isDecisionsOpen && DolPanels.isDecisionsOpen()) DolPanels.hide();
    if (plan) openTrack = plan;
    fresh = !open; open = true; layer.hidden = false; document.body.classList.add("matopen"); render();
    say("screen:open", { id: "mat" });
  }
  function close() {
    if (!open) return;
    open = false; document.body.classList.remove("matopen"); layer.hidden = true; layer.textContent = "";
    say("screen:close", { id: "mat" });
  }
  // Called whenever the tray redraws (orders, laws, a new year), so an open Playbook never shows old numbers.
  function refresh() { if (open) render(); }

  if (typeof DolBus !== "undefined") DolBus.on("game:start", function () { seen = null; openTrack = null; });
  globalThis.DolMat = { open: show, close: close, refresh: refresh, isOpen: function () { return open; } };
})();

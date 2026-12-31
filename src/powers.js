// POWERS ON SCREEN (docs/decisions/2026-12-29-powers-mission-and-trade.md). Three small pieces, used by the desks, the Overview, the cards and the
// player mat: the ladder of one road (three rungs, price, what each would do for you today, a Buy button), the "Builds toward" line under a card,
// and the medals on a mat track. Everything is read from and ordered through DolPlay; no rule is decided here. Every control is a tap (iPad).
(function () {
  "use strict";
  var ROMAN = ["I", "II", "III"];
  var picked = {};      // road id -> the good chosen for its next route
  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  function button(label, cls, fn) { var b = el("button", cls, label); b.type = "button"; b.addEventListener("click", function (ev) { ev.stopPropagation(); fn(ev); }); return b; }
  function safe(fn, d) { try { var v = fn(); return v === undefined || v === null ? d : v; } catch (e) { return d; } }
  function coin(n) { return String(Math.round(n)); }
  function one(n) { return String(Math.round(n * 10) / 10); }
  function road(id) { return safe(function () { return DolPlay.road(id); }, null); }

  function todayWords(rg) {
    var t = rg.today;
    if (!t) return "";
    if (t.kind === "sight") {
      if (!t.ups.length) return "For you today: nothing gets dearer next year, so sell. You would still sell before the others.";
      var list = t.ups.map(function (u) { return u.name + " " + one(u.now) + " to " + one(u.next); }).join(", ");
      return "For you today: dearer next year are " + list + (t.coin >= 1 ? ". Waiting with what you have is worth about +" + coin(t.coin) + " Coin" : "") + ".";
    }
    if (t.kind === "route") return t.coin >= 1 ? "For you today: about +" + coin(t.coin) + " Coin a year (" + t.names.join(" and ") + ")." : "For you today: you have little to spare to ship yet.";
    return "";
  }

  // A rung is shown once it is yours or its deed is done. Until then it is a locked card under "Next to open" (and in the Playbook).
  function shownRungs(id, r) {
    var open = {}; safe(function () { return DolPlay.keys(); }, []).forEach(function (k) { if (k.open) open[k.id] = true; });
    return r.rungs.filter(function (rg) { return rg.owned || rg.ordered || (rg.next && (id === "mission" || open["pw:" + id + ":" + rg.n])); });
  }

  // One road: the rungs you have, and the next one. onChange is called after a Buy, so the screen can redraw itself. opts.title = the heading (false for none).
  function ladder(id, onChange, opts) {
    var r = road(id);
    if (!r) return null;
    opts = opts || {};
    var box = el("div", "pw-road"); box.setAttribute("data-tut", "powers-" + id);
    if (opts.title !== false) box.appendChild(el("h4", "pw-title dgroup", r.name + " powers"));
    shownRungs(id, r).forEach(function (rg) {
      var row = el("div", "pw-rung" + (rg.owned ? " owned" : rg.next ? " next" : " later") + (rg.ordered ? " ordered" : ""));
      var medal = el("span", "pw-medal", rg.owned ? "\u2713" : ROMAN[rg.n - 1]); row.appendChild(medal);
      var body = el("div", "pw-body");
      var head = el("div", "pw-head"); head.appendChild(el("b", null, rg.name));
      head.appendChild(el("em", null, rg.owned ? "Yours" : rg.ordered ? "Ordered" : coin(rg.cost) + " Coin")); body.appendChild(head);
      body.appendChild(el("p", "pw-what", rg.what));
      if (rg.gives) body.appendChild(el("p", "pw-today", "For you: " + rg.gives + "."));
      if (rg.owned && rg.route !== undefined && r.routes.length) body.appendChild(el("p", "pw-today", "Your routes: " + r.routes.map(function (x) { return x.name + " to " + x.to; }).join("; ") + "."));
      if (!rg.owned) {
        var today = todayWords(rg);
        if (today) body.appendChild(el("p", "pw-today", today));
        var words = safe(function () { return DolActions.rungDeed(rg); }, rg.deed), so = safe(function () { return rg.parts ? DolActions.deedProgress(rg.parts) : rg.progress; }, rg.progress);
        var two = (rg.parts || []).some(function (p) { return p.kind === "swaps"; }) ? " A joint venture counts as two swaps." : "";
        var deed = el("p", "pw-deed" + (rg.met ? " met" : ""), rg.met ? "\u2713 Deed done." : words + ". So far: " + so + "." + two);
        body.appendChild(deed);
      }
      if (rg.next && !rg.ordered) {
        var good = null;
        if (rg.route && rg.met && rg.choices) {
          var free = rg.choices.filter(function (c) { return !c.taken; });
          var best = free.slice().sort(function (a, b) { return b.extra - a.extra; })[0];
          good = picked[id] && free.some(function (c) { return c.good === picked[id]; }) ? picked[id] : best && best.good;
          body.appendChild(el("p", "pw-what", "Pick the good for this route:"));
          var row2 = el("div", "pw-goods"); row2.setAttribute("role", "radiogroup");
          free.forEach(function (c) {
            var b = button("", "pw-good" + (c.good === good ? " on" : ""), function () { picked[id] = c.good; if (onChange) onChange(); });
            b.appendChild(el("b", null, c.name)); b.appendChild(el("small", null, "to " + c.to + (c.britain ? " *" : ""))); b.appendChild(el("small", null, "+" + coin(c.extra) + " a year"));
            b.setAttribute("role", "radio"); b.setAttribute("aria-checked", c.good === good ? "true" : "false"); row2.appendChild(b);
          });
          body.appendChild(row2);
          if (free.some(function (c) { return c.britain; })) body.appendChild(el("p", "pw-note", "* The road to Britain shuts in a year you join a boycott, and when the fighting starts."));
        }
        var buy = button(rg.legal ? "Buy for " + coin(rg.cost) + " Coin" : rg.met ? "Buy: " + rg.why : "Buy (do the deed first)", "pw-buy", function () {
          var o = id === "mission" ? { type: "slot" } : { type: "power", road: id };
          if (good) o.route = good;
          var res = safe(function () { return DolPlay.pickOrder(o); }, { ok: false });
          if (res.ok && typeof DolBus !== "undefined") DolBus.emit("order:add", { order: res.order || o });
          if (onChange) onChange(res);
        });
        // a draft can spend the Coin first: ask the engine whether this purchase still fits
        if (rg.legal) {
          var can = safe(function () { return DolPlay.canAdd(good ? { type: "power", road: id, route: good } : id === "mission" ? { type: "slot" } : { type: "power", road: id }); }, { ok: true });
          if (!can.ok) { buy.disabled = true; buy.textContent = can.why; }
        } else buy.disabled = true;
        body.appendChild(buy);
      }
      if (rg.ordered) body.appendChild(el("p", "pw-note", "In your orders (see the tray). Tap the x there to take it back."));
      row.appendChild(body); box.appendChild(row);
    });
    return box;
  }

  // "Builds toward: Named route (trading house 2 of 3)" under a card. Null when the order moves no deed forward.
  function line(order) {
    if (!order || typeof DolPlay === "undefined") return null;
    var list = safe(function () { return DolPlay.buildsToward(order); }, []);
    if (!list.length) return null;
    var box = el("span", "pw-toward");
    list.forEach(function (t) {
      var words = safe(function () { return DolActions.tidyToward(t.text); }, t.text);
      box.appendChild(el("span", t.done ? "done" : "", t.done ? "This completes it: " + words + ". Then " + coin(t.cost) + " Coin to own it." : "Builds toward: " + words));
    });
    return box;
  }

  // The medals of the roads on one mat track (only roads that exist so far). onOpen(desk) opens the desk with the ladder.
  function medals(roads, onOpen) {
    var box = el("div", "mt-medals"); box.dataset.roads = roads.join(" ");
    roads.forEach(function (id) {
      var r = road(id);
      if (!r) return;
      var b = button("", "pw-medals", function () { onOpen(r.desk); });
      b.appendChild(el("span", "pw-mname", r.name));
      r.rungs.forEach(function (rg) { b.appendChild(el("span", "pw-medal small " + (rg.owned ? "owned" : rg.next && rg.met ? "ready" : ""), rg.owned ? "\u2713" : ROMAN[rg.n - 1])); });
      var nx = r.rungs[r.owned];
      b.appendChild(el("small", null, !nx ? "All owned" : (nx.met ? "Ready: " : "Next: ") + nx.name));
      b.setAttribute("aria-label", r.name + " powers: " + r.owned + " of " + r.rungs.length + " owned. Open.");
      box.appendChild(b);
    });
    return box;
  }

  globalThis.DolPowers = { ladder: ladder, line: line, medals: medals };
})();

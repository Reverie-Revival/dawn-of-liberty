// DAWN OF LIBERTY: the game screens. The decisions panel (three tabs), the DONE button, the "What changed" card,
// the vote at the end of 1775 and the ending screen.
//
// This file only talks to the game through the global DolPlay (src/play.js); it never touches the rules engine.
// All text is put on the page with textContent (never innerHTML), so no game text can ever turn into page code.
//
// Numbered sections: 1 settings and word tables, 2 small helpers, 3 the decisions panel, 4 the cards (what changed,
// vote, ending), 5 public functions (DolPanels).
(function () {
  "use strict";

  // ---- 1. Settings and word tables ----------------------------------------------------------------------------
  // Plain-language names. If the engine adds something new that is not in a table, the raw id is shown instead.
  const POLICY_LABELS = {
    tax:     { name: "Taxes", hint: "Low taxes keep people happy; high taxes bring in more Coin.",
               options: { low: "Low", normal: "Normal", high: "High" } },
    land:    { name: "Selling land", hint: "Cheap land draws settlers; strict prices earn more Coin.",
               options: { cheap: "Cheap", normal: "Normal", strict: "Strict" } },
    tol:     { name: "Who may settle", hint: "",
               options: { open: "Open to other faiths", main: "Main faith only" } },
    stance:  { name: "Answer to Britain", hint: "How your colony replies to the King's laws.",
               options: { comply: "Obey", petition: "Ask politely", defy: "Defy" } },
    west:    { name: "Western lands", hint: "",
               options: { honour: "Keep to the Proclamation Line", push: "Push west" } },
    trade:   { name: "Trade rules", hint: "Smuggling earns more but makes Britain suspicious.",
               options: { legal: "Follow the rules", smuggleLittle: "Smuggle a little", smuggleLot: "Smuggle a lot" } },
    boycott: { name: "Boycott of British goods", hint: "Only counts in years when a boycott is called.",
               options: { no: "Stay out", join: "Join" } },
  };
  const SECTOR_LABELS = { farms: "Farms", plantations: "Plantations", fisheries: "Fisheries", lumber: "Lumber", shipyards: "Shipyards",
    mills: "Mills and Distilleries", trading: "Trading Houses", schools: "Schools and Press", militia: "Militia" };
  const GOOD_LABELS = { provisions: "Provisions", cash: "Cash Crops", timber: "Timber and Naval Stores", furs: "Furs",
    rum: "Rum and Molasses", imports: "Imported Goods" };
  const METER_LABELS = [
    ["coin", "Coin", "Money to spend on orders."],
    ["people", "People", "How many people live in your colony."],
    ["contentment", "Contentment", "How happy your people are."],
    ["goodwill", "Goodwill", "Other colonies' trust in you."],
    ["defense", "Defense", "How ready your militia is."],
    ["patriot", "Patriot feeling", "How strongly people want liberty."],
    ["suspicion", "Suspicion", "How closely Britain is watching you."],
    ["favor", "Crown Favor", "How much the King likes you."],
  ];
  const ORDER_GROUPS = [   // the order the groups appear in the Orders tab
    ["invest", "Build up your colony"], ["recruit", "Leaders"], ["aid", "Help the colonies together"], ["sympathy", "Help a colony in trouble"],
    ["muster", "Drill the militia"], ["petition", "Write to Britain"], ["deals", "Trade deals"], ["mission", "Your colony's mission"],
  ];
  const ENDING_BLURB = {   // one friendly line per ending; the engine only gives the name
    "Declaration Day": "The colonies stand together and declare independence.",
    "A House Divided": "Independence passes, but the colonies are not united.",
    "The Olive Branch": "The colonies ask the King for peace once more.",
    "The King's Peace": "Britain keeps its hold on the colonies.",
  };
  const NUM_FMT = new Intl.NumberFormat("en-US");

  // ---- 2. Small helpers ------------------------------------------------------------------------------------------
  function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function button(label, cls, fn) { const b = el("button", cls, label); b.type = "button"; if (fn) b.addEventListener("click", fn); return b; }
  function num(v) { return typeof v === "number" ? (Math.abs(v - Math.round(v)) < 0.05 ? String(Math.round(v)) : v.toFixed(1)) : String(v); }
  function people(n) { return NUM_FMT.format(Math.round(n)); }
  function delta(a, b, fmt) { const d = b - a; return (d > 0 ? "+" : d < 0 ? "−" : "") + fmt(Math.abs(d)); }
  // Colony names and "is this my colony?" go through DolPlay, which owns the map-id / engine-id translation
  // (ids may arrive as map ids, "new-hampshire", or engine ids, "newhampshire").
  function colonyName(id) { return DolPlay.colonyName(id); }
  function isMine(id) { return DolPlay.mapId(id) === DolPlay.player(); }
  // data-key marks a control so it can be found again after the panel is rebuilt (keeps keyboard focus in place).
  function keyed(b, key) { b.dataset.key = key; return b; }

  // ---- 3. The decisions panel -------------------------------------------------------------------------------------
  const ui = { panel: null, chip: null, modal: null, card: null };
  let hooks = { onYearDone: function () {}, onGameEnd: function () {} };
  let tab = "policies", notice = "", playing = false, scrollReset = false;

  function init(h) {
    hooks = Object.assign(hooks, h || {});
    ui.panel = document.getElementById("decide"); ui.chip = document.getElementById("decideChip");
    ui.modal = document.getElementById("modal"); ui.card = document.getElementById("modalCard");
  }

  // Label for an order, used in the chosen-orders list and on the order buttons.
  function orderLabel(o) {
    if (o.type === "invest") return "Build " + (SECTOR_LABELS[o.sector] || o.sector);
    if (o.type === "recruit") return "Recruit a leader";
    if (o.type === "aid") return o.to === "common" ? "Give " + o.amount + " Coin to the common cause" : "Send " + o.amount + " Coin to " + colonyName(o.to);
    if (o.type === "muster") return "Muster the militia";
    if (o.type === "petition") return "Petition the King";
    if (o.type === "deal") return "Trade " + o.give.amount + " " + (GOOD_LABELS[o.give.good] || o.give.good) + " to " + colonyName(o.with) + " for " + o.get.amount + " " + (GOOD_LABELS[o.get.good] || o.get.good);
    if (o.type === "mission") return "Work on your mission";
    return o.type;
  }
  // Only these fields may go to the engine: it refuses orders carrying anything else (cost, why...).
  function cleanOrder(o) {
    if (o.type === "invest") return { type: "invest", sector: o.sector };
    if (o.type === "aid") return { type: "aid", to: o.to, amount: o.amount };
    if (o.type === "deal") return { type: "deal", with: o.with, give: { good: o.give.good, amount: o.give.amount }, get: { good: o.get.good, amount: o.get.amount } };
    return { type: o.type };
  }

  // While the panel is open the chip is hidden, so only one of the two needs redrawing.
  function rerender() { if (!ui.panel.hidden) renderPanel(); else refreshChip(); }

  function renderPanel() {
    const p = ui.panel;
    // The panel is rebuilt from scratch on every click, which would jump the list back to the top and drop keyboard
    // focus. So remember the scroll position and the focused control (by data-key) and put them back afterwards.
    const oldBody = p.querySelector(".dbody"), keepScroll = oldBody && !scrollReset ? oldBody.scrollTop : 0;
    const focusKey = p.contains(document.activeElement) && document.activeElement.dataset ? document.activeElement.dataset.key : null;
    scrollReset = false;
    p.textContent = "";
    // Each fact is asked for once per render and handed down (meters() already holds the order counts).
    const legal = DolPlay.legal(), m = DolPlay.meters(), chk = DolPlay.check(), used = m.orders;
    // header
    const head = el("div", "dhead");
    const title = el("div", "dtitle"); title.appendChild(el("small", null, "Year")); title.appendChild(el("b", null, String(DolPlay.year())));
    head.appendChild(title);
    head.appendChild(el("div", "dsub", "Decisions for " + colonyName(DolPlay.player())));
    head.appendChild(button("×", "dclose", hide)).setAttribute("aria-label", "Close decisions");
    p.appendChild(head);
    // money strip: Coin now, what the draft costs, People
    const strip = el("div", "dstrip");
    const cost = chk && typeof chk.cost === "number" ? chk.cost : 0;
    strip.appendChild(stat("Coin", num(m.coin)));
    strip.appendChild(stat("Cost", num(cost), cost > m.coin + 0.001 ? "bad" : ""));
    strip.appendChild(stat("Left over", num(m.coin - cost), m.coin - cost < 0 ? "bad" : ""));
    strip.appendChild(stat("People", people(m.people)));
    p.appendChild(strip);
    // tabs
    const tabs = el("div", "dtabs"); tabs.setAttribute("role", "tablist");
    [["policies", "Policies"], ["orders", "Orders"], ["britain", "Britain"]].forEach(function (t) {
      const b = button(t[1], "dtab" + (tab === t[0] ? " on" : ""), function () { tab = t[0]; notice = ""; scrollReset = true; renderPanel(); });
      keyed(b, "tab:" + t[0]); b.setAttribute("role", "tab"); b.setAttribute("aria-selected", tab === t[0] ? "true" : "false");
      tabs.appendChild(b);
    });
    p.appendChild(tabs);
    const body = el("div", "dbody");
    if (tab === "policies") renderPolicies(body, legal); else if (tab === "orders") renderOrders(body, legal, chk, used); else renderBritain(body, m);
    p.appendChild(body);
    // footer: messages and the big DONE button
    const foot = el("div", "dfoot");
    if (notice) foot.appendChild(el("p", "dnotice", notice));
    foot.appendChild(el("p", "dslots", used.normal + " of " + used.slots + " orders used" + (used.missionSlot ? " · Mission " + used.mission + " of " + used.missionSlot : "")));
    const done = keyed(button("DONE", "done", onDone), "done");
    if (chk && chk.ok === false) done.classList.add("warn");
    foot.appendChild(done);
    p.appendChild(foot);
    body.scrollTop = keepScroll;
    if (focusKey) { const again = Array.from(p.querySelectorAll("[data-key]")).find(function (n) { return n.dataset.key === focusKey; }); if (again) again.focus({ preventScroll: true }); }
  }
  function stat(label, value, cls) { const s = el("div", "stat" + (cls ? " " + cls : "")); s.appendChild(el("small", null, label)); s.appendChild(el("b", null, value)); return s; }

  function renderPolicies(body, legal) {
    body.appendChild(el("p", "dhelp", "Policies are free. Each one lasts all year. Pick one choice for each."));
    const draft = DolPlay.draft(), keys = Object.keys(legal.policies);
    keys.forEach(function (key) {
      const pol = legal.policies[key], lab = POLICY_LABELS[key] || { name: key, hint: "", options: {} };
      const chosen = draft.pol && draft.pol[key] != null ? draft.pol[key] : pol.current;
      const box = el("div", "policy");
      box.appendChild(el("h4", null, lab.name));
      if (lab.hint) box.appendChild(el("p", "phint", lab.hint));
      const row = el("div", "choices"); row.setAttribute("role", "radiogroup"); row.setAttribute("aria-label", lab.name);
      pol.options.forEach(function (opt) {
        const b = button(lab.options[opt] || opt, "choice" + (opt === chosen ? " on" : ""), function () {
          const r = DolPlay.setPolicy(key, opt);
          notice = r && r.ok === false ? (r.errors || []).join(" ") : "";
          rerender();
        });
        keyed(b, "pol:" + key + ":" + opt); b.setAttribute("role", "radio"); b.setAttribute("aria-checked", opt === chosen ? "true" : "false");
        row.appendChild(b);
      });
      box.appendChild(row);
      if (chosen !== pol.current) box.appendChild(el("p", "pnow", "Now: " + (lab.options[pol.current] || pol.current) + ". This changes when you press DONE."));
      body.appendChild(box);
    });
  }

  function renderOrders(body, legal, chk, used) {
    body.appendChild(el("p", "dhelp", "You have " + used.slots + " orders this year" + (used.missionSlot ? ", plus " + used.missionSlot + " extra for your Mission" : "") + ". Tap an order to add it."));
    if (legal.status === "suspended") body.appendChild(el("p", "dnotice", "Britain has suspended your charter. You have fewer orders."));
    // the chosen list
    const draft = DolPlay.draft(), mine = el("div", "chosen");
    mine.appendChild(el("h4", null, "Your orders this year (" + used.normal + " of " + used.slots + (used.missionSlot ? ", mission " + used.mission + " of " + used.missionSlot : "") + ")"));
    if (!draft.list.length) mine.appendChild(el("p", "empty", "Nothing chosen yet. You may end the year with no orders."));
    draft.list.forEach(function (o, i) {
      const r = el("div", "chosenrow"); r.appendChild(el("span", null, orderLabel(o)));
      r.appendChild(keyed(button("Remove", "small", function () { DolPlay.removeOrder(i); notice = ""; rerender(); }), "rm:" + i));
      mine.appendChild(r);
    });
    if (chk && chk.ok === false && chk.errors && chk.errors.length) mine.appendChild(el("p", "dnotice", chk.errors.join(" ")));
    body.appendChild(mine);
    // comeback paths (only when the charter is suspended)
    if (legal.paths && legal.paths.length) {
      const box = el("div", "policy"); box.appendChild(el("h4", null, "Comeback path"));
      const row = el("div", "choices");
      [["shadow", "Shadow Assembly"], ["loyalist", "Loyalist Turn"]].forEach(function (p) {
        if (legal.paths.indexOf(p[0]) < 0) return;
        row.appendChild(keyed(button(p[1], "choice" + (draft.path === p[0] ? " on" : ""), function () { DolPlay.setPath(draft.path === p[0] ? null : p[0]); rerender(); }), "path:" + p[0]));
      });
      box.appendChild(row); body.appendChild(box);
    }
    // everything you can add, in groups
    ORDER_GROUPS.forEach(function (g) {
      let items = legal[g[0]];
      if (!items) return;
      if (!Array.isArray(items)) items = [items];
      if (!items.length) return;
      const box = el("div", "ogroup"); box.appendChild(el("h4", null, g[1]));
      items.forEach(function (o, i) { box.appendChild(keyed(orderButton(o, g[0]), "ord:" + g[0] + ":" + i)); });
      body.appendChild(box);
    });
  }

  function orderButton(o, group) {
    const b = el("button", "order" + (o.legal ? "" : " off")); b.type = "button";
    const top = el("span", "otop");
    let label = orderLabel(o);
    if (group === "invest") label = "Build " + (SECTOR_LABELS[o.sector] || o.sector) + " (level " + o.level + ")";
    if (group === "mission" && o.text) label = o.text;
    top.appendChild(el("b", null, label));
    top.appendChild(el("em", null, o.cost > 0 ? num(o.cost) + " Coin" : "Free"));
    b.appendChild(top);
    if (group === "mission" && o.stepsNeeded) b.appendChild(el("span", "owhy", "Steps done: " + o.steps + " of " + o.stepsNeeded));
    if (!o.legal && o.why) b.appendChild(el("span", "owhy", "Not now: " + o.why));
    if (!o.legal) b.setAttribute("aria-disabled", "true");
    b.addEventListener("click", function () {
      if (!o.legal) { notice = "Not now: " + (o.why || "this order is not allowed"); renderPanel(); return; }
      const r = DolPlay.addOrder(cleanOrder(o));
      notice = r && r.ok === false ? (r.errors || ["That order cannot be added."]).join(" ") : "";
      rerender();
    });
    return b;
  }

  function renderBritain(body, m) {
    const f = DolPlay.forecast(), br = DolPlay.britain();
    const lean = el("div", "lean");
    lean.appendChild(el("small", null, "If the game ended now"));
    lean.appendChild(el("b", null, f.endingName));
    if (ENDING_BLURB[f.endingName]) lean.appendChild(el("span", null, ENDING_BLURB[f.endingName]));
    body.appendChild(lean);
    body.appendChild(el("p", "dhelp", f.yes + " of 13 colonies lean towards independence. Things can still change."));
    if (f.notes && f.notes.length) { const ul = el("ul", "notes"); f.notes.forEach(function (n) { ul.appendChild(el("li", null, n.replace(/\d+\.\d{2,}/g, function (x) { return String(Math.round(parseFloat(x) * 10) / 10); }))); }); body.appendChild(ul); }
    const bx = el("div", "britain"); bx.appendChild(el("h4", null, br.headline || "News from Britain"));
    (br.lines || []).forEach(function (l) { bx.appendChild(el("p", null, l)); });
    body.appendChild(bx);
    const dl = el("dl", "meters");
    METER_LABELS.forEach(function (ml) {
      if (m[ml[0]] == null) return;
      dl.appendChild(el("dt", null, ml[1])); dl.appendChild(el("dd", null, ml[0] === "people" ? people(m.people) : num(m[ml[0]])));
      dl.appendChild(el("dd", "mhint", ml[2]));
    });
    body.appendChild(dl);
  }

  function onDone() {
    const r = DolPlay.done();
    if (!r || r.ok === false) { notice = ((r && r.errors) || ["Something is wrong with your orders."]).join(" "); tab = "orders"; renderPanel(); return; }
    notice = ""; hide();
    hooks.onYearDone(r);
    showChanged(r);
  }

  // ---- 4. The cards: what changed, the vote, the ending ---------------------------------------------------------------
  function openCard(cls) { ui.card.textContent = ""; ui.card.className = cls || ""; ui.modal.hidden = false; ui.modal.scrollTop = 0; return ui.card; }
  function closeCard() { ui.modal.hidden = true; ui.card.textContent = ""; }

  function showChanged(r) {
    hide();
    const c = openCard("changed");
    c.appendChild(el("h2", null, "What happened in " + r.year));
    const grid = el("div", "ba");
    grid.appendChild(beforeAfter("Coin", num(r.before.coin), num(r.after.coin), delta(r.before.coin, r.after.coin, num), r.after.coin - r.before.coin));
    grid.appendChild(beforeAfter("People", people(r.before.people), people(r.after.people), delta(r.before.people, r.after.people, people), r.after.people - r.before.people));
    c.appendChild(grid);
    // The Coin and People lines are already shown in the boxes above, so they are left out of the list.
    const events = (r.events || []).filter(function (e) { return !/^(People|Coin):/.test(e); });
    if (events.length) { const ul = el("ul", "events"); events.forEach(function (e) { ul.appendChild(el("li", null, e)); }); c.appendChild(ul); }
    else c.appendChild(el("p", "empty", "A quiet year."));
    const grew = (r.towns || []).filter(function (t) { return t.after !== t.before; });
    if (grew.length) {
      c.appendChild(el("h3", null, "Your towns"));
      const tl = el("div", "towns");
      grew.forEach(function (t) {
        const row = el("div", "townrow");
        row.appendChild(el("span", null, t.name));
        row.appendChild(el("em", t.after > t.before ? "up" : "down", people(t.before) + " → " + people(t.after)));
        tl.appendChild(row);
      });
      c.appendChild(tl);
    }
    const next = r.over ? "On to the vote" : "Continue to " + (r.year + 1);
    c.appendChild(button(next, "bigbtn", function () { closeCard(); if (r.over) showEnding(); else showDecisions(); }));
  }
  function beforeAfter(label, a, b, d, raw) {
    const box = el("div", "bacell"); box.appendChild(el("small", null, label));
    box.appendChild(el("b", null, a + " → " + b));
    box.appendChild(el("em", raw > 0 ? "up" : raw < 0 ? "down" : "", d));
    return box;
  }

  // At the end of 1775: the vote first (until you have voted), then the ending screen.
  function showEnding() {
    // A vote already taken is stored in the game (and the save), so it is shown, never offered again.
    const taken = DolPlay.finalResult();
    if (taken) { hide(); renderEnding(taken); return; }
    hide();
    const c = openCard("vote");
    c.appendChild(el("h2", null, "The vote on independence"));
    c.appendChild(el("p", null, "It is the end of 1775. The colonies have come to the most important vote of all. How will " + colonyName(DolPlay.player()) + " vote?"));
    const row = el("div", "votes");
    [["yes", "Yes, independence"], ["no", "No, stay with Britain"], ["abstain", "Abstain (sit it out)"]].forEach(function (v) {
      row.appendChild(button(v[1], "bigbtn vote" + (v[0] === "yes" ? " on" : ""), function () {
        const result = DolPlay.vote(v[0]); renderEnding(result); hooks.onGameEnd(result);
      }));
    });
    c.appendChild(row);
    c.appendChild(el("p", "dhelp", "Choose carefully. Every colony's vote counts."));
  }

  function renderEnding(res) {
    const c = openCard("ending");
    c.appendChild(el("small", "kicker", "The Road to 1776"));
    c.appendChild(el("h2", null, res.endingName));
    if (ENDING_BLURB[res.endingName]) c.appendChild(el("p", "blurb", ENDING_BLURB[res.endingName]));
    const cols = el("div", "endcols");
    const left = el("div", "col"); left.appendChild(el("h3", null, "The roll call (north to south)"));
    const yes = (res.votes || []).filter(function (v) { return v.vote === "yes"; }).length;
    left.appendChild(el("p", "dhelp", yes + " of " + (res.votes || []).length + " colonies voted yes."));
    (res.votes || []).forEach(function (v) {
      const r = el("div", "vrow" + (isMine(v.id) ? " me" : "")); r.appendChild(el("span", null, v.name));
      r.appendChild(el("em", "v-" + v.vote, v.vote === "yes" ? "Yes" : v.vote === "no" ? "No" : "Abstain"));
      left.appendChild(r);
    });
    const right = el("div", "col"); right.appendChild(el("h3", null, "How the colonies finished"));
    (res.scores || []).forEach(function (s) {
      const r = el("div", "vrow rank" + (s.human || isMine(s.id) ? " me" : ""));
      r.appendChild(el("b", null, String(s.rank))); r.appendChild(el("span", null, s.name)); r.appendChild(el("em", null, num(s.total) + " pts"));
      right.appendChild(r);
    });
    cols.appendChild(left); cols.appendChild(right); c.appendChild(cols);
    const acts = el("div", "endacts");
    acts.appendChild(button("Close", "bigbtn", closeCard));
    acts.appendChild(button("Play again", "bigbtn", function () { DolPlay.clearSave(); location.href = location.pathname; }));
    c.appendChild(acts);
  }

  // ---- 5. Public functions -----------------------------------------------------------------------------------------------
  function showDecisions(whichTab) {
    closeCard();
    if (whichTab) tab = whichTab;
    if (DolPlay.isOver()) { showEnding(); return; }
    ui.panel.hidden = false; renderPanel(); refreshChip();
  }
  function hide() { if (ui.panel) ui.panel.hidden = true; refreshChip(); }
  // The little chip at the bottom-left of the map: year, Coin and the Decisions button.
  function refreshChip() {
    if (!ui.chip) return;
    ui.chip.hidden = !playing || !ui.panel.hidden;
    if (ui.chip.hidden) return;   // nothing to draw while it is hidden
    document.getElementById("chipYear").textContent = String(DolPlay.year());
    const m = DolPlay.meters(); document.getElementById("chipCoin").textContent = num(m.coin);
    document.getElementById("btnDecide").textContent = DolPlay.isOver() ? "The vote" : "Decisions";
  }
  function setPlaying(on) { playing = !!on; refreshChip(); }
  // True while the decisions panel or any card (what changed, vote, ending) is on screen; game.js uses it to leave the keyboard alone.
  function isDecisionsOpen() { return !!ui.panel && !ui.panel.hidden; }
  function isOpen() { return isDecisionsOpen() || (!!ui.modal && !ui.modal.hidden); }

  globalThis.DolPanels = { init: init, showDecisions: showDecisions, hide: hide, showChanged: showChanged, showEnding: showEnding, refreshChip: refreshChip, setPlaying: setPlaying, isOpen: isOpen, isDecisionsOpen: isDecisionsOpen };
})();

// DAWN OF LIBERTY: the game screens. The Orders tray along the bottom, the Council row, the screens opened from the tray
// (Assembly = laws, Ledger = the other orders, Letters from London = Britain and the forecast), the "What happened" card,
// the vote at the end of 1775 and the ending screen.
//
// This file only talks to the game through the global DolPlay (src/play.js); it never touches the rules engine.
// All text is put on the page with textContent (never innerHTML), so no game text can ever turn into page code.
//
// Numbered sections: 1 settings and word tables, 2 small helpers, 3 the decisions panel (the three screens), 3b the tray and
// the Council row, 4 the cards (what changed, vote, ending), 5 public functions (DolPanels).
// The page (game.js) hands in hooks; this file also tells the message bus (DolBus) about orders, laws and screens.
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
  // The three screens that share the one panel. `tab` names are the old ones; `id` is what the bus and the tray use.
  const SCREENS = [["policies", "assembly", "Assembly"], ["orders", "ledger", "Ledger"], ["britain", "letters", "Letters from London"]];
  const SCREEN_TITLE = { assembly: "The Assembly: your laws", ledger: "The Ledger: your other orders", letters: "Letters from London" };
  function tabOf(name) { for (let i = 0; i < SCREENS.length; i++) if (name === SCREENS[i][0] || name === SCREENS[i][1]) return SCREENS[i][0]; return null; }
  function idOf(tabName) { for (let i = 0; i < SCREENS.length; i++) if (tabName === SCREENS[i][0]) return SCREENS[i][1]; return tabName; }
  const SECTOR_SHORT = { farms: "Farms", plantations: "Plantation", fisheries: "Fishery", lumber: "Lumber", shipyards: "Shipyard", mills: "Mill", trading: "Trading house", schools: "School", militia: "Militia" };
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
  // Tell the message bus (if it is there) something happened.
  function say(name, data) { if (typeof DolBus !== "undefined") DolBus.emit(name, data); }
  function townName(id) { return typeof T13 !== "undefined" && T13.townById && T13.townById[id] ? T13.townById[id].name : id; }
  function personName(id) { return typeof DolPeople !== "undefined" && DolPeople.get && DolPeople.get(id) ? DolPeople.get(id).name : id; }
  function keyed(b, key) { b.dataset.key = key; return b; }

  // ---- 3. The decisions panel -------------------------------------------------------------------------------------
  const ui = { panel: null, chip: null, modal: null, card: null };
  // Hooks the page (game.js) hands in: onYearDone(result) and onGameEnd(result) as before; onEndYear() runs the end-of-year sweep;
  // onContinue(result) after "What happened"; onChange() after any order or law changed (so badges and the tray redraw);
  // onPerson(id) and onEmptySlot() for clicks in the Council row and on empty order slots.
  let hooks = { onYearDone: function () {}, onGameEnd: function () {}, onContinue: null, onEndYear: null, onChange: function () {}, onPerson: function () {}, onEmptySlot: function () {}, onOpenScreen: function () {} };
  let tab = "policies", notice = "", playing = false, scrollReset = false, openId = null;

  function init(h) {
    hooks = Object.assign(hooks, h || {});
    ui.panel = document.getElementById("decide"); ui.chip = document.getElementById("decideChip");
    ui.modal = document.getElementById("modal"); ui.card = document.getElementById("modalCard");
    buildTray();
  }

  // Label for an order, used in the chosen-orders list and on the order buttons.
  function orderLabel(o) {
    if (o.type === "invest") return "Build " + (SECTOR_LABELS[o.sector] || o.sector) + (o.town ? " in " + townName(o.town) : "");
    if (o.type === "recruit") return o.person ? "Invite " + personName(o.person) : "Recruit a leader";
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
  function rerender() { if (!ui.panel.hidden) renderPanel(); changed(); }
  // Anything the badges, tray or Council show may have changed: tell the page, which redraws them.
  function changed() { refreshTray(); if (hooks.onChange) hooks.onChange(); }

  function renderPanel() {
    const p = ui.panel;
    // The panel is rebuilt from scratch on every click, which would jump the list back to the top and drop keyboard
    // focus. So remember the scroll position and the focused control (by data-key) and put them back afterwards.
    const oldBody = p.querySelector(".dbody"), keepScroll = oldBody && !scrollReset ? oldBody.scrollTop : 0;
    const focusKey = p.contains(document.activeElement) && document.activeElement.dataset ? document.activeElement.dataset.key : null;
    scrollReset = false;
    if (typeof DolCards !== "undefined" && DolCards.beginDraw) DolCards.beginDraw();   // ask the action catalogue afresh for this draw
    p.textContent = "";
    // Each fact is asked for once per render and handed down (meters() already holds the order counts).
    const legal = DolPlay.legal(), m = DolPlay.meters(), chk = DolPlay.check(), used = m.orders;
    // header
    const head = el("div", "dhead");
    const title = el("div", "dtitle"); title.appendChild(el("small", null, "Year")); title.appendChild(el("b", null, String(DolPlay.year())));
    head.appendChild(title);
    head.appendChild(el("div", "dsub", SCREEN_TITLE[idOf(tab)] || "Decisions"));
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
    SCREENS.forEach(function (sc) {
      const t = [sc[0], sc[2]];
      const b = button(t[1], "dtab" + (tab === t[0] ? " on" : ""), function () { const was = idOf(tab); tab = t[0]; notice = ""; scrollReset = true; renderPanel(); say("screen:close", { id: was }); openId = idOf(tab); say("screen:open", { id: openId }); });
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
    foot.appendChild(el("p", "dslots", ordersWord(used) + (used.missionSlot ? " · Mission " + used.mission + " of " + used.missionSlot : "")));
    const done = keyed(button("End the year", "done", onDone), "done");
    if (chk && chk.ok === false) done.classList.add("warn");
    foot.appendChild(done);
    p.appendChild(foot);
    body.scrollTop = keepScroll;
    if (focusKey) { const again = Array.from(p.querySelectorAll("[data-key]")).find(function (n) { return n.dataset.key === focusKey; }); if (again) again.focus({ preventScroll: true }); }
  }
  // "What it does, what it costs" and the Pros \u00b7 Cons \u00b7 Next year fold-out under a button, when the action catalogue (DolActions)
  // knows the action. The fold-out only works out its numbers when opened (DolCards.foldout), so the panel stays light.
  function withFold(btn, acts, ctx) {
    if (typeof DolCards === "undefined" || !DolCards.foldout) return btn;
    const list = (Array.isArray(acts) ? acts : [acts]).filter(Boolean);
    if (!list.length) return btn;
    const wrap = el("div", "ordwrap"); wrap.appendChild(btn);
    if (list.length === 1 && list[0].what) wrap.appendChild(el("span", "ocost", list[0].what + (DolCards.costText ? " Costs: " + DolCards.costText(list[0]) + "." : "")));
    const f = DolCards.foldout(list, ctx || {}, { noTut: true }); if (f) wrap.appendChild(f);
    return wrap;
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
          if (!r || r.ok !== false) say("policy:set", { key: key, value: opt });
          rerender();
        });
        keyed(b, "pol:" + key + ":" + opt); b.setAttribute("role", "radio"); b.setAttribute("aria-checked", opt === chosen ? "true" : "false");
        row.appendChild(b);
      });
      box.appendChild(row);
      if (typeof DolCards !== "undefined" && DolCards.actionsFor) {
        const f = withFold(el("span"), DolCards.actionsFor("colony", {}).filter(function (a) { return a.policy && a.policy.key === key; }), {});
        if (f.className === "ordwrap") { f.removeChild(f.firstChild); box.appendChild(f); }
      }
      if (chosen !== pol.current) box.appendChild(el("p", "pnow", "Now: " + (lab.options[pol.current] || pol.current) + ". This changes when you press DONE."));
      body.appendChild(box);
    });
  }

  function renderOrders(body, legal, chk, used) {
    body.appendChild(el("p", "dhelp", used.slots == null ? "Give as many orders as you can pay for" + (used.missionSlot ? ", plus " + used.missionSlot + " extra for your Mission" : "") + ". Tap an order to add it." : "You have " + used.slots + " orders this year" + (used.missionSlot ? ", plus " + used.missionSlot + " extra for your Mission" : "") + ". Tap an order to add it."));
    if (legal.status === "suspended") body.appendChild(el("p", "dnotice", "Britain has suspended your charter. You have fewer orders."));
    // the chosen list
    const draft = DolPlay.draft(), mine = el("div", "chosen");
    mine.appendChild(el("h4", null, "Your orders this year (" + (used.slots == null ? used.normal : used.normal + " of " + used.slots) + (used.missionSlot ? ", mission " + used.mission + " of " + used.missionSlot : "") + ")"));
    if (!draft.list.length) mine.appendChild(el("p", "empty", "Nothing chosen yet. You may end the year with no orders."));
    draft.list.forEach(function (o, i) {
      const r = el("div", "chosenrow"); r.appendChild(el("span", null, orderLabel(o)));
      r.appendChild(keyed(button("Remove", "small", function () { removeDraftOrder(i); notice = ""; rerender(); }), "rm:" + i));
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
    const townBuilding = typeof DolPlay.townActions === "function";   // with towns, buildings are chosen on the map (town cards)
    if (townBuilding) body.appendChild(el("p", "dhelp", "To build something, click a town on the map. This Ledger holds your other orders."));
    if (typeof DolCards !== "undefined" && DolCards.comingSoonList) {
      const soon = DolCards.comingSoonList(null);   // colony-wide goals only
      if (soon.length) body.appendChild(DolCards.soonNode(soon));
    }
    ORDER_GROUPS.forEach(function (g) {
      if (townBuilding && g[0] === "invest") return;
      if (g[0] === "recruit" && typeof DolPlay.invitable === "function") { renderInvites(body, legal); return; }
      let items = legal[g[0]];
      if (!items) return;
      if (!Array.isArray(items)) items = [items];
      if (!items.length) return;
      const box = el("div", "ogroup"); box.appendChild(el("h4", null, g[1]));
      items.forEach(function (o, i) {
        const btn = keyed(orderButton(o, g[0]), "ord:" + g[0] + ":" + i);
        box.appendChild(g[0] === "invest" || typeof DolCards === "undefined" || !DolCards.findAction ? btn : withFold(btn, DolCards.findAction("colony", {}, cleanOrder(o)), {}));
      });
      body.appendChild(box);
    });
  }

  // "Invite a person to your Council": one button per person who could be invited this year.
  function renderInvites(body, legal) {
    const ids = DolPlay.invitable();
    if (!ids.length) return;
    const box = el("div", "ogroup"); box.appendChild(el("h4", null, "Invite someone to your Council"));
    const rec = legal.recruit || {};
    ids.forEach(function (id, i) {
      const p = typeof DolPeople !== "undefined" && DolPeople.get ? DolPeople.get(id) : null;
      const b = el("button", "order" + (rec.legal === false ? " off" : "")); b.type = "button";
      const top = el("span", "otop"); top.appendChild(el("b", null, "Invite " + (p ? p.name : id))); top.appendChild(el("em", null, rec.cost > 0 ? num(rec.cost) + " Coin" : "Free")); b.appendChild(top);
      if (p && p.role) b.appendChild(el("span", "owhy", p.role));
      if (rec.legal === false && rec.why) b.appendChild(el("span", "owhy", "Not now: " + rec.why));
      b.addEventListener("click", function () {
        if (rec.legal === false) { notice = "Not now: " + (rec.why || "this order is not allowed"); renderPanel(); return; }
        const r = addDraftOrder({ type: "recruit", person: id });
        notice = r && r.ok === false ? (r.errors || ["That order cannot be added."]).join(" ") : "";
        rerender();
      });
      box.appendChild(withFold(keyed(b, "inv:" + i), typeof DolCards !== "undefined" && DolCards.findAction ? DolCards.findAction("person", { person: id }, { type: "recruit", person: id }) : null, { person: id }));
    });
    body.appendChild(box);
  }
  // Add or remove an order and tell the message bus once it worked. (Town cards do the same through DolCards.)
  function addDraftOrder(order) {
    const r = DolPlay.addOrder(order);
    if (r && r.ok !== false) say("order:add", { order: r.order || order });
    return r;
  }
  function removeDraftOrder(i) {
    const r = DolPlay.removeOrder(i);
    if (r && r.ok !== false) say("order:remove", { order: r.order || {} });
    return r;
  }

  function orderButton(o, group) {
    const b = el("button", "order" + (o.legal ? "" : " off")); b.type = "button";
    const top = el("span", "otop");
    let label = orderLabel(o);
    if (group === "invest") label = "Build " + (SECTOR_LABELS[o.sector] || o.sector) + (o.tier && o.tier.n ? " (tier " + o.tier.n + " of " + o.tier.of + ")" : " (level " + o.level + ")");
    if (group === "mission" && o.text) label = o.text;
    top.appendChild(el("b", null, label));
    top.appendChild(el("em", null, o.cost > 0 ? num(o.cost) + " Coin" : "Free"));
    b.appendChild(top);
    if (group === "mission" && o.stepsNeeded) b.appendChild(el("span", "owhy", "Steps done: " + o.steps + " of " + o.stepsNeeded));
    if (!o.legal && o.why) b.appendChild(el("span", "owhy", "Not now: " + o.why));
    if (!o.legal) b.setAttribute("aria-disabled", "true");
    b.addEventListener("click", function () {
      if (!o.legal) { notice = "Not now: " + (o.why || "this order is not allowed"); renderPanel(); return; }
      const r = addDraftOrder(cleanOrder(o));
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
    // With the page's end-of-year sweep wired in, it runs the whole thing (DolPlay.done, the sweep, the result card).
    if (hooks.onEndYear) { hooks.onEndYear(); return; }
    const r = DolPlay.done();
    if (!r || r.ok === false) { notice = ((r && r.errors) || ["Something is wrong with your orders."]).join(" "); tab = "orders"; renderPanel(); return; }
    notice = ""; hide();
    hooks.onYearDone(r);
    showChanged(r);
  }

  // ---- 4. The cards: what changed, the vote, the ending ---------------------------------------------------------------
  function openCard(cls) { ui.card.textContent = ""; ui.card.className = cls || ""; ui.modal.hidden = false; ui.modal.scrollTop = 0; ui.card.removeAttribute("data-tut"); return ui.card; }
  function closeCard() { ui.modal.hidden = true; ui.card.textContent = ""; ui.card.removeAttribute("data-tut"); }   // the advisor's mark goes with the card

  function showChanged(r) {
    hide();
    const c = openCard("changed");
    c.setAttribute("data-tut", "changed-card");   // the advisor points at this card
    c.appendChild(el("h2", null, "What happened in " + r.year));
    const grid = el("div", "ba");
    grid.appendChild(beforeAfter("Coin", num(r.before.coin), num(r.after.coin), delta(r.before.coin, r.after.coin, num), r.after.coin - r.before.coin));
    grid.appendChild(beforeAfter("People", people(r.before.people), people(r.after.people), delta(r.before.people, r.after.people, people), r.after.people - r.before.people));
    c.appendChild(grid);
    const rl = rankLine(r); if (rl) c.appendChild(rl);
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
    c.appendChild(button(next, "bigbtn", function () {
      closeCard();
      if (hooks.onContinue) { hooks.onContinue(r); return; }   // the page shows next year's news
      if (r.over) showEnding(); else showDecisions();
    }));
  }
  function ordinal(n) { const v = n % 100, sfx = ["th", "st", "nd", "rd"]; return n + (sfx[(v - 20) % 10] || sfx[v] || sfx[0]); }
  // "You rose from 7th to 5th" and who leads now. Older saves have no ranks, so then there is no line.
  function rankLine(r) {
    if (typeof r.rankBefore !== "number" || typeof r.rankAfter !== "number") return null;
    const a = r.rankBefore, b = r.rankAfter;
    const move = b < a ? "You rose from " + ordinal(a) + " to " + ordinal(b) : b > a ? "You fell from " + ordinal(a) + " to " + ordinal(b) : "You held " + ordinal(b);
    const lead = r.leader && r.leader.name ? (b === 1 ? ". You lead the colonies" : ". " + r.leader.name + " leads") : "";
    return el("p", "rankline", move + lead + ".");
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
    // Tie back to the goal the player was shown at the start.
    const mine = (res.scores || []).filter(function (x) { return x.human || isMine(x.id); })[0];
    if (mine) c.appendChild(el("p", "goalline", "You set out to make " + colonyName(DolPlay.player()) + " the colony history remembers best. You finished " + ordinal(mine.rank) + " of " + (res.scores || []).length + "."));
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

  // ---- 3b. The Orders tray and the Council row ---------------------------------------------------------------------------------
  // The tray sits at the bottom of the map: Coin, the year, four order slots (like cards) and a Mission slot, then the buttons that
  // open the Assembly, Letters from London and the Ledger, and the big End the year button. The Council row (round portraits of
  // the people who help you) sits at the top left. Both are rebuilt by refreshTray() whenever something changes, never on a timer.
  // data-tut="..." marks the pieces the advisor can point at.
  const ORDER_ICON = { invest: null, recruit: "recruit", aid: "aid", muster: "muster", petition: "petition", deal: "deal", mission: "mission" };
  const ORDER_SHORT = { recruit: "Invite", aid: "Aid", muster: "Muster", petition: "Petition", deal: "Trade deal", mission: "Mission" };
  let tray = null, council = null, councilKey = "", badge = null;

  function buildTray() {
    tray = el("section", "tray"); tray.id = "tray"; tray.hidden = true; tray.setAttribute("data-tut", "tray"); tray.setAttribute("aria-label", "Your orders this year");
    document.body.appendChild(tray);
    council = el("nav", "council"); council.id = "council"; council.hidden = true; council.setAttribute("data-tut", "council"); council.setAttribute("aria-label", "Your Council");
    document.body.appendChild(council);
    // The Standings badge sits right under the Council: your place among the thirteen if the game ended today.
    badge = el("button", "standbadge"); badge.type = "button"; badge.id = "standbadge"; badge.hidden = true; badge.setAttribute("data-tut", "standings");
    badge.addEventListener("click", function () { if (typeof DolCards !== "undefined" && DolCards.open) DolCards.open({ kind: "objectives", id: "objectives" }); });
    document.body.appendChild(badge);
    buildResBar();
  }

  // ---- 3c. The resource bar: Coin, goods and People, in a slim strip under the top bar ---------------------------------------------
  // Why a strip and not more pills in the top bar: the owner's rule is that the top-bar pills never grow. Each item shows the amount, an
  // arrow for last year's change, and a tag (hover, or first tap on a touch screen) with where it comes from and goes. Opening an
  // item (click, or second tap) opens the Treasury (Coin), the Storehouse (goods) or Objectives (People).
  // The numbers come from DolCards.economy(), which asks DolPlay.preview(); until that exists the bar shows Coin and People only.
  let bar = null, barTag = null, pinned = null, hovered = null, lastEco = null;
  function buildResBar() {
    bar = el("nav", "resbar"); bar.id = "resbar"; bar.hidden = true; bar.setAttribute("data-tut", "resources"); bar.setAttribute("aria-label", "Your Coin and goods");
    barTag = el("div", "restag"); barTag.hidden = true; barTag.setAttribute("role", "tooltip");
    document.body.appendChild(bar); document.body.appendChild(barTag);
    // a tap anywhere else puts a pinned tag away
    document.addEventListener("pointerdown", function (e) { if (pinned && !(e.target.closest && e.target.closest(".resitem"))) { pinned = null; showTag(); } });
  }
  function eco() { return typeof DolCards !== "undefined" && DolCards.economy ? DolCards.economy() : null; }
  function arrowEl(v) {
    if (v == null || Math.abs(v) < 0.04) return null;
    const a = el("span", "rarr " + (v > 0 ? "up" : "down"), v > 0 ? "\u25B2" : "\u25BC"); a.title = "Last year: " + (v > 0 ? "up " : "down ") + fm(Math.abs(v)); return a;
  }
  function fm(v) { return typeof DolCards !== "undefined" && DolCards.fmt ? DolCards.fmt(v) : num(v); }
  function sg(v) { return typeof DolCards !== "undefined" && DolCards.sgn ? DolCards.sgn(v) : num(v); }
  // The words in each item's tag: where it comes from, where it goes.
  function tagLines(id, e) {
    const out = [];
    if (id === "coin") {
      out.push(["Coin", "In the chest now: " + fm(e.coin.now) + ". Your orders cost " + fm(e.cost) + ", leaving " + fm(e.coin.left) + "."]);
      if (e.coin.end != null) out.push(["", "At year's end: about " + fm(e.coin.end) + " (an estimate)."]);
      if (e.coin.last != null) out.push(["", "Last year it " + (e.coin.last >= 0 ? "rose" : "fell") + " by " + fm(Math.abs(e.coin.last)) + "."]);
      out.push(["em", "Open the Treasury for every line."]);
    } else if (id === "people") {
      out.push(["People", NUM_FMT.format(Math.round(e.people.now)) + " live in your colony" + (e.people.end != null ? "; about " + NUM_FMT.format(Math.round(e.people.end)) + " next year." : ".")]);
      if (e.people.last != null) out.push(["", "Last year: " + sg(e.people.last) + "."]);
      out.push(["em", "Open your Objectives."]);
    } else {
      const g = e.goods.filter(function (x) { return x.id === id; })[0];
      if (!g) return out;
      out.push([g.name, g.now == null ? "No figures yet." : "In store: " + fm(g.shown) + "."]);
      if (g.made != null) out.push(["", "Next year: made " + fm(g.made) + ", used " + fm(g.used) + (g.sold > 0.04 ? ", sold " + fm(g.sold) : g.bought > 0.04 ? ", bought " + fm(g.bought) : "") + "."]);
      if (g.last != null) out.push(["", "Last year it " + (g.last >= 0 ? "rose" : "fell") + " by " + fm(Math.abs(g.last)) + "."]);
      out.push(["em", g.tip]);
    }
    return out;
  }
  function showTag() {
    const id = pinned || hovered;
    if (!id || !lastEco) { barTag.hidden = true; return; }
    const item = bar.querySelector('[data-res="' + id + '"]'), lines = tagLines(id, lastEco);
    if (!item || !lines.length) { barTag.hidden = true; return; }
    barTag.textContent = "";
    lines.forEach(function (l, i) { barTag.appendChild(el(l[0] === "em" ? "em" : i === 0 ? "b" : "span", null, i === 0 ? l[0] : l[1])); if (i === 0 && l[1]) barTag.appendChild(el("span", null, l[1])); });
    barTag.hidden = false;
    const r = item.getBoundingClientRect(), w = barTag.offsetWidth;
    barTag.style.top = Math.round(r.bottom + 6) + "px";
    barTag.style.left = Math.max(8, Math.min(window.innerWidth - w - 8, Math.round(r.left))) + "px";
  }
  function openRes(id) {
    if (typeof DolCards === "undefined" || !DolCards.open) return;
    DolCards.open(id === "coin" ? { kind: "treasury", id: "treasury" } : id === "people" ? { kind: "objectives", id: "objectives" } : { kind: "storehouse", id: "storehouse" });
  }
  function refreshBar() {
    if (!bar) return;
    const e = playing ? eco() : null; lastEco = e;
    bar.hidden = !e;
    if (!e) { barTag.hidden = true; return; }
    bar.textContent = "";
    const items = [{ id: "coin", name: "Coin", icon: "coin", value: fm(e.coin.left), last: e.coin.last, low: e.coin.left < 0 }];
    e.goods.forEach(function (g) { if (g.shown != null) items.push({ id: g.id, name: g.name, icon: g.icon, value: fm(g.shown), last: g.last, low: g.shown < 0 }); });
    items.push({ id: "people", name: "People", icon: "people", value: NUM_FMT.format(Math.round(e.people.now)), last: e.people.last });
    items.forEach(function (it) {
      const b = el("button", "resitem" + (it.low ? " low" : "") + (pinned === it.id ? " pinned" : "")); b.type = "button"; b.dataset.res = it.id;
      b.setAttribute("aria-label", it.name + " " + it.value + ". Open it.");
      b.appendChild(iconEl(it.icon, 20)); b.appendChild(el("span", "rlab", it.name)); b.appendChild(el("b", null, it.value));
      const a = arrowEl(it.last); if (a) b.appendChild(a);
      b.addEventListener("mouseenter", function () { hovered = it.id; showTag(); });
      b.addEventListener("mouseleave", function () { if (hovered === it.id) hovered = null; showTag(); });
      b.addEventListener("focus", function () { hovered = it.id; showTag(); });
      b.addEventListener("blur", function () { if (hovered === it.id) hovered = null; showTag(); });
      b.addEventListener("click", function (ev) {
        // Touch: the first tap shows the tag, the second opens the card. A mouse already saw the tag on hover, so one click opens it.
        if (ev.pointerType === "touch" && pinned !== it.id) { pinned = it.id; refreshBar(); return; }
        pinned = null; hovered = null; showTag(); openRes(it.id);
      });
      bar.appendChild(b);
    });
    showTag();
  }
  // Rebuilt on every refresh: DolPlay keeps one answer per year, so asking again is cheap.
  function refreshStandings() {
    if (!badge) return;
    let st = null;
    if (playing) { try { st = DolPlay.standings(); } catch (e) { st = null; } }
    badge.hidden = !st;
    if (!st) return;
    badge.textContent = "";
    badge.appendChild(el("b", null, ordinal(st.rank) + " of " + st.of));
    badge.appendChild(el("small", null, "Leader: " + (st.rank === 1 ? "you" : st.leader.name)));
    badge.appendChild(el("small", null, "Heading for: " + st.endingName));
    badge.title = "Where you stand if the game ended today. Click to open your Objectives, with all thirteen colonies.";
    badge.setAttribute("aria-label", "Standings: " + ordinal(st.rank) + " of " + st.of + ". Click to open your Objectives.");
  }
  // What an order costs, read from the engine's list of legal orders.
  function costOf(o, legal) {
    if (o.type === "aid") return o.amount || 0;
    if (o.type === "invest") { const f = (legal.invest || []).filter(function (x) { return x.sector === o.sector; })[0]; return f ? f.cost : 0; }
    const x = legal[o.type === "recruit" ? "recruit" : o.type];
    return x && !Array.isArray(x) && typeof x.cost === "number" ? x.cost : 0;
  }
  function orderIconKind(o) { return o.type === "invest" ? o.sector : ORDER_ICON[o.type] || "coin"; }
  function orderWhere(o) {
    if (o.town) return townName(o.town);
    if (o.person) return personName(o.person);
    if (o.type === "invest") return "Whole colony";
    if (o.type === "aid") return o.to === "common" ? "Common cause" : colonyName(o.to);
    if (o.type === "deal") return colonyName(o.with);
    return "";
  }
  function iconEl(kind, px) { return typeof DolMarkers !== "undefined" ? DolMarkers.icon(kind, px) : el("span", "dolicon"); }

  function slotEl(o, index, cost, mission) {
    const s = el("div", "tslot full" + (mission ? " mission" : ""));
    s.appendChild(iconEl(orderIconKind(o), 30));
    const t = el("div", "tinfo");
    t.appendChild(el("b", null, o.type === "invest" ? (SECTOR_SHORT[o.sector] || o.sector) : (ORDER_SHORT[o.type] || o.type)));
    t.appendChild(el("span", "tw", orderWhere(o)));
    t.appendChild(el("em", null, cost > 0 ? num(cost) + " Coin" : "Free"));
    s.appendChild(t);
    const x = button("×", "tx", function (e) { e.stopPropagation(); removeDraftOrder(index); notice = ""; rerender(); });
    x.setAttribute("aria-label", "Remove this order"); x.title = "Remove this order";
    s.appendChild(x);
    return s;
  }
  function ordersWord(used) {
    return (used.slots == null ? used.normal + (used.normal === 1 ? " order" : " orders") : used.normal + " of " + used.slots + " orders used") + (used.missionSlot ? " \u00b7 Mission " + used.mission + " of " + used.missionSlot : "");
  }
  function emptySlot(mission, adder) {
    const s = el("button", "tslot empty" + (mission ? " mission" : "") + (adder ? " adder" : "")); s.type = "button";
    s.appendChild(el("span", "tplus", mission ? "★" : "+"));
    s.appendChild(el("small", null, mission ? "Mission" : adder ? "Add an order" : "Empty order"));
    s.title = mission ? "Your Mission slot: set your mission in the Ledger." : adder ? "Add an order: click a town on the map to choose what to do there." : "An empty order slot. Click a town on the map to choose what to do there.";
    s.addEventListener("click", function () { if (mission) showScreen("ledger"); else if (hooks.onEmptySlot) hooks.onEmptySlot(); });
    return s;
  }

  function refreshTray() {
    if (!tray) return;
    tray.hidden = !playing || !DolPlay || (typeof DolPlay.player === "function" && !safePlayer());
    if (tray.hidden) { if (council) council.hidden = true; if (badge) badge.hidden = true; if (bar) bar.hidden = true; if (barTag) barTag.hidden = true; return; }
    const legal = DolPlay.legal(), m = DolPlay.meters(), chk = DolPlay.check(), used = m.orders, draft = DolPlay.draft();
    const cost = chk && typeof chk.cost === "number" ? chk.cost : 0;
    tray.textContent = "";
    // top row: Coin, year, slots
    const top = el("div", "trow");
    const coin = el("div", "tstat tcoin"); coin.setAttribute("data-tut", "coin");
    // Live budget: the big number is the Coin left after your orders, so it goes down as you add them (and up as you take them out).
    const e = eco();
    coin.appendChild(el("small", null, "Coin")); coin.appendChild(el("b", null, num(m.coin - cost)));
    coin.appendChild(el("span", cost > m.coin + 0.001 ? "bad" : "", cost > 0 ? "of " + num(m.coin) + ", orders cost " + num(cost) : "nothing planned yet"));
    if (e && e.coin.end != null) coin.appendChild(el("span", "tcend", "year's end ~" + fm(e.coin.end)));
    coin.title = "Open the Treasury: this year's plan, line by line";
    coin.setAttribute("role", "button"); coin.tabIndex = 0; coin.style.cursor = "pointer";
    coin.addEventListener("click", function () { openRes("coin"); });
    coin.addEventListener("keydown", function (ev) { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); openRes("coin"); } });
    top.appendChild(coin);
    const yr = el("div", "tstat tyear"); yr.setAttribute("data-tut", "year");
    yr.appendChild(el("small", null, "Year")); yr.appendChild(el("b", null, String(DolPlay.year())));
    yr.appendChild(el("span", null, used.slots == null ? used.normal + (used.normal === 1 ? " order" : " orders") : used.normal + " of " + used.slots + " orders"));
    top.appendChild(yr);
    const slots = el("div", "tslots");
    const normal = [], mission = [];
    draft.list.forEach(function (o, i) { (o.type === "mission" ? mission : normal).push({ o: o, i: i }); });
    // No limit: one card per order chosen (the row scrolls sideways), then one "+ Add an order" slot. With an old engine that still
    // reports a number of slots, the extra empty slots are drawn as before.
    const nShown = used.slots == null ? normal.length : Math.max(used.slots, normal.length);
    for (let k = 0; k < nShown; k++) {
      const e = normal[k] ? slotEl(normal[k].o, normal[k].i, costOf(normal[k].o, legal), false) : emptySlot(false);
      e.setAttribute("data-tut", "tray-slot"); slots.appendChild(e);
    }
    if (used.slots == null) { const add = emptySlot(false, true); add.setAttribute("data-tut", "tray-slot"); slots.appendChild(add); }
    top.appendChild(slots);
    if (used.missionSlot > 0) {
      const ms = el("div", "tmission");
      const e = mission[0] ? slotEl(mission[0].o, mission[0].i, costOf(mission[0].o, legal), true) : emptySlot(true);
      e.setAttribute("data-tut", "mission-slot"); ms.appendChild(e); top.appendChild(ms);
    }
    tray.appendChild(top);
    // bottom row: the three screens and the big button
    const bot = el("div", "trow tbtns");
    [["assembly", "Assembly", "assembly-btn", "Set your laws for the year"], ["letters", "Letters from London", "letters-btn", "What Britain is doing, and where the colonies are heading"], ["ledger", "Ledger", "ledger-btn", "Your other orders: petitions, aid, militia, invitations, deals, mission"]].forEach(function (b) {
      const bt = button(b[1], "tbtn" + (openId === b[0] && ui.panel && !ui.panel.hidden ? " on" : ""), function () { showScreen(b[0]); });
      bt.setAttribute("data-tut", b[2]); bt.title = b[3]; bot.appendChild(bt);
    });
    bot.appendChild(el("span", "spacer"));
    const end = button("End the year", "tend" + (chk && chk.ok === false ? " warn" : ""), onDone); end.setAttribute("data-tut", "end-year");
    end.title = chk && chk.ok === false ? "Something is wrong with your orders: open the Ledger to see what" : "Everyone has decided: let the year play out";
    bot.appendChild(end);
    tray.appendChild(bot);
    refreshCouncil();
    refreshStandings();
    refreshBar();
  }
  function safePlayer() { try { return DolPlay.player(); } catch (e) { return null; } }

  // Round portraits of your Council. Rebuilt only when who is in it changes.
  function refreshCouncil() {
    if (!council) return;
    let ids = [];
    if (playing && typeof DolPlay.council === "function") { try { ids = DolPlay.council() || []; } catch (e) { ids = []; } }
    const people = ids.map(function (id) { return typeof DolPeople !== "undefined" && DolPeople.get ? DolPeople.get(id) : null; }).filter(Boolean);
    council.hidden = !people.length;
    const key = ids.join(",") + "|" + (typeof DolPortraits !== "undefined" ? 1 : 0);
    if (key === councilKey) return;
    councilKey = key; council.textContent = "";
    if (!people.length) return;
    council.appendChild(el("span", "ctitle", "Council"));
    people.forEach(function (p) {
      const b = el("button", "cface"); b.type = "button"; b.title = p.name + (p.role ? ", " + p.role : "");
      b.setAttribute("aria-label", b.title + ". Open their card.");
      if (typeof DolPortraits !== "undefined" && p.portrait) {
        const img = el("img"); img.alt = ""; img.width = img.height = 52; img.draggable = false;
        try { img.src = DolPortraits.url(p.portrait, 104); } catch (e) { img.removeAttribute("src"); }
        b.appendChild(img);
      } else b.appendChild(el("span", "initial", p.name.charAt(0)));
      b.appendChild(el("small", null, p.name.split(" ").slice(-1)[0]));
      b.addEventListener("click", function () { if (hooks.onPerson) hooks.onPerson(p.id); });
      council.appendChild(b);
    });
  }

  // ---- 5. Public functions -----------------------------------------------------------------------------------------------
  // Open one of the three screens: "assembly" (laws), "ledger" (other orders) or "letters" (Britain, forecast, meters).
  // The old names ("policies", "orders", "britain") still work. Asking for the one already open closes it.
  function showScreen(id) {
    const t = tabOf(id);
    if (!t) return;
    if (openId === idOf(t) && ui.panel && !ui.panel.hidden) { hide(); return; }
    showDecisions(t);
  }
  function showDecisions(whichTab) {
    closeCard();
    if (whichTab && tabOf(whichTab)) tab = tabOf(whichTab);
    if (DolPlay.isOver()) { showEnding(); return; }
    const prev = openId && !ui.panel.hidden ? openId : null;
    if (prev && prev !== idOf(tab)) say("screen:close", { id: prev });
    ui.panel.hidden = false; renderPanel(); refreshTray();
    if (prev !== idOf(tab)) { openId = idOf(tab); say("screen:open", { id: openId }); }
  }
  function hide() {
    if (ui.panel) ui.panel.hidden = true;
    if (openId) { const id = openId; openId = null; say("screen:close", { id: id }); }
    refreshTray();
  }
  // Redraw the tray and the Council row (the name is kept from the old Decisions chip, which the tray replaces).
  function refreshChip() { refreshTray(); }
  function setPlaying(on) { playing = !!on; refreshTray(); }
  // True while the decisions panel or any card (what changed, vote, ending) is on screen; game.js uses it to leave the keyboard alone.
  function isDecisionsOpen() { return !!ui.panel && !ui.panel.hidden; }
  function isOpen() { return isDecisionsOpen() || (!!ui.modal && !ui.modal.hidden); }
  function isCardOpen() { return !!ui.modal && !ui.modal.hidden; }
  function setTrayHidden(on) { if (tray) tray.classList.toggle("away", !!on); if (council) council.classList.toggle("away", !!on); if (badge) badge.classList.toggle("away", !!on); if (bar) bar.classList.toggle("away", !!on); }

  globalThis.DolPanels = { init: init, showDecisions: showDecisions, showScreen: showScreen, hide: hide, showChanged: showChanged, showEnding: showEnding, refreshChip: refreshChip,
    refreshTray: refreshTray, refreshOpen: function () { if (ui.panel && !ui.panel.hidden) renderPanel(); }, setPlaying: setPlaying, setTrayHidden: setTrayHidden, isOpen: isOpen, isCardOpen: isCardOpen, isDecisionsOpen: isDecisionsOpen,
    openScreenId: function () { return ui.panel && !ui.panel.hidden ? openId : null; } };
})();

// DAWN OF LIBERTY: the game screens. The Orders tray along the bottom, the Council row, the screens opened from the tray
// (the seven desks: Treasury, Trade and Works, The People, The Assembly, Letters, Militia, Frontier), the "What happened" card,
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
    land:    { name: "Selling land", hint: "Cheap land draws settlers; strict prices earn more Coin, but with Push west the frontier brings no extra newcomers.",
               options: { cheap: "Cheap", normal: "Normal", strict: "Strict" } },
    tol:     { name: "Who may settle", hint: "",
               options: { open: "Open to other faiths", main: "Main faith only" } },
    stance:  { name: "Answer to Britain", hint: "How your colony replies to the King's laws. If you push west, obeying neither calms Britain nor raises Favor.",
               options: { comply: "Obey", petition: "Ask politely", defy: "Defy" } },
    west:    { name: "Western lands", hint: "Push west makes worse: Crown Favor cannot rise and obeying calms nobody. With strict land sales, no extra newcomers come.",
               options: { honour: "Keep to the Proclamation Line", push: "Push west" } },
    trade:   { name: "Trade rules", hint: "Smuggling usually loses goods to customs and makes Britain suspicious.",
               options: { legal: "Follow the rules", smuggleLittle: "Smuggle a little", smuggleLot: "Smuggle a lot" } },
    hold_provisions: { name: "Food: sell or hold", hint: "", options: { sell: "Sell", keep: "Keep", hold: "Hold" } },
    boycott: { name: "Boycott of British goods", hint: "Only counts in years when a boycott is called.",
               options: { no: "Stay out", join: "Join" } },
  };
  const SECTOR_LABELS = { farms: "Farms", plantations: "Plantations", fisheries: "Fisheries", lumber: "Lumber", shipyards: "Shipyards",
    mills: "Mills and Distilleries", trading: "Trading Houses", schools: "Schools and Press", militia: "Militia" };
  const METER_LABELS = [
    ["coin", "Coin", "Money to spend on orders."],
    ["people", "People", "How many people live in your colony."],
    ["contentment", "Contentment", "How happy your people are."],
    ["goodwill", "Goodwill", "Other colonies' trust in you."],
    ["defense", "Defense", "How ready your militia is."],
    ["patriot", "Patriot feeling", "How strongly people want liberty."],
    ["suspicion", "Suspicion", "How closely Britain is watching you."],
    ["favor", "Crown Favor", "How much the King likes you."],
    ["frontier", "Frontier Peace", "How calm the western frontier is. Below 40, raids begin."],
    ["prices", "Prices", "100 is normal. Paper money pushes prices up for a few years."],
  ];
  const ENDING_BLURB = {   // one friendly line per ending; the engine only gives the name
    "Declaration Day": "The colonies stand together and declare independence.",
    "A House Divided": "Independence passes, but the colonies are not united.",
    "The Olive Branch": "The colonies ask the King for peace once more.",
    "The King's Peace": "Britain keeps its hold on the colonies.",
  };
  // THE SEVEN DESKS (the game hierarchy, section 5b). Each is one button on the tray and one view of the one panel.
  //   key: short name used in ids ("desk-" + key); icon: a DolMarkers glyph; legacy: the id the advisor and game.js used before the desks
  //   (screen events carry both ids, and showScreen() still takes the old names).
  const DESKS = [
    { key: "treasury", name: "Treasury", title: "The Treasury", icon: "deskTreasury", legacy: null,
      blurb: "Where your Coin comes from. Set your taxes here and see the whole year's Coin." },
    { key: "trade", name: "Trade and Works", title: "Trade and Works", icon: "deskWorks", legacy: "ledger",
      blurb: "Build farms, fisheries, ships and mills in your towns, decide what to sell or hold, swap goods with other colonies, and set the rules for shipping." },
    { key: "people", name: "The People", title: "The People", icon: "deskPeople", legacy: null,
      blurb: "Who may settle, how land is sold, and schools. Happy, growing towns are the heart of the colony." },
    { key: "assembly", name: "The Assembly", title: "The Assembly", icon: "deskAssembly", legacy: "assembly",
      blurb: "How your colony answers Britain, and who sits on your Council." },
    { key: "letters", name: "Letters", title: "Letters from London", icon: "deskLetters", legacy: "letters",
      blurb: "What Britain is doing, and your letters to the Crown and to the other colonies." },
    { key: "militia", name: "Militia", title: "The Militia", icon: "deskMilitia", legacy: null,
      blurb: "Drill your men and raise militia companies, so your colony can defend itself." },
    { key: "frontier", name: "Frontier", title: "The Frontier", icon: "deskFrontier", legacy: null,
      blurb: "The western lands beyond the mountains: settle them, or keep the peace with Britain." }
  ];
  const DESK_BY_KEY = {}; DESKS.forEach(function (d) { DESK_BY_KEY[d.key] = d; });
  // Which desk each law lives on. A building's desk comes from its kind (BUILD_DESK); the other orders from their type (ORDER_DESK).
  const LAW_DESK = { tax: "treasury", land: "people", tol: "people", stance: "assembly", boycott: "assembly", trade: "trade", west: "frontier",
    hold_provisions: "trade", hold_cash: "trade", hold_timber: "trade", hold_furs: "trade", hold_rum: "trade", hold_imports: "trade" };
  const BUILD_DESK = { schools: "people", militia: "militia" };      // everything else that is built goes to Trade and Works
  const ORDER_DESK = { recruit: "assembly", mission: "assembly", aid: "letters", deal: "trade", petition: "letters", muster: "militia", venture: "letters", job: "assembly", power: "trade", london: "trade" };
  const DESK_TOWNS = { trade: true, people: true, militia: true };   // desks that list "Build in a town"
  // Accepts a desk key ("trade"), a desk id ("desk-trade") or an old screen name ("ledger", "assembly", "letters", "orders", "policies", "britain").
  const OLD_NAMES = { policies: "assembly", assembly: "assembly", orders: "trade", ledger: "trade", britain: "letters", letters: "letters" };
  function deskKeyOf(name) { if (!name) return null; const n = String(name).replace(/^desk-/, ""); return DESK_BY_KEY[n] ? n : OLD_NAMES[n] || null; }
  function deskOfEntry(e) {
    if (e.policy) return LAW_DESK[e.policy.key] || "assembly";
    const o = e.order; if (!o) return "trade";
    if (o.type === "act") return e.desk || "trade";
    if (o.type === "invest") return BUILD_DESK[o.sector] || "trade";
    return ORDER_DESK[o.type] || "trade";
  }
  // What a desk's screen events call it: its desk id, and (for three desks) the old id the advisor's steps still wait for.
  function screenIds(key) { const d = DESK_BY_KEY[key]; return d.legacy ? ["desk-" + key, d.legacy] : ["desk-" + key]; }
  function emitScreen(kind, key) { screenIds(key).forEach(function (id) { say("screen:" + kind, { id: id }); }); }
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
  let pickCache = {};   // Randolph's pick per desk, worked out when the desk opens (not on every click)
  let hooks = { onYearDone: function () {}, onGameEnd: function () {}, onContinue: null, onEndYear: null, onChange: function () {}, onPerson: function () {}, onEmptySlot: function () {}, onOpenScreen: function () {} };
  let desk = "treasury", notice = "", playing = false, scrollReset = false, openId = null;

  function init(h) {
    hooks = Object.assign(hooks, h || {});
    ui.panel = document.getElementById("decide"); ui.chip = document.getElementById("decideChip");
    ui.modal = document.getElementById("modal"); ui.card = document.getElementById("modalCard");
    buildTray();
    bindTips();
    // One pop-up at a time: when a card opens, an expanded desk goes back to its side so it never covers the card.
    if (typeof DolBus !== "undefined") DolBus.on("card:open", function () { if (wide) setWide(false); });
  }

  // One set of names: the same word the top bar uses (Food, Tobacco, Timber), never the engine's.
  function goodWord(id) { return DolPlay.goodName(id === "provisions" ? "food" : id); }
  // Label for an order, used in the chosen-orders list and on the order buttons.
  function orderLabel(o) {
    if (o.type === "invest") return "Build " + (SECTOR_LABELS[o.sector] || o.sector) + (o.town ? " in " + townName(o.town) : "");
    if (o.type === "recruit") return o.person ? "Invite " + personName(o.person) : "Recruit a leader";
    if (o.type === "aid") return o.to === "common" ? "Give " + o.amount + " Coin to the common cause" : "Send " + o.amount + " Coin to " + colonyName(o.to);
    if (o.type === "muster") return "Muster the militia";
    if (o.type === "london") return "Send " + o.amount + " " + goodWord("cash") + " to London";
    if (o.type === "petition") return "Petition the King";
    if (o.type === "deal") return "Trade " + o.give.amount + " " + goodWord(o.give.good) + " to " + colonyName(o.with) + " for " + o.get.amount + " " + goodWord(o.get.good);
    if (o.type === "venture") return "Joint venture with " + colonyName(o.with);
    if (o.type === "job") return personName(o.person) + ": " + (typeof DolActions !== "undefined" ? DolActions.jobName(o.job) : "a job").toLowerCase();
    if (o.type === "mission") return "Work on your mission";
    if (o.type === "slot") return "Open a new order slot";
    if (o.type === "power") return "Buy a " + (o.road === "trade" ? "Trade" : "new") + " power" + (o.route ? " (" + goodWord(o.route) + " route)" : "");
    if (o.type === "act") { const a = (typeof DolSim !== "undefined" ? DolSim.acts : []).filter(function (x) { return x.id === o.act; })[0]; return a ? a.name : "A new law"; }
    return o.type;
  }
  // Only these fields may go to the engine: it refuses orders carrying anything else (cost, why...).
  function cleanOrder(o) {
    if (o.type === "invest") return { type: "invest", sector: o.sector };
    if (o.type === "aid") return { type: "aid", to: o.to, amount: o.amount };
    if (o.type === "deal") return { type: "deal", with: o.with, give: { good: o.give.good, amount: o.give.amount }, get: { good: o.get.good, amount: o.get.amount } };
    if (o.type === "act") return { type: "act", act: o.act };
    if (o.type === "venture") return { type: "venture", with: o.with };
    if (o.type === "london") return { type: "london", amount: o.amount };
    if (o.type === "job") return { type: "job", job: o.job };
    if (o.type === "power") return o.route ? { type: "power", road: o.road, route: o.route } : { type: "power", road: o.road };
    return { type: o.type };
  }

  // While the panel is open the chip is hidden, so only one of the two needs redrawing.
  function rerender() { if (!ui.panel.hidden) renderPanel(); changed(); }
  // Anything the badges, tray or Council show may have changed: tell the page, which redraws them.
  function changed() { refreshTray(); if (hooks.onChange) hooks.onChange(); }

  function renderPanel() {
    const p = ui.panel; tipHide();
    // The panel is rebuilt from scratch on every click, which would jump the list back to the top and drop keyboard
    // focus. So remember the scroll position and the focused control (by data-key) and put them back afterwards.
    const oldBody = p.querySelector(".dbody"), keepScroll = oldBody && !scrollReset ? oldBody.scrollTop : 0;
    const focusKey = p.contains(document.activeElement) && document.activeElement.dataset ? document.activeElement.dataset.key : null;
    scrollReset = false;
    if (typeof DolCards !== "undefined" && DolCards.beginDraw) DolCards.beginDraw();   // ask the action catalogue afresh for this draw
    p.textContent = "";
    p.setAttribute("data-tut", "desk-" + desk + "-panel");
    // Each fact is asked for once per render and handed down (meters() already holds the order counts).
    const legal = DolPlay.legal(), m = DolPlay.meters(), chk = DolPlay.check(), used = m.orders, D = DESK_BY_KEY[desk];
    // header
    const head = el("div", "dhead");
    const title = el("div", "dtitle"); title.appendChild(el("small", null, "Year")); title.appendChild(el("b", null, String(DolPlay.year())));
    head.appendChild(title);
    const sub = el("div", "dsub"); sub.appendChild(iconEl(D.icon, 26)); sub.appendChild(el("span", null, D.title)); head.appendChild(sub);
    const exp = keyed(button(wide ? "Shrink" : "Expand", "dexpand", function () { setWide(!wide); }), "expand");
    exp.setAttribute("aria-pressed", wide ? "true" : "false"); head.appendChild(exp);
    head.appendChild(button("×", "dclose", hide)).setAttribute("aria-label", "Close decisions");
    p.appendChild(head);
    // money strip: Coin now, what the draft costs, People
    const strip = el("div", "dstrip");
    const cost = chk && typeof chk.cost === "number" ? chk.cost : 0;
    strip.appendChild(stat("Coin", num(m.coin), "", "Coin in your chest right now."));
    strip.appendChild(stat("Cost", num(cost), cost > m.coin + 0.001 ? "bad" : "", "The whole price of the orders you have chosen this year, Coin and goods together."));
    strip.appendChild(stat("Left over", num(m.coin - cost), m.coin - cost < 0 ? "bad" : "", "Coin left after paying for your orders. Below zero means you cannot afford them all."));
    strip.appendChild(stat("People", people(m.people), "", "How many people live in your colony. More people means more of everything."));
    p.appendChild(strip);
    // the seven desks, as a row of small icons, so you can move between them without going back to the tray
    const tabs = el("div", "dtabs"); tabs.setAttribute("role", "tablist");
    DESKS.forEach(function (d) {
      const b = button("", "dtab" + (desk === d.key ? " on" : ""), function () { switchDesk(d.key); });
      b.appendChild(iconEl(d.icon, 24)); b.title = d.name; b.setAttribute("aria-label", d.name);
      keyed(b, "tab:" + d.key); b.setAttribute("role", "tab"); b.setAttribute("aria-selected", desk === d.key ? "true" : "false");
      tabs.appendChild(b);
    });
    p.appendChild(tabs);
    const body = el("div", "dbody");
    renderDesk(body, D, legal, m, chk, used);
    const nav = jumpBar(body); if (nav.children.length > 1) p.appendChild(nav);
    p.appendChild(body);
    // footer: messages and the big DONE button
    const foot = el("div", "dfoot");
    if (notice) foot.appendChild(el("p", "dnotice", notice));
    foot.appendChild(el("p", "dslots", ordersWord(used)));
    const nx = used.locked[0];
    if (nx && nx.met && used.normal >= used.slots) foot.appendChild(keyed(button("Open slot " + nx.slot + " for " + price(nx.cost) + " Coin", "small slotbuy", openSlot), "openslot"));
    const done = keyed(button("End the year", "done", onDone), "done"); done.setAttribute("data-tut", "end-year");
    if (chk && chk.ok === false) done.classList.add("warn");
    foot.appendChild(done);
    p.appendChild(foot);
    body.scrollTop = keepScroll;
    if (focusKey) { const again = Array.from(p.querySelectorAll("[data-key]")).find(function (n) { return n.dataset.key === focusKey; }); if (again) again.focus({ preventScroll: true }); }
  }
  // Move to another desk while the panel is open: close events for the old one, open events for the new one, and a fresh pick.
  function switchDesk(key) {
    if (key === desk) return;
    const was = desk; desk = key; notice = ""; scrollReset = true; delete pickCache[key];
    renderPanel(); emitScreen("close", was); openId = key; emitScreen("open", key);
    refreshTray();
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
  // TOOLTIPS (chunk N). One shared tag, one set of listeners for the whole page. A node with data-tip (title) and data-tip-text shows it
  // on mouse hover, keyboard focus, or a finger tap. An iPad has no hover, so a tap on anything with an ordinary `title` in a desk, card or
  // tray shows that too. Buttons are left alone: a tap on a button does what the button says.
  const TAP_PLACES = "#decide, .dolcard, #modalCard, #tray, .mt-box";
  const ACTS = "button, a, summary, input, select, [role=button]";
  let tipTag = null, tipOwner = null;
  function tipShow(node, label, text) {
    if (!tipTag) { tipTag = el("div", "restag tiptag"); tipTag.setAttribute("role", "tooltip"); document.body.appendChild(tipTag); }
    tipTag.textContent = ""; tipTag.appendChild(el("b", null, label)); if (text) tipTag.appendChild(el("span", null, text)); tipTag.hidden = false; tipOwner = node;
    const r = node.getBoundingClientRect(), w = tipTag.offsetWidth, h = tipTag.offsetHeight;
    tipTag.style.top = Math.round(r.bottom + 6 + h > window.innerHeight ? r.top - h - 6 : r.bottom + 6) + "px";
    tipTag.style.left = Math.max(8, Math.min(window.innerWidth - w - 8, Math.round(r.left))) + "px";
  }
  function tipHide() { if (tipTag) tipTag.hidden = true; tipOwner = null; }
  function tipNode(node) { tipShow(node, node.dataset.tip || node.getAttribute("title"), node.dataset.tip ? node.dataset.tipText || "" : ""); }
  function bindTips() {
    const near = function (ev, sel) { return ev.target && ev.target.closest ? ev.target.closest(sel) : null; };
    document.addEventListener("pointerover", function (ev) { if (ev.pointerType === "touch") return; const n = near(ev, "[data-tip]"); if (n) tipNode(n); else if (tipOwner) tipHide(); });
    document.addEventListener("focusin", function (ev) { const n = near(ev, "[data-tip]"); if (n && n.matches(":focus-visible")) tipNode(n); });
    document.addEventListener("focusout", tipHide);
    document.addEventListener("scroll", tipHide, true);
    document.addEventListener("pointerup", function (ev) {   // a scroll cancels the pointer, so this only fires for a real tap
      if (ev.pointerType === "mouse") return;
      let n = near(ev, "[data-tip], [title]");
      if (n && (near(ev, ACTS) || (!n.dataset.tip && !n.closest(TAP_PLACES)))) n = null;
      if (!n || n === tipOwner) tipHide(); else tipNode(n);
    });
  }
  function addTip(node, label, text) {
    node.dataset.tip = label; node.dataset.tipText = text; node.tabIndex = 0; node.setAttribute("aria-label", label + ": " + text);
    return node;
  }
  function stat(label, value, cls, tip) { const s = el("div", "stat" + (cls ? " " + cls : "")); if (tip) addTip(s, label, tip); s.appendChild(el("small", null, label)); s.appendChild(el("b", null, value)); return s; }

  // ---- 3a. One desk ----------------------------------------------------------------------------------------------
  // Every desk has the same layout: what it is for, Randolph's pick, your orders so far, then Laws, Orders, "Build in a town" and
  // People (invitations), then "Coming soon". All of it comes from the action catalogue (DolActions), sorted onto desks by deskOfEntry().
  function actionsFor(level, ctx) {
    if (typeof DolCards !== "undefined" && DolCards.actionsFor) return DolCards.actionsFor(level, ctx);
    return typeof DolActions !== "undefined" ? DolActions.list({ level: level, town: ctx && ctx.town }) : [];
  }
  function myTowns() {
    const T = typeof T13 !== "undefined" ? T13 : null;
    return T && T.TOWNS ? T.TOWNS.filter(function (t) { return DolPlay.mapId(t.colony) === DolPlay.player(); }) : [];
  }
  // The entries on one desk: { colony: [...], towns: [{ id, name, entries }] }.
  function deskEntries(key) {
    const out = { colony: actionsFor("colony", {}).filter(function (e) { return deskOfEntry(e) === key; }), towns: [] };
    if (DESK_TOWNS[key]) myTowns().forEach(function (t) {
      const list = actionsFor("town", { town: t.id }).filter(function (e) { return deskOfEntry(e) === key; });
      if (list.length) out.towns.push({ id: t.id, name: t.name, entries: list });
    });
    return out;
  }
  function sameOrder(a, b) { return a && b && a.type === b.type && Object.keys(a).every(function (k) { return k === "cost" || k === "why" || k === "legal" || JSON.stringify(a[k]) === JSON.stringify(b[k]); }); }
  function inDraft(e, draft, legal) {
    if (e.policy) return (draft.pol && draft.pol[e.policy.key] != null ? draft.pol[e.policy.key] : legal.policies[e.policy.key].current) === e.policy.value;
    return draft.list.some(function (o) { return sameOrder(e.order, o); });
  }
  // The whole price counts (Coin plus what the goods are worth), the same number "you need X Coin in all" uses; the Coin part alone said a mill cost 31 when it cost 55.
  function coinCost(e) { return e.cost && typeof e.cost.total === "number" ? e.cost.total : e.cost && typeof e.cost.coin === "number" ? e.cost.coin : 0; }
  function price(c) { return c >= 1 ? String(Math.round(c)) : num(c); }       // one rounded price everywhere (28, not 27.7)
  function costWord(e) { const c = coinCost(e); if (!(c > 0) && e.gainNow > 0) return "+" + e.gainNow + " Coin now"; return c > 0 ? price(c) + " Coin" : (e.cost && e.cost.goods && Object.keys(e.cost.goods).length ? "Goods" : "Free"); }

  // Randolph's pick: the one legal action on this desk with the best next year, by a simple rule: first a better place in the table,
  // then more Coin at the year's end. Each candidate costs one preview (a year played on a copy), so this runs once when the desk opens.
  const PICK_MAX = 12;
  function computePick(key, ents, draft, legal, coinNow) {
    if (typeof DolActions === "undefined" || !DolActions.preview) return null;
    let cands = ents.colony.filter(function (e) { return !(e.policy && e.policy.key.indexOf("hold_") === 0); }), seen = {};
    ents.towns.forEach(function (t) { t.entries.forEach(function (e) { const sec = e.order && e.order.sector; if (e.legal && !seen[sec]) { seen[sec] = true; cands.push(e); } }); });   // one town per kind of building
    // A wise advisor doesn't recommend a quick profit that angers Britain or the people (smuggling, high taxes): leave out
    // anything whose "touches" make Britain or Mood worse. The cheap steps that win the game are the exception: inviting a leader,
    // passing resolves and joining a boycott all worry Britain a little but are the best things to do for points.
    const CHEAP_OK = function (e) { return e.kind === "invite" || e.id === "act:resolves" || e.id === "law:boycott:join"; };
    cands = cands.filter(function (e) { const t = e.touches || {}; return e.legal !== false && !e.current && !inDraft(e, draft, legal) && coinCost(e) <= coinNow + 0.001 && (CHEAP_OK(e) || (!(t.britain < 0) && !(t.mood < 0))); });
    // Always look at the cheap steps first, then the rest, so the preview budget (PICK_MAX) never drops them.
    cands = cands.filter(CHEAP_OK).concat(cands.filter(function (e) { return !CHEAP_OK(e); })).slice(0, PICK_MAX);
    let best = null;
    cands.forEach(function (e) {
      let r = null; try { r = DolActions.preview(e); } catch (x) { r = null; }
      if (!r || !r.ok || !r.diff) return;
      const score = r.diff.rank * 100 + (r.diff.points || 0);
      if (!best || score > best.score) best = { entry: e, score: score, lines: r.lines, diff: r.diff };
    });
    if (best && best.score > 0.05) return best;
    // Building always costs Coin this year, so it rarely "wins" next year's numbers; it pays back later. If nothing beats
    // standing still, suggest the building with the best yearly gain for its price (a good first step), rather than nothing at all.
    let cheap = null;
    const ratio = function (e) { const y = e.yieldNow ? e.yieldNow.perYear : 0; return y > 0 ? y / Math.max(1, coinCost(e)) : -1 / Math.max(1, coinCost(e)); };
    cands.forEach(function (e) { if (e.order && e.order.type === "invest" && (!cheap || ratio(e) > ratio(cheap))) cheap = e; });
    if (cheap) { let r = null; try { r = DolActions.preview(cheap); } catch (x) { r = null; } return { entry: cheap, score: 0, lines: (r && r.lines) || [], diff: r && r.diff, longTerm: true }; }
    return { none: true };
  }
  function pickBox(D, ents, draft, legal, m) {
    const key = D.key;
    if (!pickCache[key] || pickCache[key].year !== DolPlay.year()) pickCache[key] = { year: DolPlay.year(), pick: computePick(key, ents, draft, legal, m.coin) };
    const pk = pickCache[key].pick;
    const box = el("div", "randolph"); box.setAttribute("data-tut", "randolph-pick");
    box.appendChild(el("small", "rlabel", "Randolph's pick"));
    if (!pk || pk.none) { box.appendChild(el("p", "rnone", "Nothing here stands out this year. Keep things as they are, or look at the other desks.")); return box; }
    const e = pk.entry, done = inDraft(e, draft, legal);
    box.appendChild(el("b", "rname", e.label));
    // Lead with the yearly gain and the payback ("+5.8 a year, pays back in about 5 years"), then at most one more line. No "Coin 172 to 143".
    const yl = e.yieldNow && e.yieldNow.perYear > 0.05 ? e.yieldNow.perYear : 0, cost = coinCost(e);
    const pts = pk.diff && pk.diff.points > 0.05 ? pk.diff.points : 0;
    const lead = !yl && pts ? "+" + num(Math.round(pts * 10) / 10) + " points next year" : yl ? "+" + num(yl) + " Coin a year" + (cost > 0 ? ", pays back in about " + Math.max(1, Math.round(cost / yl)) + (Math.round(cost / yl) <= 1 ? " year" : " years") : "") : "";
    const rest = (pk.lines || []).filter(function (l) { return !/^Coin at the year|^Each year after|^Your place in the table|^Points:/.test(l.text); }).slice(0, yl ? 1 : 2).map(function (l) { return l.text; });
    if (lead) box.appendChild(el("p", "rlead", lead));
    const why = rest.join(" · ");
    if (why) box.appendChild(el("p", "rwhy", (lead ? "Also: " : "Next year: ") + why + "."));
    const sn = typeof DolCards !== "undefined" && DolCards.slotsNode ? DolCards.slotsNode(e) : null; if (sn) box.appendChild(sn);
    const tn = typeof DolCards !== "undefined" && DolCards.touchesNode ? DolCards.touchesNode(e) : null; if (tn) box.appendChild(tn);
    const go = keyed(button(done ? "Done" : (e.policy ? "Set this law" : "Add this order" + (coinCost(e) > 0 ? " (" + price(coinCost(e)) + " Coin)" : "")), "rgo", function () { doEntry(e); }), "pick:" + e.id);
    if (done) go.disabled = true;
    addToward(box, e);
    box.insertBefore(go, sn || tn || box.querySelector(".pw-toward") || null);   // the button sits above the detail chips, so it is on screen without scrolling
    return box;
  }
  function addToward(box, e) { const t = typeof DolPowers !== "undefined" && e && e.order ? DolPowers.line(e.order) : null; if (t) box.appendChild(t); }
  // Do what an entry says: set the law or add the order. Tells the bus (policy:set / order:add) once it worked.
  function doEntry(e) {
    if (e.legal === false) { notice = /^Not now/.test(e.why || "") ? e.why : "Not now: " + (e.why || "this order is not allowed"); renderPanel(); return; }
    let r;
    if (e.policy) { r = DolPlay.setPolicy(e.policy.key, e.policy.value); if (!r || r.ok !== false) say("policy:set", { key: e.policy.key, value: e.policy.value }); }
    else r = addDraftOrder(e.order);
    notice = r && r.ok === false ? (r.errors || ["That cannot be done."]).join(" ") : "";
    rerender();
  }

  // One meter on a desk: a name, a number from 0 to 100 and a bar. `warn` turns it red.
  function meterLine(name, value, hint, warn, max) {
    const box = el("div", "meterline" + (warn ? " warn" : "")); box.appendChild(el("b", null, name + ": " + Math.round(value)));
    const bar = el("span", "mbar"); const fill = el("i"); fill.style.width = Math.max(2, Math.min(100, 100 * value / max)) + "%"; bar.appendChild(fill); box.appendChild(bar);
    box.appendChild(el("small", null, hint)); addTip(box, name, hint); return box;
  }
  // CROWN FAVOR (chunk J, the Courtier): where Favor stands, each step of it and what it pays, what it costs, and the next step. All numbers come from the rules.
  function favorPanel() {
    const box = el("div", "favorcard"); box.setAttribute("data-tut", "favor-card");
    let f = null; try { f = typeof DolActions !== "undefined" && DolActions.favorCard ? DolActions.favorCard() : null; } catch (x) { f = null; }
    if (!f) return box;
    const head = el("div", "fhead"); head.appendChild(el("small", "flabel", "Crown Favor")); head.appendChild(el("b", "fnum", Math.round(f.favor) + " of 100"));
    box.appendChild(head);
    const bar = el("span", "fbar"); const fill = el("i"); fill.style.width = Math.max(2, Math.min(100, f.favor)) + "%"; bar.appendChild(fill);
    f.rows.forEach(function (r) { const tick = el("u"); tick.style.left = Math.min(98, r.at) + "%"; tick.title = "Favor " + r.at; bar.appendChild(tick); });
    box.appendChild(bar);
    const list = el("ul", "ftiers");
    f.rows.forEach(function (r) {
      const li = el("li", r.on && r.applies !== false ? "on" : r.applies === false ? "na" : "off");
      li.appendChild(el("b", null, "Favor " + r.at + (r.on && r.applies !== false ? " \u2713" : r.applies === false ? "" : " (" + num(r.gap) + " more)")));
      li.appendChild(el("span", null, r.text));
      list.appendChild(li);
    });
    box.appendChild(list);
    box.appendChild(el("p", "fnext", f.next));
    const costs = el("details", "fcost"); costs.appendChild(el("summary", null, "What it costs you"));
    f.costs.forEach(function (c) { costs.appendChild(el("p", null, c)); });
    box.appendChild(costs);
    box.appendChild(el("p", "fhow", f.how + " " + f.score));
    return box;
  }
  // Committees of Correspondence tally (from 1772): thirteen small flags, one for each colony that has formed one.
  function committeeTallyBox(legal) {
    const t = legal.committees; if (!t || (DolPlay.year() < 1772 && !t.count)) return null;
    const box = el("div", "cctally"); box.setAttribute("data-tut", "committee-tally");
    box.appendChild(el("small", "flabel", "Committees of Correspondence"));
    box.appendChild(el("b", "fnum", t.count + " of " + t.of + " colonies"));
    const flags = el("span", "cflags"); for (let k = 0; k < t.of; k++) flags.appendChild(el("i", k < t.count ? "on" : ""));
    box.appendChild(flags);
    box.appendChild(el("p", "fhow", t.mine ? "Yours is in place. Each committee adds Unity, and every one makes the others worth more Influence." : DolPlay.year() < 1772 ? "" : "Each colony that forms one adds Unity and makes every committee worth more Influence. Form yours on this desk."));
    return box;
  }
  // GROWTH (chunk K, the Grower): how fast your people grow each year, what pushes and what holds back, and the towns' next milestones. Numbers come from the rules.
  function growthPanel(legal) {
    const g = legal.growth; if (!g) return null;
    const box = el("div", "growthcard"); box.setAttribute("data-tut", "growth-card");
    const head = el("div", "ghead"); head.appendChild(el("small", "glabel", "Growth"));
    head.appendChild(el("b", "gnum" + (g.total < 0 ? " neg" : ""), (g.total >= 0 ? "+" : "\u2212") + Math.abs(g.total).toFixed(1) + "% a year")); box.appendChild(head);
    box.appendChild(el("p", "gwords", g.words));
    const ul = el("ul");
    const row = function (label, pct) { const li = el("li"); li.appendChild(el("span", null, label)); li.appendChild(el("span", pct >= 0 ? "up" : "dn", (pct >= 0 ? "+" : "\u2212") + Math.abs(pct).toFixed(2) + "%")); ul.appendChild(li); };
    row("Families and births", g.base);
    g.parts.forEach(function (p) { if (p.id !== "base" && Math.abs(p.pct) >= 0.005) row(p.label.charAt(0).toUpperCase() + p.label.slice(1), p.pct); });
    box.appendChild(ul);
    const eng = el("div", "gengine");
    const mini = function (name, val, text, mark, max) { const s = el("span"); s.appendChild(el("b", null, name + ": " + text)); const b = el("span", "gmini"); const f = el("i"); f.style.width = Math.max(2, Math.min(100, 100 * val / max)) + "%"; b.appendChild(f); if (mark != null) { const u = el("u"); u.style.left = Math.min(98, 100 * mark / max) + "%"; b.appendChild(u); } s.appendChild(b); return addTip(s, name, name === "Food" ? "How much of what your people eat your own farms grow. Plenty of food helps them grow." : "How happy your people are. Above the mark they grow faster."); };
    eng.appendChild(mini("Contentment", g.contentment, Math.round(g.contentment) + " (bonus above " + g.happyAt + ")", g.happyAt, 100));
    eng.appendChild(mini("Food", Math.min(g.foodRatio, 2), "farms make " + Math.round(g.foodRatio * 100) + "% of what people eat", 1.2, 2));
    box.appendChild(eng);
    if (g.tips.length) { const t = el("div", "gtips"); g.tips.forEach(function (x) { t.appendChild(el("p", null, x)); }); box.appendChild(t); }
    let ms = []; try { ms = DolPlay.milestones ? DolPlay.milestones().slice(0, 3) : []; } catch (x) { ms = []; }
    if (ms.length) { const t = el("div", "gtips"); t.appendChild(el("p", null, "Next town milestones:")); ms.forEach(function (m) { t.appendChild(el("p", null, m.text)); }); box.appendChild(t); }
    return box;
  }
  // THE WESTERN CHAIN (chunk K, the Frontiersman): Native trust, the furs trade, and the five steps with what each one pays. Each step has its own
  // button and price on its row, so the chain is the thing you press.
  const CHAIN_ENTRY = { envoys: "act:envoys", survey: "act:survey", treaty: "act:treaty", fort: "act:fort", west: "law:west:push" };
  function chainButton(e, draft, legal) {
    const chosen = inDraft(e, draft, legal), off = e.legal === false && !chosen;
    const label = e.policy ? (chosen ? "Chosen: push west" : "Push west (a law, free)") : chosen ? "Added. Tap to remove" : e.current ? "In place" : (coinCost(e) > 0 ? "Do it: " + costWord(e) : "Do it");
    const b = keyed(button(label, "chainbtn" + (chosen ? " on" : "") + (off ? " off" : ""), function () {
      if (chosen && e.order) { const i = DolPlay.draft().list.findIndex(function (o) { return sameOrder(e.order, o); }); if (i >= 0) removeDraftOrder(i); notice = ""; rerender(); }
      else if (chosen && e.policy) { const r = DolPlay.setPolicy("west", "honour"); if (!r || r.ok !== false) say("policy:set", { key: "west", value: "honour" }); rerender(); }
      else doEntry(e);
    }), "act:" + e.id);
    if (off) b.setAttribute("aria-disabled", "true");
    return b;
  }
  function frontierPanel(legal, entries, draft) {
    const f = legal.frontierInfo; if (!f) return null;
    const box = el("div", "fchain"); box.setAttribute("data-tut", "frontier-chain");
    const head = el("div", "fhead"); head.appendChild(el("small", "glabel", "Native trust and the furs trade")); head.appendChild(el("b", "gnum", Math.round(f.trust) + " of 100")); box.appendChild(head);
    const bar = el("span", "ftrust"); const fill = el("i"); fill.style.width = Math.max(2, f.trust) + "%"; bar.appendChild(fill); box.appendChild(bar);
    addTip(bar, "Native trust", "Higher trust means more furs to trade and fewer raids.");
    box.appendChild(el("p", "fnote", f.exposure > 0 ? "At trust " + f.atTrust + ": about " + f.fursAt.toFixed(1) + " Furs (" + f.coinAt.toFixed(1) + " Coin) a year. Trust also lowers the raid risk."
      : "This colony has no open frontier, so there is no furs trade here, but trust still lowers the raid risk."));
    const ol = el("ol"); let nextMarked = false;
    f.chain.forEach(function (st) {
      const li = el("li", st.done ? "done" : !nextMarked ? "next" : ""); if (!st.done) nextMarked = true;
      li.appendChild(el("b", null, st.name + (st.done && st.id !== "west" ? " (in place)" : "")));
      const e = entries.filter(function (x) { return x.id === CHAIN_ENTRY[st.id]; })[0];
      if (e && !(e.current && !e.policy)) {
        li.appendChild(chainButton(e, draft, legal));
        if (e.legal === false && !inDraft(e, draft, legal)) li.appendChild(el("span", "owhy", /^Not now/.test(e.why || "") ? e.why : "Not now: " + e.why));
      }
      li.appendChild(el("small", null, st.note));
      if (e && e.order && typeof DolCards !== "undefined" && DolCards.foldout) { const fo = DolCards.foldout([e], {}, { noTut: true }); if (fo) li.appendChild(fo); }
      ol.appendChild(li);
    });
    box.appendChild(ol);
    return box;
  }
  // The common cause: one card with a 5 / 10 / 15 / 20 picker instead of four near-identical cards.
  let aidPick = 10;
  function aidCard(entries) {
    const box = el("div", "aidcard"); box.setAttribute("data-tut", "common-cause");
    const row = el("div", "aidpick"); row.setAttribute("role", "radiogroup"); row.setAttribute("aria-label", "Coin for the common cause");
    row.appendChild(el("b", null, "Common cause, Coin to send"));
    entries.forEach(function (e) {
      const amt = e.order.amount, b = keyed(button(String(amt), "choice" + (amt === aidPick ? " on" : ""), function () { aidPick = amt; rerender(); }), "aidpick:" + amt);
      b.setAttribute("role", "radio"); b.setAttribute("aria-checked", amt === aidPick ? "true" : "false"); row.appendChild(b);
    });
    box.appendChild(row);
    box.appendChild(actButton(entries.filter(function (e) { return e.order.amount === aidPick; })[0] || entries[0], {}));
    return box;
  }
  // A trouble that is happening: what it does this year, what happens if you ignore it, and the answers (the same cards as any order).
  function eventCard(t, colonyEntries) {
    const box = el("div", "evcard"); box.setAttribute("data-tut", "event-" + t.id);
    box.appendChild(el("small", "evlabel", "Trouble: stage " + t.stage + " of " + t.of));
    box.appendChild(el("b", "evname", t.name));
    box.appendChild(el("p", null, t.why)); box.appendChild(el("p", "evnow", t.now)); box.appendChild(el("p", "evnext", t.ifIgnored));
    box.appendChild(el("h4", "dgroup", "Your answers"));
    t.responses.forEach(function (id) { const e = colonyEntries.filter(function (x) { return x.id === id; })[0]; if (e) box.appendChild(actButton(e, {})); });
    return box;
  }
  // Turn "towns, each with its buildings" into "buildings, each with its towns" (no DOM here, so the tests can check it).
  function groupBuilds(towns) {
    const out = [], by = {};
    towns.forEach(function (t) {
      t.entries.forEach(function (e) {
        const sector = e.order && e.order.sector ? e.order.sector : e.id;
        if (!by[sector]) { by[sector] = { sector: sector, picks: [] }; out.push(by[sector]); }
        by[sector].picks.push({ town: { id: t.id, name: t.name }, entry: e });
      });
    });
    return out;
  }
  // The town shown on a building's card: the one the player chose, else the first where it can be built, else the first.
  function pickTown(group, chosen) {
    return group.picks.filter(function (p) { return p.town.id === chosen; })[0] || group.picks.filter(function (p) { return p.entry.legal !== false; })[0] || group.picks[0];
  }
  const townChoice = {};   // building -> town id, while the page is open
  function buildCard(g, draft, legal) {
    const card = el("div", "bcard"), now = pickTown(g, townChoice[g.sector]);
    const row = el("div", "townpick"); row.setAttribute("role", "radiogroup"); row.setAttribute("aria-label", "Town for " + (SECTOR_LABELS[g.sector] || g.sector));
    row.appendChild(el("b", null, SECTOR_LABELS[g.sector] || g.sector));
    g.picks.forEach(function (p) {
      const on = p === now, added = inDraft(p.entry, draft, legal);
      const b = keyed(button(p.town.name + (added ? " \u2713" : ""), "tchip" + (on ? " on" : "") + (p.entry.legal === false ? " off" : ""), function () { townChoice[g.sector] = p.town.id; rerender(); }), "bt:" + g.sector + ":" + p.town.id);
      b.setAttribute("role", "radio"); b.setAttribute("aria-checked", on ? "true" : "false"); row.appendChild(b);
    });
    const go = button("Go there", "tchip tlink", function () { goToTown(now.town.id); }); go.setAttribute("aria-label", "Go to " + now.town.name); row.appendChild(go);
    card.appendChild(row);
    card.appendChild(actButton(now.entry, { town: now.town.id }));
    return card;
  }
  // ---- The full-height panel: Expand, and the jump buttons to each part of a desk -------------------------------------
  const JUMPS = { "Trade and Works powers": "Powers", "Secret Mission powers": "Powers", "Laws": "Laws", "Orders": "Orders", "Joint ventures with your neighbours": "Ventures", "Build in a town": "Build", "People": "People", "The market": "Market", "Your goods: sell or hold": "Goods", "Coming soon": "Soon" };
  let wide = false;
  function markOpen() {
    const open = !!ui.panel && !ui.panel.hidden;
    if (ui.panel) ui.panel.classList.toggle("wide", wide);
    if (document.body.classList) { document.body.classList.toggle("desk-open", open); document.body.classList.toggle("desk-wide", open && wide); }
  }
  function setWide(on) { wide = !!on; rerender(); markOpen(); say("screen:size", { wide: wide }); }
  function jumpBar(body) {
    const nav = el("div", "djump");
    Array.prototype.forEach.call(body.querySelectorAll(".dgroup"), function (h) {
      const word = JUMPS[h.textContent]; if (!word) return;
      nav.appendChild(keyed(button(word, "jbtn", function () { body.scrollTop += h.getBoundingClientRect().top - body.getBoundingClientRect().top - 4; }), "jump:" + word));
    });
    return nav;
  }
  function renderDesk(body, D, legal, m, chk, used) {
    const draft = DolPlay.draft(), ents = deskEntries(D.key);
    body.appendChild(el("p", "dhelp", D.blurb));
    const trouble = typeof DolActions !== "undefined" && DolActions.events ? DolActions.events().filter(function (x) { return x.desk === D.key; }) : [];
    const answering = {}; trouble.forEach(function (t) { t.responses.forEach(function (id) { answering[id] = true; }); });
    trouble.forEach(function (t) { body.appendChild(eventCard(t, ents.colony)); });
    body.appendChild(pickBox(D, ents, draft, legal, m));
    if (typeof DolPowers !== "undefined" && (D.key === "trade" || D.key === "assembly")) {      // the road that belongs to this desk
      const ladder = DolPowers.ladder(D.key === "trade" ? "trade" : "mission", function (r) { notice = r && r.ok === false ? (r.errors || []).join(" ") : ""; rerender(); });
      if (ladder) body.appendChild(ladder);
    }
    const haveOrders = draft.list.length > 0 || (chk && chk.ok === false) || legal.status === "suspended" || (legal.paths && legal.paths.length);
    if (haveOrders) renderChosen(body, legal, chk, used, draft);
    if (D.key === "frontier") { const fp = frontierPanel(legal, ents.colony, draft); if (fp) body.appendChild(fp); }
    // Laws first
    const laws = ents.colony.filter(function (e) { return e.policy; }), lawKeys = [];
    laws.forEach(function (e) { if (e.policy.key.indexOf("hold_") !== 0 && lawKeys.indexOf(e.policy.key) < 0) lawKeys.push(e.policy.key); });
    if (lawKeys.length) {
      body.appendChild(el("h4", "dgroup", "Laws"));
      body.appendChild(el("p", "dhelp", "Laws are free. Each one lasts all year. Pick one choice for each."));
      lawKeys.forEach(function (key) { renderLaw(body, key, legal, laws.filter(function (e) { return e.policy.key === key; })); });
    }
    // Joint ventures (the Statesman): one card for each neighbour that shares a border with you, with its answer shown before you commit. Above aid.
    const ventures = ents.colony.filter(function (e) { return e.kind === "venture"; });
    if (ventures.length) {
      const box = el("div", "ogroup"); box.setAttribute("data-tut", "ventures"); box.appendChild(el("h4", "dgroup", "Joint ventures with your neighbours"));
      box.appendChild(el("p", "dhelp", "A road and bridge across the border. Each colony puts in Coin and Timber; both gain. A computer neighbour takes part if it can pay its share and keep 10 Coin spare. Two at a time."));
      ventures.forEach(function (e) { box.appendChild(actButton(e, {})); });
      body.appendChild(box);
    }
    // then Orders (the colony-wide ones that are not invitations; the western acts live in the chain above)
    const chained = D.key === "frontier" ? Object.keys(CHAIN_ENTRY).map(function (k) { return CHAIN_ENTRY[k]; }) : [];
    const orders = ents.colony.filter(function (e) { return e.order && e.kind !== "invite" && e.kind !== "venture" && e.id.indexOf("recruit") !== 0 && e.kind !== "build" && !answering[e.id] && chained.indexOf(e.id) < 0; });
    if (orders.length) {
      const box = el("div", "ogroup"); box.setAttribute("data-tut", "orders-" + D.key); box.appendChild(el("h4", "dgroup", "Orders"));
      const common = orders.filter(function (e) { return e.id.indexOf("aid:common:") === 0; });
      orders.forEach(function (e) { if (common.indexOf(e) < 0) box.appendChild(actButton(e, {})); });
      if (common.length) box.appendChild(aidCard(common));
      body.appendChild(box);
    }
    // Build in a town: one card for each building, with the towns to choose from above it
    if (ents.towns.length) {
      body.appendChild(el("h4", "dgroup", "Build in a town"));
      const box = el("div", "ogroup builds"); box.setAttribute("data-tut", "builds-" + D.key);
      groupBuilds(ents.towns).forEach(function (g) { box.appendChild(buildCard(g, draft, legal)); });
      body.appendChild(box);
    }
    // then People: invitations to your Council
    const invites = ents.colony.filter(function (e) { return e.kind === "invite"; });
    if (invites.length) {
      const box = el("div", "ogroup"); box.appendChild(el("h4", "dgroup", "People"));
      invites.forEach(function (e) { box.appendChild(actButton(e, { person: e.order && e.order.person })); });
      body.appendChild(box);
    }
    if (!haveOrders) renderChosen(body, legal, chk, used, draft);
    // Then what to read: the market and storehouse, the meters, the plan panels and Britain's news.
    if (D.key === "trade") { body.appendChild(marketStrip()); body.appendChild(goodsStrip(laws)); }
    if (D.key === "treasury") {
      body.appendChild(meterLine("Prices", m.prices, "100 is normal. Paper money pushes prices up for a few years; upkeep and imports cost more, and Coin in your chest counts for less, while they are high.", m.prices > 100.5, 150));
      if (typeof DolCards !== "undefined" && DolCards.open) body.appendChild(button("Open this year's Coin, line by line", "small tlink", function () { DolCards.open({ kind: "treasury", id: "treasury" }); }));
    }
    if (D.key === "frontier") body.appendChild(meterLine("Frontier Peace", m.frontier, "Below 40 the raids begin. Settling west of the Line lowers it; Defense, rangers and envoys raise it.", m.frontier < 40, 100));
    if (D.key === "people") { const gp = growthPanel(legal); if (gp) body.appendChild(gp); }
    if (D.key === "assembly") { body.appendChild(favorPanel()); const tl = committeeTallyBox(legal); if (tl) body.appendChild(tl); }
    if (D.key === "letters") renderBritain(body, m);
    if (!laws.length && !orders.length && !ventures.length && !ents.towns.length && !invites.length) body.appendChild(el("p", "dhelp", "Nothing to do here yet. New things open as the years go by."));
    // Coming soon: the locked buildings that belong on this desk
    if (typeof DolCards !== "undefined" && DolCards.comingSoonList) {
      const soon = DolCards.comingSoonList(null).filter(function (it) { return (BUILD_DESK[it.sector] || "trade") === D.key; });
      if (soon.length) body.appendChild(DolCards.soonNode(soon));
    }
  }
  function goToTown(id) {
    hide();
    if (typeof T13 !== "undefined" && T13.page && T13.page.openTown) T13.page.openTown(id);
  }

  // "Your orders this year", with Remove buttons, and the comeback paths when the charter is suspended. Every desk shows it, so a
  // problem with your orders (the red text) is never hidden on another desk.
  function renderChosen(body, legal, chk, used, draft) {
    if (legal.status === "suspended") body.appendChild(el("p", "dnotice", "Britain has suspended your charter."));
    const mine = el("div", "chosen");
    mine.appendChild(el("h4", null, "Your orders this year (" + ordersWord(used) + ")"));
    if (!draft.list.length) mine.appendChild(el("p", "empty", "Nothing chosen yet. You may end the year with no orders."));
    draft.list.forEach(function (o, i) {
      const r = el("div", "chosenrow"); r.appendChild(el("span", null, orderLabel(o)));
      r.appendChild(keyed(button("Remove", "small", function () { const rm = removeDraftOrder(i); notice = (rm && rm.note) || ""; rerender(); }), "rm:" + i));
      mine.appendChild(r);
    });
    if (chk && chk.ok === false && chk.errors && chk.errors.length) mine.appendChild(el("p", "dnotice", chk.errors.join(" ")));
    body.appendChild(mine);
    if (legal.paths && legal.paths.length) {
      const box = el("div", "policy"); box.appendChild(el("h4", null, "Comeback path"));
      const row = el("div", "choices");
      [["shadow", "Shadow Assembly"], ["loyalist", "Loyalist Turn"]].forEach(function (p) {
        if (legal.paths.indexOf(p[0]) < 0) return;
        row.appendChild(keyed(button(p[1], "choice" + (draft.path === p[0] ? " on" : ""), function () { DolPlay.setPath(draft.path === p[0] ? null : p[0]); rerender(); }), "path:" + p[0]));
      });
      box.appendChild(row); body.appendChild(box);
    }
  }

  // ---- The market strip and the Goods strip (chunk I: sell or hold) ----------------------------------------------------------------
  // Engine good id -> the icon / resource-bar id. The market strip says what each good costs now (the shared price rung) and what to do about it;
  // the Goods strip is the storehouse as token stacks with one Sell / Keep / Hold switch per good (a law, so it lasts until you change it).
  const GOOD_ICON = { provisions: "food", cash: "tobacco", timber: "timber", furs: "furs", rum: "rum", imports: "imports" };
  const HOLD_WORDS = { sell: "Sell", keep: "Keep", hold: "Hold" };
  const HOLD_TIPS = { sell: "Sell it all at the autumn market, keeping only a little.", keep: "Keep a reserve for your buildings and for swaps; sell the rest.", hold: "Hold it all until the storehouse is full." };
  function goodIcon(id, px) { return iconEl(GOOD_ICON[id], px); }
  function marketStrip() {
    const box = el("div", "mkt"); box.setAttribute("data-tut", "market");
    box.appendChild(el("h4", "dgroup", "The market"));
    let mk = []; try { mk = DolPlay.market(); } catch (e) { mk = []; }
    const row = el("div", "mktrow");
    mk.forEach(function (m) {
      const t = el("div", "mkt-tile " + m.level); t.title = m.name + ": " + m.price + " Coin each now (the middle price is " + m.base + "). " + (m.note || "");
      const top = el("div", "mkt-top"); top.appendChild(goodIcon(m.good, 22)); top.appendChild(el("b", null, m.name)); t.appendChild(top);
      const ladder = el("div", "mkt-ladder"); for (let k = 0; k < 8; k++) ladder.appendChild(el("i", k === m.rung ? "now" : k < m.rung ? "lo" : "hi")); t.appendChild(ladder);
      t.appendChild(el("span", "mkt-price", m.level + " · " + num(m.price) + " Coin"));
      if (m.moved) t.appendChild(el("span", "mkt-moved " + (m.moved > 0 ? "up" : "down"), (m.moved > 0 ? "\u25b2 up" : "\u25bc down") + " this year"));
      if (m.rumor) t.appendChild(el("span", "mkt-rumor", "News: " + (m.rumor > 0 ? "dearer" : "cheaper") + " next year, about " + num(m.rumorPrice)));
      t.appendChild(el("span", "mkt-hint " + (m.hint === "sell now" ? "sell" : /^(keep|hold)/.test(m.hint) ? "hold" : ""), m.hint));
      if (m.crowded) t.appendChild(el("span", "mkt-crowd", m.sellers + " colonies sold it"));
      row.appendChild(t);
    });
    box.appendChild(row);
    const crowd = mk.filter(function (m) { return m.crowded; })[0];
    if (crowd) box.appendChild(el("p", "dhelp", crowd.note));
    return box;
  }
  function goodsStrip(laws) {
    const box = el("div", "goodsstrip"); box.setAttribute("data-tut", "goods-strip");
    box.appendChild(el("h4", "dgroup", "Your goods: sell or hold"));
    box.appendChild(el("p", "dhelp", "Each stack is your storehouse. Selling is usually best. Keep a good only when a building or a swap needs it: held Food spoils, raiders take held goods when Frontier Peace is low."));
    let rep = []; try { rep = DolPlay.goodsStrip(); } catch (e) { rep = []; }
    const draft = DolPlay.draft(), legal = DolPlay.legal();
    const wrap = el("div", "gsrow");
    rep.forEach(function (g) {
      const key = "hold_" + g.good, cur = legal.policies[key] ? legal.policies[key].current : "sell", chosen = draft.pol && draft.pol[key] != null ? draft.pol[key] : cur;
      const card = el("div", "gscard " + chosen);
      const top = el("div", "gstop"); top.appendChild(goodIcon(g.good, 24)); top.appendChild(el("b", null, g.name)); top.appendChild(el("span", "gsnum", num(g.stock) + " / " + g.cap)); card.appendChild(top);
      const tokens = el("div", "gstokens"), per = g.cap / 10, filled = Math.min(10, Math.round(g.stock / per)), keepAt = Math.min(10, Math.round(g.keeps / per));
      for (let k = 0; k < 10; k++) tokens.appendChild(el("i", (k < filled ? "full" : "") + (k < keepAt ? " kept" : "")));
      card.appendChild(tokens);
      card.appendChild(el("span", "gsnote", chosen === "sell" ? "keeps " + num(g.usual) : chosen === "keep" ? "keeps about " + num(g.keeps) : "holds up to " + g.cap + (g.spoils ? ", spoils" : g.raidRisk ? ", at risk of raids" : "")));
      const sw = el("div", "gsswitch"); sw.setAttribute("role", "radiogroup"); sw.setAttribute("aria-label", g.name + ": sell or hold");
      ["sell", "keep", "hold"].forEach(function (opt) {
        const b = button(HOLD_WORDS[opt], "gsbtn" + (opt === chosen ? " on" : ""), function () {
          const r = DolPlay.setPolicy(key, opt); notice = r && r.ok === false ? (r.errors || []).join(" ") : "";
          if (!r || r.ok !== false) say("policy:set", { key: key, value: opt }); rerender();
        });
        b.title = HOLD_TIPS[opt]; keyed(b, "pol:" + key + ":" + opt); b.setAttribute("role", "radio"); b.setAttribute("aria-checked", opt === chosen ? "true" : "false"); sw.appendChild(b);
      });
      card.appendChild(sw); wrap.appendChild(card);
    });
    box.appendChild(wrap);
    return box;
  }

  // One law: a row of choices (one per option) with what each touches, then the Pros / Cons / Next year fold-out for all of them.
  function renderLaw(body, key, legal, entries) {
    const draft = DolPlay.draft(), pol = legal.policies[key], lab = POLICY_LABELS[key] || { name: key, hint: "", options: {} };
    const chosen = draft.pol && draft.pol[key] != null ? draft.pol[key] : pol.current;
    const box = el("div", "policy");
    box.appendChild(el("h4", null, lab.name));
    if (lab.hint) box.appendChild(el("p", "phint", lab.hint));
    const row = el("div", "choices"); row.setAttribute("role", "radiogroup"); row.setAttribute("aria-label", lab.name);
    pol.options.forEach(function (opt) {
      const col = el("div", "chwrap");
      const b = button(lab.options[opt] || opt, "choice" + (opt === chosen ? " on" : ""), function () {
        const r = DolPlay.setPolicy(key, opt);
        notice = r && r.ok === false ? (r.errors || []).join(" ") : "";
        if (!r || r.ok !== false) say("policy:set", { key: key, value: opt });
        rerender();
      });
      keyed(b, "pol:" + key + ":" + opt); b.setAttribute("role", "radio"); b.setAttribute("aria-checked", opt === chosen ? "true" : "false");
      col.appendChild(b);
      const ent = entries.filter(function (e) { return e.policy.value === opt; })[0];
      const tn = ent && typeof DolCards !== "undefined" && DolCards.touchesNode ? DolCards.touchesNode(ent) : null; if (tn) col.appendChild(tn);
      row.appendChild(col);
    });
    box.appendChild(row);
    const f = withFold(el("span"), entries, {});
    if (f.className === "ordwrap") { f.removeChild(f.firstChild); box.appendChild(f); }
    if (chosen !== pol.current) box.appendChild(el("p", "pnow", "Now: " + (lab.options[pol.current] || pol.current) + ". This changes when you press DONE."));
    body.appendChild(box);
  }

  // One order from the catalogue: a button with its name and cost, why not if it cannot be done, the "touches" icons, and the fold-out.
  function actButton(e, ctx) {
    const wrap = el("div", "ordwrap actwrap");
    const b = el("button", "order" + (e.legal === false ? " off" : "")); b.type = "button";
    const top = el("span", "otop"); top.appendChild(el("b", null, e.label)); top.appendChild(el("em", null, costWord(e))); b.appendChild(top);
    if (e.legal === false) { b.appendChild(el("span", "owhy", /^Not now/.test(e.why || "") ? e.why : "Not now: " + e.why)); b.setAttribute("aria-disabled", "true"); }
    b.addEventListener("click", function () { doEntry(e); });
    keyed(b, "act:" + e.id);
    wrap.appendChild(b);
    if (e.legal !== false && e.what) wrap.appendChild(el("span", "ocost", e.what));
    addToward(wrap, e);
    const sn = typeof DolCards !== "undefined" && DolCards.slotsNode ? DolCards.slotsNode(e) : null; if (sn) wrap.appendChild(sn);
    if (!sn && e.legal !== false && typeof DolCards !== "undefined" && DolCards.costText) wrap.appendChild(el("span", "ocost", "Costs: " + DolCards.costText(e) + "."));
    const tn = typeof DolCards !== "undefined" && DolCards.touchesNode ? DolCards.touchesNode(e) : null; if (tn) wrap.appendChild(tn);
    if (typeof DolCards !== "undefined" && DolCards.foldout) { const f = DolCards.foldout([e], ctx || {}, { noTut: true, touches: tn }); if (f) wrap.appendChild(f); }
    return wrap;
  }
  // Add or remove an order and tell the message bus once it worked. (Town cards do the same through DolCards.)
  function addDraftOrder(order) {
    const r = DolPlay.addOrder(order);
    if (r && r.ok !== false) say("order:add", { order: r.order || order });
    return r;
  }
  function removeDraftOrder(i) {
    const r = DolPlay.removeOrder(i);
    if (r && r.ok !== false) { say("order:remove", { order: r.order || {} }); (r.removed || []).forEach(function (o) { say("order:remove", { order: o }); }); }
    return r;
  }

  // The forecast notes name endings ("Declaration Day", "the King's Peace"): say the same thing without the names.
  function scrubEnding(t) {
    return t.replace(/ short of Declaration Day/, " short of what a united stand needs").replace(/: the King's Peace is near/, ": Britain is close to winning the argument")
      .replace(/ points from the King's Peace/, " points from winning the argument").replace(/A House Divided|The Olive Branch|The King's Peace|Declaration Day/g, "the final vote");
  }
  function renderBritain(body, m) {
    const f = DolPlay.forecast(), br = DolPlay.britain();
    const lean = el("div", "lean");
    // The endings are never named before the vote (the owner's rule): the desk says only how the vote is leaning.
    lean.appendChild(el("small", null, "How the vote is leaning"));
    lean.appendChild(el("b", null, f.yes + " of 13 colonies lean towards independence"));
    lean.appendChild(el("span", null, f.yes >= 9 ? "Enough to pass, if the colonies stay together." : "Not yet enough to pass. Things can still change."));
    body.appendChild(lean);
    if (f.notes && f.notes.length) { const ul = el("ul", "notes"); f.notes.forEach(function (n) { ul.appendChild(el("li", null, scrubEnding(n).replace(/\d+\.\d{2,}/g, function (x) { return String(Math.round(parseFloat(x) * 10) / 10); }))); }); body.appendChild(ul); }
    const bx = el("div", "britain"); bx.appendChild(el("h4", null, br.headline || "News from Britain"));
    (br.lines || []).forEach(function (l) { bx.appendChild(el("p", null, l)); });
    body.appendChild(bx);
    const fold = el("details", "metersfold"); fold.appendChild(el("summary", null, "Your colony's ten meters"));
    const dl = el("dl", "meters");
    METER_LABELS.forEach(function (ml) {
      if (m[ml[0]] == null) return;
      dl.appendChild(el("dt", null, ml[1])); dl.appendChild(el("dd", null, ml[0] === "people" ? people(m.people) : num(m[ml[0]])));
      dl.appendChild(el("dd", "mhint", ml[2]));
    });
    fold.appendChild(dl); body.appendChild(fold);
  }

  function onDone() {
    // With the page's end-of-year sweep wired in, it runs the whole thing (DolPlay.done, the sweep, the result card).
    if (hooks.onEndYear) { hooks.onEndYear(); return; }
    const r = DolPlay.done();
    if (!r || r.ok === false) { notice = ((r && r.errors) || ["Something is wrong with your orders."]).join(" "); showDecisions("trade"); return; }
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
    if (typeof DolJuice !== "undefined") DolJuice.yearCoins(grid.firstChild, r.before.coin, r.after.coin, num);
    const rl = rankLine(r); if (rl) c.appendChild(rl);
    // The year's three goals: a star for each one met (they add no points).
    if (r.goals && r.goals.length) {
      const box = el("div", "goalstars"); box.appendChild(el("h3", null, "Your goals: " + r.goals.filter(function (g) { return g.done; }).length + " of " + r.goals.length + " stars"));
      r.goals.forEach(function (g) { box.appendChild(el("p", g.done ? "won" : "missed", (g.done ? "\u2605 " : "\u2606 ") + g.text)); });
      c.appendChild(box);
    }
    if (r.points) {
      const g = r.points.after - r.points.before, r1 = function (v) { return String(Math.round(v * 10) / 10); };
      c.appendChild(el("p", "rankline pointsline", r1(r.points.after) + " points, " + (g >= 0 ? "+" : "\u2212") + r1(Math.abs(g)) + " this year" + (r.gapUp ? ", " + r1(r.gapUp.points) + " behind " + ordinal(r.gapUp.rank) : "")
        + (r.buildingWorth > 0.5 ? ". Your buildings are worth about " + Math.round(r.buildingWorth) + " Coin in Wealth." : ".")));
    }
    // The Coin and People lines are already shown in the boxes above, so they are left out of the list. New buildings get one line each saying what they make.
    const hasGains = (r.gains || []).length > 0;
    const events = (r.events || []).filter(function (e) { return !/^(People|Coin):/.test(e) && !(hasGains && / grew to level /.test(e)); });
    (r.gains || []).slice().reverse().forEach(function (t) { events.unshift(t); });
    (r.goodLines || []).forEach(function (t) { events.push(t); });
    if (events.length) { const ul = el("ul", "events"); events.forEach(function (e) { ul.appendChild(el("li", null, e)); }); c.appendChild(ul); }
    else c.appendChild(el("p", "empty", "A quiet year."));
    (r.milestones || []).forEach(function (m) { c.appendChild(el("p", "milenote", "\u2605 " + m.text)); });
    (r.slotNews || []).forEach(function (t) { c.appendChild(el("p", "milenote", "\u2605 " + t)); });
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
  // The tray sits at the bottom of the map: Coin, the year, this year's buildings and order slots (like cards; shut slots say what opens them), then the buttons that
  // open the seven desks, and the big End the year button. The Council row (round portraits of
  // the people who help you) sits at the top left. Both are rebuilt by refreshTray() whenever something changes, never on a timer.
  // data-tut="..." marks the pieces the advisor can point at.
  const ORDER_ICON = { invest: null, recruit: "recruit", aid: "aid", muster: "muster", petition: "petition", deal: "deal", mission: "mission", venture: "deal", job: "recruit", power: "trading", london: "deal" };
  const ORDER_SHORT = { recruit: "Invite", aid: "Aid", muster: "Muster", petition: "Petition", deal: "Trade deal", mission: "Mission", venture: "Venture", job: "Council job", power: "Power", slot: "New order slot", london: "London" };
  let tray = null, council = null, councilKey = "", badge = null;

  function buildTray() {
    tray = el("section", "tray"); tray.id = "tray"; tray.hidden = true; tray.setAttribute("data-tut", "tray"); tray.setAttribute("aria-label", "Your orders this year");
    document.body.appendChild(tray);
    council = el("nav", "council"); council.id = "council"; council.hidden = true; council.setAttribute("data-tut", "council"); council.setAttribute("aria-label", "Your Council");
    document.body.appendChild(council);
    // The Standings badge sits right under the Council: your place among the thirteen if the game ended today.
    badge = el("button", "standbadge"); badge.type = "button"; badge.id = "standbadge"; badge.hidden = true; badge.setAttribute("data-tut", "standings");
    badge.addEventListener("click", function () { if (typeof DolCards !== "undefined" && DolCards.open) DolCards.open({ kind: "overview", id: "overview" }); });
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
      out.push(["em", "Open your Overview."]);
    } else {
      const g = e.goods.filter(function (x) { return x.id === id; })[0];
      if (!g) return out;
      out.push([g.name, g.purpose || g.tip]);
      out.push(["", g.now == null ? "No figures yet." : g.name + " " + fm(g.shown) + (g.flow ? " (" + g.flow + ")" : "") + "."]);
      if (g.made != null) out.push(["", "Next year: made " + fm(g.made) + ", used " + fm(g.used) + (g.sold > 0.04 ? ", sold " + fm(g.sold) : g.bought > 0.04 ? ", bought " + fm(g.bought) : "") + "."]);
      if (g.last != null) out.push(["", "Last year it " + (g.last >= 0 ? "rose" : "fell") + " by " + fm(Math.abs(g.last)) + "."]);
      out.push(["em", "Open the Storehouse for every good."]);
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
    DolCards.open(id === "coin" ? { kind: "treasury", id: "treasury" } : id === "people" ? { kind: "overview", id: "overview" } : { kind: "storehouse", id: "storehouse" });
  }
  function refreshBar() {
    if (!bar) return;
    const e = playing ? eco() : null; lastEco = e;
    bar.hidden = !e;
    if (!e) { barTag.hidden = true; return; }
    bar.textContent = "";
    const items = [{ id: "coin", name: "Coin", icon: "coin", value: fm(e.coin.left), last: e.coin.last, low: e.coin.left < 0 }];
    const holdNow = {}; try { const L = DolPlay.legal(), d = DolPlay.draft(); Object.keys(L.policies).forEach(function (k) { if (k.indexOf("hold_") === 0) holdNow[k.slice(5)] = d.pol && d.pol[k] != null ? d.pol[k] : L.policies[k].current; }); } catch (x) { /* no game yet */ }
    const ENGINE_OF = { food: "provisions", tobacco: "cash" };
    e.goods.forEach(function (g) { if (g.shown != null && !g.never) { const hm = holdNow[ENGINE_OF[g.id] || g.id]; items.push({ id: g.id, name: g.name, icon: g.icon, value: fm(g.shown), last: g.last, low: g.shown < 0, hold: hm && hm !== "sell" ? hm : "" }); } });
    items.push({ id: "people", name: "People", icon: "people", value: NUM_FMT.format(Math.round(e.people.now)), last: e.people.last });
    items.forEach(function (it) {
      const b = el("button", "resitem" + (it.low ? " low" : "") + (pinned === it.id ? " pinned" : "")); b.type = "button"; b.dataset.res = it.id;
      b.setAttribute("aria-label", it.name + " " + it.value + ". Open it.");
      b.appendChild(iconEl(it.icon, 20)); b.appendChild(el("span", "rlab", it.name)); b.appendChild(el("b", null, it.value));
      const a = arrowEl(it.last); if (a) b.appendChild(a);
      if (it.hold) { const hb = el("span", "rhold " + it.hold, it.hold === "hold" ? "HOLD" : "KEEP"); hb.title = it.hold === "hold" ? "You are holding this good: it is not sold." : "You are keeping a reserve of this good."; b.appendChild(hb); }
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
  // "71.8 points, +8.9 this year, 2.1 behind 9th. Your buildings are worth about 40 Coin in your Wealth score."
  function pointsWords(st, gain) {
    const r1 = function (v) { return String(Math.round(v * 10) / 10); };
    let t = r1(st.mine.total) + " points" + (gain != null ? ", " + (gain >= 0 ? "+" : "\u2212") + r1(Math.abs(gain)) + " this year" : "");
    if (st.gapUp) t += ", " + r1(st.gapUp.points) + " behind " + ordinal(st.gapUp.rank);
    t += ".";
    if (st.buildingWorth > 0.5) t += " Your buildings are worth about " + Math.round(st.buildingWorth) + " Coin in your Wealth score.";
    return t;
  }
  // Rebuilt on every refresh: DolPlay keeps one answer per year, so asking again is cheap.
  function refreshStandings() {
    if (!badge) return;
    let st = null;
    if (playing) { try { st = DolPlay.standings(); } catch (e) { st = null; } }
    badge.hidden = !st;
    if (!st) return;
    badge.textContent = "";
    // Before a year is played the order only reflects where each colony starts, so no place is shown (chunk M).
    let sb = null, lr = null; try { sb = DolPlay.scoreboard(); lr = DolPlay.lastResult(); } catch (e) { sb = null; }
    const ranked = !sb || sb.ranked;
    const top = el("b", ranked ? null : "sbnone", ranked ? ordinal(st.rank) + " of " + st.of : "Not ranked yet");
    if (ranked && sb && sb.change) top.appendChild(el("i", sb.change > 0 ? "sbup" : "sbdown", (sb.change > 0 ? "\u25b2" : "\u25bc") + Math.abs(sb.change)));
    badge.appendChild(top);
    if (typeof DolJuice !== "undefined") DolJuice.rank(top, badge, ranked ? st.rank : null, DolPlay.player(), function (n) { return ordinal(n) + " of " + st.of; });
    // Progress you can see before the rank moves: points gained last year (building counts at once, through Wealth).
    const gain = lr && lr.points ? lr.points.after - lr.points.before : null;
    badge.appendChild(el("small", "sbmore", (gain != null ? (gain >= 0 ? "+" : "\u2212") + num(Math.abs(Math.round(gain * 10) / 10)) + " \u00b7 " : "") + "Overview \u25b8"));
    const place = ranked ? ordinal(st.rank) + " of " + st.of : "Not ranked yet: end your first year";
    badge.title = (ranked ? pointsWords(st, gain) : place + ".") + " Click to open your Overview.";
    badge.setAttribute("aria-label", place + ". Click to open your Overview.");
  }
  // What an order costs, read from the engine's list of legal orders.
  function costOf(o, legal) {
    if (o.type === "aid") return o.amount || 0;
    if (o.type === "invest") { const f = (legal.invest || []).filter(function (x) { return x.sector === o.sector; })[0]; return f ? f.cost : 0; }
    if (o.type === "act") { const f = (legal.acts || []).filter(function (x) { return x.act === o.act; })[0]; return f ? f.cost : 0; }
    if (o.type === "slot") return legal.slot ? legal.slot.cost : 0;
    if (o.type === "power") { const f = (legal.powers || []).filter(function (x) { return x.road === o.road; })[0]; return f ? f.cost : 0; }
    if (o.type === "job") { const f = (legal.jobs || []).filter(function (x) { return x.job === o.job; })[0]; return f ? f.cost : 0; }
    const x = legal[o.type === "recruit" ? "recruit" : o.type];
    return x && !Array.isArray(x) && typeof x.cost === "number" ? x.cost : 0;
  }
  function orderIconKind(o) { return o.type === "invest" ? o.sector : ORDER_ICON[o.type] || "coin"; }
  function orderWhere(o) {
    if (o.town) return townName(o.town);
    if (o.person) return personName(o.person);
    if (o.type === "invest") return "Whole colony";
    if (o.type === "aid") return o.to === "common" ? "Common cause" : colonyName(o.to);
    if (o.type === "deal" || o.type === "venture") return colonyName(o.with);
    if (o.type === "london") return "Imported Goods";
    if (o.type === "power") return o.route ? goodWord(o.route) + " route" : "Trade";
    return "";
  }
  function iconEl(kind, px) { return typeof DolMarkers !== "undefined" ? DolMarkers.icon(kind, px) : el("span", "dolicon"); }

  function slotEl(o, index, cost) {
    const s = el("div", "tslot full" + (o.type === "mission" ? " mission" : ""));
    s.appendChild(iconEl(orderIconKind(o), 30));
    const t = el("div", "tinfo");
    t.appendChild(el("b", null, o.type === "invest" ? (SECTOR_SHORT[o.sector] || o.sector) : o.type === "job" && typeof DolActions !== "undefined" ? DolActions.jobName(o.job) : (ORDER_SHORT[o.type] || o.type)));
    t.appendChild(el("span", "tw", orderWhere(o)));
    t.appendChild(el("em", null, cost > 0 ? price(cost) + " Coin" : "Free"));
    s.appendChild(t);
    const x = button("×", "tx", function (e) { e.stopPropagation(); const rm = removeDraftOrder(index); notice = (rm && rm.note) || ""; rerender(); });
    x.setAttribute("aria-label", "Remove this order"); x.title = "Remove this order";
    s.appendChild(x);
    return s;
  }
  function ordersWord(used) { return used.normal + " of " + used.slots + " order slots used"; }
  function openSlot() { const r = addDraftOrder({ type: "slot" }); notice = r && r.ok === false ? (r.errors || []).join(" ") : ""; rerender(); }
  function emptySlot() {
    const s = el("button", "tslot empty"); s.type = "button";
    s.appendChild(el("span", "tplus", "+"));
    s.appendChild(el("small", null, "Order slot"));
    s.title = "An empty order slot, for one order this year. Pick one on a desk. Buildings and laws need no slot.";
    s.addEventListener("click", function () { showScreen("desk-letters"); });
    return s;
  }
  // A shut slot says what would open it: first a Secret Mission deed, then a price in Coin. Only the next one can be bought.
  function lockedSlot(info, first, coinLeft) {
    const can = first && info.met && coinLeft >= info.cost - 0.001;
    const s = el("button", "tslot empty locked" + (can ? " buy" : "")); s.type = "button";
    const words = info.met && first ? "Open for " + price(info.cost) + " Coin" : "Mission deed";
    s.appendChild(el("b", null, "Slot " + info.slot));
    s.appendChild(el("small", null, words));
    s.title = can ? "Open order slot " + info.slot + " for good, for " + price(info.cost) + " Coin. It works this year."
      : "Order slot " + info.slot + " needs " + info.deed + " (now " + info.progress + "), then " + price(info.cost) + " Coin." + (first && info.met ? " You need more Coin." : "");
    s.setAttribute("aria-label", s.title);
    if (!can) s.setAttribute("aria-disabled", "true");
    s.addEventListener("click", function () { if (can) openSlot(); else { notice = s.title; rerender(); } });
    return s;
  }
  // Buildings (no slot) first, then one card per slot: filled, empty or shut.
  function fillSlots(box, draft, legal, used, coinLeft) {
    const builds = [], ones = [];
    draft.list.forEach(function (o, i) { if (o.type === "invest" || o.type === "power") builds.push({ o: o, i: i }); else if (o.type !== "slot") ones.push({ o: o, i: i }); });
    builds.forEach(function (x) { box.appendChild(slotEl(x.o, x.i, costOf(x.o, legal))); });
    for (let k = 0; k < Math.max(used.slots, ones.length); k++) {
      const e = ones[k] ? slotEl(ones[k].o, ones[k].i, costOf(ones[k].o, legal)) : emptySlot();
      e.setAttribute("data-tut", "tray-slot"); box.appendChild(e);
    }
    used.locked.forEach(function (info, k) { box.appendChild(lockedSlot(info, k === 0, coinLeft)); });
  }

  function refreshTray() {
    if (!tray) return;
    tray.hidden = !playing || !DolPlay || (typeof DolPlay.player === "function" && !safePlayer());
    if (tray.hidden) { if (council) council.hidden = true; if (badge) badge.hidden = true; if (bar) bar.hidden = true; if (barTag) barTag.hidden = true; if (typeof DolMat !== "undefined") DolMat.refresh(); return; }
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
    yr.appendChild(el("span", null, used.normal + " of " + used.slots + " slots"));
    top.appendChild(yr);
    const slots = el("div", "tslots");
    fillSlots(slots, draft, legal, used, m.coin - cost);
    top.appendChild(slots);
    tray.appendChild(top);
    if (typeof DolJuice !== "undefined") tray.appendChild(DolJuice.row());      // the next-step chip, and the boycott flags in a boycott year
    // bottom row: the seven desks and the big button
    const bot = el("div", "trow tbtns");
    const desks = el("div", "tdesks");
    const troubleDesks = {}; if (typeof DolActions !== "undefined" && DolActions.events) DolActions.events().forEach(function (t) { troubleDesks[t.desk] = true; });
    DESKS.forEach(function (d) {
      const on = openId === d.key && ui.panel && !ui.panel.hidden;
      const bt = button("", "tbtn tdesk" + (on ? " on" : ""), function () { showScreen("desk-" + d.key); });
      bt.appendChild(iconEl(d.icon, 24)); bt.appendChild(el("span", "tlab", d.name));
      if (troubleDesks[d.key]) bt.appendChild(el("span", "tbadge", "!"));
      bt.setAttribute("data-tut", "desk-" + d.key); bt.title = d.name + ": " + d.blurb; bt.setAttribute("aria-label", d.name);
      desks.appendChild(bt);
    });
    bot.appendChild(desks);
    bot.appendChild(el("span", "spacer"));
    if (!ui.panel || ui.panel.hidden) {      // an open desk has its own "End the year" button, so the tray does not show a second one
      const end = button("End the year", "tend" + (chk && chk.ok === false ? " warn" : ""), onDone); end.setAttribute("data-tut", "end-year");
      end.title = chk && chk.ok === false ? "Something is wrong with your orders: open a desk to see what" : "Everyone has decided: let the year play out";
      bot.appendChild(end);
    }
    tray.appendChild(bot);
    if (typeof DolJuice !== "undefined") DolJuice.tray(tray, draft, cost);
    refreshCouncil();
    refreshStandings();
    refreshBar();
    if (typeof DolMat !== "undefined") DolMat.refresh();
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
  // Open one of the seven desks: "desk-treasury", "desk-trade", "desk-people", "desk-assembly", "desk-letters", "desk-militia", "desk-frontier".
  // The old names still work: "assembly" and "policies" open The Assembly, "ledger" and "orders" open Trade and Works, "letters" and "britain"
  // open Letters. Asking for the desk already open closes it.
  function showScreen(id) {
    const k = deskKeyOf(id);
    if (!k) return;
    if (openId === k && ui.panel && !ui.panel.hidden) { hide(); return; }
    showDecisions(k);
  }
  function showDecisions(which) {
    closeCard();
    const k = deskKeyOf(which);
    if (k) desk = k;
    if (DolPlay.isOver()) { showEnding(); return; }
    const prev = openId && !ui.panel.hidden ? openId : null;
    if (prev && prev !== desk) emitScreen("close", prev);
    if (prev !== desk) delete pickCache[desk];      // Randolph's pick is worked out afresh each time a desk opens
    ui.panel.hidden = false; renderPanel(); markOpen(); refreshTray();
    if (prev !== desk) { openId = desk; emitScreen("open", desk); }
  }
  function hide() {
    tipHide();
    if (ui.panel) ui.panel.hidden = true;
    wide = false; markOpen();
    if (openId) { const k = openId; openId = null; emitScreen("close", k); }
    refreshTray();
  }
  // Redraw the tray and the Council row (the name is kept from the old Decisions chip, which the tray replaces).
  function refreshChip() { refreshTray(); }
  function setPlaying(on) { playing = !!on; refreshTray(); }
  // True while the decisions panel or any card (what changed, vote, ending) is on screen; game.js uses it to leave the keyboard alone.
  function isDecisionsOpen() { return !!ui.panel && !ui.panel.hidden; }
  function isOpen() { return isDecisionsOpen() || (!!ui.modal && !ui.modal.hidden); }
  function isCardOpen() { return !!ui.modal && !ui.modal.hidden; }
  function setTrayHidden(on) { if (typeof DolMat !== "undefined") setTimeout(DolMat.refresh, 0); if (tray) tray.classList.toggle("away", !!on); if (council) council.classList.toggle("away", !!on); if (badge) badge.classList.toggle("away", !!on); if (bar) bar.classList.toggle("away", !!on); }

  globalThis.DolPanels = { init: init, showDecisions: showDecisions, showScreen: showScreen, hide: hide, showChanged: showChanged, showEnding: showEnding, refreshChip: refreshChip,
    refreshTray: refreshTray, refreshOpen: function () { if (ui.panel && !ui.panel.hidden) renderPanel(); }, setPlaying: setPlaying, setTrayHidden: setTrayHidden, isOpen: isOpen, isCardOpen: isCardOpen, isDecisionsOpen: isDecisionsOpen,
    _groupBuilds: groupBuilds, _pickTown: pickTown,
    openScreenId: function () { if (!(ui.panel && !ui.panel.hidden && openId)) return null; const d = DESK_BY_KEY[openId]; return d.legacy || "desk-" + openId; } };
})();

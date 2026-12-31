// DAWN OF LIBERTY: the game screens. The top strips (goods, seven score piles, goals), the slim bottom bar (the eight places and End
// the year), the main panel on the left ("This Year" with your orders and Council, or the board of the place you opened from the bar (the eight places: Treasury, Trade and Works, The People, The Assembly, Letters, Militia, Frontier, Secret
// Mission; all drawn with the one header in board.js), the "What happened" card, the vote at the end of 1775 and the ending screen.
//
// This file only talks to the game through the global DolPlay (src/play.js); it never touches the rules engine.
// All text is put on the page with textContent (never innerHTML), so no game text can ever turn into page code.
//
// Numbered sections: 1 settings and word tables, 2 small helpers, 3 the boards (3b the Treasury, 3c Secret Mission), 3d the bottom
// bar, This Year and the score strip, 4 the cards (what changed, vote, ending), 5 public functions (DolPanels).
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
    hold_provisions: { name: "Food: store or ship", hint: "", options: { sell: "Ship all", keep: "Auto", hold: "Store all" } },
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
  // THE EIGHT PLACES. Each is one door on the bottom bar and one board on the left.
  //   key: short name used in ids ("desk-" + key); icon: a DolMarkers glyph; legacy: the id the advisor and game.js used before the desks
  //   (screen events carry both ids, and showScreen() still takes the old names).
  const DESKS = [
    { key: "treasury", name: "Treasury", title: "The Treasury", icon: "deskTreasury", legacy: null,
      blurb: "Where your Coin comes from. Set your taxes here and see the whole year's Coin." },
    { key: "trade", name: "Trade and Works", title: "Trade and Works", icon: "deskWorks", legacy: "ledger",
      blurb: "Build farms, fisheries, ships and mills in your towns, swap goods with other colonies, and set the rules for shipping." },
    { key: "people", name: "The People", title: "The People", icon: "deskPeople", legacy: null,
      blurb: "Who may settle, how land is sold, and schools. Happy, growing towns are the heart of the colony." },
    { key: "assembly", name: "The Assembly", title: "The Assembly", icon: "deskAssembly", legacy: "assembly",
      blurb: "How your colony answers Britain, and who sits on your Council." },
    { key: "letters", name: "Diplomacy", title: "Diplomacy", icon: "deskLetters", legacy: "letters",
      blurb: "What Britain is doing, and your letters to the Crown and to the other colonies." },
    { key: "militia", name: "Militia", title: "The Militia", icon: "deskMilitia", legacy: null,
      blurb: "Drill your men and raise militia companies, so your colony can defend itself." },
    { key: "frontier", name: "Frontier", title: "The Frontier", icon: "deskFrontier", legacy: null,
      blurb: "The western lands beyond the mountains: settle them, or keep the peace with Britain." },
    { key: "mission", name: "Secret Mission", title: "Secret Mission", icon: "mission", legacy: null,
      blurb: "Your own secret goal. Only you know it." }
  ];
  const DESK_BY_KEY = {}; DESKS.forEach(function (d) { DESK_BY_KEY[d.key] = d; });
  // Which desk each law lives on. A building's desk comes from its kind (BUILD_DESK); the other orders from their type (ORDER_DESK).
  const LAW_DESK = { tax: "treasury", land: "people", tol: "people", stance: "assembly", boycott: "assembly", trade: "trade", west: "frontier",
    hold_provisions: "treasury", hold_cash: "treasury", hold_timber: "treasury", hold_furs: "treasury", hold_rum: "treasury", hold_imports: "treasury" };
  const BUILD_DESK = { schools: "people", militia: "militia" };      // everything else that is built goes to Trade and Works
  const ORDER_DESK = { recruit: "assembly", mission: "mission", aid: "letters", deal: "trade", petition: "letters", muster: "militia", venture: "letters", job: "assembly", power: "trade", london: "trade" };
  const GOOD_KEYS_UI = ["food", "cash", "timber", "furs", "rum", "imports"];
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
  // What a board's screen events call it: its desk id, and (for three boards) the old id the advisor's steps still wait for.
  function screenIds(key) { const d = DESK_BY_KEY[key]; return d.legacy ? ["desk-" + key, d.legacy] : ["desk-" + key]; }
  function emitScreen(kind, key) { screenIds(key).forEach(function (id) { say("screen:" + kind, { id: id }); }); }
  const SECTOR_SHORT = { farms: "Farms", plantations: "Plantation", fisheries: "Fishery", lumber: "Lumber", shipyards: "Shipyard", mills: "Mill", trading: "Trading house", schools: "School", militia: "Militia" };
  const NUM_FMT = new Intl.NumberFormat("en-US");

  // ---- 2. Small helpers ------------------------------------------------------------------------------------------
  function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function cap(t) { return t ? t.charAt(0).toUpperCase() + t.slice(1) : t; }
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
  // onPerson(id) and onEmptySlot() for clicks in the Council row and on the empty pick card.
  let pickCache = {};   // Randolph's pick per desk, worked out when the desk opens (not on every click)
  let hooks = { onYearDone: function () {}, onGameEnd: function () {}, onContinue: null, onEndYear: null, onChange: function () {}, onPerson: function () {}, onEmptySlot: function () {}, onOpenScreen: function () {} };
  let desk = "treasury", notice = "", playing = false, scrollReset = false, openId = null;
  const boardTab = { treasury: "store", mission: "mission", trade: null };     // which tab each tabbed board is on
  let goodOpen = null, booksPage = "coin";                        // the good whose page is open, and the books' page

  function init(h) {
    hooks = Object.assign(hooks, h || {});
    ui.panel = document.getElementById("decide"); ui.chip = document.getElementById("decideChip");
    ui.modal = document.getElementById("modal"); ui.card = document.getElementById("modalCard");
    buildTray();
    bindTips();
    // One pop-up at a time: when a card opens, an expanded desk goes back to its side so it never covers the card.
    if (typeof DolBus !== "undefined") DolBus.on("card:open", function () { if (wide) setWide(false); });
    if (typeof DolBus !== "undefined") { DolBus.on("card:open", function () { markOpen(); }); DolBus.on("card:close", function () { markOpen(); }); }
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
    if (o.type === "slot") return "Open an Extra hand";
    if (o.type === "power") {
      let name = "a power"; try { const r = DolPlay.road(o.road); const rg = r.rungs.filter(function (x) { return !x.owned; })[0]; if (rg) name = rg.name; } catch (x) { name = "a power"; }
      return "Buy " + name + (o.route ? " (" + goodWord(o.route) + " route)" : "");
    }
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
  function rerender() { if (openId) renderPanel(); changed(); }
  // Anything the badges, tray or Council show may have changed: tell the page, which redraws them.
  function changed() { refreshTray(); if (hooks.onChange) hooks.onChange(); }

  function renderPanel() {
    if (!openId) { renderHome(); return; }
    const p = ui.panel; tipHide(); p.classList.remove("home");
    // The board is rebuilt from scratch on every click, which would jump the list back to the top and drop keyboard
    // focus. So remember the scroll position and the focused control (by data-key) and put them back afterwards.
    const oldBody = p.querySelector(".dbody"), keepScroll = oldBody && !scrollReset ? oldBody.scrollTop : 0;
    const focusKey = p.contains(document.activeElement) && document.activeElement.dataset ? document.activeElement.dataset.key : null;
    scrollReset = false;
    if (typeof DolCards !== "undefined" && DolCards.beginDraw) DolCards.beginDraw();   // ask the action catalogue afresh for this draw
    p.setAttribute("data-tut", "desk-" + desk + "-panel");
    // Each fact is asked for once per render and handed down (meters() already holds the order counts).
    const legal = DolPlay.legal(), m = DolPlay.meters(), chk = DolPlay.check(), D = DESK_BY_KEY[desk];
    ghostClear();
    let part = null; try { part = DolPlay.tabState().filter(function (x) { return x.id === D.key; })[0] || null; } catch (x) { part = null; }
    const make = desk === "treasury" ? treasuryBoard : desk === "mission" ? missionBoard : desk === "trade" ? tradeBoard : placeBoard;
    const closed = !!part && part.closed;
    const spec = closed ? closedBoard(D, chk) : make(D, legal, m, chk, m.orders);
    if (!closed) {
      const fresh = newLine(D.key); if (fresh) spec.body.insertBefore(fresh, spec.body.firstChild);
      spec.body.appendChild(nextToOpen(D.key, spec.tab));
    }
    spec.key = D.key; spec.title = D.title; spec.onClose = hide; spec.notice = notice;
    if (part && !closed) {
      const by = {}; part.tabs.forEach(function (t) { by[t.id] = t.state; });
      spec.tabs = (spec.tabs || []).filter(function (t) { return by[t.id] !== undefined; }).map(function (t) { return { id: t.id, name: t.name, state: by[t.id] }; });
      spec.foot = partFoot(part);
    }
    const body = DolBoard.draw(p, spec);
    body.scrollTop = keepScroll;
    if (focusKey) {
      // the control may have gone (a detail page closed): then the board's selected tab, so the keyboard is never dropped
      const again = Array.from(p.querySelectorAll("[data-key]")).find(function (n) { return n.dataset.key === focusKey; }) || p.querySelector(".bd-tab.on, .gd-back, .bd-close");
      if (again) again.focus({ preventScroll: true });
    }
  }
  // ---- Locked things on a board (rules-data.js R.UNLOCKS) --------------------------------------------------------------
  function playbookLink() { return keyed(button("See everything in the Playbook", "small tlink lk-all", function () { hide(); if (typeof DolMat !== "undefined") DolMat.open(); }), "playbook"); }
  // "Next to open": the two locked cards of this part closest to opening. The gold button takes you to the deed.
  function nextToOpen(key, tab) {
    const box = el("section", "lk-next"); box.setAttribute("data-tut", "next-to-open");
    let list = []; try { list = DolPlay.unlocks(key).slice(0, DolSim.rules.LOCKED_SHOWN); } catch (x) { list = []; }
    if (list.length) box.appendChild(el("h4", "dgroup", "Next to open"));
    const row = el("div", "lk-row2");
    list.forEach(function (info) {
      const go = info.go, there = !!go && go[0] === key && go[1] === tab, reachable = !!go && !there && (!DolPlay.partOpen(go[0]) || DolPlay.tabShown(go[0], go[1]));
      row.appendChild(DolBoard.lockedCard(info, { onGo: reachable ? function () { showBoard(go[0], go[1]); } : null }));
    });
    if (list.length) box.appendChild(row);
    box.appendChild(playbookLink());
    return box;
  }
  // A closed part shows one card, its own key, and the thing that opens it. Trouble can still be answered.
  function closedBoard(D, chk) {
    const body = el("div"), draft = DolPlay.draft(), ents = deskEntries(D.key);
    const trouble = typeof DolActions !== "undefined" && DolActions.events ? DolActions.events().filter(function (x) { return x.desk === D.key; }) : [];
    if (chk && chk.ok === false) body.appendChild(el("p", "dnotice", (chk.errors || []).join(" ")));
    trouble.forEach(function (t) { body.appendChild(eventCard(t, ents.colony)); });
    let info = null; try { info = DolPlay.unlocks(D.key)[0]; } catch (x) { info = null; }
    body.appendChild(el("p", "lk-closed", "This part is not open yet."));
    if (info) body.appendChild(DolBoard.lockedCard(info));
    const deeds = el("div", "tr-col"); deeds.setAttribute("data-tut", "orders-" + D.key);
    if (D.key === "frontier") ents.colony.filter(function (e) { return e.id === "act:survey"; }).forEach(function (e) { deeds.appendChild(entryTile(e, { what: true })); });
    if (D.key === "militia") groupBuilds(ents.towns).filter(function (g) { return g.sector === "militia"; }).forEach(function (g) { deeds.appendChild(buildCard(g, draft, DolPlay.legal())); });
    body.appendChild(deeds);
    body.appendChild(playbookLink());
    return { body: body };
  }
  // What opened in this part this year and has not been looked at yet. Leaving the part marks it looked at.
  function newLine(key) {
    let list = []; try { list = DolPlay.news(key); } catch (x) { list = []; }
    if (!list.length) return null;
    const p = el("p", "lk-new"); p.appendChild(el("b", null, "New")); p.appendChild(el("span", null, list.map(function (k) { return k.name; }).join(", "))); return p;
  }
  function seePart(key) { if (!key) return; try { DolPlay.seeNew(key); } catch (x) { /* no game */ } }
  // The six places that have not had their own board yet keep their desk, under the same header, scrolling.
  function plainBoard(D, legal, m, chk, used) {
    const body = el("div");
    renderDesk(body, D, legal, m, chk, used);
    const exp = keyed(button(wide ? "Shrink" : "Expand", "dexpand", function () { setWide(!wide); }), "expand");
    exp.setAttribute("aria-pressed", wide ? "true" : "false");
    return { body: body, extras: [exp], jump: true };
  }
  // THE SCORE ROWS on tiles are worked out after the panel is drawn, one at a time, so nothing stalls: first every "Score", then every "By 1776".
  // Answers are remembered by the game (DolPlay.effect), so a redraw shows them at once. The tile under the pointer goes first.
  let scoreJobs = [], scoreTimer = 0;
  function queueScore(box, choice, added, urgent) {
    if (typeof DolPlay.effect !== "function") return;
    scoreJobs = scoreJobs.filter(function (j) { return j.box !== box; });
    let got = null; try { got = DolPlay.effect(choice, added, { peek: true }); } catch (e) { got = null; }
    if (got && got.ok) { DolBoard.scoreInto(box, got); return; }
    if (!urgent) DolBoard.scoreInto(box, null);
    scoreJobs[urgent ? "unshift" : "push"]({ box: box, choice: choice, added: added, urgent: urgent, now: false });
    if (!scoreTimer) scoreTimer = setTimeout(scoreStep, 30);
  }
  function scoreStep() {
    scoreTimer = 0;
    scoreJobs = scoreJobs.filter(function (j) { return j.box.isConnected !== false; });     // the panel was redrawn: drop its old tiles
    const job = scoreJobs.filter(function (j) { return j.urgent; })[0] || scoreJobs.filter(function (j) { return !j.now; })[0] || scoreJobs[0];
    if (!job) return;
    let r = null; try { r = DolPlay.effect(job.choice, job.added, { now: !job.urgent && !job.now }); } catch (e) { r = null; }
    if (!r || !r.ok) { job.box.textContent = ""; scoreJobs.splice(scoreJobs.indexOf(job), 1); }
    else { DolBoard.scoreInto(job.box, r); job.now = true; if (r.later) scoreJobs.splice(scoreJobs.indexOf(job), 1); }
    if (scoreJobs.length) scoreTimer = setTimeout(scoreStep, 15);
  }
  // THE TILE FOR ONE ENTRY (contract section 3): Costs, Now, Toward, the same everywhere (DolBoard.tile + DolActions.facts). The longer numbers
  // sit behind "More". opts: name, sub, radio, ctx, what (show the sentence about it), press, more (false for none).
  function entryTile(e, opts) {
    const o = opts || {}, f = DolActions.facts(e), mine = DolActions.inDraft(e), undo = mine && !!e.order && e.kind !== "build";
    const off = e.legal === false && !mine;
    let fresh = false; try { fresh = DolPlay.isNew(e); } catch (x) { fresh = false; }
    const tag = e.policy ? (mine ? "\u2713 Your law" : fresh ? "New" : "") : mine && undo ? "\u2713 In your orders" : off && e.current ? "In place" : fresh ? "New" : "";
    const more = o.more === false || typeof DolCards === "undefined" || !DolCards.foldout ? null : DolCards.foldout([e], o.ctx || {}, { noTut: !o.tut });
    const sub = [o.pick || o.sub ? o.sub : "", o.what ? e.what : ""].filter(Boolean).join(" ");
    return DolBoard.tile({ key: "act:" + e.id, name: o.name || e.label, tag: tag, sub: sub, facts: f, on: mine, off: off, radio: o.radio,
      ghost: e.policy ? (mine ? null : { key: e.policy.key, value: e.policy.value }) : e.order, added: undo,
      score: e.policy ? (e.current && mine ? null : { key: e.policy.key, value: e.policy.value }) : e.order || null,
      press: o.press || function () {
        if (undo) { const i = DolPlay.draft().list.findIndex(function (x) { return sameOrder(e.order, x); }); if (i >= 0) removeDraftOrder(i); notice = ""; rerender(); }
        else if (!(e.policy && mine)) doEntry(e);
      }, extra: [more] });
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
  // Is this choice still shut? Shut things are never offered as tiles; they appear only as locked cards.
  function lockedNow(e) { try { return !!(e.policy ? DolPlay.lockOf({ policy: e.policy }) : e.order && DolPlay.lockOf(e.order)); } catch (x) { return false; } }
  function openOnes(list) { return list.filter(function (e) { return !lockedNow(e); }); }
  // The entries on one desk: { colony: [...], towns: [{ id, name, entries }] }.
  function deskEntries(key) {
    const out = { colony: openOnes(actionsFor("colony", {}).filter(function (e) { return deskOfEntry(e) === key; })), towns: [] };
    if (DESK_TOWNS[key]) myTowns().forEach(function (t) {
      const list = openOnes(actionsFor("town", { town: t.id }).filter(function (e) { return deskOfEntry(e) === key; }));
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
  function pickFor(key, ents, draft, legal, m) {
    if (!pickCache[key] || pickCache[key].year !== DolPlay.year()) pickCache[key] = { year: DolPlay.year(), pick: computePick(key, ents, draft, legal, m.coin) };
    return pickCache[key].pick;
  }
  function pickBox(D, ents, draft, legal, m) {
    const pk = pickFor(D.key, ents, draft, legal, m);
    const box = el("div", "randolph"); box.setAttribute("data-tut", "randolph-pick");
    box.appendChild(el("small", "rlabel", "Randolph's pick"));
    if (!pk || pk.none) { box.appendChild(el("p", "rnone", "Nothing here stands out this year. Keep things as they are, or look at the other desks.")); return box; }
    const e = pk.entry;
    // Lead with the yearly gain and the payback ("+5.8 a year, pays back in about 5 years").
    const yl = e.yieldNow && e.yieldNow.perYear > 0.05 ? e.yieldNow.perYear : 0, cost = coinCost(e);
    const pts = pk.diff && pk.diff.points > 0.05 ? pk.diff.points : 0;
    const lead = !yl && pts ? "+" + num(Math.round(pts * 10) / 10) + " points next year" : yl ? "+" + num(yl) + " Coin a year" + (cost > 0 ? ", pays back in about " + Math.max(1, Math.round(cost / yl)) + (Math.round(cost / yl) <= 1 ? " year" : " years") : "") : "";
    if (lead) box.appendChild(el("p", "rlead", lead));
    const t = entryTile(e, {}); const b = t.querySelector ? t.querySelector(".tl-btn") : null; if (b) b.dataset.key = "pick:" + e.id;
    box.appendChild(t);
    return box;
  }
  // THE FOOT OF EVERY BOARD: how far this part is, Same again (last year's picks), and settling it (the part turns green and the next one opens).
  function partFoot(part) {
    const box = el("div", "bd-part" + (part.settled ? " settled" : "")); box.setAttribute("data-tut", "part-foot");
    box.appendChild(el("span", "bd-count", part.done + " of " + part.total));
    let again = []; try { again = DolPlay.lastPicksFor(part.id); } catch (x) { again = []; }
    if (again.length) {
      const b = keyed(button("Same again", "bd-again", function () { const r = DolPlay.sameAgain(part.id); (r.added || []).forEach(function (o) { say("order:add", { order: o }); }); notice = ""; rerender(); }), "again");
      b.title = "Last year's: " + again.map(orderLabel).join(", "); box.appendChild(b);
    }
    if (part.settled) box.appendChild(keyed(button("\u2713 Settled. Reopen", "bd-settle", function () { DolPlay.settle(part.id, false); rerender(); }), "settle"));
    else box.appendChild(keyed(button(part.started ? "Settle and next" : "Carry on", "bd-settle", function () {
      DolPlay.settle(part.id); notice = "";
      const at = DESKS.map(function (d) { return d.key; }).indexOf(part.id);
      const next = DESKS.slice(at + 1).concat(DESKS.slice(0, at)).filter(function (d) { return !DolPlay.isSettled(d.key) && DolPlay.partOpen(d.key); })[0];
      if (next) { changed(); showScreen("desk-" + next.key); } else { hide(); changed(); }
    }), "settle"));
    return box;
  }
  // Do what an entry says: set the law or add the order. Tells the bus (policy:set / order:add) once it worked.
  function doEntry(e) {
    if (e.legal === false) { notice = /^Not now/.test(e.why || "") ? e.why : "Not now: " + (e.why || "this order is not allowed"); renderPanel(); return; }
    let r;
    if (e.policy) { r = DolPlay.setPolicy(e.policy.key, e.policy.value); if (!r || r.ok !== false) say("policy:set", { key: e.policy.key, value: e.policy.value }); }
    else r = addDraftOrder(e.order);
    notice = r && r.ok === false ? (r.errors || ["That cannot be done."]).join(" ") : r && r.swapped && r.swapped.length ? "Swapped: " + r.swapped.map(orderLabel).join(", ") + " is off this year's picks." : "";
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
  function chainButton(e, draft, legal, name) {
    const chosen = inDraft(e, draft, legal);
    return entryTile(e, { name: name, press: chosen && e.policy ? function () {
      const r = DolPlay.setPolicy("west", "honour"); if (!r || r.ok !== false) say("policy:set", { key: "west", value: "honour" }); rerender(); } : null });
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
      const own = entries.filter(function (x) { return x.id === CHAIN_ENTRY[st.id]; })[0];
      if (!st.done && !own && CHAIN_ENTRY[st.id] && lockedNow({ order: { type: "act", act: CHAIN_ENTRY[st.id].split(":")[1] } })) return;     // still shut: its locked card is under "Next to open"
      const li = el("li", st.done ? "done" : !nextMarked ? "next" : ""); if (!st.done) nextMarked = true;
      li.appendChild(el("b", null, st.name + (st.done && st.id !== "west" ? " (in place)" : "")));
      li.appendChild(el("small", null, st.note));
      const e = entries.filter(function (x) { return x.id === CHAIN_ENTRY[st.id]; })[0];
      if (e && !(e.current && !e.policy)) li.appendChild(chainButton(e, draft, legal, st.name));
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
    box.appendChild(entryTile(entries.filter(function (e) { return e.order.amount === aidPick; })[0] || entries[0]));
    return box;
  }
  // A trouble that is happening: what it does this year, what happens if you ignore it, and the answers (the same cards as any order).
  function eventCard(t, colonyEntries) {
    const box = el("div", "evcard"); box.setAttribute("data-tut", "event-" + t.id);
    box.appendChild(el("small", "evlabel", "Trouble: stage " + t.stage + " of " + t.of));
    box.appendChild(el("b", "evname", t.name));
    box.appendChild(el("p", null, t.why)); box.appendChild(el("p", "evnow", t.now)); box.appendChild(el("p", "evnext", t.ifIgnored));
    box.appendChild(el("h4", "dgroup", "Your answers"));
    t.responses.forEach(function (id) { const e = colonyEntries.filter(function (x) { return x.id === id; })[0]; if (e) box.appendChild(entryTile(e)); });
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
    card.appendChild(entryTile(now.entry, { ctx: { town: now.town.id }, what: true }));
    return card;
  }
  // ---- The older desks: Expand, and the jump buttons to each part --------------------------------------------------
  const JUMPS = { "Laws": "Laws", "Orders": "Orders", "Joint ventures with your neighbours": "Ventures", "Build in a town": "Build", "People": "People", "Coming soon": "Soon" };
  let wide = false;
  // Body classes the CSS reads: a place is open, the panel is folded, or a right-hand or town card is up.
  function markOpen() {
    if (!document.body || !document.body.classList) return;
    const c = document.body.classList, kind = typeof DolCards !== "undefined" ? openCardKind() : null;
    c.toggle("desk-open", !!openId && !!ui.panel && !ui.panel.hidden);
    c.toggle("main-folded", folded && !openId);
    c.toggle("card-open", !!kind);
    c.toggle("towncard-open", kind === "town" || kind === "building");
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
    const unread = D.key === "letters" && typeof DolLetters !== "undefined" ? DolLetters.unread() : 0;
    if (unread) body.appendChild(keyed(button(unread + (unread === 1 ? " letter" : " letters") + " not yet read. Read " + (unread === 1 ? "it" : "them"), "readpost", function () { hide(); DolCards.open({ kind: "letterlist" }); }), "readpost"));
    const trouble = typeof DolActions !== "undefined" && DolActions.events ? DolActions.events().filter(function (x) { return x.desk === D.key; }) : [];
    const answering = {}; trouble.forEach(function (t) { t.responses.forEach(function (id) { answering[id] = true; }); });
    trouble.forEach(function (t) { body.appendChild(eventCard(t, ents.colony)); });
    body.appendChild(pickBox(D, ents, draft, legal, m));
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
      ventures.forEach(function (e) { box.appendChild(entryTile(e)); });
      body.appendChild(box);
    }
    // then Orders (the colony-wide ones that are not invitations; the western acts live in the chain above)
    const chained = D.key === "frontier" ? Object.keys(CHAIN_ENTRY).map(function (k) { return CHAIN_ENTRY[k]; }) : [];
    const orders = ents.colony.filter(function (e) { return e.order && e.kind !== "invite" && e.kind !== "venture" && e.id.indexOf("recruit") !== 0 && e.kind !== "build" && !answering[e.id] && chained.indexOf(e.id) < 0; });
    if (orders.length) {
      const box = el("div", "ogroup"); box.setAttribute("data-tut", "orders-" + D.key); box.appendChild(el("h4", "dgroup", "Orders"));
      const common = orders.filter(function (e) { return e.id.indexOf("aid:common:") === 0; });
      orders.forEach(function (e) { if (common.indexOf(e) < 0) box.appendChild(entryTile(e)); });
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
      invites.forEach(function (e) { box.appendChild(entryTile(e, { ctx: { person: e.order && e.order.person } })); });
      body.appendChild(box);
    }
    if (!haveOrders) renderChosen(body, legal, chk, used, draft);
    // Then what to read: the market, the meters, the plan panels and Britain's news.
    if (D.key === "assembly") body.appendChild(keyed(button("Your Secret Mission has its own board", "small tlink", function () { showBoard("mission", "mission"); }), "tomission"));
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
    comebackBox(body, legal, draft);
  }
  function comebackBox(body, legal, draft) {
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

  // ---- Goods: the icons and words the storehouse and the market share ----------------------------------------------------------------
  // Engine good id -> the icon / resource-bar id.
  const GOOD_ICON = { provisions: "food", cash: "tobacco", timber: "timber", furs: "furs", rum: "rum", imports: "imports" };
  const ENGINE_ID = { food: "provisions", tobacco: "cash" };
  function goodIcon(id, px) { return iconEl(GOOD_ICON[id], px); }
  // ---- 3b. The Treasury board: Storehouse, Taxes, Money, The books ----------------------------------------------------------------
  const TREASURY_TABS = [{ id: "store", name: "Storehouse" }, { id: "taxes", name: "Taxes" }, { id: "money", name: "Money" }, { id: "powers", name: "Powers" }, { id: "books", name: "The books" }];
  const MISSION_TABS = [{ id: "mission", name: "The mission" }, { id: "slots", name: "Extra hands" }];
  // Each good's job in three words. Only what is true in the rules today.
  const GOOD_JOB = { provisions: "Grows families", cash: "Buys from London", timber: "Builds everything", furs: "Wins the Crown", rum: "Brings people together", imports: "Equips your colony" };
  // Who makes each good and who uses it, read from the rules tables (so it stays true when they change).
  function madeBy(good) {
    const R = DolSim.rules, g = R.GOODS.map(function (x) { return x.id; }).indexOf(good), me = DolSim.ids.indexOf(DolPlay.player().replace(/-/g, "")), out = [];
    if (me >= 0 && R.COLONIES[me].land[g] > 0) out.push("your land");
    R.SECTORS.forEach(function (sec) { if (sec.out[g] > 0) out.push(sec.name); });
    if (good === "furs" && R.FRONTIER_EXPOSURE[R.COLONIES[me].id] > 0) out.push("the furs trade in the west");
    return out.length ? out.join(", ") : "Nothing you have: swap or buy it";
  }
  function usedBy(good) {
    const R = DolSim.rules, g = R.GOODS.map(function (x) { return x.id; }).indexOf(good), out = [];
    if (good === "provisions") out.push("your people, every year", "a full storehouse, which grows families");
    if (good === "imports") out.push("your people, every year");
    const build = R.SECTORS.filter(function (s) { return s.goods[g] > 0; }).map(function (s) { return s.name; });
    if (build.length) out.push(good === "timber" ? "every building but the lumber camp" : "building " + build.join(", "));
    R.SECTORS.forEach(function (s) { if (s.needs[g] > 0) out.push(s.name + ", every year"); });
    if (good === "timber") out.push("the frontier fort", "joint ventures");
    if (good === "rum") out.push("market days, a muster, inviting a leader, hosting a Congress");
    if (good === "cash" || good === "furs") out.push("the autumn market: sold for Coin");
    return out.join("; ");
  }
  // A tab is hidden until its first choice opens.
  function shownTabs(key, list) { const out = list.filter(function (t) { try { return DolPlay.tabShown(key, t.id); } catch (x) { return true; } }); return out.length ? out : list; }
  function boardTabOf(key, all) { const list = shownTabs(key, all); return list.some(function (t) { return t.id === boardTab[key]; }) ? boardTab[key] : list[0].id; }
  function pickTab(key, id) { boardTab[key] = id; goodOpen = null; notice = ""; scrollReset = true; renderPanel(); }
  // ---- The storehouse (chunk 5): six picture cards (Have, Need, Next year, Short), then the chosen good's cellar and ship, who uses it and how to get more.
  // Imported Goods you lack are simply bought for you, unless you have joined a boycott. Food you lack is bought too.
  function boycotting() { let t = null; try { t = DolPlay.boycottTally(); } catch (e) { t = null; } return !!(t && t.mine); }
  function storeRows() { try { return DolPlay.storehouse(); } catch (e) { return []; } }
  function whole(v) { return String(Math.round(v * 10) / 10); }
  function short1(v) { return v >= 9.95 ? String(Math.round(v)) : whole(v); }      // on the small cards there is room for three figures
  // What to call the fourth number: a real shortage (red), one the market covers for you (amber), or what is left over (green).
  function gapOf(g) {
    if (g.short > 0) return g.good === "provisions" || (g.good === "imports" && !boycotting()) ? { word: "Buy", n: g.short, cls: "buy", say: whole(g.short) + " will be bought for you" } : { word: "Short", n: g.short, cls: "short", say: "short " + whole(g.short) };
    return { word: "Spare", n: g.spare, cls: "spare", say: whole(g.spare) + " to spare" };
  }
  function goodCard(g, on) {
    const gap = gapOf(g);
    const b = keyed(button("", "gd-card " + gap.cls + (on ? " on" : ""), function () { goodOpen = g.good; renderPanel(); }), "good:" + g.good);
    b.dataset.good = g.good; b.setAttribute("aria-pressed", on ? "true" : "false");
    b.setAttribute("aria-label", g.name + ": have " + whole(g.have) + ", need " + whole(g.need) + ", next year " + whole(g.makes) + " more, " + gap.say + ".");
    const top = el("span", "gd-top"); top.appendChild(goodIcon(g.good, 34)); top.appendChild(el("b", null, g.name)); b.appendChild(top);
    const nums = el("span", "gd-nums");
    [["Have", short1(g.have), "have"], ["Need", short1(g.need), "need"], ["Next yr", "+" + short1(g.makes), "next"], [gap.word, short1(gap.n), "gap " + gap.cls]].forEach(function (n) {
      const c = el("span", n[2]); c.appendChild(el("small", null, n[0])); c.appendChild(el("b", null, n[1])); nums.appendChild(c);
    });
    b.appendChild(nums);
    return b;
  }
  // THE CELLAR AND THE SHIP: one slider. Left of the handle stays in the store, right of it sails and earns Coin.
  function cellar(g) {
    const box = el("div", "gd-cellar"), total = Math.round((g.store + g.ship) * 10) / 10, max = Math.max(0, Math.ceil(total - 0.05));
    let price = 0; try { price = DolPlay.market().filter(function (m) { return m.good === g.good; })[0].price; } catch (e) { price = 0; }
    const each = g.ship > 0.05 ? g.coin / g.ship : price;
    const ends = el("div", "gd-ends");
    const side = function (cls, word) { const d = el("div", "gd-end " + cls); d.appendChild(el("small", null, word)); const row = el("span"); const crates = el("span", "gd-crates"); const n = el("b"); row.appendChild(n); row.appendChild(crates); d.appendChild(row); ends.appendChild(d); return { n: n, crates: crates, box: d }; };
    const left = side("store", "In the store" + (g.store > 0.05 && g.spoils ? " (spoils a little)" : g.store > 0.05 && g.raidRisk ? " (raiders about)" : "")), right = side("ship", "On the ship" + (g.taken > 0.05 ? " (Britain takes " + whole(g.taken) + ")" : ""));
    const coin = el("span", "gd-coin"); right.box.appendChild(coin);
    const show = function (v) {
      const store = Math.min(v, total), ship = Math.max(0, total - store);
      left.n.textContent = whole(store); right.n.textContent = whole(ship);
      [[left.crates, store], [right.crates, ship]].forEach(function (p) { p[0].textContent = ""; const n = Math.min(12, Math.ceil(p[1] - 0.05)); for (let k = 0; k < n; k++) p[0].appendChild(el("i")); if (p[1] > 12.05) p[0].appendChild(el("em", null, "+")); });
      coin.textContent = ""; coin.appendChild(iconEl("coin", 16)); coin.appendChild(el("b", null, "+" + whole(Math.abs(ship - g.ship) < 0.05 ? g.coin : ship * each)));
    };
    const start = Math.min(max, Math.round(g.store));
    show(g.store);
    box.appendChild(ends);
    const set = function (v) {
      const r = DolPlay.setKeep(g.good, v); notice = r && r.ok === false ? (r.errors || []).join(" ") : "";
      if (!r || r.ok !== false) say("policy:set", { key: "hold_" + g.good, value: v === null ? "keep" : v === 0 ? "sell" : "hold" });
      rerender();
    };
    const row = el("div", "gd-slide");
    const step = function (label, d, words) { const b = keyed(button(label, "gd-step", function () { set(Math.max(0, Math.min(max, start + d))); }), "crate:" + g.good + ":" + (d > 0 ? "up" : "down")); b.setAttribute("aria-label", words); b.disabled = d > 0 ? start >= max : start <= 0; return b; };
    row.appendChild(step("\u2212", -1, "Store one less, ship one more " + g.name));
    const range = el("input", "gd-range"); range.type = "range"; range.min = 0; range.max = Math.max(1, max); range.step = 1; range.value = start; range.disabled = max < 1;
    range.setAttribute("aria-label", "Crates of " + g.name + " to store"); range.dataset.key = "crate:" + g.good;
    range.addEventListener("input", function () { show(+range.value); });
    range.addEventListener("change", function () { set(+range.value >= max ? 999 : +range.value); });
    row.appendChild(range);
    row.appendChild(step("+", 1, "Store one more " + g.name));
    box.appendChild(row);
    const quick = el("div", "gd-quick");
    const q = function (label, v, on, tip) { const b = keyed(button(label, on ? "on" : "", function () { set(v); }), "keep:" + g.good + ":" + label.split(" ")[0]); b.title = tip; b.setAttribute("aria-pressed", on ? "true" : "false"); quick.appendChild(b); };
    q("Ship all", 0, !g.isAuto && g.stored < 0.05, "Send every crate to market for Coin.");
    q("Auto: store " + whole(Math.min(g.auto, total)), null, g.isAuto, "Store just what next year needs, ship the rest.");
    q("Store all", 999, !g.isAuto && g.stored >= g.cap - 0.05, "Keep every crate that fits.");
    box.appendChild(quick);
    if (g.lost > 0.5) box.appendChild(el("p", "gd-warn", whole(g.lost) + " will be lost: no room, spoiling or raiders."));
    return box;
  }
  // GET MORE: build something that makes it, swap for it, or let the market sell you what you lack.
  function getMore(g) {
    const box = el("div", "gd-more"), draft = DolPlay.draft();
    box.appendChild(el("small", "gd-lab", "Get more"));
    let builds = []; try { builds = DolPlay.getMore(g.good); } catch (e) { builds = []; }
    builds.forEach(function (x) {
      const done = draft.list.some(function (o) { return o.type === "invest" && o.sector === x.sector && o.town === x.town; });
      const b = keyed(button("", "gd-get" + (done ? " on" : ""), function () {
        if (done || !x.legal) { townChoice[x.sector] = x.town; tradeAt.kind = x.sector; showBoard("trade", "build"); return; }
        doEntry({ order: { type: "invest", sector: x.sector, town: x.town }, legal: true });
      }), "more:" + g.good + ":" + x.sector);
      b.appendChild(iconEl(x.sector, 20));
      b.appendChild(el("span", null, (done ? "\u2713 " : "+ ") + x.noun + " in " + x.townName));
      const up = el("span", "gd-up"); up.appendChild(goodIcon(g.good, 16)); up.appendChild(el("b", null, "+" + whole(x.units))); b.appendChild(up);
      b.title = done ? "Ordered. Open it in Trade and Works." : x.legal ? "Add this order (" + price(x.cost) + " Coin)" : x.why;
      if (!x.legal && !done) b.classList.add("off");
      box.appendChild(b);
    });
    const swaps = deskEntries("trade").colony.filter(function (e) { return e.kind === "deal" && e.order.get.good === g.good && e.legal !== false; }).slice(0, 2);
    swaps.forEach(function (e) {
      const o = e.order, done = inDraft(e, draft, DolPlay.legal());
      const b = keyed(button("", "gd-get" + (done ? " on" : ""), function () { if (done) { showBoard("trade", "swaps"); return; } doEntry(e); }), "more:" + g.good + ":" + o.with);
      b.appendChild(el("span", null, (done ? "\u2713 " : "Swap with ") + colonyName(o.with)));
      const give = el("span", "gd-up give"); give.appendChild(goodIcon(o.give.good, 16)); give.appendChild(el("b", null, "\u2212" + whole(o.give.amount))); b.appendChild(give);
      const get = el("span", "gd-up"); get.appendChild(goodIcon(o.get.good, 16)); get.appendChild(el("b", null, "+" + whole(o.get.amount))); b.appendChild(get);
      b.title = "Give " + whole(o.give.amount) + " " + goodWord(o.give.good) + ", get " + whole(o.get.amount) + " " + goodWord(o.get.good);
      box.appendChild(b);
    });
    const gap = gapOf(g);
    if (gap.cls === "buy") {
      let price1 = 0; try { price1 = DolPlay.market().filter(function (m) { return m.good === g.good; })[0].price; } catch (e) { price1 = 0; }
      const c = el("span", "gd-get auto"); c.appendChild(el("span", null, "Market sells you " + whole(g.short)));
      const cost = el("span", "gd-up"); cost.appendChild(iconEl("coin", 16)); cost.appendChild(el("b", null, "\u2212" + whole(g.short * price1 * DolSim.rules.BUY_MARKUP))); c.appendChild(cost); box.appendChild(c);
    }
    if (box.children.length === 1) box.appendChild(el("span", "gd-none", "Nothing to build or swap for it this year."));
    return box;
  }
  function usedRow(g) {
    const row = el("div", "gd-used"); row.appendChild(el("small", "gd-lab", "Used by"));
    const by = {}, order = [];
    g.usedBy.forEach(function (u) { if (!by[u.place]) { by[u.place] = { units: 0, what: [] }; order.push(u.place); } by[u.place].units += u.units; if (by[u.place].what.indexOf(u.what) < 0) by[u.place].what.push(u.what); });
    order.forEach(function (p) {
      const d = DESK_BY_KEY[p], c = el("span", "gd-chip pot-edge-" + p); c.appendChild(iconEl(d ? d.icon : "people", 18)); c.appendChild(el("b", null, whole(by[p].units)));
      c.title = (d ? d.name : p) + ": " + whole(by[p].units) + " (" + by[p].what.join(", ") + ")"; c.setAttribute("aria-label", c.title); row.appendChild(c);
    });
    if (!order.length) row.appendChild(el("span", "gd-none", "Nothing this year"));
    return row;
  }
  function storeTab(body, legal) {
    const draft = DolPlay.draft(), rows = storeRows(); if (!rows.length) return;
    const chosen = rows.filter(function (g) { return g.good === goodOpen; })[0] || rows.filter(function (g) { return gapOf(g).cls === "short"; })[0] || rows[0];
    const wrap = el("div", "gd-store"); wrap.setAttribute("data-tut", "storehouse");
    const grid = el("div", "gd-grid"); rows.forEach(function (g) { grid.appendChild(goodCard(g, g.good === chosen.good)); }); wrap.appendChild(grid);
    const g = chosen, page = el("div", "gd-page"); page.dataset.page = g.good;
    page.setAttribute("aria-label", g.name + ": " + GOOD_JOB[g.good]);
    page.appendChild(cellar(g));
    page.appendChild(getMore(g));
    page.appendChild(usedRow(g));
    if (g.good === "cash" || g.good === "imports") actionsFor("colony", {}).filter(function (x) { return x.order && x.order.type === "london" && !lockedNow(x); }).forEach(function (x) { page.appendChild(entryTile(x, { what: true })); });
    page.appendChild(goodFacts(g));
    wrap.appendChild(page);
    body.appendChild(wrap);
  }
  // The longer story of one good, folded away until asked for.
  let factsOpen = false;
  function goodFacts(g) {
    const fold = el("details", "gd-about"); fold.open = factsOpen; fold.addEventListener("toggle", function () { factsOpen = fold.open; });
    fold.appendChild(el("summary", null, "More about " + g.name + ": " + GOOD_JOB[g.good].toLowerCase()));
    const facts = el("dl", "gd-facts");
    const fact = function (k, v) { facts.appendChild(el("dt", null, k)); facts.appendChild(el("dd", null, v)); };
    fact("Made by", madeBy(g.good));
    fact("Needed by", usedBy(g.good));
    fact("Room", "up to " + g.cap);
    let mk = null; try { mk = DolPlay.market().filter(function (x) { return x.good === g.good; })[0]; } catch (e) { mk = null; }
    if (mk) fact("Price now", num(mk.price) + " Coin, " + mk.level + ": " + mk.hint + (mk.rumor ? ". News: " + (mk.rumor > 0 ? "dearer" : "cheaper") + " next year, about " + num(mk.rumorPrice) : "") + (mk.crowded ? ". " + mk.sellers + " colonies sold it" : ""));
    fold.appendChild(facts);
    const e = typeof DolCards !== "undefined" && DolCards.economy ? DolCards.economy() : null, row = e ? e.goods.filter(function (x) { return x.id === GOOD_ICON[g.good]; })[0] : null;
    if (row && row.purpose) fold.appendChild(el("p", "gd-purpose", row.purpose));
    if (row && row.flow) fold.appendChild(el("p", "gd-flow", row.flow.charAt(0).toUpperCase() + row.flow.slice(1) + "."));
    return fold;
  }

  // Randolph's pick on a board: one line and its button, shown on the tab it belongs to.
  function pickLine(D, ents, draft, legal, m, belongs) {
    const pk = pickFor(D.key, ents, draft, legal, m);
    if (!pk || pk.none || !belongs(pk.entry)) return null;
    const e = pk.entry, done = inDraft(e, draft, legal);
    const box = el("div", "bd-pick"); box.setAttribute("data-tut", "randolph-pick");
    const words = el("span"); words.appendChild(el("small", null, "Randolph's pick")); words.appendChild(el("b", null, e.label)); box.appendChild(words);
    const go = keyed(button(done ? "Done" : e.policy ? "Set it" : "Add it", "rgo", function () { doEntry(e); }), "pick:" + e.id);
    if (done) go.disabled = true;
    box.appendChild(go);
    return box;
  }
  function taxesTab(body, D, ents, legal, m) {
    const draft = DolPlay.draft(), pol = legal.policies.tax, chosen = draft.pol && draft.pol.tax != null ? draft.pol.tax : pol.current;
    const laws = ents.colony.filter(function (e) { return e.policy && e.policy.key === "tax"; });
    const group = el("div", "bd-choices"); group.setAttribute("role", "radiogroup"); group.setAttribute("aria-label", "Taxes"); group.setAttribute("data-tut", "tax-law");
    laws.forEach(function (e) {
      const opt = e.policy.value;
      let end = null; try { const r = DolPlay.previewWith({ key: "tax", value: opt }); if (r.ok) end = r.coin.end; } catch (x) { end = null; }
      group.appendChild(entryTile(e, { name: POLICY_LABELS.tax.options[opt] + " taxes", radio: true, pick: true, sub: end == null ? "" : "Year's end: about " + num(end) + " Coin.", tut: true }));
    });
    body.appendChild(group);
    if (chosen !== pol.current) body.appendChild(el("p", "bd-foot", "Now: " + POLICY_LABELS.tax.options[pol.current] + " taxes. This changes when you end the year."));
    const pick = pickLine(D, ents, draft, legal, m, function (e) { return !!e.policy; }); if (pick) body.appendChild(pick);
  }
  function moneyTab(body, D, ents, legal, m) {
    const draft = DolPlay.draft(), acts = ents.colony.filter(function (e) { return e.order; });
    const list = el("div", "bd-choices"); list.setAttribute("data-tut", "orders-treasury");
    acts.forEach(function (e) { list.appendChild(entryTile(e)); });
    if (!acts.length) list.appendChild(el("p", "bd-foot", "Nothing to do with money yet."));
    body.appendChild(list);
    const pick = pickLine(D, ents, draft, legal, m, function (e) { return !!e.order; }); if (pick) body.appendChild(pick);
  }
  function booksTab(body, legal) {
    const b = typeof DolCards !== "undefined" && DolCards.books ? DolCards.books() : null;
    const box = el("div", "bd-books"); box.setAttribute("data-tut", "treasury");
    if (!b) { box.appendChild(el("p", "bd-foot", "The books open once the game has begun.")); body.appendChild(box); return; }
    const pages = [["coin", "This year's Coin"], ["earn", "What buildings earn"]];
    if (b.earnings) {
      const row = el("div", "bd-seg"); row.setAttribute("role", "radiogroup"); row.setAttribute("aria-label", "Page of the books");
      pages.forEach(function (pg) {
        const btn = keyed(button(pg[1], booksPage === pg[0] ? "on" : "", function () { booksPage = pg[0]; scrollReset = true; renderPanel(); }), "books:" + pg[0]);
        btn.setAttribute("role", "radio"); btn.setAttribute("aria-checked", booksPage === pg[0] ? "true" : "false"); row.appendChild(btn);
      });
      box.appendChild(row);
    }
    (booksPage === "earn" && b.earnings ? b.earnings : b.coin).forEach(function (n) { box.appendChild(n); });
    body.appendChild(box);
    comebackBox(body, legal, DolPlay.draft());
  }
  function treasuryBoard(D, legal, m, chk) {
    const tab = boardTabOf("treasury", TREASURY_TABS), ents = deskEntries("treasury"), body = el("div");
    let meter = null;
    if (tab === "store") storeTab(body, legal);
    else if (tab === "taxes") {
      const happy = legal.growth ? legal.growth.happyAt : 60, c = m.contentment;
      meter = { key: "mood", label: "Contentment", text: String(Math.round(c)), value: c, note: c > happy ? "Happy: your people grow faster" : c < 40 ? "Low: less work gets done" : "Steady",
        bands: [{ to: 40, cls: "bad", label: "low: less work" }, { to: happy, cls: "mid", label: "steady" }, { to: 100, cls: "good", label: happy + " up: growth" }] };
      taxesTab(body, D, ents, legal, m);
    } else if (tab === "money") {
      meter = { key: "prices", label: "Prices", text: String(Math.round(m.prices)), value: m.prices, min: 50, max: 150, note: m.prices > 100.5 ? "Dear: everything costs more" : "Normal",
        bands: [{ to: 100.5, cls: "good", label: "100 is normal" }, { to: 150, cls: "bad", label: "paper money: dearer" }] };
      moneyTab(body, D, ents, legal, m);
    } else if (tab === "powers") { const lad = powerLadder("treasury"); if (lad) body.appendChild(lad); }
    else booksTab(body, legal);
    const spec = { tabs: TREASURY_TABS, tab: tab, onTab: function (id) { pickTab("treasury", id); }, meter: meter, body: body };
    if (!notice && chk && chk.ok === false) body.insertBefore(el("p", "dnotice", (chk.errors || []).join(" ")), body.firstChild);
    return spec;
  }

  // ---- 3c. The Secret Mission board ----------------------------------------------------------------------------------------------
  function missionBoard(D, legal, m, chk) {
    const tab = boardTabOf("mission", MISSION_TABS), body = el("div"), draft = DolPlay.draft();
    let road = null, ms = null;
    try { road = DolPlay.road("mission"); } catch (e) { road = null; }
    try { ms = DolPlay.mission(); } catch (e) { ms = null; }
    if (tab === "mission" && ms) {
      const card = el("div", "ms-card"); card.appendChild(el("small", null, "Only you know it")); card.appendChild(el("b", null, ms.text)); body.appendChild(card);
      const steps = el("ol", "ms-steps"); steps.setAttribute("aria-label", ms.done + " of " + ms.needed + " steps done"); steps.setAttribute("data-tut", "mission-steps");
      const step = actionsFor("colony", {}).filter(function (e) { return e.kind === "mission"; })[0];
      const added = step ? inDraft(step, draft, legal) : false;
      for (let i = 0; i < ms.needed; i++) {
        const li = el("li", i < ms.done ? "done" : added && i === ms.done ? "planned" : "");
        li.appendChild(el("i", null, i < ms.done ? "\u2713" : String(i + 1)));
        li.appendChild(el("span", null, i < ms.done ? "Done" : added && i === ms.done ? "This year" : "Step " + (i + 1)));
        steps.appendChild(li);
      }
      body.appendChild(steps);
      const goal = el("div", "ms-goal"); goal.appendChild(el("small", null, "The goal, so far")); goal.appendChild(el("b", null, ms.progress || ms.text)); body.appendChild(goal);
      const R = typeof DolRules !== "undefined" ? DolRules : null;
      if (R) body.appendChild(el("p", "bd-foot", "Worth " + num(R.MISSION_POINTS * R.SCORE.weight.mission) + " points if all " + ms.needed + " steps are done and the goal is met. Each step alone is worth " + num(R.MISSION_STEP_POINTS * R.SCORE.weight.mission) + " points" + ". One step a year."));
      if (step && ms.done < ms.needed) body.appendChild(entryTile(step, { name: "Take step " + (ms.done + 1) }));
    } else if (tab === "slots" && typeof DolPowers !== "undefined") {
      const used = m.orders;
      body.appendChild(el("p", "bd-foot", "Each tab takes one pick a year. An Extra hand is one more pick, in any tab. You have " + used.slots + ". Mission deeds let you buy up to three, for good."));
      const ladder = DolPowers.ladder("mission", function (r) { notice = r && r.ok === false ? (r.errors || []).join(" ") : ""; rerender(); }, { title: false });
      if (ladder) body.appendChild(ladder);
    } else body.appendChild(el("p", "bd-foot", "Only you know it."));
    return { tabs: MISSION_TABS, tab: tab, onTab: function (id) { pickTab("mission", id); }, body: body,
      road: tab === "mission" && DolPlay.tabShown("mission", "slots") ? DolBoard.roadNode(road, function () { pickTab("mission", "slots"); }) : null };
  }

  // ---- 3d. The five other boards (chunks 8 to 10): tabs, and pages of up to three tiles, so nothing has to be scrolled ------------
  // A tab's parts: "law:<key>", "info:<name>", "orders", "council" (invitations and Council jobs), "ventures", "builds".
  // Tabs that are picks or settings come first, tabs that are only for looking come last (rules-data.js R.PLACES has the same order).
  const PLACE_TABS = {
    people: [{ id: "laws", name: "Laws", parts: ["law:land", "law:tol"] }, { id: "acts", name: "Acts", parts: ["orders"] }, { id: "build", name: "Build", parts: ["builds"] },
      { id: "powers", name: "Powers", parts: ["power:people"] }, { id: "growth", name: "Growth", parts: ["info:growth"] }],
    assembly: [{ id: "answer", name: "Answer", parts: ["law:stance", "law:boycott"] }, { id: "acts", name: "Acts", parts: ["orders", "info:committees"] },
      { id: "council", name: "Council", parts: ["council"] }, { id: "powers", name: "Powers", parts: ["power:crown", "power:liberty"] }, { id: "crown", name: "Crown", parts: ["info:favor", "info:mission"] }],
    letters: [{ id: "send", name: "Send", parts: ["orders:send"] }, { id: "britain", name: "Britain", parts: ["orders:britain", "info:britain"] },
      { id: "ventures", name: "Ventures", parts: ["ventures"] }, { id: "powers", name: "Powers", parts: ["power:allies"] }, { id: "friends", name: "Friends", parts: ["info:friends"] }],
    militia: [{ id: "defense", name: "Defense", parts: ["orders"] }, { id: "build", name: "Build", parts: ["builds"] }, { id: "powers", name: "Powers", parts: ["power:militia"] }],
    frontier: [{ id: "west", name: "The Line", parts: ["law:west"] }, { id: "acts", name: "Acts", parts: ["orders:frontier"] },
      { id: "trust", name: "Trust", parts: ["info:chain"] }, { id: "powers", name: "Powers", parts: ["power:frontier"] }]
  };
  const placePage = {};
  function myEngineId() { return String(DolPlay.player()).replace(/-/g, ""); }
  function placeMeter(key, m, legal) {
    const band = function (to, cls, label) { return { to: to, cls: cls, label: label }; };
    const make = function (id, label, value, note, bands, max) { return { key: id, label: label, text: String(Math.round(value)), value: value, note: note, bands: bands, max: max }; };
    if (key === "people") {
      const happy = legal.growth ? legal.growth.happyAt : 60, c = m.contentment;
      return make("mood", "Contentment", c, c > happy ? "Happy: your people grow faster" : c < 40 ? "Low: less work gets done" : "Steady",
        [band(40, "bad", "low: less work"), band(happy, "mid", "steady"), band(100, "good", happy + " up: growth")]);
    }
    if (key === "assembly") { const E = DolRules.PATRIOT_ENDS; return make("patriot", "Patriot feeling", m.patriot, m.patriot >= E.high ? "Bold: boycotts hurt less, leaders come cheaper" : m.patriot < E.low ? "Loyal: obeying pleases people more" : "Divided: neither bonus",
      [band(E.low, "good", "loyal: easy to obey"), band(E.high, "mid", "divided"), band(100, "good", "bold: strong boycott")]); }
    if (key === "letters") return make("goodwill", "Goodwill", m.goodwill, m.goodwill >= 12 ? "Trusted" : m.goodwill < 5 ? "Not trusted yet" : "Fair",
      [band(5, "bad", "low"), band(12, "mid", "fair"), band(20, "good", "trusted")], 20);
    if (key === "militia") { const line = DolRules.WAR_DEFENSE_LINE; return make("defense", "Defense", m.defense, m.defense >= line ? "Ready" : "Open to raids, and weak if war comes",
      [band(line, "bad", "weak"), band(100, "good", "ready")]); }
    if (key === "frontier") return make("frontier", "Frontier Peace", m.frontier, m.frontier < 40 ? "Raids" : m.frontier >= DolRules.WEST_PAYS.at ? (DolRules.FRONTIER_EXPOSURE[myEngineId()] ? "Peaceful: western land pays more" : "Peaceful") : "Uneasy",
      [band(40, "bad", "raids"), band(DolRules.WEST_PAYS.at, "mid", "uneasy"), band(100, "good", "rich west")]);
    return null;
  }
  // Who your friends are, in short; the whole table is on the Overview.
  // "Met" = the map has shown you something of that colony (the fog of war).
  function metColony(id) { const v = typeof T13 !== "undefined" && T13.page && T13.page.visibility ? T13.page.visibility[id] : null; return v == null || v === "seen" || v === "rumoured"; }
  function friendsBox() {
    let list = []; try { list = DolPlay.neighbors(metColony); } catch (x) { list = []; }
    const box = el("div", "friendsbox"), by = function (w) { return list.filter(function (n) { return n.word === w; }).map(function (n) { return n.name; }); };
    const row = function (label, names, none) { const p = el("p"); p.appendChild(el("b", null, label + ": ")); p.appendChild(el("span", null, names.length ? names.join(", ") : none)); box.appendChild(p); };
    row("Friends", by("friend"), "none yet"); row("Rivals", by("rival"), "none");
    box.appendChild(el("p", "dhelp", "Swaps, ventures and aid make friends. A friend asks less in a swap and is likelier to join your boycott."));
    box.appendChild(keyed(button("See all your neighbors", "small tlink", function () { hide(); DolCards.open({ kind: "overview", id: "neighbors" }); }), "toneighbors"));
    return box;
  }
  function powerLadder(id) {
    if (typeof DolPowers === "undefined") return null;
    return DolPowers.ladder(id, function (r) { notice = r && r.ok === false ? (r.errors || []).join(" ") : ""; rerender(); });
  }
  function placeBoard(D, legal, m, chk) {
    const tabs = shownTabs(D.key, PLACE_TABS[D.key]), ents = deskEntries(D.key), draft = DolPlay.draft();
    const trouble = typeof DolActions !== "undefined" && DolActions.events ? DolActions.events().filter(function (x) { return x.desk === D.key; }) : [];
    const answering = {}; trouble.forEach(function (t) { t.responses.forEach(function (id) { answering[id] = true; }); });
    const tab = boardTabOf(D.key, tabs), here = tabs.filter(function (t) { return t.id === tab; })[0], body = el("div");
    const pk = picked(D, ents, draft, legal, m), pages = [];
    const chunk = function (nodes, per) { for (let i = 0; i < nodes.length; i += per) pages.push(nodes.slice(i, i + per)); };
    if (tab === tabs[0].id) trouble.forEach(function (t) { pages.push([eventCard(t, ents.colony)]); });
    here.parts.forEach(function (part) {
      const bits = part.split(":"), what = bits[0], key = bits[1];
      if (what === "law") {
        const list = ents.colony.filter(function (e) { return e.policy && e.policy.key === key; });
        if (list.length) { const holder = el("div"); renderLaw(holder, key, legal, list); pages.push([holder]); }
      } else if (what === "orders" || what === "council" || what === "ventures") {
        const list = ents.colony.filter(function (e) {
          if (!e.order || answering[e.id]) return false;
          const council = e.kind === "invite" || e.order.type === "job" || e.id.indexOf("recruit") === 0;
          if (what === "council") return council;
          if (what === "ventures") return e.kind === "venture";
          if (key === "send" && e.order.type !== "aid") return false;
          if (key === "britain" && e.order.type === "aid") return false;
          if (key === "frontier" && (e.order.act === "envoys" || e.order.act === "treaty")) return false;      // those two are the Trust tab's chain
          return !council && e.kind !== "venture" && e.kind !== "build" && e.kind !== "mission" && !(e.current && !e.policy);
        });
        const common = list.filter(function (e) { return e.id.indexOf("aid:common:") === 0; });
        const tiles = list.filter(function (e) { return common.indexOf(e) < 0; }).map(function (e) {
          const o = starred(e, pk); o.ctx = e.order.person ? { person: e.order.person } : {}; return entryTile(e, o); });
        if (common.length) tiles.push(aidCard(common));
        chunk(tiles, 3);
      } else if (what === "power") {
        const n = powerLadder(key); if (n) pages.push([n]);
      } else if (what === "builds") {
        chunk(groupBuilds(ents.towns).map(function (g) { return buildCard(g, draft, legal); }), 2);
      } else if (key === "growth") { const n = growthPanel(legal); if (n) pages.push([n]); }
      else if (key === "favor") pages.push([favorPanel()]);
      else if (key === "committees") { const n = committeeTallyBox(legal); if (n) pages.push([n]); }
      else if (key === "mission") pages.push([keyed(button("Your Secret Mission has its own board", "small tlink", function () { showBoard("mission", "mission"); }), "tomission")]);
      else if (key === "friends") pages.push([friendsBox()]);
      else if (key === "britain") { const holder = el("div"); renderBritain(holder, m); pages.push([holder]); }
      else if (key === "chain") { const n = frontierPanel(legal, ents.colony, draft); if (n) pages.push([n]); }
    });
    const at = D.key + "/" + tab, page = Math.max(0, Math.min(pages.length - 1, placePage[at] || 0));
    if (!notice && chk && chk.ok === false) body.appendChild(el("p", "dnotice", (chk.errors || []).join(" ")));
    if (legal.status === "suspended" && tab === tabs[0].id) { body.appendChild(el("p", "dnotice", "Britain has suspended your charter.")); comebackBox(body, legal, draft); }
    const unread = D.key === "letters" && tab === tabs[0].id && typeof DolLetters !== "undefined" ? DolLetters.unread() : 0;
    if (unread) body.appendChild(keyed(button(unread + (unread === 1 ? " letter" : " letters") + " not yet read. Read " + (unread === 1 ? "it" : "them"), "readpost", function () { hide(); DolCards.open({ kind: "letterlist" }); }), "readpost"));
    const col = el("div", "tr-col"); col.setAttribute("data-tut", (tab === "build" ? "builds-" : "orders-") + D.key);
    (pages[page] || []).forEach(function (n) { col.appendChild(n); });
    body.appendChild(col);
    if (!pages.length) body.appendChild(el("p", "bd-foot", "Nothing to do here yet. New things open as the years go by."));
    if (pages.length > 1) body.appendChild(pager(page, pages.length, function (p) { placePage[at] = p; scrollReset = true; notice = ""; renderPanel(); }, ""));
    return { tabs: tabs, tab: tab, onTab: function (id) { pickTab(D.key, id); }, meter: placeMeter(D.key, m, legal), body: body };
  }

  // One law: a row of choices (one per option) with what each touches, then the Pros / Cons / Next year fold-out for all of them.
  function renderLaw(body, key, legal, entries) {
    const draft = DolPlay.draft(), pol = legal.policies[key], lab = POLICY_LABELS[key] || { name: key, hint: "", options: {} };
    const chosen = draft.pol && draft.pol[key] != null ? draft.pol[key] : pol.current;
    const box = el("div", "policy");
    box.appendChild(el("h4", null, lab.name));
    if (lab.hint) box.appendChild(el("p", "phint", lab.hint));
    const row = el("div", "lawtiles"); row.setAttribute("role", "radiogroup"); row.setAttribute("aria-label", lab.name);
    entries.forEach(function (e) {
      const t = entryTile(e, { name: lab.options[e.policy.value] || e.policy.value, radio: true });
      const b = t.querySelector ? t.querySelector(".tl-btn") : null; if (b) b.dataset.key = "pol:" + key + ":" + e.policy.value;
      row.appendChild(t);
    });
    box.appendChild(row);
    if (chosen !== pol.current) box.appendChild(el("p", "pnow", "Now: " + (lab.options[pol.current] || pol.current) + ". This changes when you press End the year."));
    body.appendChild(box);
  }

  // Add or remove an order and tell the message bus once it worked. (Town cards do the same through DolCards.)
  // Choosing when the tab already has its pick swaps the two.
  function addDraftOrder(order) {
    const r = DolPlay.pickOrder(order);
    if (r && r.ok !== false) { (r.swapped || []).forEach(function (o) { say("order:remove", { order: o }); }); say("order:add", { order: r.order || order }); }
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
    resultInto(r, c, true);
    const next = r.over ? "On to the vote" : "Continue to " + (r.year + 1);
    c.appendChild(button(next, "bigbtn", function () {
      closeCard();
      if (hooks.onContinue) { hooks.onContinue(r); return; }   // the page shows next year's news
      if (r.over) showEnding(); else showDecisions();
    }));
  }
  // Everything the year-end card says, into any box. live = play the coin animation (only on the card itself).
  function resultInto(r, c, live) {
    const grid = el("div", "ba");
    grid.appendChild(beforeAfter("Coin", num(r.before.coin), num(r.after.coin), delta(r.before.coin, r.after.coin, num), r.after.coin - r.before.coin));
    grid.appendChild(beforeAfter("People", people(r.before.people), people(r.after.people), delta(r.before.people, r.after.people, people), r.after.people - r.before.people));
    c.appendChild(grid);
    if (live && typeof DolJuice !== "undefined") DolJuice.yearCoins(grid.firstChild, r.before.coin, r.after.coin, num);
    const rl = rankLine(r); if (rl) c.appendChild(rl);
    // What opened: the lock pops.
    if (r.opened && r.opened.length) {
      const box = el("div", "nowopen"); box.appendChild(el("h3", null, "Now open"));
      r.opened.forEach(function (k, i) {
        const row = el("p", live ? "pop" : null); if (live) row.style.animationDelay = (0.25 + i * 0.18) + "s";
        row.appendChild(el("i", "lk-icon open")); row.appendChild(el("b", null, k.name));
        const where = DESK_BY_KEY[k.place] ? DESK_BY_KEY[k.place].title : ""; if (where !== k.name) row.appendChild(el("span", null, where)); box.appendChild(row);
      });
      c.appendChild(box);
    }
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
  }
  function ordinal(n) { const v = n % 100, sfx = ["th", "st", "nd", "rd"]; return n + (sfx[(v - 20) % 10] || sfx[v] || sfx[0]); }
  // "You rose from 7th to 5th" and who leads now. Older saves have no ranks, so then there is no line.
  function rankLine(r) {
    if (typeof r.rankBefore !== "number" || typeof r.rankAfter !== "number") return null;
    const a = r.rankBefore, b = r.rankAfter;
    const move = b < a ? "You rose from " + ordinal(a) + " to " + ordinal(b) : b > a ? "You fell from " + ordinal(a) + " to " + ordinal(b) : "You held " + ordinal(b);
    const lead = r.leader && r.leader.name ? (b === 1 ? ". You lead the colonies" : ". " + r.leader.name + " leads") : "";
    let near = "";
    try {
      const sb = DolPlay.scoreboard(metColony), last = DolPlay.lastResult();
      if (sb.ahead && sb.ahead.name && last && last.year === r.year && b > 1) near = " Just ahead: " + sb.ahead.name + (sb.ahead.pile ? ", mostly in " + sb.ahead.pile : "") + ".";
    } catch (x) { near = ""; }
    return el("p", "rankline", move + lead + "." + near);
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

  // Where the places came from: your piles beside the winner's (or the runner-up's, if you won), and what the vote made count for more or less.
  function whyPiles(res) {
    const rows = res.scores || [], mine = rows.filter(function (x) { return x.human || isMine(x.id); })[0], E = DolRules.ENDINGS[res.ending];
    if (!mine || !E || rows.length < 2) return null;
    const other = mine.rank === 1 ? rows[1] : rows[0], names = { wealth: "Wealth", people: "People", service: "Service", influence: "Influence", mission: "Mission", favor: "Crown Favor", defenseBonus: "Defense" };
    const box = el("div", "endwhy"); box.appendChild(el("h3", null, "What made the difference"));
    const tbl = el("table"), head = el("tr"); ["", colonyName(DolPlay.player()), other.name].forEach(function (t) { head.appendChild(el("th", null, t)); }); tbl.appendChild(head);
    Object.keys(names).forEach(function (k) {
      const m = E.mult[k] === undefined ? 1 : E.mult[k], a = (mine[k] || 0) * m, b = (other[k] || 0) * m;
      if (a < 0.5 && b < 0.5) return;
      const tr = el("tr"); tr.appendChild(el("td", null, names[k] + (m > 1 ? " (counted \u00d7" + m + ")" : m < 1 ? " (counted \u00d7" + m + ")" : ""))); tr.appendChild(el("td", null, num(a))); tr.appendChild(el("td", null, num(b))); tbl.appendChild(tr);
    });
    box.appendChild(tbl);
    return box;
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
    const why = whyPiles(res); if (why) c.appendChild(why);
    const acts = el("div", "endacts");
    acts.appendChild(button("Close", "bigbtn", closeCard));
    acts.appendChild(button("Play again", "bigbtn", function () { DolPlay.clearSave(); location.href = location.pathname; }));
    c.appendChild(acts);
  }

  // ---- 3f. The Trade and Works board: Build, Market, Swaps, Ships ----------------------------------------------------------------
  const TRADE_TABS = [{ id: "build", name: "Build" }, { id: "market", name: "Market" }, { id: "swaps", name: "Swaps" }, { id: "ships", name: "Ships" }, { id: "powers", name: "Powers" }];
  const KINDS = ["farms", "plantations", "fisheries", "lumber", "shipyards", "mills", "trading"];
  const KIND_SHORT = { farms: "Farms", plantations: "Plantations", fisheries: "Fisheries", lumber: "Lumber", shipyards: "Shipyards", mills: "Mills", trading: "Trading houses" };
  // where you are inside a tab: the building kind picked, the page of each tab, and whether Ships shows the whole road
  const tradeAt = { kind: null, build: 0, swaps: 0, market: null, road: false };
  function tradeGo(change) { Object.keys(change).forEach(function (k) { tradeAt[k] = change[k]; }); notice = ""; scrollReset = true; renderPanel(); }
  function pager(page, pages, onPage, words) {
    const row = el("div", "tr-pager");
    const prev = keyed(button("\u2039", "tr-arrow", function () { onPage(page - 1); }), "page:prev"), next = keyed(button("\u203a", "tr-arrow", function () { onPage(page + 1); }), "page:next");
    prev.disabled = page <= 0; next.disabled = page >= pages - 1;
    prev.setAttribute("aria-label", "Page before"); next.setAttribute("aria-label", "Next page");
    if (pages > 1) row.appendChild(prev);
    row.appendChild(el("span", "tr-note", (pages > 1 ? "Page " + (page + 1) + " of " + pages + (words ? " \u00b7 " : "") : "") + (words || "")));
    if (pages > 1) row.appendChild(next);
    return row;
  }
  function picked(D, ents, draft, legal, m) { const pk = pickFor(D.key, ents, draft, legal, m); return pk && !pk.none ? pk : null; }
  function pickWords(pk) {
    const pts = pk.diff && pk.diff.points > 0.05 ? pk.diff.points : 0;
    return "Randolph's pick" + (pts ? ": +" + num(Math.round(pts * 10) / 10) + " points next year" : "");
  }
  function starred(e, pk) { return !!pk && pk.entry.id === e.id ? { sub: pickWords(pk), pick: true } : {}; }
  function buyNote() { let b = null; try { b = DolPlay.buyLimit(); } catch (x) { b = null; } return b; }

  function buildTab(body, ents, pk) {
    const groups = {}; groupBuilds(ents.towns).forEach(function (g) { groups[g.sector] = g; });
    if (tradeAt.kind && groups[tradeAt.kind]) { kindPage(body, groups[tradeAt.kind], pk); return; }
    tradeAt.kind = null;
    const levels = DolPlay.legal().invest, topped = function (sector) {
      const lv = levels.filter(function (x) { return x.sector === sector; })[0];
      return !!lv && lv.level >= DolSim.sectorMax(DolSim.rules.SECTORS.map(function (s) { return s.id; }).indexOf(sector));
    };
    const kinds = KINDS.filter(function (sector) { return groups[sector] || topped(sector); });     // shut and never-possible kinds are left out
    const PER = 4, pages = Math.ceil((kinds.length + 1) / PER), page = Math.max(0, Math.min(pages - 1, tradeAt.build));
    const grid = el("div", "tr-grid"); grid.setAttribute("data-tut", "builds-trade");
    const limit = buyNote();
    kinds.concat(["limit"]).slice(page * PER, page * PER + PER).forEach(function (sector) {
      if (sector === "limit") { grid.appendChild(limitTile(limit)); return; }
      const g = groups[sector], name = KIND_SHORT[sector];
      if (!g) {
        const t = DolBoard.tile({ key: "kind:" + sector, name: name, sub: "Built as high as it goes.", off: true, nav: true, press: function () {} });
        grid.appendChild(t); return;
      }
      const mine = pk && pk.entry.order && pk.entry.order.sector === sector ? g.picks.filter(function (p) { return p.entry.id === pk.entry.id; })[0] : null;
      const now = mine || pickTown(g, townChoice[sector]), n = DolPlay.draft().list.filter(function (o) { return o.type === "invest" && o.sector === sector; }).length;
      const f = DolActions.facts(now.entry);
      grid.appendChild(DolBoard.tile({ key: "kind:" + sector, name: name, tag: n ? "\u2713 " + n + " ordered" : mine ? "\u2605 Pick" : now.town.name, facts: f, nav: true, on: n > 0,
        ghost: now.entry.order, press: function () { townChoice[sector] = now.town.id; tradeGo({ kind: sector }); } }));
    });
    body.appendChild(grid);
    body.appendChild(pager(page, pages, function (p) { tradeGo({ build: p }); }, limit ? "Buy up to " + limit.limit + " of each good a year. Pick a building, then a town." : "Pick a building, then a town."));
  }
  function limitTile(b) {
    const t = el("div", "tl tl-info");
    const top = el("span", "tl-top"); top.appendChild(el("b", null, "Buying limit")); t.appendChild(top);
    if (!b) return t;
    t.appendChild(el("span", "tl-sub", "Your orders may buy " + b.limit + " of each good a year. A trading house raises it."));
    const chips = el("span", "tl-v");
    GOOD_KEYS_UI.forEach(function (k) { if (b.used && b.used[k] > 0) chips.appendChild(el("span", "tl-chip", DolPlay.goodName(k) + ": " + num(b.left[k]) + " left")); });
    t.appendChild(chips.children.length ? chips : el("span", "tl-sub", "Nothing bought for this year's orders yet."));
    return t;
  }
  // One kind of building: pick the town, then add it.
  function kindPage(body, group, pk) {
    const sector = group.sector, mine = pk && pk.entry.order && pk.entry.order.sector === sector ? pk.entry.order.town : null;
    const now = pickTown(group, townChoice[sector] || mine);
    const head = el("div", "tr-khead");
    head.appendChild(keyed(button("\u2039 All buildings", "gd-back", function () { tradeGo({ kind: null }); }), "kind:back"));
    head.appendChild(el("b", null, KIND_SHORT[sector]));
    head.appendChild(keyed(button("Go to " + now.town.name, "tr-go", function () { goToTown(now.town.id); }), "kind:go"));
    body.appendChild(head);
    const row = el("div", "townpick"); row.setAttribute("role", "radiogroup"); row.setAttribute("aria-label", "Town");
    const draft = DolPlay.draft();
    group.picks.forEach(function (p) {
      const on = p === now, added = draft.list.some(function (o) { return o.type === "invest" && o.sector === sector && o.town === p.town.id; });
      const b = keyed(button(p.town.name + (added ? " \u2713" : ""), "tchip" + (on ? " on" : "") + (p.entry.legal === false ? " off" : ""), function () { townChoice[sector] = p.town.id; rerender(); }), "bt:" + sector + ":" + p.town.id);
      b.setAttribute("role", "radio"); b.setAttribute("aria-checked", on ? "true" : "false"); row.appendChild(b);
    });
    body.appendChild(row);
    body.appendChild(entryTile(now.entry, Object.assign({ ctx: { town: now.town.id }, what: true }, starred(now.entry, pk))));
    if (typeof DolCards !== "undefined" && DolCards.comingSoonList) {
      const soon = DolCards.comingSoonList(null).filter(function (it) { return it.sector === sector; });
      if (soon.length) body.appendChild(DolCards.soonNode(soon));
    }
  }

  function marketTab(body, D, ents, legal, pk) {
    const trouble = typeof DolActions !== "undefined" && DolActions.events ? DolActions.events().filter(function (x) { return x.desk === "trade"; }) : [];
    const acts = ents.colony.filter(function (e) { return e.order && e.order.type === "act"; });
    const view = tradeAt.market || (trouble.length ? "grain" : "prices");
    {
      const row = el("div", "bd-seg tr-seg"); row.setAttribute("role", "radiogroup"); row.setAttribute("aria-label", "Market pages");
      [["prices", "Prices"], ["rules", "Trade rules"]].concat(acts.length ? [["grain", "Grain and granary" + (trouble.length ? " (trouble!)" : "")]] : []).forEach(function (v) {
        const b = keyed(button(v[1], view === v[0] ? "on" : "", function () { tradeGo({ market: v[0] }); }), "market:" + v[0]);
        b.setAttribute("role", "radio"); b.setAttribute("aria-checked", view === v[0] ? "true" : "false"); row.appendChild(b);
      });
      body.appendChild(row);
    }
    if (view === "rules") {
      const law = el("div", "tr-col"); law.setAttribute("role", "radiogroup"); law.setAttribute("aria-label", "Trade rules");
      ents.colony.filter(function (e) { return e.policy && e.policy.key === "trade"; }).forEach(function (e) {
        const t = entryTile(e, Object.assign({ name: POLICY_LABELS.trade.options[e.policy.value], radio: true }, starred(e, pk)));
        t.classList.add("tl-wide"); law.appendChild(t);
      });
      body.appendChild(law);
      return;
    }
    if (view === "grain" && acts.length) {
      trouble.forEach(function (t) {
        const box = el("div", "evcard"); box.setAttribute("data-tut", "event-" + t.id);
        box.appendChild(el("small", "evlabel", "Trouble: stage " + t.stage + " of " + t.of)); box.appendChild(el("b", "evname", t.name));
        box.appendChild(el("p", null, t.why)); box.appendChild(el("p", "evnow", t.now)); box.appendChild(el("p", "evnext", t.ifIgnored));
        body.appendChild(box);
      });
      const grid = el("div", "tr-grid"); grid.setAttribute("data-tut", "orders-trade");
      acts.forEach(function (e) { grid.appendChild(entryTile(e, starred(e, pk))); });
      body.appendChild(grid);
      return;
    }
    let mk = []; try { mk = DolPlay.market(); } catch (x) { mk = []; }
    const limit = buyNote();
    const grid = el("div", "tr-grid"); grid.setAttribute("data-tut", "market");
    mk.forEach(function (m) {
      const key = GOOD_ICON[m.good] === "tobacco" ? "cash" : GOOD_ICON[m.good];
      const t = keyed(button("", "mk " + m.level, function () { showBoard("treasury", "store", m.good); }), "mk:" + m.good);
      t.dataset.good = m.good;
      const top = el("span", "mk-top"); top.appendChild(goodIcon(m.good, 22)); top.appendChild(el("b", null, m.name)); top.appendChild(el("span", "mk-hint " + (m.hint === "sell now" ? "sell" : /^(store|keep)/.test(m.hint) ? "hold" : ""), cap(m.hint))); t.appendChild(top);
      t.appendChild(el("span", "mk-price", num(m.price) + " Coin, " + m.level));
      const news = m.rumor ? "News: " + (m.rumor > 0 ? "dearer" : "cheaper") + " next year, about " + num(m.rumorPrice)
        : m.next != null ? "Next year: " + num(m.next) : m.moved ? "Went " + (m.moved > 0 ? "up" : "down") + " this year" : "Steady this year";
      t.appendChild(el("span", "mk-line" + (m.rumor ? " news" : ""), news));
      const rate = typeof DolRules !== "undefined" ? DolRules.BUY_MARKUP : 1.1;
      t.appendChild(el("span", "mk-line", "Sell " + num(m.price) + ", buy " + num(m.price * rate)));
      if (limit) t.appendChild(el("span", "mk-line", num(limit.left[key]) + " of " + limit.limit + " you may still buy"));
      t.title = (m.note || "") + " Open the storehouse page for " + m.name + ".";
      grid.appendChild(t);
    });
    body.appendChild(grid);
    const crowd = mk.filter(function (m) { return m.crowded; })[0];
    body.appendChild(el("p", "bd-foot", (crowd ? crowd.note + " " : "") + "Tap a good to store it or ship it."));
  }

  // How much a swap does beyond the goods: a partner who cannot make what you give (double Goodwill), or a friend.
  function swapWorth(o, list) {
    const n = list.filter(function (x) { return x.id === o.with; })[0];
    return !n ? 0 : (n.lacks.indexOf(o.give.good) >= 0 ? 2 : 0) + (n.word === "friend" ? 1 : 0);
  }
  function swapsTab(body, ents, legal, pk) {
    let near = []; try { near = DolPlay.neighbors(); } catch (x) { near = []; }
    const worth = function (e) { return e.order ? swapWorth(e.order, near) : 0; };
    const deals = ents.colony.filter(function (e) { return e.kind === "deal"; }).slice()
      .sort(function (a, b) { return (b.legal !== false) - (a.legal !== false) || (pk && b.id === pk.entry.id) - (pk && a.id === pk.entry.id) || worth(b) - worth(a); });
    if (!deals.length) { body.appendChild(el("p", "bd-foot", "No colony has a swap for you this year. A swap needs something you can spare.")); return; }
    const PER = 3, pages = Math.ceil(deals.length / PER), page = Math.max(0, Math.min(pages - 1, tradeAt.swaps));
    const grid = el("div", "tr-col"); grid.setAttribute("data-tut", "orders-trade");
    deals.slice(page * PER, page * PER + PER).forEach(function (e) {
      const o = e.order, who = colonyName(o.with);
      const give = el("span", "sw-strip");
      give.dataset.good = o.give.good; give.appendChild(goodIcon(o.give.good, 20)); give.appendChild(el("span", null, "Give " + num(o.give.amount) + " " + goodWord(o.give.good)));
      const get = el("span", "sw-strip get");
      get.dataset.good = o.get.good; get.appendChild(goodIcon(o.get.good, 20)); get.appendChild(el("span", null, "Get " + num(o.get.amount) + " " + goodWord(o.get.good)));
      let n = null; try { n = DolPlay.neighbors().filter(function (x) { return x.id === o.with; })[0] || null; } catch (x) { n = null; }
      const note = !n ? "" : (n.word === "friend" ? "Your friend: they ask less. " : n.word === "rival" ? "Your rival. " : "") + (n.lacks.indexOf(o.give.good) >= 0 ? "They cannot make " + goodWord(o.give.good) + ": Goodwill counts double." : "");
      const t = entryTile(e, { name: who, sub: note.trim() });
      const b = t.querySelector ? t.querySelector(".tl-btn") : null;
      if (b) { const both = el("span", "sw-both"); both.appendChild(give); both.appendChild(get); b.insertBefore(both, b.querySelector(".tl-lines")); }
      t.classList.add("tl-wide");
      grid.appendChild(t);
    });
    body.appendChild(grid);
    body.appendChild(pager(page, pages, function (p) { tradeGo({ swaps: p }); }, "Every swap here helps you both. One a year."));
  }

  // Ships: one shipment to London a year, bought with your own crop. Powers: the Trade road's three powers.
  function shipsTab(body, ents, legal) {
    const col = el("div", "tr-col"); col.setAttribute("data-tut", "orders-trade");
    ents.colony.filter(function (e) { return e.order && e.order.type === "london"; }).forEach(function (e) { const t = entryTile(e, { name: "London", sub: e.label }); t.classList.add("tl-wide"); col.appendChild(t); });
    if (!col.children.length) col.appendChild(el("p", "bd-foot", "Nothing to send this year. A shipment needs a cash crop in your storehouse and an open road to London."));
    body.appendChild(col);
    let road = null; try { road = DolPlay.road("trade"); } catch (x) { road = null; }
    body.appendChild(el("p", "bd-foot", road && road.routes && road.routes.length ? "Your routes: " + road.routes.map(function (x) { return x.name + " to " + x.to; }).join("; ") + "." : "No trade route yet."));
    comebackBox(body, legal, DolPlay.draft());
  }
  function tradePowersTab(body) {
    let road = null; try { road = DolPlay.road("trade"); } catch (x) { road = null; }
    if (tradeAt.road) {
      body.appendChild(keyed(button("\u2039 The three powers", "gd-back", function () { tradeGo({ road: false }); }), "road:back"));
      const ladder = DolPowers.ladder("trade", function (r) { notice = r && r.ok === false ? (r.errors || []).join(" ") : ""; rerender(); });
      if (ladder) body.appendChild(ladder);
      return;
    }
    const col = el("div", "tr-col"); col.setAttribute("data-tut", "powers-trade");
    if (road && DolActions.powerEntry) road.rungs.forEach(function (rg, n) {
      const e = DolActions.powerEntry("trade", n); if (!e) return;
      if (!rg.owned && !rg.ordered && !(rg.next && keyOpen("pw:trade:" + (n + 1)))) return;
      const f = DolActions.facts(e), choose = !rg.owned && !rg.ordered && rg.route && rg.next && rg.met;
      const t = DolBoard.tile({ key: "power:" + (n + 1), name: ["I", "II", "III"][n] + ". " + rg.name, tag: rg.owned ? "\u2713 Yours" : rg.ordered ? "\u2713 In your orders" : "", facts: f,
        on: rg.owned || rg.ordered, off: !rg.owned && !rg.ordered && !e.legal && !choose, nav: rg.owned || choose,
        ghost: rg.ordered || (!rg.owned && e.legal && !rg.route) ? { type: "power", road: "trade" } : null, added: rg.ordered,
        score: !rg.owned && rg.next ? e.order || null : null,
        press: function () {
          if (rg.owned || choose) { tradeGo({ road: true }); return; }
          if (rg.ordered) { removeDraftOrder(rg.draftIndex); notice = ""; rerender(); return; }
          doEntry(e);
        } });
      t.classList.add("tl-wide"); col.appendChild(t);
    });
    body.appendChild(col);
  }

  function keyOpen(id) { try { return DolPlay.keys().some(function (k) { return k.id === id && k.open; }); } catch (x) { return false; } }
  function tradeBoard(D, legal, m, chk) {
    const ents = deskEntries("trade"), draft = DolPlay.draft(), body = el("div");
    const trouble = typeof DolActions !== "undefined" && DolActions.events && DolActions.events().some(function (x) { return x.desk === "trade"; });
    if (!boardTab.trade && trouble) boardTab.trade = "market";
    const tab = boardTabOf("trade", TRADE_TABS), pk = picked(D, ents, draft, legal, m);
    if (chk && chk.ok === false) body.appendChild(el("p", "dnotice", (chk.errors || []).join(" ")));
    if (tab === "build") buildTab(body, ents, pk);
    else if (tab === "market") marketTab(body, D, ents, legal, pk);
    else if (tab === "swaps") swapsTab(body, ents, legal, pk);
    else if (tab === "ships") shipsTab(body, ents, legal);
    else tradePowersTab(body);
    let road = null; try { road = DolPlay.road("trade"); } catch (x) { road = null; }
    return { tabs: TRADE_TABS, tab: tab, onTab: function (id) { tradeAt.kind = null; tradeAt.road = false; pickTab("trade", id); }, body: body,
      road: DolPlay.tabShown("trade", "powers") ? DolBoard.roadNode(road, function () { tradeAt.road = true; pickTab("trade", "powers"); }) : null };
  }

  // ---- 3d. The bottom bar and the Council row ----------------------------------------------------------------------------------
  // The bar sits at the bottom of the map, in three thin lines: what to do next (and the boycott tally); this year's order slots
  // and the Coin left after them; the eight places and End the year. It never repeats what a board shows. The Council row (round
  // portraits of the people who help you) sits at the top left. Both are rebuilt by refreshTray() whenever something changes.
  // data-tut="..." marks the pieces the advisor can point at.
  const ORDER_ICON = { invest: null, recruit: "recruit", aid: "aid", muster: "muster", petition: "petition", deal: "deal", mission: "mission", venture: "deal", job: "recruit", power: "trading", london: "deal" };
  const ORDER_SHORT = { recruit: "Invite", aid: "Aid", muster: "Muster", petition: "Petition", deal: "Trade deal", mission: "Mission", venture: "Venture", job: "Council job", power: "Power", slot: "Extra hand", london: "London" };
  let tray = null, council = null, councilKey = "", badge = null;

  function buildTray() {
    tray = el("section", "tray"); tray.id = "tray"; tray.hidden = true; tray.setAttribute("aria-label", "The eight places, and End the year");
    document.body.appendChild(tray);
    if (window.addEventListener) window.addEventListener("resize", measureBar);
    council = el("nav", "council"); council.id = "council"; council.hidden = true; council.setAttribute("data-tut", "council"); council.setAttribute("aria-label", "Your Council");
    // The score strip: the seven piles, your rank (the Standings badge) and this year's three goals.
    scorebar = el("nav", "scorebar"); scorebar.id = "scorebar"; scorebar.hidden = true; scorebar.setAttribute("aria-label", "Your score piles, rank and goals");
    badge = el("button", "standbadge"); badge.type = "button"; badge.id = "standbadge"; badge.hidden = true; badge.setAttribute("data-tut", "standings");
    badge.addEventListener("click", openOverview);
    document.body.appendChild(scorebar);
    // The folded main panel leaves one small tab at the left edge.
    mainTab = button("This Year \u00bb", "mainopen", function () { showHome(); }); mainTab.id = "mainopen"; mainTab.hidden = true;
    document.body.appendChild(mainTab);
    buildResBar();
    if (typeof DolBoard !== "undefined") { DolBoard.onGhost = ghostShow; DolBoard.onScore = queueScore; }
  }
  function openOverview() { if (typeof DolCards !== "undefined" && DolCards.open) DolCards.open({ kind: "overview", id: "overview" }); }

  // ---- 3e. The resource bar: Coin, goods and People, in a slim strip under the top bar ---------------------------------------------
  // Why a strip and not more pills in the top bar: the owner's rule is that the top-bar pills never grow. Each item shows the amount, an
  // arrow for last year's change, and a tag (hover, or first tap on a touch screen) with where it comes from and goes. Opening an
  // item (click, or second tap) opens the Treasury (Coin), the Storehouse (goods) or Objectives (People).
  // The numbers come from DolCards.economy(), which asks DolPlay.preview(); until that exists the bar shows Coin and People only.
  let bar = null, scorebar = null, mainTab = null, folded = false, barTag = null, pinned = null, hovered = null, lastEco = null;
  function buildResBar() {
    // A red cost (a good you lack) opens that good's card instead of pressing the tile it sits on.
    document.addEventListener("click", function (e) {
      const chip = e.target.closest ? e.target.closest(".tl-chip.bad[data-good]") : null;
      if (!chip) return;
      e.preventDefault(); e.stopPropagation(); showBoard("treasury", "store", chip.dataset.good);
    }, true);
    bar = el("nav", "resbar"); bar.id = "resbar"; bar.hidden = true; bar.setAttribute("data-tut", "resources"); bar.setAttribute("aria-label", "Your Coin and goods");
    barTag = el("div", "restag"); barTag.hidden = true; barTag.setAttribute("role", "tooltip");
    (document.getElementById("topbar") || document.body).appendChild(bar); document.body.appendChild(barTag);
    // a tap anywhere else puts a pinned tag away
    document.addEventListener("pointerdown", function (e) { if (pinned && !(e.target.closest && e.target.closest(".resitem"))) { pinned = null; showTag(); } });
  }
  function eco() { return typeof DolCards !== "undefined" && DolCards.economy ? DolCards.economy() : null; }
  function arrowEl(v, when) {
    if (v == null || Math.abs(v) < 0.04) return null;
    const a = el("span", "rarr " + (v > 0 ? "up" : "down"), v > 0 ? "\u25B2" : "\u25BC"); a.title = (when || "Last year: ") + (v > 0 ? "up " : "down ") + fm(Math.abs(v)); return a;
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
      out.push(["em", "Open the Treasury's books for every line."]);
    } else if (id === "people") {
      out.push(["People", NUM_FMT.format(Math.round(e.people.now)) + " live in your colony" + (e.people.end != null ? "; about " + NUM_FMT.format(Math.round(e.people.end)) + " next year." : ".")]);
      if (e.people.last != null) out.push(["", "Last year: " + sg(e.people.last) + "."]);
      out.push(["em", "Open your Overview."]);
    } else {
      const g = e.goods.filter(function (x) { return x.id === id; })[0];
      if (!g) return out;
      out.push([g.name, (GOOD_JOB[ENGINE_ID[id] || id] ? GOOD_JOB[ENGINE_ID[id] || id] + ". " : "") + (g.purpose || g.tip)]);
      out.push(["", g.now == null ? "No figures yet." : g.name + " " + fm(g.shown) + (g.flow ? " (" + g.flow + ")" : "") + "."]);
      if (g.made != null) out.push(["", "Next year: made " + fm(g.made) + ", used " + fm(g.used) + (g.sold > 0.04 ? ", sold " + fm(g.sold) : g.bought > 0.04 ? ", bought " + fm(g.bought) : "") + "."]);
      if (g.last != null) out.push(["", "Last year it " + (g.last >= 0 ? "rose" : "fell") + " by " + fm(Math.abs(g.last)) + "."]);
      out.push(["em", "Open its page in the Storehouse."]);
    }
    return out;
  }
  let lastPot = null;
  function potKey(id) { return id === "coin" ? "coin" : ENGINE_ID[id] || id; }
  // Which picks spent this: "Militia: Muster the militia, 2".
  function potLines(id) {
    const r = lastPot && lastPot[potKey(id)], out = [];
    if (r) r.by.forEach(function (x) { const d = DESK_BY_KEY[x.place]; out.push(["", (d ? d.name : x.place) + ": " + orderLabel(x.order) + ", " + num(x.amount)]); });
    return out;
  }
  function showTag() {
    const id = pinned || hovered;
    if (!id || !lastEco) { barTag.hidden = true; return; }
    const item = bar.querySelector('[data-res="' + id + '"]'), lines = tagLines(id, lastEco);
    if (lines.length) Array.prototype.splice.apply(lines, [Math.min(2, lines.length), 0].concat(potLines(id)));
    if (!item || !lines.length) { barTag.hidden = true; return; }
    barTag.textContent = "";
    lines.forEach(function (l, i) { barTag.appendChild(el(l[0] === "em" ? "em" : i === 0 ? "b" : "span", null, i === 0 ? l[0] : l[1])); if (i === 0 && l[1]) barTag.appendChild(el("span", null, l[1])); });
    barTag.hidden = false;
    const r = item.getBoundingClientRect(), w = barTag.offsetWidth;
    barTag.style.top = Math.round(r.bottom + 6) + "px";
    barTag.style.left = Math.max(8, Math.min(window.innerWidth - w - 8, Math.round(r.left))) + "px";
  }
  function openRes(id) {
    if (id === "people") { if (typeof DolCards !== "undefined" && DolCards.open) DolCards.open({ kind: "overview", id: "overview" }); return; }
    if (id === "coin") { showBoard("treasury", "books"); return; }
    const good = Object.keys(GOOD_ICON).filter(function (k) { return GOOD_ICON[k] === id; })[0];
    showBoard("treasury", "store", good);
  }
  // GHOST NUMBERS (contract section 3): while a tile is pointed at, each thing it changes reads "now -> then" at the year's end. Taking the
  // pointer away (or rebuilding the board) puts the real numbers back.
  let ghosted = [];
  function ghostClear() {
    ghosted.forEach(function (g) { g(); }); ghosted = [];
  }
  // "Then you could no longer pay for: ..." : what this pick would use up that another tab was counting on.
  function crowdLine(extra) {
    if (!extra || !extra.type || !ui.panel || ui.panel.hidden) return;
    let out = []; try { out = DolPlay.crowdsOut(extra); } catch (x) { out = []; }
    if (!out.length) return;
    const names = out.slice(0, 3).map(function (x) { return orderLabel(x.order); });
    const p = el("p", "bd-crowd", "Then you could no longer pay for: " + names.join(", ") + (out.length > 3 ? " and " + (out.length - 3) + " more" : "") + ".");
    ui.panel.appendChild(p); ghosted.push(function () { if (p.parentNode) p.parentNode.removeChild(p); });
  }
  function ghostShow(extra, added) {
    ghostClear();
    if (!added) crowdLine(extra);
    if (!extra || !bar || bar.hidden) return;
    let g = null; try { g = DolPlay.ghost(extra, added); } catch (x) { g = null; }
    if (!g || !g.ok) return;
    const set = function (id, a, b, fmtv) {
      const item = bar.querySelector('[data-res="' + id + '"]'); if (!item) return;
      const value = item.querySelector("b"), was = value.textContent;
      value.textContent = fmtv(a) + " \u2192 " + fmtv(b); item.classList.add("ghost", b > a ? "gup" : "gdown");
      ghosted.push(function () { value.textContent = was; item.classList.remove("ghost", "gup", "gdown"); });
    };
    const one = function (v) { return fm(Math.round(v * 10) / 10); };
    const moved = function (a, b) { return Math.abs(a - b) >= 0.05 && one(a) !== one(b); };
    if (moved(g.without.coin, g.with.coin)) set("coin", g.without.coin, g.with.coin, one);
    Object.keys(g.with.goods).forEach(function (k) {
      const a = g.without.goods[k].end, b = g.with.goods[k].end;
      if (moved(a, b)) set(k === "cash" ? "tobacco" : k, a, b, one);
    });
    if (Math.abs(g.with.people - g.without.people) >= 50) set("people", g.without.people, g.with.people, function (v) { return NUM_FMT.format(Math.round(v)); });
    if (ghosted.length) {
      const tag = el("span", "resghost", "at year's end"); bar.appendChild(tag);
      ghosted.push(function () { if (tag.parentNode) tag.parentNode.removeChild(tag); });
    }
    const meter = ui.panel && !ui.panel.hidden ? ui.panel.querySelector(".bd-meter[data-meter]") : null;
    if (meter) {
      const key = meter.dataset.meter, a = g.without[key], b = g.with[key];
      if (a != null && moved(a, b)) {
        const mark = el("u", "ghostmark"); mark.style.left = DolBoard.meterAt(b, +meter.dataset.min, +meter.dataset.max) + "%";
        meter.querySelector(".bd-bar").appendChild(mark);
        const note = meter.querySelector(".bd-mhead span"), was = note.textContent; note.textContent = "At year's end: " + one(a) + " \u2192 " + one(b);
        ghosted.push(function () { note.textContent = was; if (mark.parentNode) mark.parentNode.removeChild(mark); });
      }
    }
  }
  function refreshBar() {
    if (!bar) return;
    ghosted = [];
    const e = playing ? eco() : null; lastEco = e;
    bar.hidden = !e;
    if (!e) { barTag.hidden = true; return; }
    bar.textContent = "";
    const items = [{ id: "coin", name: "Coin", icon: "coin", value: fm(e.coin.left), last: e.coin.last, low: e.coin.left < 0 }];
    // a good's arrow looks ahead: more or less in store after this year than now
    e.goods.forEach(function (g) { if (g.shown != null && !g.never) items.push({ id: g.id, name: g.name, icon: g.icon, value: fm(g.shown), next: g.end != null ? g.end - g.shown : null, low: g.shown < 0 }); });
    // THE ONE SHARED POT: what is left of what you had, with a coloured block for each part that spent some.
    let pot = null; try { pot = DolPlay.pot(); } catch (x) { pot = null; }
    lastPot = pot;
    if (pot) items.forEach(function (it) { const r = pot[potKey(it.id)]; if (r && r.by.length) { it.value = fm(Math.round(r.left * 10) / 10) + " / " + fm(Math.round(r.had * 10) / 10); it.pot = r; it.low = r.left < -0.001; } });
    items.push({ id: "people", name: "People", icon: "people", value: NUM_FMT.format(Math.round(e.people.now)), last: e.people.last });
    items.forEach(function (it) {
      const b = el("button", "resitem" + (it.low ? " low" : "") + (pinned === it.id ? " pinned" : "")); b.type = "button"; b.dataset.res = it.id;
      b.setAttribute("aria-label", it.name + " " + it.value + ". Open it.");
      b.appendChild(iconEl(it.icon, 20)); b.appendChild(el("span", "rlab", it.name)); b.appendChild(el("b", null, it.value));
      if (it.id !== "coin" && it.id !== "people") b.dataset.good = potKey(it.id);
      const a = it.next !== undefined ? arrowEl(it.next, "Next year: ") : arrowEl(it.last); if (a) b.appendChild(a);
      if (it.pot) {
        const blocks = el("span", "potbar"), by = {};
        it.pot.by.forEach(function (x) { by[x.place] = (by[x.place] || 0) + x.amount; });
        Object.keys(by).forEach(function (k) { const seg = el("i", "pot-" + k); seg.style.width = Math.max(8, Math.min(100, 100 * by[k] / Math.max(it.pot.had, 0.01))) + "%"; blocks.appendChild(seg); });
        b.appendChild(blocks);
      }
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
    badge.appendChild(el("small", "sbmore", (gain != null ? (gain >= 0 ? "+" : "\u2212") + num(Math.abs(Math.round(gain * 10) / 10)) + " pts" : "Overview \u25b8")));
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
    if (o.type === "power") {
      if (o.route) return goodWord(o.route) + " route";
      const road = DolRules.ROADS.filter(function (r) { return r.id === o.road; })[0];
      return road ? road.name.replace(" and Works", "") : "Power";
    }
    return "";
  }
  function iconEl(kind, px) { return typeof DolMarkers !== "undefined" ? DolMarkers.icon(kind, px) : el("span", "dolicon"); }

  function slotEl(o, index, cost) {
    const s = el("div", "tslot full" + (o.type === "mission" ? " mission" : ""));
    s.appendChild(iconEl(orderIconKind(o), 22));
    const t = el("div", "tinfo");
    t.appendChild(el("b", null, o.type === "invest" ? (SECTOR_SHORT[o.sector] || o.sector) : o.type === "job" && typeof DolActions !== "undefined" ? DolActions.jobName(o.job) : (ORDER_SHORT[o.type] || o.type)));
    const sub = el("span", "tsub"); const where = orderWhere(o);
    if (where) sub.appendChild(el("span", "tw", where));
    sub.appendChild(el("em", null, cost > 0 ? price(cost) + " Coin" : "Free"));
    t.appendChild(sub);
    s.appendChild(t);
    s.title = orderLabel(o) + (cost > 0 ? ", " + price(cost) + " Coin" : ", free");
    const x = button("\u00d7", "tx", function (e) { e.stopPropagation(); const rm = removeDraftOrder(index); notice = (rm && rm.note) || ""; rerender(); });
    x.setAttribute("aria-label", "Remove this order: " + orderLabel(o)); x.title = "Remove this order";
    keyed(x, "slot-x:" + index);
    s.appendChild(x);
    return s;
  }
  function ordersWord(used) { return used.slots ? used.used + " of " + used.slots + (used.slots === 1 ? " Extra hand used" : " Extra hands used") : "One pick in each tab"; }
  function openSlot() { const r = addDraftOrder({ type: "slot" }); notice = r && r.ok === false ? (r.errors || []).join(" ") : ""; rerender(); }
  // Nothing picked yet: one card that says where to start.
  function emptySlot() {
    const s = el("button", "tslot empty"); s.type = "button";
    s.appendChild(el("span", "tplus", "+"));
    s.appendChild(el("small", null, "pick"));
    s.title = "No picks yet. Open a place on the bar below: each tab takes one pick a year, all paid from your one storehouse and chest.";
    s.setAttribute("aria-label", s.title);
    s.addEventListener("click", function () { showScreen("desk-letters"); });
    return s;
  }
  // A shut Extra hand says what would open it: first a Secret Mission deed, then a price in Coin. Only the next one can be bought.
  function lockedSlot(info, first, coinLeft) {
    const can = first && info.met && coinLeft >= info.cost - 0.001;
    const s = el("button", "tslot empty locked" + (can ? " buy" : "")); s.type = "button";
    const words = info.met && first ? "Open: " + price(info.cost) + " Coin" : "Mission deed";
    s.appendChild(el("b", null, "Extra hand"));
    s.appendChild(el("small", null, words));
    const deed = typeof DolActions !== "undefined" && DolActions.rungDeed ? DolActions.rungDeed({ deed: "Needs " + info.deed }) : info.deed;
    s.title = can ? "Open an Extra hand for good, for " + price(info.cost) + " Coin: one more pick a year, in any tab. It works this year."
      : "An Extra hand (one more pick a year): " + deed + " (so far " + info.progress + "), then pay " + price(info.cost) + " Coin." + (first && info.met ? " You need more Coin." : "");
    s.setAttribute("aria-label", s.title);
    if (!can) s.setAttribute("aria-disabled", "true");
    keyed(s, "slot:" + info.slot);
    s.addEventListener("click", function () { if (can) openSlot(); else { notice = s.title; rerender(); } });
    return s;
  }
  // One card per pick, then the next Extra hand you could open.
  function fillSlots(box, draft, legal, used, coinLeft) {
    let n = 0;
    draft.list.forEach(function (o, i) { if (o.type === "slot") return; const e = slotEl(o, i, costOf(o, legal)); if (!n++) e.setAttribute("data-tut", "tray-slot"); box.appendChild(e); });
    if (!n) { const e = emptySlot(); e.setAttribute("data-tut", "tray-slot"); box.appendChild(e); }
    if (used.locked.length && DolPlay.tabShown("mission", "slots")) box.appendChild(lockedSlot(used.locked[0], true, coinLeft));
  }

  // What needs you in each place, for the little red counts: unread letters, trouble, and not being able to pay.
  function placeNeeds(chk, coin, yearEnd) {
    const out = {};
    const add = function (key, n, why) { const x = out[key] || (out[key] = { n: 0, why: [] }); x.n += n; x.why.push(why); };
    if (typeof DolActions !== "undefined" && DolActions.events) DolActions.events().forEach(function (t) { add(t.desk, 1, "Trouble: " + t.name); });
    const cost = chk && typeof chk.cost === "number" ? chk.cost : 0;
    if (cost > coin + 0.001) add("treasury", 1, "Your orders cost more than you have");
    else if (yearEnd != null && yearEnd < -0.001) add("treasury", 1, "You cannot pay this year's bills");
    else if (chk && chk.ok === false) add("trade", 1, "Something is wrong with your orders");
    return out;
  }
  function uiZoom() { try { return parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--ui-zoom")) || 1; } catch (e) { return 1; } }
  // The boards, cards and buttons stop above the bar, whatever its height: CSS reads --bar-h.
  function measureBar() {
    if (!tray || tray.hidden || !tray.offsetHeight) return;
    const root = document.documentElement;
    if (root && root.style && root.style.setProperty) root.style.setProperty("--bar-h", Math.round((window.innerHeight - tray.getBoundingClientRect().top) / uiZoom()) + "px");
  }

  function refreshTray() {
    if (!tray) return;
    tray.hidden = !playing || !DolPlay || (typeof DolPlay.player === "function" && !safePlayer());
    if (tray.hidden) {
      openId = null; if (ui.panel) ui.panel.hidden = true;
      [badge, bar, barTag, scorebar, mainTab].forEach(function (n) { if (n) n.hidden = true; }); markOpen();
      if (typeof DolMat !== "undefined") DolMat.refresh(); if (typeof DolBoard !== "undefined") DolBoard.refreshPosts(); return;
    }
    const m = DolPlay.meters(), chk = DolPlay.check(), draft = DolPlay.draft();
    const had = tray.contains(document.activeElement) && document.activeElement.dataset ? document.activeElement.dataset.key : null;
    tray.textContent = "";
    // The slim bar: the eight places, all doors the same size, and End the year. Nothing else.
    const bot = el("div", "trow tbtns");
    const desks = el("div", "tdesks");
    const e = eco(), yearEnd = e && e.coin.end != null ? e.coin.end : null;
    const needs = placeNeeds(chk, m.coin, yearEnd), chosen = chosenByPlace(draft);
    const parts = partsNow();
    DESKS.forEach(function (d) {
      const on = openId === d.key, part = parts[d.key];
      const shut = !!part && part.closed, fresh = !!part && part.fresh > 0;
      const bt = button("", "tbtn tdesk" + (on ? " on" : "") + partClass(part), function () { showScreen("desk-" + d.key); });
      bt.appendChild(iconEl(d.icon, 24)); bt.appendChild(el("span", "tlab", d.name));
      if (shut) bt.appendChild(el("i", "lk-icon tlock"));
      else if (part) bt.appendChild(el("span", "tcount", part.done + "/" + part.total));
      if (fresh) bt.appendChild(el("i", "tspark"));
      const need = needs[d.key];
      if (need) bt.appendChild(el("span", "pbadge", String(need.n)));
      else if (part && part.settled) bt.appendChild(el("span", "pbadge did", "\u2713"));
      keyed(bt, "door:" + d.key);
      bt.setAttribute("data-tut", "desk-" + d.key); bt.title = d.name + ": " + (need ? need.why.join(". ") + "." : d.blurb);
      bt.setAttribute("aria-label", d.name + (shut ? ". Not open yet" : "") + (fresh ? ". Something new" : "") + (need ? ". " + need.why.join(". ") : "")); bt.setAttribute("aria-pressed", on ? "true" : "false");
      desks.appendChild(bt);
    });
    bot.appendChild(desks);
    const end = button("End the year", "tend" + (chk && chk.ok === false ? " warn" : ""), onDone); end.setAttribute("data-tut", "end-year"); keyed(end, "done");
    end.title = chk && chk.ok === false ? "Something is wrong with your orders: open a place to see what" : "Everyone has decided: let the year play out";
    if (Object.keys(parts).some(function (k) { return !parts[k].settled; })) {
      const rest = button("Carry on with the rest", "tbtn trest", function () { DolPlay.carryOnRest(); hide(); changed(); });
      rest.title = "Mark every part done. Your picks and laws stay as they are."; keyed(rest, "rest"); bot.appendChild(rest);
    }
    bot.appendChild(end);
    tray.appendChild(bot);
    if (had) { const again = Array.from(tray.querySelectorAll("[data-key]")).find(function (n) { return n.dataset.key === had; }); if (again) again.focus({ preventScroll: true }); }
    measureBar();
    refreshCouncil();
    refreshStandings();
    refreshScores();
    refreshBar();
    if (!openId) renderHome();
    markOpen();
    if (typeof DolMat !== "undefined") DolMat.refresh();
    if (typeof DolBoard !== "undefined") DolBoard.refreshPosts();
  }

  function partsNow() { const out = {}; try { DolPlay.tabState().forEach(function (x) { out[x.id] = x; }); } catch (x) { /* no game yet */ } return out; }
  function partClass(part) { return !part ? "" : part.settled ? " settled" : part.started ? " started" : ""; }
  // What you have chosen so far this year, sorted onto the eight places: { key: [labels] }. Orders first, then laws you changed.
  function chosenByPlace(draft) {
    const out = {}, add = function (k, label) { (out[k] = out[k] || []).push(label); };
    let acts = [];
    if (draft.list.some(function (o) { return o.type === "act"; })) acts = actionsFor("colony", {}).filter(function (e) { return e.order && e.order.type === "act"; });
    draft.list.forEach(function (o) {
      if (o.type === "slot") { add("mission", "An Extra hand"); return; }
      const a = o.type === "act" ? acts.filter(function (e) { return e.order.act === o.act; })[0] : null;
      let k = a ? deskOfEntry(a) : deskOfEntry({ order: o });
      if (o.type === "power") { const road = DolRules.ROADS.filter(function (r) { return r.id === o.road; })[0]; if (road && DESK_BY_KEY[road.desk]) k = road.desk; }
      add(k, o.type === "invest" ? (SECTOR_SHORT[o.sector] || o.sector) : orderLabel(o));
    });
    Object.keys(draft.pol || {}).forEach(function (key) {
      if (key === "focus") return;
      const lab = POLICY_LABELS[key], opt = lab && lab.options[draft.pol[key]];
      add(LAW_DESK[key] || "assembly", lab ? lab.name.split(":")[0] + ": " + (opt || draft.pol[key]) : key);
    });
    return out;
  }

  // THIS YEAR: what the main panel shows while no place is open. The year, what Britain is doing, the eight places, your orders,
  // your Council and the three goals. Every order and Coin figure the old tray showed is here.
  function renderHome() {
    const p = ui.panel; if (!p) return;
    const show = !!tray && !tray.hidden && !folded;
    if (mainTab) mainTab.hidden = !folded || !tray || tray.hidden;
    if (!show) { p.hidden = true; p.textContent = ""; p.classList.remove("home"); return; }
    const legal = DolPlay.legal(), m = DolPlay.meters(), chk = DolPlay.check(), used = m.orders, draft = DolPlay.draft();
    const cost = chk && typeof chk.cost === "number" ? chk.cost : 0;
    const old = p.classList.contains("home") ? p.querySelector(".bd-body") : null, keep = old ? old.scrollTop : 0;
    const had = p.contains(document.activeElement) && document.activeElement.dataset ? document.activeElement.dataset.key : null;
    p.hidden = false; p.textContent = ""; p.classList.add("home"); delete p.dataset.board;
    p.setAttribute("data-tut", "this-year"); p.setAttribute("aria-label", "This year");
    const head = el("div", "bd-head"), titles = el("div", "bd-titles");
    titles.appendChild(el("h2", null, "This Year, " + DolPlay.year()));
    let br = null; try { br = DolPlay.britain(); } catch (x) { br = null; }
    if (br && br.headline) titles.appendChild(el("p", "bd-q", br.headline));
    head.appendChild(titles);
    const btns = el("div", "bd-btns");
    const fold = button("\u00ab", "bd-close", function () { folded = true; refreshTray(); if (hooks.onChange) hooks.onChange(); });
    fold.setAttribute("aria-label", "Fold this panel away"); fold.title = "Fold this panel away"; keyed(fold, "fold"); btns.appendChild(fold);
    head.appendChild(btns); p.appendChild(head);
    const body = el("div", "dbody bd-body");
    if (typeof DolJuice !== "undefined") body.appendChild(DolJuice.row());
    // the eight places, as a checklist
    const chosen = chosenByPlace(draft), e = eco(), needs = placeNeeds(chk, m.coin, e && e.coin.end != null ? e.coin.end : null);
    const grid = el("div", "hm-parts");
    const parts = partsNow();
    DESKS.forEach(function (d) {
      const list = chosen[d.key] || [], need = needs[d.key], part = parts[d.key];
      const b = keyed(button("", "hm-part" + partClass(part) + (need ? " need" : ""), function () { showDecisions(d.key); }), "home:" + d.key);
      const shut = !!part && part.closed, fresh = !!part && part.fresh > 0;
      let key1 = null; if (shut) { try { key1 = DolPlay.unlocks(d.key)[0] || null; } catch (x) { key1 = null; } }
      b.appendChild(iconEl(d.icon, 22));
      const words = el("span", "hm-words"); words.appendChild(el("b", null, d.name));
      words.appendChild(el("span", "hm-state", need ? need.why[0] : shut ? "To open: " + (key1 ? key1.goWord || key1.hint.replace(/\.$/, "") : "") : fresh ? "New things have opened" : (part ? part.done + " of " + part.total + " \u00b7 " : "") + (list.length ? list[0] + (list.length > 1 ? " +" + (list.length - 1) : "") : part && part.settled ? "Settled" : "No pick yet")));
      b.appendChild(words);
      b.appendChild(el("i", need ? "hm-mark" : shut ? "lk-icon hm-mark" : fresh ? "tspark hm-mark" : "hm-mark", need ? "!" : shut || fresh ? "" : part && part.settled ? "\u2713" : "\u203a"));
      b.title = d.name + ": " + (need ? need.why.join(". ") : shut ? "Not open yet." : list.length ? list.join(", ") : d.blurb);
      grid.appendChild(b);
    });
    body.appendChild(grid);
    // this year's orders (the old tray): what is chosen, the open and shut slots, and the Coin left
    const orders = el("section", "hm-box hm-orders"); orders.setAttribute("data-tut", "tray");
    const oh = el("div", "hm-head"); oh.appendChild(el("h4", null, "This year's picks")); oh.appendChild(el("span", "hm-count", ordersWord(used))); orders.appendChild(oh);
    const slots = el("div", "tslots");
    fillSlots(slots, draft, legal, used, m.coin - cost);
    orders.appendChild(slots);
    const yearEnd = e && e.coin.end != null ? e.coin.end : null;
    const coin = el("div", "tcoin" + (cost > m.coin + 0.001 ? " bad" : "")); coin.setAttribute("data-tut", "coin");
    coin.appendChild(el("span", "tclab", "Coin after orders")); coin.appendChild(el("b", null, num(m.coin - cost)));
    coin.title = "Coin " + num(m.coin) + " in the chest, orders cost " + num(cost) + (yearEnd != null ? ". At year's end about " + fm(yearEnd) : "") + ". Open the Treasury's books.";
    coin.setAttribute("role", "button"); coin.tabIndex = 0; keyed(coin, "coin");
    coin.addEventListener("click", function () { openRes("coin"); });
    coin.addEventListener("keydown", function (ev) { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); openRes("coin"); } });
    orders.appendChild(coin);
    if (notice) { const n = el("p", "tnotice", notice); n.setAttribute("role", "status"); orders.appendChild(n); }
    body.appendChild(orders);
    // your Council, then the three goals (the goals also show in the top strip, so they are what may sit below the fold)
    if (council && !council.hidden) body.appendChild(council);
    let g = null; try { g = DolPlay.goals(); } catch (x) { g = null; }
    if (g && g.list.length) {
      const box = el("section", "hm-box hm-goals");
      const gh = el("div", "hm-head"); gh.appendChild(el("h4", null, "Goals")); gh.appendChild(el("span", "hm-count", "\u2605 " + g.stars + " won")); box.appendChild(gh);
      g.list.forEach(function (x, i) {
        const b = keyed(button("", "hm-goal" + (x.onTrack ? " on" : ""), function () { if (x.onTrack || !x.desk) { if (typeof DolMat !== "undefined") DolMat.open(); } else showDecisions(x.desk); }), "goal:" + i);
        b.appendChild(el("i", null, x.onTrack ? "\u2713" : "\u2606")); if (x.pile) b.appendChild(DolBoard.pileIcon(x.pile, 15)); b.appendChild(el("span", null, x.text));
        b.title = x.onTrack ? "On track with this year's orders." : x.how;
        box.appendChild(b);
      });
      body.appendChild(box);
    }
    p.appendChild(body);
    body.scrollTop = keep;
    if (had) { const again = Array.from(p.querySelectorAll("[data-key]")).find(function (n) { return n.dataset.key === had; }); if (again) again.focus({ preventScroll: true }); }
    if (typeof DolJuice !== "undefined") DolJuice.tray(orders, draft, cost);
  }

  // THE SCORE STRIP: seven piles, each with a bar showing where you sit between the last and the first colony, your place in it,
  // then your place overall and this year's goals. Read-only numbers from DolPlay.standings() and goals().
  const PILES = [
    ["wealth", "Wealth", "coin", "Coin, goods and what your buildings are worth."],
    ["people", "People", "people", "How many people live in your colony, and how they fare."],
    ["service", "Service", "muster", "What your colony has done for the common cause."],
    ["influence", "Influence", "unity", "Leaders, schools and friends in the other colonies."],
    ["mission", "Mission", "mission", "Steps on your secret Mission."],
    ["crown", "Crown", "britain", "How much the King likes you. What counts most can change with how the vote of 1776 goes."],
    ["defense", "Defense", "militia", "How ready your militia is. What counts most can change with how the vote of 1776 goes."]
  ];
  function refreshScores() {
    if (!scorebar) return;
    let st = null; try { st = playing ? DolPlay.standings() : null; } catch (e) { st = null; }
    scorebar.hidden = !st;
    if (!st) return;
    let sb = null; try { sb = DolPlay.scoreboard(); } catch (e) { sb = null; }
    const ranked = !sb || sb.ranked;
    scorebar.textContent = "";
    const piles = el("div", "sc-piles"); piles.setAttribute("data-tut", "score-piles");
    PILES.forEach(function (def) {
      const id = def[0], mine = st.rows.filter(function (r) { return r.you; })[0];
      const vals = st.rows.map(function (r) { return r[id] || 0; }), lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals);
      const place = DolBoard.pileRank(st.rows, id), at = hi - lo > 1e-9 ? 100 * ((mine[id] || 0) - lo) / (hi - lo) : 50;
      const b = button("", "sc-pile", openOverview); b.dataset.pile = id;
      b.appendChild(iconEl(def[2], 18));
      const mid = el("span", "sc-mid"), top = el("span", "sc-top");
      top.appendChild(el("span", "sc-lab", def[1])); top.appendChild(el("b", "sc-rank", ranked && place ? ordinal(place) : "\u2013"));
      mid.appendChild(top);
      const barEl = el("span", "sc-bar"), mark = el("i"); mark.style.left = at + "%"; barEl.appendChild(mark); mid.appendChild(barEl);
      b.appendChild(mid);
      const words = def[1] + ": " + (ranked && place ? ordinal(place) + " of " + st.rows.length + ". " : "") + def[3];
      b.dataset.tip = def[1] + (ranked && place ? ", " + ordinal(place) + " of " + st.rows.length : ""); b.dataset.tipText = def[3]; b.setAttribute("aria-label", words);
      piles.appendChild(b);
    });
    scorebar.appendChild(piles);
    if (badge) scorebar.appendChild(badge);
    let g = null; try { g = DolPlay.goals(); } catch (e) { g = null; }
    if (g && g.list.length) {
      const box = el("div", "sc-goals"); box.setAttribute("data-tut", "score-goals");
      g.list.forEach(function (x) {
        const b = button("", "sc-goal" + (x.onTrack ? " on" : ""), function () { if (typeof DolMat !== "undefined") DolMat.open(); });
        b.appendChild(el("i", null, x.onTrack ? "\u2713" : "\u2606")); if (x.pile) b.appendChild(DolBoard.pileIcon(x.pile, 15)); b.appendChild(el("span", null, x.text));
        b.title = x.text + ". " + (x.onTrack ? "On track with this year's orders." : x.how); b.setAttribute("aria-label", b.title);
        box.appendChild(b);
      });
      scorebar.appendChild(box);
    }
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
  // Open one of the eight places: "desk-treasury", "desk-trade", "desk-people", "desk-assembly", "desk-letters", "desk-militia", "desk-frontier", "desk-mission".
  // The old names still work: "assembly" and "policies" open The Assembly, "ledger" and "orders" open Trade and Works, "letters" and "britain"
  // open Letters. Asking for the desk already open closes it.
  function showScreen(id) {
    const k = deskKeyOf(id);
    if (!k) return;
    if (openId === k && ui.panel && !ui.panel.hidden) { hide(); return; }
    showDecisions(k);
  }
  // Open a board on a certain tab (and, in the storehouse, a certain good's page).
  function showBoard(key, tab, good) {
    if (tab) boardTab[key] = tab;
    scrollReset = true;
    showDecisions(key);
    if (good) { goodOpen = good; renderPanel(); }      // after showDecisions, which forgets the chosen good when it changes boards
  }
  function showDecisions(which) {
    closeCard();
    const k = deskKeyOf(which);
    if (k && k !== desk) { notice = ""; scrollReset = true; goodOpen = null; }
    if (k) desk = k;
    if (DolPlay.isOver()) { showEnding(); return; }
    // A town card sits where the board does, so it gives way. On a narrow screen the board and a letter share the same space.
    const kind = openCardKind();
    if (kind && (kind === "town" || kind === "building" || window.innerWidth <= 900)) DolCards.close();
    const prev = openId;
    if (prev && prev !== desk) { seePart(prev); emitScreen("close", prev); }
    if (prev !== desk) delete pickCache[desk];      // Randolph's pick is worked out afresh each time a desk opens
    openId = desk; ui.panel.hidden = false; renderPanel(); markOpen(); refreshTray();
    if (prev !== desk) emitScreen("open", desk);
  }
  function openCardKind() { const c = typeof DolCards !== "undefined" && document.querySelector ? document.querySelector(".dolcard") : null; return c && !c.hidden ? c.dataset.kind : null; }
  // Close the open place: the main panel goes back to This Year (or stays folded away).
  function hide() {
    tipHide();
    const k = openId; openId = null;
    seePart(k);      // you have now looked at what was new there
    if (ui.panel) { ui.panel.textContent = ""; ui.panel.hidden = true; ui.panel.classList.remove("home"); }
    wide = false; notice = "";
    if (k) emitScreen("close", k);
    refreshTray();
  }
  // Show This Year: close any place, and unfold the panel.
  function showHome() { folded = false; if (openId) hide(); else refreshTray(); if (hooks.onChange) hooks.onChange(); }
  // Redraw the tray and the Council row (the name is kept from the old Decisions chip, which the tray replaces).
  function refreshChip() { refreshTray(); }
  function setPlaying(on) { playing = !!on; refreshTray(); }
  // True while the decisions panel or any card (what changed, vote, ending) is on screen; game.js uses it to leave the keyboard alone.
  function isDecisionsOpen() { return !!openId && !!ui.panel && !ui.panel.hidden; }
  function isOpen() { return isDecisionsOpen() || (!!ui.modal && !ui.modal.hidden); }
  function isCardOpen() { return !!ui.modal && !ui.modal.hidden; }
  function setTrayHidden(on) { if (typeof DolMat !== "undefined") setTimeout(DolMat.refresh, 0); [tray, scorebar, mainTab, ui.panel, bar].forEach(function (n) { if (n) n.classList.toggle("away", !!on); }); if (typeof DolBoard !== "undefined") DolBoard.refreshPosts(); }

  globalThis.DolPanels = { init: init, showBoard: showBoard, resultInto: resultInto, showDecisions: showDecisions, showScreen: showScreen, hide: hide, showChanged: showChanged, showEnding: showEnding, refreshChip: refreshChip,
    refreshTray: refreshTray, showHome: showHome, refreshOpen: function () { if (openId && ui.panel && !ui.panel.hidden) renderPanel(); }, setPlaying: setPlaying, setTrayHidden: setTrayHidden, isOpen: isOpen, isCardOpen: isCardOpen, isDecisionsOpen: isDecisionsOpen,
    _groupBuilds: groupBuilds, _pickTown: pickTown,
    openScreenId: function () { if (!(ui.panel && !ui.panel.hidden && openId)) return null; const d = DESK_BY_KEY[openId]; return d.legacy || "desk-" + openId; } };
})();

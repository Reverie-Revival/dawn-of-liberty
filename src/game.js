// DAWN OF LIBERTY: the page. Title screen, controls, side panel and the link to the map.
// (The map drawing lives in map.js, the towns in town.js, the facts in data.js and geo.js.)
//
// Numbered sections: 1 settings, 2 game data, 3 canvas setup, 4 game state, 5 input, 6 update (what actions do),
// 7 draw (what the screen shows), 8 helpers and start-up.
// Nothing runs on a timer: the map redraws only when something changes (a drag, a zoom, a click, an animation).
(function () {
  "use strict";
  const T13 = globalThis.T13;

  // ---- 1. Settings ------------------------------------------------------------------------------------------
  const SAVE_KEY = "dawn-of-liberty-colony";   // the chosen colony (saved with GameKit)
  const MAX_TEST_YEARS = 14;            // the ?years=N test option never plays more than this many years
  const WHEEL_SPEED = 0.0016;           // how fast the mouse wheel zooms
  const PINCH_WHEEL_SPEED = 0.012;      // laptop trackpads send pinches as wheel events with Ctrl held
  const ARROW_STEP = 0.12;              // arrow keys move the map by this fraction of the screen
  const DOUBLE_TAP_MS = 380;
  const DOUBLE_TAP_PX = 28;
  const TAP_MOVE_PX = 6;                // a press that moves less than this is a click, not a drag
  const TOP_BAR_PX = 54;

  // ---- 2. Game data ------------------------------------------------------------------------------------------------
  // The colonies, towns and neighbours are tables in data.js. Level names for the buttons:
  const LEVEL_NAMES = { 1: "The Colonies", 2: "Colony", 3: "Town" };

  // ---- 3. Canvas setup -----------------------------------------------------------------------------------------------
  const canvas = document.getElementById("map");
  const map = T13.createMap(canvas, { onViewChange: onViewChange });
  const ui = {
    topbar: document.getElementById("topbar"), title: document.getElementById("title"), cards: document.getElementById("cards"),
    panel: document.getElementById("panel"), panelBody: document.getElementById("panelBody"), jumpList: document.getElementById("jumpList"),
    year: document.getElementById("yearLabel"), colonyName: document.getElementById("colonyName"), colonyDot: document.getElementById("colonyDot"),
    zoomBtns: document.getElementById("zoomBtns"), tip: document.getElementById("tip"),
  };

  // ---- 4. Game state ---------------------------------------------------------------------------------------------------
  const state = {
    screen: "title",       // "title" or "map"
    player: null,          // the colony id you chose
    selected: null,        // { type: "colony" | "town" | "neighbour" | "reserve", id }
    year: T13.YEAR_START,  // the game year; once a game is running it always comes from DolPlay
    pops: {},              // town id -> people living there now (starts from data.js; DolPlay.allTownPeople() replaces it each year)
    level: 1,
  };
  T13.TOWNS.forEach(function (t) { state.pops[t.id] = t.pop; });
  // Fog of the map (drawing only for now): how much of each colony the player may see. Everything is "seen" unless the test
  // switch is on. The real rules arrive with the game engine; T13.sampleFog (data.js) is the sample rule used by the test switch.
  const visibility = {};
  T13.COLONIES.forEach(function (c) { visibility[c.id] = "seen"; });
  function visibilityOf(colonyId) { return visibility[colonyId] || "seen"; }
  state.fog = false;
  map.view.pops = state.pops;

  // ---- 5. Input ----------------------------------------------------------------------------------------------------------
  const pointers = new Map();     // active touches / mouse buttons: id -> { x, y }
  let dragInfo = null;            // the current one-finger drag: start point, total movement, recent speed
  let pinchInfo = null;
  let lastTap = { t: 0, x: 0, y: 0 };

  function localPoint(e) { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }

  canvas.addEventListener("pointerdown", function (e) {
    canvas.setPointerCapture && canvas.setPointerCapture(e.pointerId);
    const p = localPoint(e);
    pointers.set(e.pointerId, p);
    map.stopMotion();
    closeJump(); hideTip();
    if (pointers.size === 1) dragInfo = { touch: e.pointerType === "touch" || e.pointerType === "pen", startX: p.x, startY: p.y, moved: 0, lastX: p.x, lastY: p.y, lastT: performance.now(), vx: 0, vy: 0, button: e.button };
    else if (pointers.size === 2) {
      const pts = Array.from(pointers.values());
      pinchInfo = { dist: Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y), mx: (pts[0].x + pts[1].x) / 2, my: (pts[0].y + pts[1].y) / 2 };
      if (dragInfo) dragInfo.moved = 999; // two fingers: never counts as a tap
    }
  });
  canvas.addEventListener("pointermove", function (e) {
    const p = localPoint(e);
    if (!pointers.has(e.pointerId)) { hoverAt(p.x, p.y, e.clientX, e.clientY, e.pointerType); return; }
    pointers.set(e.pointerId, p);
    if (pointers.size === 2 && pinchInfo) {
      const pts = Array.from(pointers.values());
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y), mx = (pts[0].x + pts[1].x) / 2, my = (pts[0].y + pts[1].y) / 2;
      map.panBy(mx - pinchInfo.mx, my - pinchInfo.my);
      if (dist > 8 && pinchInfo.dist > 8) map.zoomAt(mx, my, dist / pinchInfo.dist);
      pinchInfo.dist = dist; pinchInfo.mx = mx; pinchInfo.my = my;
      return;
    }
    if (dragInfo && pointers.size === 1) {
      const dx = p.x - dragInfo.lastX, dy = p.y - dragInfo.lastY, now = performance.now(), dt = Math.max(1, now - dragInfo.lastT);
      dragInfo.moved += Math.abs(dx) + Math.abs(dy);
      if (dragInfo.moved > TAP_MOVE_PX) { map.view.dragging = true; map.panBy(dx, dy); }
      dragInfo.vx = 0.8 * dragInfo.vx + 0.2 * (dx / dt * 16); dragInfo.vy = 0.8 * dragInfo.vy + 0.2 * (dy / dt * 16);
      dragInfo.lastX = p.x; dragInfo.lastY = p.y; dragInfo.lastT = now;
    }
  });
  function endPointer(e, cancelled) {
    const p = localPoint(e);
    if (map.view.dragging) { map.view.dragging = false; map.requestDraw(); }
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinchInfo = null;
    if (!dragInfo || pointers.size > 0) { if (pointers.size === 0) dragInfo = null; return; }
    const info = dragInfo; dragInfo = null;
    if (cancelled) return;
    const idle = performance.now() - info.lastT;
    if (info.moved <= TAP_MOVE_PX) { handleTap(p.x, p.y, info.touch); return; }
    if (idle < 80) map.fling(info.vx, info.vy);
  }
  canvas.addEventListener("pointerup", function (e) { endPointer(e, false); });
  canvas.addEventListener("pointercancel", function (e) { endPointer(e, true); });
  canvas.addEventListener("pointerleave", function () { if (!pointers.size) { setHover(null); hideTip(); } });

  canvas.addEventListener("wheel", function (e) {
    e.preventDefault();
    const p = localPoint(e);
    let dy = e.deltaY;
    if (e.deltaMode === 1) dy *= 16; else if (e.deltaMode === 2) dy *= 300;
    const amount = clampNum(-dy * (e.ctrlKey ? PINCH_WHEEL_SPEED : WHEEL_SPEED), -0.6, 0.6);
    closeJump();
    map.wheelZoom(p.x, p.y, amount);
  }, { passive: false });
  canvas.addEventListener("contextmenu", function (e) { e.preventDefault(); });

  window.addEventListener("keydown", function (e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key;
    // While the decisions panel or a card is open the keyboard belongs to it: no map moves, no zoom levels.
    // Esc closes the decisions panel only. The what-changed, vote and ending cards close with their own buttons.
    if (DolPanels.isOpen()) { if (k === "Escape" && DolPanels.isDecisionsOpen()) DolPanels.hide(); return; }
    if (k === "+" || k === "=") { zoomStep(1); e.preventDefault(); }
    else if (k === "-" || k === "_") { zoomStep(-1); e.preventDefault(); }
    else if (k === "1" || k === "2" || k === "3") { goLevel(parseInt(k, 10)); }
    else if (k === "Escape") { escape(); }
    else if (k === "ArrowLeft") { map.panBy(window.innerWidth * ARROW_STEP, 0); e.preventDefault(); }
    else if (k === "ArrowRight") { map.panBy(-window.innerWidth * ARROW_STEP, 0); e.preventDefault(); }
    else if (k === "ArrowUp") { map.panBy(0, window.innerHeight * ARROW_STEP); e.preventDefault(); }
    else if (k === "ArrowDown") { map.panBy(0, -window.innerHeight * ARROW_STEP); e.preventDefault(); }
  });
  window.addEventListener("resize", function () { map.resize(); });

  // buttons
  ui.topbar.querySelectorAll(".zoomgroup button").forEach(function (b) { b.addEventListener("click", function () { goLevel(parseInt(b.dataset.level, 10)); }); });
  document.getElementById("btnDecide").addEventListener("click", function () { openDecisions(); });
  document.getElementById("btnContinue").addEventListener("click", function () { continueGame(); });
  document.getElementById("btnFog").addEventListener("click", function () { setFog(!state.fog); });
  document.getElementById("btnJump").addEventListener("click", function (e) { e.stopPropagation(); ui.jumpList.hidden = !ui.jumpList.hidden; });
  document.getElementById("panelClose").addEventListener("click", function () { selectNothing(); });
  document.getElementById("zoomIn").addEventListener("click", function () { zoomStep(1); });
  document.getElementById("zoomOut").addEventListener("click", function () { zoomStep(-1); });
  document.addEventListener("click", function (e) { if (!e.target.closest || !e.target.closest(".jumpwrap")) closeJump(); });

  // ---- 6. Update: what the actions do -----------------------------------------------------------------------------------------
  function clampNum(v, a, b) { return v < a ? a : v > b ? b : v; }
  function closeJump() { ui.jumpList.hidden = true; }

  function setHover(h) {
    const cur = map.view.hover;
    if ((!cur && !h) || (cur && h && cur.type === h.type && cur.id === h.id)) return;
    map.view.hover = h;
    canvas.style.cursor = h && (h.type === "town" || h.type === "colony" || h.type === "building") ? "pointer" : "";
    map.requestDraw();
  }
  // Hovering with a mouse: highlight what is under the pointer, show a small name tag, and turn the cursor into a hand.
  function hoverAt(x, y, cx, cy, pointerType) {
    if (state.screen === "title" || pointerType === "touch") return;
    const h = map.pick(x, y, false);
    const ok = h && (h.type === "town" || h.type === "colony" || h.type === "building");
    setHover(ok ? h : null);
    if (ok) showTip(h, cx, cy); else hideTip();
  }
  function tipText(h) {
    if (h.type === "town") { const t = T13.townById[h.id]; return T13.townTooltip(h.id, visibilityOf(t.colony), state.pops[h.id]) || ""; }
    if (h.type === "colony") return T13.colonyById[h.id].name + (visibilityOf(h.id) === "seen" ? "" : " (" + visibilityOf(h.id) + ")");
    if (h.type === "building") return h.name + " \u00b7 " + T13.townById[h.town].name;
    return "";
  }
  function showTip(h, cx, cy) {
    ui.tip.textContent = tipText(h);
    ui.tip.style.left = Math.min(window.innerWidth - 220, cx + 16) + "px"; ui.tip.style.top = (cy + 18) + "px";
    ui.tip.hidden = false;
  }
  function hideTip() { ui.tip.hidden = true; }

  function handleTap(x, y, touch) {
    const now = performance.now();
    const dbl = now - lastTap.t < DOUBLE_TAP_MS && Math.hypot(x - lastTap.x, y - lastTap.y) < DOUBLE_TAP_PX;
    lastTap = { t: now, x: x, y: y };
    if (dbl) { lastTap.t = 0; zoomInAt(x, y); return; }
    if (state.screen === "title") { return; }
    hideTip();
    const hit = map.pick(x, y, touch);
    if (!hit || hit.type === "reserve" && map.level() === 3) { selectNothing(); return; }
    select(hit);
  }

  // Double-click / double-tap: go one level closer, aimed at what is under the pointer.
  function zoomInAt(x, y) {
    const level = map.level(), hit = map.pick(x, y, true);
    if (level === 1) {
      const colonyId = hit && hit.type === "colony" ? hit.id : hit && hit.type === "town" ? T13.townById[hit.id].colony : null;
      if (colonyId) { map.goColony(colonyId); }
      else map.zoomAt(x, y, 2.2);
    } else if (level === 2) {
      let townId = hit && hit.type === "town" ? hit.id : null;
      if (!townId) {
        const w = map.screenToWorld(x, y);
        townId = nearestTownTo(w[0], w[1]);
      }
      if (townId) { select({ type: "town", id: townId }, true); map.goTown(townId); }
    } else map.zoomAt(x, y, 1.8);
  }
  function nearestTownTo(wx, wy) {
    let best = null, bd = 1e9;
    T13.TOWNS.forEach(function (t) { const p = T13.proj.fwd(t.lon, t.lat), d = Math.hypot(p[0] - wx, p[1] - wy); if (d < bd) { bd = d; best = t.id; } });
    return bd < 0.8 ? best : null;
  }

  function zoomStep(dir) {
    const a = map.worldToScreen(map.cam.x, map.cam.y);
    map.wheelZoom(a[0], a[1], dir * Math.log(1.7));
  }
  function escape() {
    if (state.screen === "title") return;
    if (!ui.jumpList.hidden) { closeJump(); return; }
    const lvl = map.level();
    if (lvl >= 2) goLevel(lvl - 1); else selectNothing();
  }

  // Which colony and town does a "level" button mean right now?
  function focusColony() {
    const s = state.selected;
    if (s && s.type === "colony") return s.id;
    if (s && s.type === "town") return T13.townById[s.id].colony;
    return map.nearestColony() || state.player;
  }
  function goLevel(level) {
    if (state.screen === "title") return;
    const s = state.selected;
    if (level === 1) { map.goAll(); return; }
    const colony = focusColony();
    if (level === 2) { map.goLevel(2, colony); return; }
    let townId = s && s.type === "town" ? s.id : null;
    if (!townId) {
      // the town nearest the middle of the screen, if we are already in a colony; otherwise the capital
      townId = map.level() >= 2 ? nearestTownInColony(colony) : T13.colonyById[colony].capital;
    }
    if (!s || s.type !== "town" || s.id !== townId) select({ type: "town", id: townId }, true);
    map.goLevel(3, colony, townId);
  }
  function nearestTownInColony(colony) {
    const c = map.worldToScreen(map.cam.x, map.cam.y), w = map.screenToWorld(c[0], c[1]);
    let best = null, bd = 1e9;
    T13.townsOf(colony).forEach(function (t) { if (!T13.townInfo(t.id, visibilityOf(colony))) return; const p = T13.proj.fwd(t.lon, t.lat), d = Math.hypot(p[0] - w[0], p[1] - w[1]); if (d < bd) { bd = d; best = t.id; } });
    return best;
  }

  function select(sel, quiet) {
    state.selected = sel;
    map.view.selected = sel;
    // focus: the chosen colony (or the colony of the chosen town) shows in full colour, the rest fade
    map.view.focus = sel.type === "colony" ? sel.id : sel.type === "town" ? T13.townById[sel.id].colony : sel.type === "building" ? T13.townById[sel.town].colony : null;
    map.view.version++;
    if (!quiet) openPanel(sel); else openPanel(sel);
    map.requestDraw();
  }
  function selectNothing() {
    state.selected = null; map.view.selected = null; map.view.focus = null; map.view.version++;
    closePanel();
    map.requestDraw();
  }

  // opts.instant: no fly-in (tests). opts.load: carry on the saved game instead of starting a new one. opts.seed: fixed seed (tests).
  function startGame(colonyId, opts) {
    opts = opts || {};
    if (opts.load) { if (!DolPlay.load()) return false; colonyId = DolPlay.player(); }
    else DolPlay.start(colonyId, opts.seed);
    state.player = colonyId; state.screen = "map";
    map.view.player = colonyId; map.view.titleMode = false;
    GameKit.save.store(SAVE_KEY, colonyId);
    syncFromGame();
    const col = T13.colonyById[colonyId];
    ui.colonyName.textContent = col.name; ui.colonyDot.style.background = col.color;
    ui.title.hidden = true; ui.topbar.hidden = false; ui.zoomBtns.hidden = false;
    document.body.dataset.state = "map";
    map.setInsets({ t: TOP_BAR_PX });
    DolPanels.setPlaying(true);
    if (opts.instant) return true;
    select({ type: "colony", id: colonyId }, true);
    map.goColony(colonyId);
    if (opts.load && DolPlay.isOver()) DolPanels.showEnding();
    return true;
  }
  // A save that cannot be opened is cleared (so it cannot trap the player) and the title screen says so in plain words.
  function continueGame() {
    if (state.screen !== "title") return;
    let ok = false;
    try { ok = startGame(null, { load: true }); } catch (err) { ok = false; }
    if (ok) return;
    DolPlay.clearSave();
    document.getElementById("btnContinue").hidden = true;
    let note = document.getElementById("titleNote");
    if (!note) { note = el("p", "fine"); note.id = "titleNote"; note.setAttribute("role", "status"); ui.cards.parentNode.insertBefore(note, ui.cards); }
    note.textContent = "That saved game could not be opened, so it was cleared. Pick a colony to start a new one.";
  }

  // The game (DolPlay) owns the year and the town sizes. This copies them to the page and redraws, so towns visibly grow.
  function syncFromGame() {
    state.year = DolPlay.year();
    ui.year.textContent = String(state.year);
    const people = DolPlay.allTownPeople();
    Object.keys(people).forEach(function (id) { state.pops[id] = people[id]; });
    map.view.version++;
    if (state.selected) openPanel(state.selected);
    map.requestDraw();
    DolPanels.refreshChip();
  }
  function openDecisions(tab) { if (state.screen !== "map") return; if (DolPlay.isOver()) DolPanels.showEnding(); else DolPanels.showDecisions(tab); }
  // Called by the panels when a year has been resolved.
  function onYearDone() { syncFromGame(); }

  function setFog(on) {
    state.fog = !!on;
    const btn = document.getElementById("btnFog");
    btn.textContent = state.fog ? "Fog of war: ON" : "Fog of war: OFF";
    btn.classList.toggle("on", state.fog);
    map.view.visibility = visibility;
    const apply = function (table) { Object.keys(table).forEach(function (id) { visibility[id] = table[id]; }); map.view.version++; refreshAfterFog(); map.requestDraw(); };
    if (state.fog) { apply(T13.sampleFog(state.player)); map.fadeFog(1, 900); }
    else map.fadeFog(0, 700, function () { apply(T13.sampleFog(null)); map.fadeFog(1, 1); }); // clouds melt away, then everything is "seen" again
  }
  function refreshAfterFog() { // a selection that is now hidden closes; others refresh
    if (!state.selected) return;
    if (state.selected.type === "town" && !T13.townInfo(state.selected.id, visibilityOf(T13.townById[state.selected.id].colony))) selectNothing(); else openPanel(state.selected);
  }

  // ---- 7. Draw: what the screen shows -------------------------------------------------------------------------------------------
  function onViewChange(level) {
    state.level = level;
    ui.topbar.querySelectorAll(".zoomgroup button").forEach(function (b) { b.classList.toggle("on", parseInt(b.dataset.level, 10) === level); });
  }

  // Short notes for the landmark buildings (all stood in 1763).
  const BUILDING_NOTES = {
    "Faneuil Hall": "Faneuil Hall, built in 1742, had a market on the ground floor and a hall for town meetings above.",
    "The State House": "The government of the colony met here to make laws.",
    "The Governor's Palace": "The Governor's Palace was the grand home of the King's governor of Virginia.",
    "City Hall": "City Hall was where New York's city government met and where its courts sat.",
    "The Colony House": "The Colony House was where Rhode Island's assembly met.",
    "Yale College": "Yale College taught young men in New Haven, in a row of brick and wooden buildings.",
    "St. Michael's Church": "St. Michael's Church was finished in 1761, with a tall steeple that ships could see from far out at sea.",
    "The Governor's house": "The royal governor of New Hampshire lived in a fine house in Portsmouth.",
    "The Dutch church": "Albany's old Dutch church shows its Dutch roots: it was the centre of town life for generations.",
  };
  function fmtPeople(n) { return "about " + (n >= 1000 ? Math.round(n / 100) * 100 : Math.round(n / 10) * 10).toLocaleString("en-US"); }
  function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function row(dl, k, v) { dl.appendChild(el("dt", null, k)); dl.appendChild(el("dd", null, v)); }
  function dyk(text) { const d = el("div", "dyk"); d.appendChild(el("b", null, "Did you know?")); d.appendChild(document.createTextNode(text)); return d; }
  function btn(label, fn) { const b = el("button", null, label); b.addEventListener("click", fn); return b; }

  function openPanel(sel) {
    const body = ui.panelBody; body.textContent = "";
    if (!sel) { closePanel(); return; }
    ui.panel.hidden = false;
    setSideInset(true);
    if (sel.type === "colony") {
      const c = T13.colonyById[sel.id], info = T13.colonyInfo(c.id, visibilityOf(c.id));
      const h = el("h3"); const sw = el("span", "swatch"); sw.style.background = info.level === "seen" ? c.color : "#b9b09a"; h.appendChild(sw); h.appendChild(document.createTextNode(c.name)); body.appendChild(h);
      body.appendChild(el("p", "sub", c.region + (c.id === state.player ? " \u00b7 your colony" : "") + (info.level !== "seen" ? " \u00b7 " + info.level : "")));
      const dl = el("dl");
      if (info.founded) row(dl, "Founded", String(info.founded));
      if (info.people) row(dl, "People", fmtPeople(info.people) + " (colony, 1763)");
      row(dl, "Capital", info.capital);
      body.appendChild(dl);
      if (info.didYouKnow) body.appendChild(dyk(info.didYouKnow));
      if (info.note) body.appendChild(el("p", "fogcard", info.note));
      if (info.towns) {
        body.appendChild(el("p", "sub", "Towns:"));
        const list = el("div", "townlist");
        info.towns.forEach(function (t) { list.appendChild(btn(info.level === "rumoured" ? t.name + " (" + t.size + ")" : t.name, function () { select({ type: "town", id: t.id }); map.goTown(t.id); })); });
        body.appendChild(list);
      }
      const acts = el("div", "actions"); acts.appendChild(btn("Zoom to colony", function () { map.goColony(c.id); })); body.appendChild(acts);
    } else if (sel.type === "town") {
      const t = T13.townById[sel.id], c = T13.colonyById[t.colony], pop = state.pops[t.id], info = T13.townInfo(t.id, visibilityOf(t.colony), pop);
      if (!info) { closePanel(); return; } // a hidden town has nothing to show
      const h = el("h3"); const sw = el("span", "swatch"); sw.style.background = info.level === "seen" ? c.color : "#b9b09a"; h.appendChild(sw); h.appendChild(document.createTextNode(t.name)); body.appendChild(h);
      if (info.level === "seen") {
        const kind = pop >= 6000 ? "City" : pop >= 1500 ? "Town" : "Village";
        body.appendChild(el("p", "sub", kind + " in " + c.name + (t.coastal ? " \u00b7 harbour" : t.river ? " \u00b7 river town" : "")));
        const dl = el("dl");
        row(dl, "Founded", String(info.founded)); row(dl, "People", fmtPeople(pop));
        if (info.isCapital) row(dl, "Role", "Capital of " + c.name);
        body.appendChild(dl); body.appendChild(dyk(info.didYouKnow));
      } else {
        body.appendChild(el("p", "sub", (info.size ? "A " + info.size + " place" : "Capital") + " in " + c.name + (info.isCapital ? " \u00b7 capital" : "")));
        body.appendChild(el("p", "fogcard", info.level === "known" ? "We know this is the capital, but little more." : info.note));
      }
      const acts = el("div", "actions");
      acts.appendChild(btn(info.level === "seen" ? "Zoom to town" : "Zoom closer", function () { map.goTown(t.id); }));
      acts.appendChild(btn("Back to colony", function () { select({ type: "colony", id: t.colony }); map.goColony(t.colony); }));
      body.appendChild(acts);
      if (info.level === "seen") body.appendChild(el("p", "fine", "People and dates are approximate and still to be checked against sources."));
    } else if (sel.type === "building") {
      const t = T13.townById[sel.town], info = T13.BUILDING_INFO[sel.kind] || ["Building", ""];
      body.appendChild(el("h3", null, sel.name)); body.appendChild(el("p", "sub", info[0] + " in " + t.name + ", " + T13.colonyById[t.colony].name));
      body.appendChild(dyk(sel.kind === "notable" ? (BUILDING_NOTES[sel.name] || info[1]) : info[1]));
      body.appendChild(el("p", "fine", T13.BUILDING_LATER));
      const acts = el("div", "actions"); acts.appendChild(btn("Back to town", function () { select({ type: "town", id: t.id }); })); body.appendChild(acts);
    } else if (sel.type === "neighbour") {
      const n = T13.neighbourById[sel.id];
      body.appendChild(el("h3", null, n.name)); body.appendChild(el("p", "sub", "Neighbouring land (not one of the thirteen)"));
      body.appendChild(dyk(n.note));
    } else if (sel.type === "reserve") {
      body.appendChild(el("h3", null, "The Indian Reserve")); body.appendChild(el("p", "sub", "Lands west of the Proclamation Line"));
      body.appendChild(dyk(T13.RESERVE_NOTE)); body.appendChild(dyk(T13.LINE_NOTE));
    }
    ui.panel.hidden = false;
    ui.panel.scrollTop = 0;
  }
  function closePanel() { ui.panel.hidden = true; setSideInset(false); }
  // While the side panel is open the map treats that strip as covered, so "zoom to colony" centres in what you can see.
  function setSideInset(open) {
    if (state.screen !== "map") return;
    const wide = window.innerWidth >= 700;
    map.setInsets({ t: TOP_BAR_PX, r: open && wide ? Math.round(ui.panel.getBoundingClientRect().width) + 24 : 0 });
  }

  function buildCards() {
    const saved = GameKit.save.load(SAVE_KEY, null);
    T13.COLONIES.forEach(function (c) {
      const b = el("button", "card" + (c.id === saved ? " last" : ""));
      const sw = el("span", "sw"); sw.style.background = c.color; b.appendChild(sw);
      const t = el("span"); t.appendChild(el("b", null, c.name)); t.appendChild(el("small", null, c.region + " · " + T13.townById[c.capital].name)); b.appendChild(t);
      b.addEventListener("click", function () {
        // A new game replaces the saved one, so ask first; Cancel leaves everything as it was.
        if (DolPlay.hasSave() && !window.confirm("Starting a new game will replace your saved game. Continue?")) return;
        startGame(c.id);
      });
      b.addEventListener("pointerenter", function () { setHover({ type: "colony", id: c.id }); });
      b.addEventListener("pointerleave", function () { setHover(null); });
      b.addEventListener("focus", function () { setHover({ type: "colony", id: c.id }); });
      ui.cards.appendChild(b);
    });
  }
  function buildJumpList() {
    T13.COLONIES.forEach(function (c) {
      const b = el("button"); const sw = el("span", "sw"); sw.style.background = c.color; b.appendChild(sw); b.appendChild(document.createTextNode(c.name));
      b.addEventListener("click", function (e) { e.stopPropagation(); closeJump(); select({ type: "colony", id: c.id }, true); map.goColony(c.id); });
      ui.jumpList.appendChild(b);
    });
  }

  // ---- 8. Helpers and start-up ----------------------------------------------------------------------------------------------------
  // URL options let screenshots and tests skip the title: ?colony=virginia&level=3&town=williamsburg&years=2
  // Extra options: seed=N (fixed game), years=N (play N years with empty orders), decide=1 (open the decisions panel; add tab=orders or tab=britain),
  // changed=1 (show the "what changed" card for the last year played), ending=1 (open the vote screen; add vote=yes to vote yes and see the ending).
  let lastResultForTests = null;
  function boot() {
    const q = new URLSearchParams(location.search);
    DolPanels.init({ onYearDone: onYearDone, onGameEnd: function () { DolPanels.refreshChip(); } });
    buildCards(); buildJumpList();
    document.getElementById("btnContinue").hidden = !DolPlay.hasSave();
    map.resize();
    onViewChange(1);
    const colony = q.get("colony");
    // Test options (years, changed, ending, vote, decide with years) play the game for real, which would autosave over the
    // player's own save. So they switch autosave off first: URL tricks never touch the real save.
    if (["years", "changed", "ending", "vote"].some(function (k) { return q.get(k) !== null; }) || (q.get("decide") !== null && q.get("years") !== null)) DolPlay.setAutosave(false);
    if (colony && T13.colonyById[colony] && q.get("title") !== "1") {
      state.screen = "map";
      startGame(colony, { instant: true, seed: q.get("seed") ? parseInt(q.get("seed"), 10) : undefined });
      // Test helper: play N years with no orders at all (the engine's computer colonies still play), keeping the last result.
      const years = Math.min(MAX_TEST_YEARS, parseInt(q.get("years") || "0", 10) || 0);
      for (let i = 0; i < years && !DolPlay.isOver(); i++) { const r = DolPlay.done(); if (!r.ok) break; lastResultForTests = r; }
      if (years) syncFromGame();
      const level = parseInt(q.get("level") || "2", 10), townId = q.get("town") && T13.townById[q.get("town")] ? q.get("town") : null;
      if (q.get("panel") === "0") selectNothing();
      else if (townId) select({ type: "town", id: townId }, true);
      else select({ type: "colony", id: colony }, true);
      if (level === 1) map.flyTo(map.fitAllTarget(), 0, true);
      else if (level === 3) map.flyTo(map.townTarget(townId || T13.colonyById[colony].capital), 0, true);
      else map.flyTo(map.colonyTarget(colony), 0, true);
      const zoomBy = parseFloat(q.get("zoomby") || "1");
      if (zoomBy > 0 && zoomBy !== 1) map.setView(map.cam.x, map.cam.y, map.cam.z * zoomBy);
    } else {
      // title screen: the whole map sits to the left of the colony cards
      state.screen = "title"; map.view.titleMode = true;
      const right = Math.min(440, window.innerWidth * 0.44);
      map.setInsets({ r: right });
      map.flyTo(map.fitAllTarget(), 0, true);
    }
    if (state.screen === "map") {
      if (q.get("changed") === "1" && lastResultForTests) DolPanels.showChanged(lastResultForTests);
      else if (q.get("ending") === "1") {
        DolPanels.showEnding();
        if (q.get("vote") === "yes") { const yes = document.querySelector("#modalCard .vote.on"); if (yes) yes.click(); } // test: vote yes
      }
      else if (q.get("decide") === "1") openDecisions(q.get("tab"));
    }
    if (q.get("fog") === "1") setFog(true);
    if (q.get("select") && T13.colonyById[q.get("select")]) { select({ type: "colony", id: q.get("select") }, true); }
    map.requestDraw();
  }
  boot();
  // Handy for tests and screenshots.
  T13.page = { map: map, state: state, setFog: setFog, visibility: visibility, startGame: startGame, select: select, goLevel: goLevel };
})();

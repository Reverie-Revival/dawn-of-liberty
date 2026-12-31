// DAWN OF LIBERTY: the page. Title screen, controls, side panel, the link to the map, and the turn flow
// (news of the year -> your colony -> End the year -> a short sweep over your towns -> What happened -> next year's news).
// It also sends most of the events on the message bus (DolBus); the full list is in docs/decisions/2026-12-27-slice-3a-contract.md.
// (The map drawing lives in map.js, the towns in town.js, the facts in data.js and geo.js.)
//
// Numbered sections: 1 settings, 2 game data, 3 canvas setup, 4 game state, 5 input, 6 update (what actions do),
// 7 draw (what the screen shows), 8 helpers and start-up.
// Nothing runs on a timer: the map redraws only when something changes (a drag, a zoom, a click, an animation).
(function () {
  "use strict";
  const T13 = globalThis.T13;

  // ---- 1. Settings ------------------------------------------------------------------------------------------
  const CHANGED_SEEN_KEY = "dawn-of-liberty-changed-seen";   // the last year whose "What happened" card the player closed
  const SAVE_KEY = "dawn-of-liberty-colony";   // the chosen colony (saved with GameKit)
  const MAX_TEST_YEARS = 14;            // the ?years=N test option never plays more than this many years
  const WHEEL_SPEED = 0.0016;           // how fast the mouse wheel zooms
  const PINCH_WHEEL_SPEED = 0.012;      // laptop trackpads send pinches as wheel events with Ctrl held
  const ARROW_STEP = 0.12;              // arrow keys move the map by this fraction of the screen
  const DOUBLE_TAP_MS = 380;
  const DOUBLE_TAP_PX = 28;
  const TAP_MOVE_PX = 6;                // a press that moves less than this is a click, not a drag
  const BAND_GAP_PX = 10;               // breathing room between the colony's free band and the bars, tray and pop-ups around it
  const BAND_BADGE_PX = 26;            // a town badge reaches about this far from its town; all of it must stay inside the band
  const OPENING_MS = 1100;              // a new game shows the colony alone for this long (the fly-in) before the note unfolds
  const BAND_SHEET_SHARE = 0.7;        // a pop-up wider than this share of the screen is a bottom sheet (iPad, phones), not a side panel
  const SWEEP_TOTAL_MS = 4000;          // the end-of-year sweep over your towns takes about this long (skippable)
  const SWEEP_MAX_TOWNS = 6;            // it visits the towns that changed most, no more than this many
  const SWEEP_FLY_SHARE = 0.55;         // of each stop, this share is spent flying there, the rest looking around
  const SWEEP_ZOOM_BOOST = 2.2;         // how much closer than the whole-colony view the sweep looks (stays below street level)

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
  // Safe helpers for the parts other builders wrote (they are all loaded now, but a missing one must never break the map).
  function bus(name, data) { if (typeof DolBus !== "undefined") DolBus.emit(name, data); }
  function have(name) { return typeof globalThis[name] !== "undefined"; }

  // ---- 4. Game state ---------------------------------------------------------------------------------------------------
  const state = {
    screen: "title",       // "title" or "map"
    player: null,          // the colony id you chose
    selected: null,        // { type: "colony" | "town" | "neighbour" | "reserve", id }
    year: T13.YEAR_START,  // the game year; once a game is running it always comes from DolPlay
    pops: {},              // town id -> people living there now (starts from data.js; DolPlay.allTownPeople() replaces it each year)
    level: 1,
    sweeping: false,       // true while the end-of-year sweep runs
    newsOpen: false,       // true while this year has letters not yet read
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
  canvas.addEventListener("pointerleave", function (e) { if (!pointers.size && e.pointerType !== "touch") { setHover(null); hideTip(); } });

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
    if (state.sweeping) { if (k === "Escape" || k === " " || k === "Enter") { skipSweep(); e.preventDefault(); } return; }
    if (k === "Escape" && (e.defaultPrevented || (have("DolCards") && DolCards.isOpen()))) return;   // the card closes itself, and that Escape is used up
    // While the decisions panel or a card is open the keyboard belongs to it: no map moves, no zoom levels.
    // Esc closes the decisions panel only. The what-changed, vote and ending cards close with their own buttons.
    if (have("DolMat") && DolMat.isOpen()) return;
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
  window.addEventListener("resize", function () { map.resize(); checkBand(); });

  // buttons
  ui.topbar.querySelectorAll(".zoomgroup button").forEach(function (b) { b.addEventListener("click", function () { goLevel(parseInt(b.dataset.level, 10)); }); });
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
    canvas.style.cursor = h && (h.type === "town" || h.type === "colony" || h.type === "building" || h.type === "lot") ? "pointer" : "";
    map.requestDraw();
  }
  // Hovering with a mouse: highlight what is under the pointer, show a small name tag, and turn the cursor into a hand.
  function hoverAt(x, y, cx, cy, pointerType) {
    if (state.screen === "title" || pointerType === "touch") return;
    const h = map.pick(x, y, false);
    const ok = h && (h.type === "town" || h.type === "colony" || h.type === "building" || h.type === "lot");
    setHover(ok ? h : null);
    if (ok) showTip(h, cx, cy); else hideTip();
  }
  function tipText(h) {
    if (h.type === "town") { const t = T13.townById[h.id]; return T13.townTooltip(h.id, visibilityOf(t.colony), state.pops[h.id]) || ""; }
    if (h.type === "colony") return T13.colonyById[h.id].name + (visibilityOf(h.id) === "seen" ? "" : " (" + visibilityOf(h.id) + ")");
    if (h.type === "building") return h.name + " \u00b7 " + T13.townById[h.town].name;
    if (h.type === "lot") return h.name;
    return "";
  }
  function showTip(h, cx, cy) {
    ui.tip.textContent = tipText(h);
    ui.tip.style.left = Math.min(window.innerWidth - 220, cx + 16) + "px"; ui.tip.style.top = (cy + 18) + "px";
    ui.tip.hidden = false;
  }
  function hideTip() { ui.tip.hidden = true; }

  // A building or empty lot: the things at street level that open a card. An empty lot or one of your buildings opens its own card. The town hall (meeting house, courthouse) and the
  // town's landmark are where local choices live, so they open the town card.
  function isStreetThing(h) { return !!h && (h.type === "building" || h.type === "lot"); }
  function activateStreetThing(h) {
    const hall = h.type === "building" && !h.sector && (h.kind === "meeting" || h.kind === "courthouse" || h.kind === "notable");
    if (h.type === "lot") openLot(h.town, h.sector); else if (hall) select({ type: "town", id: h.town }); else select(h);
  }
  function openLot(townId, sector) { select({ type: "building", id: sector, sector: sector, town: townId }); }
  // The town card's and lot card's arrows: show the same card for another of your towns (and go there if at street level).
  function flipTown(townId, sector) {
    const street = map.level() === 3;
    if (sector) openLot(townId, sector); else select({ type: "town", id: townId });
    if (street) map.goTown(townId);
  }
  // On a touch screen there is no hover, so the first tap on a building shows its name tag and highlight, and a second tap opens it.
  let primedTap = null;
  function clearPrimed() { if (primedTap) { primedTap = null; setHover(null); hideTip(); } }

  function handleTap(x, y, touch) {
    if (state.screen !== "title" && !state.sweeping && touch && map.level() === 3) {
      const th = map.pick(x, y, true);
      if (isStreetThing(th) && th.type !== "lot") {
        lastTap.t = 0;                                   // two taps here mean "open", not "zoom in"
        if (primedTap === th.id) { clearPrimed(); activateStreetThing(th); return; }
        primedTap = th.id; setHover(th);
        const r = canvas.getBoundingClientRect(); showTip(th, r.left + x, r.top + y);
        return;
      }
    }
    clearPrimed();
    const now = performance.now();
    const dbl = now - lastTap.t < DOUBLE_TAP_MS && Math.hypot(x - lastTap.x, y - lastTap.y) < DOUBLE_TAP_PX;
    lastTap = { t: now, x: x, y: y };
    if (dbl) {
      lastTap.t = 0;
      // The first click already started a fly-in; a second one must not fight it.
      if (!map.isAnimating()) zoomInAt(x, y);
      return;
    }
    if (state.screen === "title") { return; }
    hideTip();
    if (state.sweeping) { skipSweep(); return; }
    const hit = map.pick(x, y, touch), level = map.level();
    if (!hit || hit.type === "reserve" && level === 3) { selectNothing(); return; }
    if (isStreetThing(hit)) { activateStreetThing(hit); return; }
    select(hit);
    // One click flies in: a colony (or a capital badge) at the whole-map level goes to the colony; a town at colony level goes
    // to the street view. The card for what you clicked opens as usual (select does that).
    if (level === 1 && (hit.type === "colony" || hit.type === "town")) map.goColony(hit.type === "colony" ? hit.id : T13.townById[hit.id].colony);
    else if (level === 2 && hit.type === "town") map.goTown(hit.id);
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
    // A quiet select (the game moving the camera itself) shows nothing. A click shows the card for what you clicked.
    if (!quiet) showSelection(sel); else closePanel();
    if (sel.type === "town" && !quiet) bus("town:select", { id: sel.id });
    map.requestDraw();
  }
  // Towns and buildings you built open a card (DolCards). Everything else (colonies, neighbours, old landmarks) uses the old side panel.
  function showSelection(sel) {
    // One pop-up at a time: a town or lot card opened from the map takes the place of an open desk or the player mat.
    if (sel.type === "town" || (sel.type === "building" && sel.sector)) {
      if (typeof DolPanels !== "undefined" && DolPanels.isDecisionsOpen && DolPanels.isDecisionsOpen()) DolPanels.hide();
      if (typeof DolMat !== "undefined" && DolMat.isOpen()) DolMat.close();
    }
    if (sel.type === "town" && have("DolCards") && T13.townById[sel.id]) { closePanel(); DolCards.open({ kind: "town", id: sel.id }); return; }
    if (sel.type === "building" && sel.sector && have("DolCards")) { closePanel(); DolCards.open({ kind: "building", id: sel.sector, town: sel.town }); return; }
    openPanel(sel);
  }
  function selectNothing() {
    state.selected = null; map.view.selected = null; map.view.focus = null; map.view.version++;
    closePanel();
    if (have("DolCards") && DolCards.isOpen()) DolCards.close();
    map.requestDraw();
  }

  // opts.instant: no fly-in (tests). opts.load: carry on the saved game instead of starting a new one. opts.seed: fixed seed (tests).
  function startGame(colonyId, opts) {
    opts = opts || {};
    if (opts.load) { if (!DolPlay.load()) return false; colonyId = DolPlay.player(); }
    else DolPlay.start(colonyId, opts.seed);
    state.player = colonyId; state.screen = "map";
    map.view.player = colonyId; map.view.titleMode = false; map.view.bandClamp = true;
    GameKit.save.store(SAVE_KEY, colonyId);
    syncFromGame();
    const col = T13.colonyById[colonyId];
    ui.colonyName.textContent = col.name; ui.colonyDot.style.background = col.color;
    ui.title.hidden = true; ui.topbar.hidden = false; ui.zoomBtns.hidden = false;
    document.body.dataset.state = "map";
    setupPlayScreens();
    DolPanels.setPlaying(!(opts.noTray));
    bandKey = ""; checkBand();   // measure the bars and tray now that they are showing
    if (opts.instant) { announceStart(opts, !!opts.news); return true; }
    select({ type: "colony", id: colonyId }, true);
    map.goColony(colonyId);
    if (opts.load && DolPlay.isOver()) { DolPanels.showEnding(); announceStart(opts, false); return true; }
    if (!opts.load) { if (!testMode) GameKit.save.store(CHANGED_SEEN_KEY, 0); announceStart(opts, true); return true; }   // a new game opens with the news of 1763
    // Continue: if the player had not yet closed "What happened" for the last year, show it again; otherwise show this
    // year's news. Both send the same events as normal play, so the advisor and the badges stay in step.
    const last = DolPlay.lastResult(), seen = GameKit.save.load(CHANGED_SEEN_KEY, 0) || 0;
    if (last && typeof last.year === "number" && seen < last.year) {
      announceStart(opts, false);
      DolPanels.showChanged(last);
    } else announceStart(opts, true);
    return true;
  }

  // Badges over your towns (once per page).
  let markersReady = false;
  function setupPlayScreens() {
    if (markersReady || !have("DolMarkers")) return;
    markersReady = true;
    DolMarkers.init({
      map: map,
      townIds: function () { return T13.townsOf(state.player).filter(function (t) { return !!T13.townInfo(t.id, visibilityOf(t.colony), state.pops[t.id]); }).map(function (t) { return t.id; }); },
      townName: function (id) { return T13.townById[id].name; },
      onTown: function (id) { openTown(id); },
      onLot: openLot, band: freeBand,
    });
  }
  // Tell the advisor and everyone else the game began (the advisor was started in boot, so it hears this), then bring the post.
  function announceStart(opts, withNews) {
    DolLetters.clear(); openingDone();
    state.newsOpen = false;
    // A brand-new game: the colony alone, then the note unfolds from its envelope; the news arrives when the note is closed.
    const opening = withNews && !opts.load && (!opts.instant || opts.opening);
    if (opening) document.body.dataset.phase = "opening";
    bus("game:start", { colony: state.player, loaded: !!opts.load });
    if (opening) {
      bus("year:start", { year: DolPlay.year() });
      const colonyNow = state.player;
      setTimeout(function () {
        if (state.player !== colonyNow || document.body.dataset.phase !== "opening" || DolPlay.year() !== 1763) return;
        DolLetters.deliver([{ id: "note", kind: "note" }]);
        DolLetters.open("note");
      }, opts.instant ? 0 : OPENING_MS);
      return;
    }
    if (withNews) { showNews(DolPlay.year()); if (opts.instant && !opts.post) DolLetters.open("news:" + DolPlay.year()); }
    else bus("year:start", { year: DolPlay.year() });
  }
  function openingDone() { delete document.body.dataset.phase; }

  // ---- The year's post ----------------------------------------------------------------------------------------------
  // Each year's news (and any trouble) arrives as envelopes on the right (letters.js). The player opens them one at a time.
  // news:open means "there is post"; news:close means "it has all been read", which is when the advisor may speak.
  function postLetters(year) {
    const list = [{ id: "news:" + year, kind: "news", spec: { kind: "news", id: year } }];
    if (have("DolActions") && DolActions.events && DolActions.events().length) list.push({ id: "trouble:" + year, kind: "trouble" });
    state.newsOpen = true;
    closePanel();   // nothing sits over the new envelopes
    DolLetters.deliver(list);
    bus("news:open", { year: year });
  }
  function showNews(year) { postLetters(year); bus("year:start", { year: year }); }
  function closeNews() { if (!state.newsOpen) return; state.newsOpen = false; bus("news:close", { year: DolPlay.year() }); }

  // ---- End the year: the sweep over your towns ----------------------------------------------------------------------------------
  let sweepRun = null;   // { timers: [], done: fn }
  function endYear() {
    if (state.sweeping || state.screen !== "map" || DolPlay.isOver()) return;
    const chk = DolPlay.check();
    if (chk && chk.ok === false) { DolPanels.showDecisions("trade"); return; }   // the Trade and Works desk lists what is wrong
    const planned = DolPlay.draft().list.filter(function (o) { return o.type === "invest" && o.town; });
    const popsBefore = Object.assign({}, state.pops), builtBefore = Object.assign({}, map.view.built || {});
    const r = DolPlay.done();
    if (!r || r.ok === false) { DolPanels.showDecisions("trade"); return; }
    openingDone(); DolLetters.clear(); state.newsOpen = false;   // unread letters are old news once the year is over
    if (have("DolCards") && DolCards.isOpen()) DolCards.close();
    closePanel();
    DolPanels.hide();
    // keep the old numbers on the map until the sweep reaches each town
    Object.keys(popsBefore).forEach(function (id) { state.pops[id] = popsBefore[id]; });
    map.view.built = builtBefore;
    const builtNow = (r.built && r.built.length ? r.built : planned.map(function (o) { return { town: o.town, sector: o.sector }; }));
    startSweep(r, builtNow);
  }
  function startSweep(r, builtNow) {
    state.sweeping = true; document.body.classList.add("sweeping");
    DolPanels.setTrayHidden(true);
    if (have("DolMarkers")) DolMarkers.setHidden(true);
    const skip = btn("Skip", skipSweep); skip.id = "sweepSkip"; skip.title = "Skip the animation (or press Space)";
    document.body.appendChild(skip);
    const stops = (r.towns || []).filter(function (t) { return t.after !== t.before || builtNow.some(function (b) { return b.town === t.id; }); })
      .sort(function (a, b) { return (b.after - b.before) - (a.after - a.before); }).slice(0, SWEEP_MAX_TOWNS);
    // The sweep is over once every stop has been visited; skipping jumps straight to the end.
    sweepRun = { timers: [], skip: skip, result: r };
    const per = stops.length ? SWEEP_TOTAL_MS / stops.length : 0;
    const colonyZ = map.colonyTarget(state.player).z, z = Math.min(map.level3Zoom * 0.8, colonyZ * SWEEP_ZOOM_BOOST);
    stops.forEach(function (t, i) {
      sweepRun.timers.push(setTimeout(function () {
        const w = map.townWorldPos(t.id);
        if (w) map.flyTo({ x: w.x, y: w.y, z: z }, per * SWEEP_FLY_SHARE);
        sweepRun.timers.push(setTimeout(function () { sweepArrive(t, builtNow); }, per * SWEEP_FLY_SHARE));
      }, i * per));
    });
    sweepRun.timers.push(setTimeout(function () { finishSweep(r); }, stops.length ? SWEEP_TOTAL_MS + 300 : 500));
  }
  // The camera reached a town: its number changes, a label floats up, and a sparkle marks anything newly built.
  function sweepArrive(t, builtNow) {
    state.pops[t.id] = t.after;
    const bs = builtNow.filter(function (b) { return b.town === t.id; });
    if (bs.length && typeof DolPlay.townBuildings === "function") { map.view.built = Object.assign({}, map.view.built, {}); map.view.built[t.id] = DolPlay.townBuildings(t.id); }
    map.view.version++; map.requestDraw();
    const p = map.townScreen(t.id), diff = t.after - t.before;
    floatLabel(p, (diff >= 0 ? "+" : "\u2212") + Math.abs(diff).toLocaleString("en-US") + " people", diff >= 0 ? "up" : "down", 0);
    bs.forEach(function (b, i) { sparkle(p[0], p[1] - 10, i); floatLabel(p, (T13.Town && T13.Town.BUILT_NAMES[b.sector] || b.sector) + " built", "built", 26 + i * 22); });
  }
  function floatLabel(p, text, cls, dy) {
    const d = el("div", "floatlabel " + cls, text); d.style.left = Math.round(p[0]) + "px"; d.style.top = Math.round(p[1] - 30 - (dy || 0)) + "px";
    document.body.appendChild(d); setTimeout(function () { d.remove(); }, 2200);
  }
  function sparkle(x, y, n) {
    const d = el("div", "sparkle"); d.style.left = Math.round(x + n * 14) + "px"; d.style.top = Math.round(y) + "px";
    for (let i = 0; i < 7; i++) { const sp = el("i"); sp.style.setProperty("--a", (i * 51 + n * 20) + "deg"); sp.style.animationDelay = (i * 40) + "ms"; d.appendChild(sp); }
    document.body.appendChild(d); setTimeout(function () { d.remove(); }, 1800);
  }
  function skipSweep() { if (sweepRun && state.sweeping) { const run = sweepRun; run.timers.forEach(clearTimeout); run.skipped = true; finishSweep(run.result); } }
  function finishSweep(r) {
    if (!sweepRun) return;
    const run = sweepRun; sweepRun = null; run.timers.forEach(clearTimeout);
    if (run.skip) run.skip.remove();
    state.sweeping = false; document.body.classList.remove("sweeping");
    DolPanels.setTrayHidden(false);
    if (have("DolMarkers")) DolMarkers.setHidden(false);
    map.stopMotion();
    syncFromGame();                 // the real numbers and buildings, whatever the sweep got to
    map.goColony(state.player);
    DolPanels.showChanged(r);       // the card first, so the advisor can find it when it hears year:done
    bus("year:done", { result: r });
  }
  // The player pressed Continue on What happened.
  function onContinue(r) {
    if (!testMode && r && typeof r.year === "number") GameKit.save.store(CHANGED_SEEN_KEY, r.year);   // remembered, so a reload does not show it again
    bus("changed:close", { year: DolPlay.year() });
    if (r.over || DolPlay.isOver()) { DolPanels.showEnding(); return; }
    showNews(DolPlay.year());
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
    syncBuilt();
    map.view.version++;
    if (state.selected && !ui.panel.hidden && !(state.selected.type === "town" && have("DolCards"))) openPanel(state.selected);   // only redraw a panel that is already open
    map.requestDraw();
    refreshAll();
  }
  // What you built where (DolPlay.townBuildings) goes to the map, which draws it at street level.
  let testBuilt = null;   // screenshots only: &built=fisheries:5@norfolk sets town building counts for drawing
  function syncBuilt() {
    if (typeof DolPlay.townBuildings !== "function" || !state.player) return;
    const built = {};
    T13.townsOf(state.player).forEach(function (t) { const b = DolPlay.townBuildings(t.id); if (b && Object.keys(b).length) built[t.id] = b; });
    if (testBuilt) Object.keys(testBuilt).forEach(function (id) { built[id] = Object.assign({}, built[id] || {}, testBuilt[id]); });
    map.view.built = built;
  }
  // Redraw the badges, the tray and the Council row, and the open Ledger/Assembly screen. Several changes in a row (an order and its
  // bus event) are merged into one redraw.
  let refreshQueued = false;
  function refreshAll() {
    if (refreshQueued) return;
    refreshQueued = true;
    setTimeout(function () {
      refreshQueued = false;
      if (state.screen !== "map") return;
      DolPanels.refreshTray();
      if (DolPanels.refreshOpen) DolPanels.refreshOpen();
      checkBand();
      if (have("DolMarkers")) DolMarkers.refresh();
    }, 0);
  }
  function openDecisions(tab) { if (state.screen !== "map") return; if (DolPlay.isOver()) DolPanels.showEnding(); else DolPanels.showDecisions(tab); }
  // Called by the panels when a year has been resolved.
  function onYearDone() { syncFromGame(); }

  function setFog(on) {
    state.fog = !!on;
    const btn = document.getElementById("btnFog");
    btn.textContent = state.fog ? "Fog: ON" : "Fog: OFF";
    btn.classList.toggle("on", state.fog);
    map.view.visibility = visibility;
    const apply = function (table) { Object.keys(table).forEach(function (id) { visibility[id] = table[id]; }); map.view.version++; refreshAfterFog(); map.requestDraw(); };
    if (state.fog) { apply(T13.sampleFog(state.player)); map.fadeFog(1, 900); }
    else map.fadeFog(0, 700, function () { apply(T13.sampleFog(null)); map.fadeFog(1, 1); }); // clouds melt away, then everything is "seen" again
  }
  function refreshAfterFog() { // a selection that is now hidden closes; others refresh
    if (!state.selected) return;
    if (state.selected.type === "town" && !T13.townInfo(state.selected.id, visibilityOf(T13.townById[state.selected.id].colony))) selectNothing(); else if (!ui.panel.hidden) openPanel(state.selected);
  }

  // ---- 7. Draw: what the screen shows -------------------------------------------------------------------------------------------
  function onViewChange(level) {
    const changedLevel = state.level !== level;
    state.level = level;
    if (changedLevel && state.screen === "map") bus("level:change", { level: level });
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
    if (have("DolCards") && DolCards.isOpen()) DolCards.close();
    if (have("DolMat") && DolMat.isOpen()) DolMat.close();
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
      if (info.didYouKnow) body.appendChild(dyk(DolPlay.soFar(info.didYouKnow)));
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
        body.appendChild(dl); body.appendChild(dyk(DolPlay.soFar(info.didYouKnow)));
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
  // ---- The free band: the part of the screen not covered by the bars, the tray or a pop-up --------------------------------
  // Measured, never guessed: the bars, tray and pop-ups change size (the tray grows as orders are added, a desk or card opens).
  // The map centres the colony in what is left, so the whole colony and its town badges stay visible.
  function shown(e) { return !!e && !e.hidden && !e.classList.contains("away") && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== "hidden"; }
  // ---- Pointing at a good, anywhere (chunk 5): every picture or card of a good carries data-good. A mouse or keyboard lights the towns while it
  // is there; a finger's tap lights them and the next tap somewhere else puts them out.
  const GOOD_ALIAS = { food: "provisions", tobacco: "cash" };
  let glowGood = null, tapType = "mouse";
  function goodAt(node) { const n = node && node.closest ? node.closest("[data-good]") : null; return n ? GOOD_ALIAS[n.dataset.good] || n.dataset.good : null; }
  function lightGood(good) {
    if (state.screen !== "map" || !have("DolPlay")) return;
    let found = null; if (good) { try { found = DolPlay.goodSources(good); } catch (e) { found = null; } }
    if (!found && !glowGood) return;
    glowGood = found ? good : null; map.setGoodGlow(found); document.body.classList.toggle("goodglow", !!found);
  }
  function watchGoods() {
    document.addEventListener("pointerdown", function (e) { tapType = e.pointerType || "mouse"; }, true);
    document.addEventListener("pointerover", function (e) { if (e.pointerType !== "touch") { const g = goodAt(e.target); if (g !== glowGood) lightGood(g); } });
    document.addEventListener("focusin", function (e) { if (e.target.matches && e.target.matches(":focus-visible") && goodAt(e.target)) lightGood(goodAt(e.target)); });
    document.addEventListener("click", function (e) { if (tapType === "touch") lightGood(goodAt(e.target)); }, true);
    if (have("DolBus")) DolBus.on("year:done", function () { lightGood(null); });
  }
  function freeBand() {
    const W = window.innerWidth, H = window.innerHeight, g = BAND_GAP_PX;
    const band = { l: 0, t: 0, r: 0, b: 0 };   // insets from each screen edge
    ["topbar", "scorebar"].forEach(function (id) { const e = document.getElementById(id); if (shown(e)) band.t = Math.max(band.t, e.getBoundingClientRect().bottom + g); });
    const tray = document.getElementById("tray");
    if (shown(tray)) band.b = Math.max(band.b, H - tray.getBoundingClientRect().top + g);
    // Pop-ups (offset sizes, so a slide-in animation does not matter): a wide one is a bottom sheet and lifts the bottom edge;
    // a narrow one is a side panel and takes that side.
    ["decide", "panel"].map(function (id) { return document.getElementById(id); }).concat(Array.prototype.slice.call(document.querySelectorAll(".dolcard"))).forEach(function (e) {
      if (!shown(e) || e.classList.contains("wide")) return;   // an expanded desk covers the map on purpose: do not squeeze the colony into the sliver beside it
      // a letter on a narrow screen is a sheet in the middle, read and put away: the map stays where it is under it
      if (W < 900 && have("DolLetters") && DolLetters.isLetter(e.dataset.kind)) return;
      const z = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--ui-zoom")) || 1;   // very wide screens zoom the panels (board.css)
      const w = e.offsetWidth * z, x = e.offsetLeft * z;
      if (w >= W * BAND_SHEET_SHARE) band.b = Math.max(band.b, H - e.offsetTop * z + g);
      else if (x + w / 2 < W / 2) band.l = Math.max(band.l, x + w + g);
      else band.r = Math.max(band.r, W - x + g);
    });
    ["mailbox", "posttabs"].forEach(function (id) {
      const e = document.getElementById(id); if (!shown(e)) return;
      const r = e.getBoundingClientRect();
      if (r.width > r.height) band.t = Math.max(band.t, r.bottom + g);   // narrow screens: the tabs lie in a row under the strips
      else band.r = Math.max(band.r, W - r.left + g);
    });
    return band;
  }
  // Is every town of your colony (badge included) inside the band at the current camera?
  function colonyInBand(b) {
    if (!state.player) return true;
    const W = window.innerWidth, H = window.innerHeight, m = BAND_BADGE_PX;
    return T13.townsOf(state.player).every(function (t) {
      const w = map.townTarget(t.id), p = map.worldToScreen(w.x, w.y);
      return p[0] >= b.l + m && p[0] <= W - b.r - m && p[1] >= b.t + m && p[1] <= H - b.b - m;
    });
  }
  // Test option &bandcheck=1: after a moment, write into the page which town badges of the player's colony lie outside the band
  // (read it with --dump-dom and look for id="bandreport"). Nothing else uses it.
  function bandReport(openLater) {
    if (openLater && have("DolCards")) setTimeout(function () { const cp = openLater.split(":"); DolCards.open({ kind: cp[0], id: cp[1] }); }, 1000);   // &bandopen=town:x opens a card AFTER the start, to test the re-centring
    setTimeout(function () {
      const b = freeBand(), W = window.innerWidth, H = window.innerHeight, out = [];
      T13.townsOf(state.player).forEach(function (t) {
        const w = map.townTarget(t.id), p = map.worldToScreen(w.x, w.y), m = BAND_BADGE_PX;
        if (!(p[0] >= b.l + m && p[0] <= W - b.r - m && p[1] >= b.t + m && p[1] <= H - b.b - m)) out.push(t.id + "@" + Math.round(p[0]) + "," + Math.round(p[1]));
      });
      const pre = document.createElement("pre"); pre.id = "bandreport";
      pre.textContent = "BAND l" + Math.round(b.l) + " t" + Math.round(b.t) + " r" + Math.round(b.r) + " b" + Math.round(b.b) + " OUTSIDE[" + out.join(" ") + "]";
      pre.style.cssText = "position:fixed;left:0;top:0;opacity:0;pointer-events:none"; document.body.appendChild(pre);
    }, 4000);
  }
  // Measure and hand the band to the map (the map keeps what is on screen still). Then, if the player is looking at their own
  // colony and has not moved the map, or a town badge is now covered, glide the colony back to the middle of the band.
  function applyBand(refly, instant) {
    if (state.screen !== "map" || !state.player) return;
    const b = freeBand(), following = map.colonyFlown() === state.player;   // measured BEFORE setInsets, which shifts the camera to keep the picture still
    map.setInsets(b);
    if (!refly || map.level() !== 2) return;
    if (following || !colonyInBand(b)) map.goColony(state.player, instant || testMode);   // test links jump, so a screenshot never catches the camera mid-flight
  }
  let bandKey = "";
  function checkBand() {   // cheap: only does work when the measured band actually changed
    if (state.screen !== "map") return;
    const b = freeBand(), k = [b.l, b.t, b.r, b.b].join(",");
    if (k === bandKey) return; bandKey = k;
    applyBand(true);
  }
  function setSideInset() { checkBand(); }
  function closePanel() { ui.panel.hidden = true; checkBand(); }

  function buildCards() {
    const saved = GameKit.save.load(SAVE_KEY, null);
    T13.COLONIES.forEach(function (c) {
      const b = el("button", "card" + (c.id === saved ? " last" : ""));
      const sw = el("span", "sw"); sw.style.background = c.color; b.appendChild(sw);
      const t = el("span"); t.appendChild(el("b", null, c.name)); t.appendChild(el("small", null, c.region + " · " + T13.townById[c.capital].name)); b.appendChild(t);
      if (c.id === "virginia") { b.classList.add("starthere"); t.appendChild(el("em", "starttag", "Start here: with your advisor")); }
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
  // Letters: news=1 opens this year's news, post=1 leaves it sealed in the mailbox, opening=1 plays a new game's opening note.
  // Extra options: seed=N (fixed game), years=N (play N years with empty orders), decide=1 (open the decisions panel; add tab=orders or tab=britain),
  // changed=1 (show the "what changed" card for the last year played), ending=1 (open the vote screen; add vote=yes to vote yes and see the ending).
  let lastResultForTests = null;
  let testMode = false;   // a URL test link (colony=..., years=..., and so on): it must never touch the player's saved progress
  function boot() {
    const q = new URLSearchParams(location.search);
    DolPanels.init({
      onYearDone: onYearDone, onGameEnd: function () { refreshAll(); },
      onEndYear: endYear, onContinue: onContinue, onChange: refreshAll,
      onPerson: function (id) { openPerson(id); },
      onEmptySlot: function () { if (map.level() !== 2) goLevel(2); if (have("DolMarkers")) DolMarkers.pulse(); },
    });
    // The post: when the opening note is closed the year's letters arrive; when all are read the advisor may speak.
    DolLetters.on("changed", function () { refreshAll(); checkBand(); setTimeout(checkBand, 60); });   // the Letters door and tab count unread letters
    DolLetters.on("allRead", function () {
      if (document.body.dataset.phase === "opening") { openingDone(); postLetters(DolPlay.year()); return; }
      closeNews();
    });
    // Anything that changes orders (a card, the Ledger) tells the bus; the badges and the tray listen.
    ["order:add", "order:remove", "policy:set"].forEach(function (n) { DolBus.on(n, refreshAll); });
    watchGoods();
    DolBus.on("card:open", function () { const l = document.querySelector(".dolcard"); if (l) l.setAttribute("data-tut", "card"); });
    // One pop-up at a time: a card or the Playbook takes the place of the colony panel on the right (openPanel does the reverse).
    DolBus.on("card:open", function () { if (!ui.panel.hidden) closePanel(); });
    DolBus.on("screen:open", function (d) { if (d && d.id === "mat" && !ui.panel.hidden) closePanel(); });
    ["card:open", "screen:open", "screen:close", "screen:size"].forEach(function (n) { DolBus.on(n, function () { checkBand(); setTimeout(checkBand, 60); }); });
    DolBus.on("card:close", function () {
      refreshAll();
    });
    // Test options (years, changed, ending, vote, decide with years) play the game for real, which would autosave over the
    // player's own save. So they switch autosave off first: URL tricks never touch the real save. This comes BEFORE the
    // advisor starts, because the advisor's own progress is a save too: a test link must not reset or overwrite it.
    if (["years", "changed", "ending", "vote", "order", "built", "pick", "settled", "open"].some(function (k) { return q.get(k) !== null; }) || (q.get("decide") !== null && q.get("years") !== null)) DolPlay.setAutosave(false);
    const testLink = ["colony", "years", "changed", "ending", "vote", "order", "opencard", "news", "post", "opening", "screen", "built", "pick", "settled", "open"].some(function (k) { return q.get(k) !== null; });
    testMode = testLink;
    if (have("DolAdvisor")) { if (testLink) DolAdvisor.setSaving(false); DolAdvisor.init(); }   // before game:start, so it hears it
    buildCards(); buildJumpList();
    document.getElementById("btnContinue").hidden = !DolPlay.hasSave();
    map.resize();
    onViewChange(1);
    const colony = q.get("colony");
    if (colony && T13.colonyById[colony] && q.get("title") !== "1") {
      state.screen = "map";
      startGame(colony, { instant: true, news: q.get("news") === "1" || q.get("post") === "1" || q.get("opening") === "1", post: q.get("post") === "1", opening: q.get("opening") === "1", noTray: q.get("tray") === "0", seed: q.get("seed") ? parseInt(q.get("seed"), 10) : undefined });
      // &order=fisheries@norfolk,militia@winchester puts those building orders in the draft before any years are played
      (q.get("order") || "").split(",").forEach(function (o) {
        const parts = o.split("@"); if (parts.length === 2 && DolPlay.addOrder) DolPlay.addOrder({ type: "invest", sector: parts[0], town: parts[1] });
      });
      // &law=hold_timber:hold,hold_rum:keep sets those laws in the draft before any years are played (for screenshots).
      (q.get("law") || "").split(",").forEach(function (o) { const parts = o.split(":"); if (parts.length === 2 && DolPlay.setPolicy) DolPlay.setPolicy(parts[0], parts[1]); });
      // Test option: &open=all opens every locked thing, &open=treaty,fort just those (and settled=all below settles every part).
      if (q.get("open") && DolPlay.openAll) {
        const want = q.get("open").split(",");
        DolPlay.openAll(q.get("open") === "all" ? undefined : DolPlay.keys().filter(function (k) { return want.indexOf(k.id) >= 0 || want.indexOf(k.id.split(":").pop()) >= 0; }).map(function (k) { return k.id; }));
      }
      // Test helper: play N years with no orders at all (the engine's computer colonies still play), keeping the last result.
      const years = Math.min(MAX_TEST_YEARS, parseInt(q.get("years") || "0", 10) || 0);
      for (let i = 0; i < years && !DolPlay.isOver(); i++) { const r = DolPlay.done(); if (!r.ok) break; lastResultForTests = r; }
      if (years) { syncFromGame(); bus("year:start", { year: DolPlay.year() }); }   // the advisor jumps to that year's steps
      else refreshAll();
      // Test option: &pick=muster,petition,act:host puts those picks in the draft after the years; &settled=all (or militia,trade) settles parts.
      (q.get("pick") || "").split(",").forEach(function (o) { if (!o || !DolPlay.pickOrder) return; const x = o.split(":"); DolPlay.pickOrder(x[0] === "act" ? { type: "act", act: x[1] } : x[0] === "invest" ? { type: "invest", sector: x[1] } : { type: x[0] }); });
      if (q.get("settled") && DolPlay.settle) { if (q.get("settled") === "all") DolPlay.carryOnRest(); else q.get("settled").split(",").forEach(function (id) { DolPlay.settle(id); }); }
      if (q.get("pick") || q.get("settled")) DolPanels.refreshTray();
      if (q.get("opencard")) { const cp = q.get("opencard").split(":"); if (have("DolCards")) DolCards.open({ kind: cp[0], id: cp[0] === "news" ? parseInt(cp[1], 10) : cp[1], town: cp[2] }); }
      if (q.get("screen") === "mat") { if (have("DolMat")) { const pl = q.get("plan"); setTimeout(function () { DolMat.open(pl); }, 300); } }
      else if (q.get("screen")) {
        // Test options: &tab=taxes picks a board's tab, &good=imports opens that good's page in the storehouse.
        const board = q.get("screen").replace(/^desk-/, "");
        if (q.get("tab") || q.get("good")) DolPanels.showBoard(board, q.get("tab"), q.get("good"));
        else DolPanels.showScreen(q.get("screen"));
      }
      // Test option: &hover=provisions lights the towns that make that good, as if the pointer were on it.
      if (q.get("hover")) setTimeout(function () { lightGood(q.get("hover")); }, 700);
      // Test option: &pin=boycott,power:trade pins goals (for screenshots).
      (q.get("pin") || "").split(",").forEach(function (id) { if (id && DolPlay.pin) DolPlay.pin(id); });
      // Test option: &side=letters|news|history opens that post tab (for screenshots).
      if (q.get("side") && have("DolCards")) { const kind = { letters: "letterlist", news: "yearnews", almanac: "almanac", history: "history", overview: "overview" }[q.get("side")]; if (kind) setTimeout(function () { DolCards.open({ kind: kind, id: kind }); }, 200); }
      // Test option: &townpop=norfolk opens the list behind that town's face (for screenshots).
      if (q.get("townpop") && have("DolMarkers")) setTimeout(function () { DolMarkers.openList(q.get("townpop")); }, 1500);
      if (q.get("expand") === "1") setTimeout(function () { const b = document.querySelector(".dexpand"); if (b) b.click(); }, 500);   // test option: the desk expanded
      // &focus_plan=patriot sets the player's focus in the draft (for screenshots).
      if (q.get("focus_plan") && DolPlay.setPolicy) DolPlay.setPolicy("focus", q.get("focus_plan"));
      // Test option: &scrollto=goods-strip scrolls the open desk so the element with that data-tut name is at the top (for screenshots).
      if (q.get("scrollto")) setTimeout(function () { const el = document.querySelector('[data-tut="' + q.get("scrollto") + '"]'); if (el) el.scrollIntoView({ block: "start" }); }, 600);
      if (q.get("fold") === "1") setTimeout(function () { const b = document.querySelector('[data-key="fold"]'); if (b) b.click(); }, 300);   // test option: the main panel folded
      if (q.get("bandcheck") === "1") bandReport(q.get("bandopen"));
      const level = parseInt(q.get("level") || "2", 10), townId = q.get("town") && T13.townById[q.get("town")] ? q.get("town") : null;
      if (q.get("panel") === "0") selectNothing();
      else if (townId) select({ type: "town", id: townId }, true);
      else select({ type: "colony", id: colony }, true);
      if (level === 1) map.flyTo(map.fitAllTarget(), 0, true);
      else if (level === 3) map.flyTo(map.townTarget(townId || T13.colonyById[colony].capital), 0, true);
      else { bandKey = ""; checkBand(); map.goColony(colony, true); }
      // Test option: &focus=fisheries centres the street view on that kind of building in the chosen town.
      if (q.get("focus") && townId) {
        const t = T13.townById[townId], plan = T13.Town.planFor(t, T13.colonyById[t.colony]), slot = plan && plan.builtSlots && plan.builtSlots[q.get("focus")];
        const w = map.townWorldPos(townId);
        if (slot && slot[0] && w) {
          const ct = Math.cos(plan.theta), st = Math.sin(plan.theta), k = T13.proj.metersPerUnit;
          const tg = map.townTarget(townId);
          map.flyTo({ x: w.x + (slot[0].u * ct - slot[0].v * st) / k, y: w.y + (slot[0].u * st + slot[0].v * ct) / k, z: tg.z * 2.2 }, 0, true);
        }
      }
      if (q.get("built")) {   // test option: &built=fisheries:5@norfolk,shipyards:3@norfolk
        testBuilt = {};
        q.get("built").split(",").forEach(function (e) { const m = /^(\w+):(\d+)@(\w+)$/.exec(e); if (m && T13.townById[m[3]]) { (testBuilt[m[3]] = testBuilt[m[3]] || {})[m[1]] = parseInt(m[2], 10); } });
        syncBuilt(); map.view.version++; map.requestDraw();
      }
      const zoomBy = parseFloat(q.get("zoomby") || "1");
      if (zoomBy > 0 && zoomBy !== 1) map.setView(map.cam.x, map.cam.y, map.cam.z * zoomBy);
    } else {
      // title screen: the whole map sits to the left of the colony cards
      state.screen = "title"; map.view.titleMode = true; map.view.bandClamp = false;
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
  // Handy for tests and screenshots.
  // The helpers the advisor (and tests) use to point at things and to "show me" (contract, section 3).
  function openTown(id) {
    if (!T13.townById[id]) return;
    if (map.level() < 2) map.goColony(T13.townById[id].colony);
    select({ type: "town", id: id });
  }
  function openPerson(id) { bus("person:select", { id: id }); if (have("DolCards")) DolCards.open({ kind: "person", id: id }); }
  function openScreen(id) {
    if (id === "tray" || id === "council") {   // both live in This Year now: show it and flash them
      DolPanels.showHome();
      const e = id === "tray" ? document.querySelector('[data-tut="tray"]') : document.getElementById("council");
      if (e) { e.scrollIntoView({ block: "nearest" }); e.classList.remove("flash"); void e.offsetWidth; e.classList.add("flash"); }
      bus("screen:open", { id: id }); return;
    }
    if (DolPanels.openScreenId() !== id) DolPanels.showScreen(id);
  }
  T13.page = {
    map: map, state: state, setFog: setFog, visibility: visibility, startGame: startGame, select: select, goLevel: goLevel,
    townScreen: function (id) {
      if (!T13.townById[id]) return null;
      const p = map.townScreen(id);
      return p[0] >= 0 && p[0] <= window.innerWidth && p[1] >= 0 && p[1] <= window.innerHeight ? { x: p[0], y: p[1] } : null;
    },
    goTown: function (id) { if (!T13.townById[id]) return; select({ type: "town", id: id }, true); map.goTown(id); },
    goColony: function (id) { if (T13.colonyById[id]) { select({ type: "colony", id: id }, true); map.goColony(id); } },
    openTown: openTown, flipTown: flipTown, openScreen: openScreen, endYear: endYear,
    isBusy: function () { return state.sweeping || state.newsOpen || (have("DolCards") && DolCards.isOpen()) || DolPanels.isCardOpen() || (have("DolMat") && DolMat.isOpen()); },
  };
  boot();
})();

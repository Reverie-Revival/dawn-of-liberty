// DAWN OF LIBERTY: the Advisor. A speech bubble (with the advisor's portrait) that walks a new player through the
// game one step at a time, with a soft spotlight on the thing to look at. The words live in advisor-script.js; this
// file is the "engine" that plays them. It learns what the player did by listening to the message bus (bus.js), so it
// never needs to know how other parts of the game work.
//
// Public: DolAdvisor.init(), .isOn(), .setOn(bool), .reset(), .jump(stepId), .setSaving(bool)
var DolAdvisor = (function () {
  "use strict";

  // ---- Settings -----------------------------------------------------------------------------------------------
  var SAVE_KEY = "dawn-of-liberty-advisor";
  var RING_PAD = 8;            // gap between the target and the glowing ring
  var TOWN_SIZE = 64;          // ring size around a town (a town is a point on the map, so we pick a size)
  var MARGIN = 10;             // keep the bubble this far from the screen edge
  var TOP_SAFE = 62;           // the top bar is about 54px tall
  var DEFAULT_BOTTOM = 110;    // bubble sits above the bottom-left Decisions chip when it has no target
  var BUTTON_BOTTOM = 96;      // the round "bring the advisor back" button, also above that chip
  var AFTER_ACTION_MS = 350;   // short pause after the player does something, so the screen settles before the next bubble
  var STABLE_FRAMES = 45;      // stop following the target once it has not moved for this many frames
  var FIND_TRIES = 40;         // how many times to look for a target that has not appeared yet (every 250 ms)
  var NARROW = 640;            // below this width the bubble goes above or below the target, never beside it

  // ---- State ----------------------------------------------------------------------------------------------------
  var steps = (typeof DolAdvisorScript !== "undefined" && DolAdvisorScript.steps) || [];
  var inited = false, started = false;
  var colony = null, year = 1763;       // year only moves forward when year:start arrives
  var on = true;
  var idx = 0;                          // index in steps of the current step
  var finished = false;
  var current = null;                   // the step now on screen (a script step, or a one-off tip), or null
  var advisorPerson = null;
  var pendingJump = null;               // ?tut=<id> waits until the game has started
  var showTimer = 0, rafId = 0, pollTimer = 0, stable = 0, lastKey = "";
  var saving = true;                    // false for URL test links: they must not overwrite the player's real progress
  var seen = {};                        // wait events that already happened, by name: { "news:close": <year they happened> }
  var TRACKED = ["news:close", "changed:close"];   // the "close the card" events the player can fire before the advisor asks for them
  var TRAY_TARGETS = ["tray", "tray-slot", "mission-slot", "end-year", "assembly-btn", "letters-btn", "ledger-btn", "coin"];
  var els = {};                         // root, dim, bubble, portrait, name, role, say, next, show, off, btn

  // ---- Saving ---------------------------------------------------------------------------------------------------
  function save() {
    if (!saving) return;
    try {
      if (typeof GameKit !== "undefined" && GameKit.save) {
        GameKit.save.store(SAVE_KEY, { on: on, step: finished ? "(done)" : (steps[idx] && steps[idx].id) || "" });
      }
    } catch (e) { /* saving is a nicety; the game works without it */ }
  }
  function load() {
    var s = null;
    try { if (typeof GameKit !== "undefined" && GameKit.save) s = GameKit.save.load(SAVE_KEY, null); } catch (e) { s = null; }
    if (!s || typeof s !== "object") return;
    on = s.on !== false;
    if (s.step === "(done)") { finished = true; idx = steps.length; return; }
    var i = indexOf(s.step);
    if (i >= 0) idx = i;
  }
  function indexOf(id) {
    for (var i = 0; i < steps.length; i++) if (steps[i].id === id) return i;
    return -1;
  }

  // ---- Small helpers --------------------------------------------------------------------------------------------
  function hasPage() { return typeof T13 !== "undefined" && T13 && T13.page; }
  function page(fn) { return hasPage() && typeof T13.page[fn] === "function" ? T13.page[fn].bind(T13.page) : null; }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }
  function findAdvisor() {
    try {
      if (typeof DolPeople !== "undefined" && DolPeople && typeof DolPeople.advisor === "function" && colony) {
        return DolPeople.advisor(colony, year) || null;
      }
    } catch (e) { /* no advisor */ }
    return null;
  }

  // ---- Building the bubble (once) -------------------------------------------------------------------------------
  function build() {
    var root = el("div"); root.id = "dolAdvisor";
    var dim = el("div", "adv-dim"); dim.hidden = true;     // the spotlight: a ring whose huge shadow dims everything else
    var bubble = el("div", "adv-bubble"); bubble.hidden = true;
    bubble.setAttribute("role", "dialog"); bubble.setAttribute("aria-live", "polite");
    var portrait = el("div", "adv-portrait");
    var head = el("div", "adv-head");
    var name = el("b", "adv-name"), role = el("span", "adv-role");
    head.appendChild(name); head.appendChild(role);
    var say = el("p", "adv-say");
    var row = el("div", "adv-buttons");
    var next = el("button", "adv-next", "Next"), show = el("button", "adv-show", "Show me"), off = el("button", "adv-off", "Turn me off");
    [next, show, off].forEach(function (b) { b.type = "button"; });
    next.addEventListener("click", function () { complete(current); });
    show.addEventListener("click", function () { runShowMe(current); });
    off.addEventListener("click", function () { setOn(false); });
    row.appendChild(next); row.appendChild(show); row.appendChild(off);
    var text = el("div", "adv-text"); text.appendChild(head); text.appendChild(say); text.appendChild(row);
    bubble.appendChild(portrait); bubble.appendChild(text);

    // The small round button shown while the advisor is off.
    var btn = el("button", "adv-btn"); btn.type = "button"; btn.hidden = true;
    btn.setAttribute("aria-label", "Bring the advisor back"); btn.title = "Bring the advisor back";
    btn.addEventListener("click", function () { setOn(true); });

    root.appendChild(dim); root.appendChild(bubble); root.appendChild(btn);
    document.body.appendChild(root);
    els = { root: root, dim: dim, bubble: bubble, portrait: portrait, name: name, role: role, say: say, next: next, show: show, off: off, btn: btn };
  }

  // Fill a container with the advisor's face: the cartoon portrait if the portrait code exists, else a letter medallion.
  function fillPortrait(box, person, size) {
    box.textContent = "";
    var done = false;
    try {
      if (person && person.portrait && typeof DolPortraits !== "undefined" && typeof DolPortraits.url === "function") {
        var img = el("img"); img.alt = ""; img.width = size; img.height = size; img.draggable = false;
        img.src = DolPortraits.url(person.portrait, 96);
        box.appendChild(img); done = true;
      }
    } catch (e) { done = false; box.textContent = ""; }
    if (!done) box.appendChild(el("span", "adv-initial", person && person.name ? person.name.charAt(0) : "A"));
  }

  // ---- Which step is next? --------------------------------------------------------------------------------------
  // A step waits for its year. If the player has moved past a step's year (a loaded game, or they raced ahead), skip it.
  function settle() {
    while (idx < steps.length && steps[idx].year < year) idx++;
    if (idx >= steps.length) finished = true;
  }

  function maybeShow(delay) {
    clearTimeout(showTimer);
    showTimer = setTimeout(showCurrent, delay === undefined ? 0 : delay);
  }

  function showCurrent() {
    if (!started || !on || !inited) { hideBubble(); return; }
    advisorPerson = findAdvisor();
    if (!advisorPerson) { hideBubble(); return; }   // only colonies with an advisor get one
    if (finished) { hideBubble(); updateButton(); return; }
    settle();
    if (finished) { hideBubble(); save(); updateButton(); return; }
    var s = steps[idx];
    if (s.year > year) { hideBubble(); updateButton(); return; }   // not this year yet; the round button stays for tips
    // The step waits for a card to close, but the player already closed it this year (before pressing Next on the
    // step before), so that event will never come again. Skip the step instead of waiting forever.
    if (TRACKED.indexOf(s.wait) >= 0 && seen[s.wait] === s.year) { idx++; save(); showCurrent(); return; }
    if (typeof s.skipIf === "function") {
      var skip = false;
      try { skip = !!s.skipIf(); } catch (e) { skip = false; }
      // The card a step points at may still be opening (the news card appears a moment after the year starts), so look
      // again shortly before deciding the step has already happened.
      if (skip && !s._rechecked) { s._rechecked = true; setTimeout(function () { if (steps[idx] === s) showCurrent(); }, 900); hideBubble(); return; }
      s._rechecked = false;
      if (skip) { idx++; save(); showCurrent(); return; }
    }
    display(s);
  }

  // ---- Showing a step --------------------------------------------------------------------------------------------
  function display(s) {
    current = s;
    // A step about something in the tray or the top bar: an open card (a bottom sheet on a small screen) could sit on
    // top of it, so close it first. Closing sends card:close; that is harmless to the step we are about to show.
    if (s.target && s.target.tut && TRAY_TARGETS.indexOf(s.target.tut) >= 0 && typeof DolCards !== "undefined" && DolCards.isOpen && DolCards.isOpen()) DolCards.close();
    var text = typeof s.say === "function" ? s.say({ name: advisorPerson.name || "your advisor", mr: "Mr. " + String(advisorPerson.name || "").split(" ").pop() }) : s.say;
    fillPortrait(els.portrait, advisorPerson, 64);
    els.name.textContent = advisorPerson.name || "Your advisor";
    els.role.textContent = advisorPerson.role || "";
    els.say.textContent = text;
    var waitsNext = s.wait === "next" || !s.wait;
    els.next.hidden = !(waitsNext || s.canSkip);
    els.show.hidden = !s.showMe;
    els.btn.hidden = true;
    els.bubble.hidden = false;
    // Restart the slide-in animation by toggling the class (reading offsetWidth forces the browser to notice).
    els.bubble.classList.remove("adv-in"); void els.bubble.offsetWidth; els.bubble.classList.add("adv-in");
    lastKey = ""; tries = 0;
    follow();
  }

  function hideBubble() {
    current = null;
    els.bubble.hidden = true; els.dim.hidden = true;
    cancelFollow();
    updateButton();
  }

  function updateButton() {
    if (started && !advisorPerson) advisorPerson = findAdvisor();
    if (!started || !advisorPerson) { els.btn.hidden = true; return; }
    // Visible whenever the bubble is not (off, or waiting for a later year).
    els.btn.hidden = !els.bubble.hidden;
    if (!els.btn.hidden) fillPortrait(els.btn, advisorPerson, 52);
  }

  // ---- Finding the target and drawing the spotlight -------------------------------------------------------------
  // Returns { l, t, w, h, round } in screen pixels, or null if there is no target (or it cannot be found yet).
  function resolveTarget(s) {
    var t = s && s.target;
    if (!t) return null;
    var node = null;
    if (t.tut) node = document.querySelector('[data-tut="' + t.tut + '"]');
    else if (t.card) node = document.querySelector('[data-tut="card"]');   // any open card carries this mark
    if (node) {
      var r = node.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) return null;     // hidden things have no size
      return { l: r.left, t: r.top, w: r.width, h: r.height, round: false };
    }
    if (t.town) {
      var ts = page("townScreen"), p = ts ? ts(t.town) : null;
      if (p && isFinite(p.x) && isFinite(p.y)) return { l: p.x - TOWN_SIZE / 2, t: p.y - TOWN_SIZE / 2, w: TOWN_SIZE, h: TOWN_SIZE, round: true };
    }
    return null;
  }

  var tries = 0;
  function render() {
    if (!current) return;
    var r = resolveTarget(current);
    var key = r ? [r.l, r.t, r.w, r.h].map(Math.round).join(",") : "none";
    key += "|" + window.innerWidth + "x" + window.innerHeight + "|" + els.bubble.offsetHeight;
    var changed = key !== lastKey;
    lastKey = key;
    if (changed) {
      if (r) {
        var d = els.dim.style;
        d.left = (r.l - RING_PAD) + "px"; d.top = (r.t - RING_PAD) + "px";
        d.width = (r.w + RING_PAD * 2) + "px"; d.height = (r.h + RING_PAD * 2) + "px";
        d.borderRadius = r.round ? "50%" : "10px";
        els.dim.hidden = false;
      } else {
        els.dim.hidden = true;
      }
      place(r);
    }
    return { changed: changed, found: !!r };
  }

  // Put the bubble beside the target without covering it. Tries right, left, below, above; falls back to a corner.
  function place(r) {
    var b = els.bubble, bw = b.offsetWidth, bh = b.offsetHeight, vw = window.innerWidth, vh = window.innerHeight;
    var narrow = vw < NARROW;
    function clampX(x) { return Math.max(MARGIN, Math.min(vw - bw - MARGIN, x)); }
    function clampY(y) { return Math.max(TOP_SAFE, Math.min(vh - bh - MARGIN, y)); }
    function hits(x, y) {
      if (!r) return false;
      var g = RING_PAD + 6;
      return x < r.l + r.w + g && x + bw > r.l - g && y < r.t + r.h + g && y + bh > r.t - g;
    }
    var spots = [];
    if (r) {
      var cx = r.l + r.w / 2 - bw / 2, cy = r.t + r.h / 2 - bh / 2, g2 = RING_PAD + 14;
      var below = [clampX(cx), r.t + r.h + g2], above = [clampX(cx), r.t - bh - g2];
      var right = [r.l + r.w + g2, clampY(cy)], left = [r.l - bw - g2, clampY(cy)];
      // A wide strip (the Orders tray) sits along an edge, so above/below is tidier and leaves the corner buttons free.
      var wide = r.w > r.h * 2, lowerHalf = r.t + r.h / 2 > vh / 2;
      spots = narrow ? [above, below] : wide ? (lowerHalf ? [above, below, right, left] : [below, above, right, left]) : [right, left, below, above];
    }
    var bl = [MARGIN, vh - bh - DEFAULT_BOTTOM], tl = [MARGIN, TOP_SAFE + 6], br = [vw - bw - MARGIN, vh - bh - MARGIN], tr = [vw - bw - MARGIN, TOP_SAFE + 6];
    spots = r ? spots.concat([bl, tl, br, tr]) : [bl];
    // How much of the target a bubble at (x, y) would cover (0 = none).
    function overlap(x, y) {
      if (!r) return 0;
      var ox = Math.max(0, Math.min(x + bw, r.l + r.w) - Math.max(x, r.l)), oy = Math.max(0, Math.min(y + bh, r.t + r.h) - Math.max(y, r.t));
      return ox * oy;
    }
    var pick = null, best = null, bestCover = Infinity;
    for (var i = 0; i < spots.length; i++) {
      var x = clampX(spots[i][0]), y = clampY(spots[i][1]);
      if (x < MARGIN - 1 || y < TOP_SAFE - 1 || x + bw > vw - MARGIN + 1 || y + bh > vh - MARGIN + 1) continue;   // off screen
      if (!hits(x, y)) { pick = [x, y]; break; }
      var cover = overlap(x, y);
      if (cover < bestCover) { bestCover = cover; best = [x, y]; }
    }
    // A big target (a card filling the lower screen on an iPad) may leave no free spot: then cover as little of it as
    // possible, so the button the advisor is talking about stays visible.
    if (!pick) pick = best || spots[0];
    b.style.left = Math.round(clampX(pick[0])) + "px";
    b.style.top = Math.round(clampY(pick[1])) + "px";
  }

  // Follow the target. The map can move (drag, zoom, a fly-to), so we check every frame, but ONLY while a step is
  // showing, and we stop once nothing has moved for a while. Anything that might move things calls follow() again.
  function follow() {
    cancelFollow();
    stable = 0;
    if (!current) return;
    frame();
  }
  function frame() {
    rafId = 0;
    if (!current || els.bubble.hidden) return;
    var res = render();
    if (res && res.changed) stable = 0; else stable++;
    if (res && !res.found && current.target) {
      // Target not on screen yet (a card still opening, a sweep still running). Look again every 250 ms for a while.
      if (++tries <= FIND_TRIES) { pollTimer = setTimeout(frame, 250); return; }
      return;
    }
    // A short timer rather than requestAnimationFrame: it keeps following while a card slides in, works in background
    // tabs and test browsers, and stops by itself once the target has stayed still for a few checks.
    if (stable < STABLE_FRAMES) pollTimer = setTimeout(frame, 60);
  }
  function cancelFollow() {
    if (rafId) cancelAnimationFrame(rafId); rafId = 0;
    clearTimeout(pollTimer); pollTimer = 0;
  }
  function kick() { if (current) { tries = 0; follow(); } }

  // ---- Finishing steps ---------------------------------------------------------------------------------------------
  function complete(s) {
    if (!s || s !== current) return;
    if (s.oneOff) { hideBubble(); return; }        // a "tip" opened from the round button: no progress changes
    idx = steps.indexOf(s) + 1;
    if (idx >= steps.length) finished = true;
    save();
    hideBubble();
    maybeShow(AFTER_ACTION_MS);
  }

  function matches(s, data) {
    if (!s.match) return true;
    data = data || {};
    for (var k in s.match) if (Object.prototype.hasOwnProperty.call(s.match, k) && data[k] !== s.match[k]) return false;
    return true;
  }

  function onEvent(name, data) {
    // Remember the "closed" events whatever the current step is, so a later step that waits for one can tell it already happened.
    if (TRACKED.indexOf(name) >= 0) seen[name] = year;
    if (!started || !on || !current || current.oneOff) { return; }
    if (current.wait === name && matches(current, data)) {
      complete(current);   // complete() pauses a moment so the player sees the result before the next words
    } else {
      kick();    // something happened (a card opened, a screen changed) so the target may have moved
    }
  }

  // "Show me": do the step for the player using the page helpers (all guarded: they may not exist yet).
  function runShowMe(s) {
    if (!s || !s.showMe) return;
    var m = s.showMe, f;
    if (m.goTown && (f = page("goTown"))) f(m.goTown);
    if (m.goLevel && (f = page("goLevel"))) f(m.goLevel);
    if (m.openTown && (f = page("openTown"))) f(m.openTown);
    if (m.openScreen && (f = page("openScreen"))) f(m.openScreen);
    // If the page helper does not announce what it did, the step would hang. After a moment, move on ourselves
    // (only for steps that wait for what the helper just did, and only if nothing else has advanced us).
    var helps = { "town:select": m.openTown, "screen:open": m.openScreen, "level:change": m.goLevel };
    if (helps[s.wait]) setTimeout(function () { if (current === s) complete(s); }, 900);
    else kick();
  }

  // ---- On and off -----------------------------------------------------------------------------------------------------
  function setOn(v) {
    v = !!v;
    var was = on;
    on = v; save();
    if (!inited) return;
    if (!v) {
      hideBubble();
      if (was && typeof DolBus !== "undefined") DolBus.emit("advisor:off", {});
    } else {
      if (!was && typeof DolBus !== "undefined") DolBus.emit("advisor:on", {});
      showCurrent();
      // Nothing waiting for this year? Give a quick tip instead of silence.
      if (started && !current) showTip();
    }
  }

  // A one-off tip (from the round button when nothing is waiting): never changes saved progress.
  function showTip() {
    advisorPerson = findAdvisor();
    if (!advisorPerson || typeof DolAdvisorScript === "undefined") return;
    var tips = DolAdvisorScript.tips || {};
    display({ id: "tip-now", year: year, target: null, wait: "next", oneOff: true, say: tips[year] || DolAdvisorScript.generalTip || "Good luck!" });
  }

  // Test links turn saving off, so they cannot reset or overwrite the player's real lesson progress.
  function setSaving(v) { saving = !!v; }

  function reset() {
    idx = 0; finished = false; on = true; seen = {}; save();
    if (started) { hideBubble(); maybeShow(0); }
  }

  // Jump to a step by id (testing). Moves the year forward if needed so the step is allowed to show.
  function jump(id) {
    var i = indexOf(id);
    if (i < 0) return false;
    if (!started) { pendingJump = id; return true; }
    idx = i; finished = false; on = true; seen = {};
    if (steps[i].year > year) year = steps[i].year;
    save(); hideBubble(); showCurrent();
    return true;
  }

  // ---- Wiring ----------------------------------------------------------------------------------------------------------
  function onGameStart(d) {
    d = d || {};
    colony = d.colony || colony;
    started = true;
    if (!d.loaded) { idx = 0; finished = false; }          // a brand-new game gets the lesson from the top
    if (pendingJump) { var j = pendingJump; pendingJump = null; jump(j); return; }
    maybeShow(250);                                         // a beat of quiet so a loaded year:start can arrive first
  }

  function init() {
    if (inited || typeof document === "undefined") return;
    inited = true;
    build();
    load();
    // URL options for testing: ?tutorial=reset starts over; ?tut=<step id> jumps to one step.
    try {
      var q = new URLSearchParams(window.location.search);
      if (q.get("tutorial") === "reset") { idx = 0; finished = false; on = true; save(); }
      if (q.get("tut")) pendingJump = q.get("tut");
    } catch (e) { /* old browser: skip the options */ }

    if (typeof DolBus === "undefined") return;
    DolBus.on("game:start", onGameStart);
    DolBus.on("year:start", function (d) {
      if (d && typeof d.year === "number") year = Math.max(year, d.year);
      // A step left over from an earlier year (the player raced ahead) would hang on screen forever: drop it, and
      // settle() then skips every remaining step of the earlier years. A one-off tip is not progress, so it stays.
      if (started && current && !current.oneOff && current.year < year) hideBubble();
      if (started && !current) maybeShow(0);
    });
    // Every event that any step might wait for. One listener each; it only acts if the current step is waiting for it.
    var names = {};
    steps.forEach(function (s) { if (s.wait && s.wait !== "next") names[s.wait] = true; });
    ["card:open", "card:close", "town:select", "screen:open", "screen:close", "level:change", "order:add", "order:remove", "news:open", "news:close"].forEach(function (n) { names[n] = true; });
    Object.keys(names).forEach(function (n) { DolBus.on(n, function (d) { onEvent(n, d); }); });

    // The map moves under the spotlight when the player drags or zooms, and the window can resize.
    window.addEventListener("resize", kick);
    ["pointerup", "wheel", "keyup"].forEach(function (t) { window.addEventListener(t, kick, { passive: true }); });
    // Enter = Next. We never touch the arrow keys (the map uses them), and we leave Enter alone on buttons and fields.
    document.addEventListener("keydown", function (e) {
      if (e.key !== "Enter" || !current || els.bubble.hidden || els.next.hidden) return;
      var tag = (e.target && e.target.tagName) || "";
      if (/^(BUTTON|INPUT|TEXTAREA|SELECT|A)$/.test(tag)) return;
      e.preventDefault();
      complete(current);
    });
  }

  return { init: init, setSaving: setSaving, isOn: function () { return on; }, setOn: setOn, reset: reset, jump: jump };
})();

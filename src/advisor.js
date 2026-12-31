// DAWN OF LIBERTY: the Advisor. A speech bubble (with the advisor's portrait) that walks a new player through the
// game one step at a time, with a soft spotlight on the thing to look at. The words live in advisor-script.js; this
// file is the "engine" that plays them. It learns what the player did by listening to the message bus (bus.js), so it
// never needs to know how other parts of the game work.
//
// Public: DolAdvisor.init(), .isOn(), .setOn(bool), .reset(), .jump(stepId), .setSaving(bool), .tour() (replay the opening
// tour), .advice() (the "My advice this year" tips, also behind the round button)
var DolAdvisor = (function () {
  "use strict";

  // ---- Settings -----------------------------------------------------------------------------------------------
  var SAVE_KEY = "dawn-of-liberty-advisor";
  var RING_PAD = 8;            // gap between the target and the glowing ring
  var TOWN_SIZE = 64;          // ring size around a town (a town is a point on the map, so we pick a size)
  var MARGIN = 10;             // keep the bubble this far from the screen edge
  var TOP_SAFE = 92;           // the two top strips are about 86px tall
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
  var forcedOff = false;                // ?tutorial=off (screenshots, tests): stays off even for a new game
  var CLERK = { name: "Your Clerk", role: "Clerk of the Assembly" };   // tells the introduction where no named advisor exists
  // Wait events that already happened, by name: { "order:add": [{ year, data }] }. A step whose event the player already
  // caused (closed the card early, pressed Fisheries before the advisor asked) is skipped instead of waiting forever.
  // Every event any step waits for is remembered (see init); a step that uses an event up "consumes" it, so the next step
  // that waits for the same kind of event (a second order) waits for a fresh one.
  var seen = {};
  var quiet = false;                    // true while the advisor itself opens or closes things: those events are not the player's
  var advising = false;                 // the "My advice this year" chain is on screen: no script step may take the bubble
  var pendingAdvice = false, adviceYear = 0;   // advice is due once the year's news card is closed
  var snapNow = null, snapPrev = null;  // standings at the start of this year and of the year before, to explain a falling rank
  var names = {};                       // every bus event we listen to
  var HOME_TARGETS = ["tray", "tray-slot", "coin", "council"];
  var TRAY_TARGETS = ["tray", "tray-slot", "end-year", "assembly-btn", "letters-btn", "ledger-btn", "coin", "desks", "desk-treasury", "desk-trade", "desk-people", "desk-assembly", "desk-letters", "desk-militia", "desk-frontier"];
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
    if (i < 0 && typeof DolAdvisorScript !== "undefined" && DolAdvisorScript.aliases) i = indexOf(DolAdvisorScript.aliases[s.step]);   // a step renamed in the new opening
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
    row.className = "adv-buttons";
    show.addEventListener("click", function () { runShowMe(current); });
    off.addEventListener("click", function () { setOn(false); });
    row.appendChild(next); row.appendChild(show); row.appendChild(off);
    var text = el("div", "adv-text"); text.appendChild(head); text.appendChild(say); text.appendChild(row);
    bubble.appendChild(portrait); bubble.appendChild(text);

    // The small round button shown while the advisor is off.
    var btn = el("button", "adv-btn"); btn.type = "button"; btn.hidden = true;
    btn.setAttribute("aria-label", "Bring the advisor back"); btn.title = "Bring the advisor back";
    // Off: bring the advisor back. On (and no step showing): give this year's advice.
    btn.addEventListener("click", function () { if (!on) setOn(true); else showAdvice(true); });

    root.appendChild(dim); root.appendChild(bubble); root.appendChild(btn);
    document.body.appendChild(root);
    els = { row: row, root: root, dim: dim, bubble: bubble, portrait: portrait, name: name, role: role, say: say, next: next, show: show, off: off, btn: btn };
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
    var named = !!findAdvisor();
    function notThisColony(s) { return named ? !!s.plain : !s.any; }
    function gone(s) { return s.year < year && !s.tour && s.id !== "tour-offer"; }   // tour steps are for any year (a replay)
    while (idx < steps.length && (notThisColony(steps[idx]) || gone(steps[idx]))) idx++;
    if (idx >= steps.length) finished = true;
  }

  function maybeShow(delay) {
    clearTimeout(showTimer);
    showTimer = setTimeout(showCurrent, delay === undefined ? 0 : delay);
  }

  // ---- Waiting his turn: the advisor never speaks over a letter, a card, "What happened" or the player mat. ------------
  // A step may show beside one of those only when it is about it (its target is inside), or his own "Show me" opened it.
  function otherUp(s) {
    var overPost = !!s && s.year === 1763 && !s.tip && !s.oneOff;   // the introduction and first year do not wait for the post to be read
    if (typeof DolLetters === "undefined") return false;
    var t = (s && s.target) || {}, mine = !!(s && s._shown);
    var card = typeof DolCards !== "undefined" && DolCards.isOpen() ? document.querySelector(".dolcard") : null;
    var kind = card ? card.dataset.kind : null, inCard = false;
    if (card && s) {
      var node = t.tut ? document.querySelector('[data-tut="' + t.tut + '"]') : t.sel ? document.querySelector(t.sel) : null;
      inCard = mine || (!!t.card && (kind === "town" || kind === "building")) || (!!node && (node === card || card.contains(node)));
    }
    var modal = document.getElementById("modal"), bodyEl = document.body;
    return !DolLetters.mayAdvise({
      opening: !!(bodyEl.dataset && bodyEl.dataset.phase === "opening"), unread: DolLetters.unread(),
      sweeping: !!(hasPage() && T13.page.state && T13.page.state.sweeping),
      card: kind, cardStep: inCard,
      modal: !!(modal && !modal.hidden), modalStep: t.tut === "changed-card",
      mat: typeof DolMat !== "undefined" && DolMat.isOpen(), matStep: mine || t.tut === "mat", overPost: overPost
    });
  }

  function showCurrent() {
    if (!started || !on || !inited) { hideBubble(); return; }
    if (advising) return;                            // the advice chain owns the bubble until it ends
    var named = findAdvisor();
    advisorPerson = named || (colony ? CLERK : null);
    if (!advisorPerson) { hideBubble(); return; }
    if (pendingAdvice && named && !otherUp(null)) { pendingAdvice = false; if (startAdvice(false)) return; }
    if (finished) { hideBubble(); updateButton(); return; }
    settle();
    if (finished) { hideBubble(); save(); updateButton(); return; }
    var s = steps[idx];
    if (s.year > year) { hideBubble(); updateButton(); return; }   // not this year yet; the round button stays for tips
    // The step waits for a card to close, but the player already closed it this year (before pressing Next on the
    // step before), so that event will never come again. Skip the step instead of waiting forever.
    if (seenFor(s)) { consume(s.wait); idx++; save(); showCurrent(); return; }
    if (otherUp(s)) { hideBubble(); return; }        // something else is speaking: the next event brings him back
    if (typeof s.skipIf === "function") {
      var skip = false;
      try { skip = !!s.skipIf(); } catch (e) { skip = false; }
      // The card a step points at may still be opening (the news card appears a moment after the year starts), so look
      // again shortly before deciding the step has already happened.
      if (skip && !s._rechecked) { s._rechecked = true; setTimeout(function () { if (steps[idx] === s) showCurrent(); }, 900); hideBubble(); return; }
      s._rechecked = false;
      if (skip) { consume(s.wait); idx++; save(); showCurrent(); return; }
    }
    display(s);
  }

  // ---- Showing a step --------------------------------------------------------------------------------------------
  function display(s) {
    current = s;
    // A step about something in the tray or the top bar: an open card (a bottom sheet on a small screen) could sit on
    // top of it, so close it first. Closing sends card:close; that is harmless to the step we are about to show.
    if (s.target && s.target.tut && TRAY_TARGETS.indexOf(s.target.tut) >= 0 && typeof DolCards !== "undefined" && DolCards.isOpen && DolCards.isOpen()) DolCards.close();
    // Orders, Coin and the Council live in This Year, the main panel: bring it up before pointing at them.
    if (s.target && HOME_TARGETS.indexOf(s.target.tut) >= 0 && typeof DolPanels !== "undefined" && DolPanels.showHome) DolPanels.showHome();
    var colonyData = typeof T13 !== "undefined" && T13.colonyById ? T13.colonyById[colony] : null;
    var text = typeof s.say === "function" ? s.say({ name: advisorPerson.name || "your advisor", mr: "Mr. " + String(advisorPerson.name || "").split(" ").pop(), colony: colonyData ? colonyData.name : "your colony" }) : s.say;
    fillPortrait(els.portrait, advisorPerson, 64);
    els.name.textContent = advisorPerson.name || "Your advisor";
    els.role.textContent = advisorPerson.role || "";
    els.say.textContent = text;
    var waitsNext = s.wait === "next" || !s.wait;
    // Choice buttons (a step may offer its own instead of Next). Each is { label, go: "next" | "off" | <step id> } or { label, run: fn }.
    Array.prototype.slice.call(els.row.querySelectorAll(".adv-choice")).forEach(function (b) { b.remove(); });
    (s.choices || []).forEach(function (c) {
      if (!c) return;
      var b = el("button", "adv-choice", c.label); b.type = "button";
      b.addEventListener("click", function () { choose(s, c); });
      els.row.insertBefore(b, els.show);
    });
    els.next.hidden = !!(s.choices && s.choices.length) || !(waitsNext || s.canSkip);
    els.show.hidden = !canShow(s.showMe);
    els.btn.hidden = true;
    els.bubble.hidden = false;
    // Restart the slide-in animation by toggling the class (reading offsetWidth forces the browser to notice).
    els.bubble.classList.remove("adv-in"); void els.bubble.offsetWidth; els.bubble.classList.add("adv-in");
    lastKey = ""; tries = 0; scrolledNode = null;
    follow();
  }

  function hideBubble() {
    current = null;
    els.bubble.hidden = true; els.dim.hidden = true;
    cancelFollow();
    updateButton();
  }

  function updateButton() {
    var named = started ? findAdvisor() : null;
    if (named) advisorPerson = named;
    if (!named || otherUp(null)) { els.btn.hidden = true; return; }
    // Visible whenever the bubble is not (off, or waiting for a later year).
    els.btn.hidden = !els.bubble.hidden;
    if (!els.btn.hidden) fillPortrait(els.btn, advisorPerson, 52);
    if (!els.btn.hidden) { var lab = on ? "Ask the advisor for advice" : "Bring the advisor back"; els.btn.title = lab; els.btn.setAttribute("aria-label", lab); }
  }

  // ---- Finding the target and drawing the spotlight -------------------------------------------------------------
  // Returns { l, t, w, h, round } in screen pixels, or null if there is no target (or it cannot be found yet).
  var scrolledNode = null;
  function resolveOne(t) {
    var node = null;
    if (t.tut) node = document.querySelector('[data-tut="' + t.tut + '"]');
    else if (t.sel) node = document.querySelector(t.sel);
    else if (t.card) node = document.querySelector('[data-tut="card"]');   // any open card carries this mark
    if (node) {
      // A target inside a scrolling card may be out of sight: bring it in view (the bubble then sits beside it, not on it).
      if (node !== scrolledNode) {
        scrolledNode = node;
        try { if (node.parentElement && node.parentElement.closest('[data-tut="card"], .dolcard')) node.scrollIntoView({ block: "nearest" }); } catch (e) { /* old browser */ }
      }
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
  // `or` is a fallback target to ring until the thing "Show me" opens is on screen.
  function resolveTarget(s) {
    var t = s && s.target;
    if (!t) return null;
    return resolveOne(t) || (t.or ? resolveOne(t.or) : null);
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
      // Something low on the screen (the tray's buttons) gets the bubble above it, so the bubble never sits on the tray's
      // other buttons such as End the year.
      var nearBottom = r.t > vh * 0.72;
      spots = narrow ? [above, below] : (wide || nearBottom) ? (lowerHalf ? [above, below, right, left] : [below, above, right, left]) : [right, left, below, above];
    }
    var bl = [MARGIN, vh - bh - DEFAULT_BOTTOM], tl = [MARGIN, TOP_SAFE + 6], br = [vw - bw - MARGIN, vh - bh - MARGIN], tr = [vw - bw - MARGIN, TOP_SAFE + 6];
    // With no target, the bubble sits bottom-left of the free map: right of the main panel (above it when that panel is a
    // sheet along the bottom), and never on the bottom bar.
    var mainEl = document.getElementById("decide"), mb = mainEl && !mainEl.hidden ? mainEl.getBoundingClientRect() : null;
    if (mb && mb.width > 0) { if (mb.width < vw * 0.7) bl[0] = mb.right + MARGIN; else bl[1] = Math.max(TOP_SAFE + 6, mb.top - bh - 10); }
    var trayEl = document.getElementById("tray"), tb = trayEl ? trayEl.getBoundingClientRect() : null;
    if (tb && tb.width > 0 && tb.top > 0 && bl[0] + bw > tb.left - 4 && bl[1] + bh > tb.top - 6) bl[1] = Math.max(TOP_SAFE + 6, tb.top - bh - 10);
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
    if (s.wait && s.wait !== "next") consume(s.wait);
    tidy(s); s._shown = false;
    idx = steps.indexOf(s) + 1;
    if (idx >= steps.length) finished = true;
    save();
    hideBubble();
    maybeShow(AFTER_ACTION_MS);
  }

  // A tour step's "Show me" opened a card, screen or zoom level: put it all back before the next step, so the player is
  // never left with a card covering the next thing we point at. Done quietly: these events are not the player's doing.
  function tidy(s) {
    if (!s || !s.tour) return;
    quiet = true;
    try {
      if (typeof DolCards !== "undefined" && DolCards.isOpen && DolCards.isOpen()) DolCards.close();
      if (typeof DolMat !== "undefined" && DolMat.isOpen()) DolMat.close();
      if (typeof DolPanels !== "undefined" && DolPanels.openScreenId && DolPanels.openScreenId() && DolPanels.hide) DolPanels.hide();
      var f = s.after && s.after.goLevel ? page("goLevel") : null;
      if (f) f(s.after.goLevel);
    } catch (e) { /* tidying is a nicety */ }
    quiet = false;
  }

  // Jump to another step by id (a choice button such as "Skip the tour").
  function gotoStep(from, id) {
    var i = indexOf(id);
    if (i < 0) { complete(from); return; }
    tidy(from); from._shown = false;
    idx = i; finished = false; save();
    hideBubble();
    maybeShow(AFTER_ACTION_MS);
  }
  function choose(s, c) {
    if (s !== current) return;
    if (c.run) { c.run(); return; }
    if (c.go === "off") setOn(false);
    else if (!c.go || c.go === "next") complete(s);
    else gotoStep(s, c.go);
  }

  function matches(s, data) {
    if (!s.match) return true;
    data = data || {};
    for (var k in s.match) if (Object.prototype.hasOwnProperty.call(s.match, k) && data[k] !== s.match[k]) return false;
    return true;
  }
  // Did the player already cause this step's event, this year?
  function seenFor(s) {
    if (!s.wait || s.wait === "next" || !seen[s.wait]) return false;
    return seen[s.wait].some(function (e) { return e.year === s.year && matches(s, e.data); });
  }
  function consume(name) { delete seen[name]; }

  function onEvent(name, data) {
    // Remember what the player did, whatever the current step is (not while a tour step is showing or while we are tidying:
    // then it was our own "Show me").
    if (names[name] && !quiet && !(current && current.tour)) {
      (seen[name] = seen[name] || []).push({ year: year, data: data });
      if (seen[name].length > 12) seen[name].shift();
    }
    // Advice is due once the new year's news card is closed.
    if (name === "news:close" && started && on && year >= 1764 && adviceYear !== year) {
      adviceYear = year; pendingAdvice = true;
      if (!current) maybeShow(500);
      else if (current.tip) { complete(current); return; }   // the year's one-line tip makes way for the advice
    }
    // Something else has started speaking: fall quiet. A one-off tip or advice is dropped (the round button brings it back).
    if (current && !(current.wait === name && matches(current, data)) && otherUp(current)) {
      if (current.oneOff) advising = false;
      hideBubble();
      return;
    }
    if (!current) { if (started && on && !advising) maybeShow(AFTER_ACTION_MS); else if (inited) updateButton(); return; }
    if (!on || current.oneOff) { return; }
    if (current.wait === name && matches(current, data)) {
      complete(current);   // complete() pauses a moment so the player sees the result before the next words
    } else {
      kick();    // something happened (a card opened, a screen changed) so the target may have moved
    }
  }

  // "Show me" is only offered when it can really show: a town that is yours, a letter that is in the post.
  function canShow(m) {
    if (!m) return false;
    if (m.openLetter) return typeof DolLetters !== "undefined" && !!DolLetters.list && DolLetters.list().some(function (l) { return l.id === m.openLetter; });
    var town = m.openTown || m.goTown;
    if (town && !(typeof T13 !== "undefined" && T13.townById && T13.townById[town] && T13.townById[town].colony === colony)) return false;
    if (m.openCard) return typeof DolCards !== "undefined";
    if (m.openMat) return typeof DolMat !== "undefined";
    return true;
  }

  // "Show me": do the step for the player using the page helpers (all guarded: they may not exist yet).
  function runShowMe(s) {
    if (!s || !s.showMe) return;
    var m = s.showMe, f;
    s._shown = true;          // what opens now is his own doing, so the bubble may stay beside it
    if (m.openCard && typeof DolCards !== "undefined" && DolCards.open) DolCards.open({ kind: m.openCard, id: m.openCard });
    if (m.openMat && typeof DolMat !== "undefined") DolMat.open();
    if (m.openLetter && typeof DolLetters !== "undefined") DolLetters.open(m.openLetter);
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
      advising = false; pendingAdvice = false;
      tidy(current);                      // leaving mid-tour: close what Show me opened
      hideBubble();
      if (was && typeof DolBus !== "undefined") DolBus.emit("advisor:off", {});
    } else {
      if (!was && typeof DolBus !== "undefined") DolBus.emit("advisor:on", {});
      showCurrent();
      // Nothing waiting for this year? Give a quick tip instead of silence.
      if (started && !current) showAdvice(true);
    }
  }

  // ---- "My advice this year" ---------------------------------------------------------------------------------------
  // From 1764 on, once the year's news is closed, the advisor gives one to three concrete tips worked out from the game
  // itself. Every tip is a row in RULES below: a plain test on the numbers and the words to say. A tip that fits exactly one
  // catalogue action (DolActions) also gets a "Do it for me" button. Nothing here changes a rule; it only reads the game
  // (DolPlay.preview is an exact, side-effect-free look at next year) and, when asked, presses the same buttons the player could.
  var ADVICE_MAX = 3;
  var HOARD_COIN = 150;                 // more Coin than this sitting idle earns a nudge to invest
  var FOOD_SECTORS = ["farms", "fisheries"];
  var INVEST_SECTORS = ["fisheries", "mills", "trading", "shipyards", "lumber", "farms"];   // good all-round builds, best first
  var SECTOR_NAME = { farms: "Farms", fisheries: "Fisheries", mills: "a Mill", trading: "a Trading house", shipyards: "a Shipyard", lumber: "a Lumber camp", schools: "a School", plantations: "Plantations", militia: "a Militia company" };
  var SCORE_NAME = { wealth: "Wealth", people: "People", service: "Service", influence: "Influence" };
  var SCORE_HINT = {
    wealth: "Build things that earn Coin, such as Fisheries or a Trading house.",
    people: "Food and farms keep your people growing.",
    service: "Sending aid or calling the militia earns Service. Open Diplomacy to send aid, or the Militia desk to muster.",
    influence: "Invite someone to your Council, or build a Trading house."
  };

  function dol(fn, fallback) { try { return fn(); } catch (e) { return fallback; } }
  function takeSnap() {
    if (typeof DolPlay === "undefined" || !DolPlay.standings) return null;
    return dol(function () { var st = DolPlay.standings(); return { year: DolPlay.year(), rank: st.rank, mine: st.mine }; }, null);
  }
  function ordinal(n) { var v = n % 100, t = ["th", "st", "nd", "rd"]; return n + (t[(v - 20) % 10] || t[v] || t[0]); }

  // Find one legal catalogue action that builds one of `sectors` (first sector in the list wins) in any of your towns.
  function findBuild(ctx, sectors) {
    if (typeof DolActions === "undefined" || !DolActions.list || !ctx.pv || !ctx.pv.towns) return null;
    var lists = ctx.pv.towns.map(function (t) { return { t: t, list: dol(function () { return DolActions.list({ level: "town", town: t.id }); }, []) }; });
    for (var i = 0; i < sectors.length; i++) {
      for (var j = 0; j < lists.length; j++) {
        for (var k = 0; k < lists[j].list.length; k++) {
          var e = lists[j].list[k];
          if (e && e.legal && e.order && e.order.type === "invest" && e.order.sector === sectors[i]) return { entry: e, town: lists[j].t.name, sector: sectors[i] };
        }
      }
    }
    return null;
  }
  // The first catalogue entry for your colony that passes a test and is not already in your orders.
  function findColonyEntry(test) {
    if (typeof DolActions === "undefined" || !DolActions.list) return null;
    var list = dol(function () { return DolActions.list({ level: "colony" }); }, []), orders = dol(function () { return DolPlay.draft().list; }, []);
    for (var i = 0; i < list.length; i++) {
      var e = list[i];
      if (!test(e) || e.current || e.legal === false) continue;
      if (e.order && orders.some(function (o) { return JSON.stringify(o) === JSON.stringify(e.order); })) continue;
      return e;
    }
    return null;
  }
  function buildAct(b) { return b ? { entry: b.entry, said: "I would build " + SECTOR_NAME[b.sector] + " in " + b.town + "." } : null; }

  // Each rule: (ctx) -> null or { text, act? }. The table order is the priority order.
  var RULES = [
    function coinShort(c) {
      if (c.pv && c.pv.coin && c.pv.coin.end < 0) return { text: "Careful: with these orders you would run out of Coin by the end of the year. Remove an order, or raise taxes in the Assembly." };
    },
    function trouble(c) {
      if (typeof DolActions === "undefined" || !DolActions.events) return null;
      var evs = dol(function () { return DolActions.events(); }, []);
      if (!evs.length) return null;
      var t = evs.sort(function (a, b) { return b.stage - a.stage; })[0], best = null;
      var deskNames = { people: "The People", trade: "Trade and Works", frontier: "the Frontier" };
      dol(function () { return DolActions.list({ level: "colony" }); }, []).forEach(function (e) {
        if (!best && e.legal && t.responses.indexOf(e.id) >= 0 && !(e.veto)) best = e;
      });
      var say = t.name + " has struck (stage " + t.stage + " of 3). " + t.ifIgnored + " Open " + (deskNames[t.desk] || "the desk") + " and answer it.";
      return { text: say, act: best ? { entry: best, said: "I would " + best.label.charAt(0).toLowerCase() + best.label.slice(1) + "." } : null };
    },
    function boycott(c) {
      var lines = c.br && c.br.lines || [];
      if (lines.some(function (l) { return l.indexOf("A boycott") === 0; })) {
        return { text: "A boycott is called this year. It only works if enough colonies join, and joining costs your trade. So every colony is tempted to stay out and let the others pay! Decide in the Assembly.", act: (function () { var e = findColonyEntry(function (x) { return x.id === "law:boycott:join"; }); return e ? { entry: e, said: "Joining earns Service and Goodwill: I would join." } : null; })() };
      }
    },
    function cheapMoves(c) {
      if (year < 1764) return null;
      var inv = findColonyEntry(function (x) { return x.kind === "invite"; });
      if (inv && inv.legal) return { text: "A leader on your Council raises your Influence, and it is the best-value order you have: it costs " + Math.round(inv.cost.total) + " Coin and 1 Goodwill.", act: { entry: inv, said: "I would " + inv.label.charAt(0).toLowerCase() + inv.label.slice(1) + "." } };
      var rs = findColonyEntry(function (x) { return x.id === "act:resolves"; });
      if (rs && rs.legal) return { text: "Passing resolves against the Acts is cheap, and it raises Patriot feeling, Unity and Influence. Britain will notice, so do not overdo it.", act: { entry: rs, said: "I would pass resolves." } };
    },
    function angryTown(c) {
      var towns = c.pv && c.pv.towns || [];
      for (var i = 0; i < towns.length; i++) {
        if (towns[i].mood && towns[i].mood.now === "angry") {
          var m = dol(function () { return DolPlay.townMood(towns[i].id); }, null), why = "";
          if (m && m.reasons) m.reasons.forEach(function (r) { if (!why && /unhappy|restless|high|Not enough|leaving|Troops/.test(r)) why = r; });
          return { text: "Look at " + towns[i].name + ": the people there are angry. " + (why || "Open its card to see why.") };
        }
      }
    },
    function food(c) {
      var f = c.pv && c.pv.goods && c.pv.goods.food;
      if (f && f.made < f.used) {
        var b = findBuild(c, FOOD_SECTORS);
        return { text: "Your people will eat more Food than you make. Build farms or fisheries so nobody goes hungry.", act: buildAct(b) };
      }
    },
    function milestone(c) {
      var ms = dol(function () { return DolPlay.milestones ? DolPlay.milestones() : []; }, []);
      var m = ms.filter(function (x) { return x.next && x.next.gap / x.next.at <= 0.2; })[0];
      if (!m) return null;
      var help = findColonyEntry(function (x) { return (x.id === "act:relief" || x.id === "act:market") && x.legal; });
      return { text: m.text + ". Only " + Math.round(m.next.gap).toLocaleString("en-US") + " more people. Contented, well-fed people grow faster: see Growth on the People desk.", act: help ? { entry: help, said: "I would " + help.label.charAt(0).toLowerCase() + help.label.slice(1) + "." } : null };
    },
    function rank(c) {
      if (!c.st || !snapPrev || !snapPrev.mine || c.st.rank <= snapPrev.rank) return null;
      var worst = null, drop = 0;
      Object.keys(SCORE_NAME).forEach(function (k) { var d = (snapPrev.mine[k] || 0) - (c.st.mine[k] || 0); if (d > drop) { drop = d; worst = k; } });
      var said = "Your rank slipped from " + ordinal(snapPrev.rank) + " to " + ordinal(c.st.rank) + ". ";
      return { text: said + (worst ? "Your " + SCORE_NAME[worst] + " score fell most. " + SCORE_HINT[worst] : "The other colonies grew faster than you did this year.") };
    },
    function newSlot() {
      var u = dol(function () { return DolPlay.slotsUsed(); }, null), n = u && u.locked[0];
      if (n && n.met && u.normal >= u.slots) return { text: "Your order slots are full, and your Secret Mission has earned you another for " + Math.round(n.cost) + " Coin: see the gold slot in This Year." };
    },
    function powerReady() {
      var r = dol(function () { return DolPlay.road("trade"); }, null), n = r && r.rungs[r.owned];
      if (n && n.legal && !n.ordered) return { text: n.name + " is yours for " + Math.round(n.cost) + " Coin: you have done the deed. See the powers on the Trade desk." };
    },
    function hoard(c) {
      if (c.pv && c.pv.coin && c.pv.coin.now > HOARD_COIN) {
        return { text: "You have " + Math.round(c.pv.coin.now) + " Coin sitting in the chest. It counts toward your score as it sits, so spend it only on what a building can pay back over the years.", act: buildAct(findBuild(c, INVEST_SECTORS)) };
      }
    },
    function goal(c) {
      var g = dol(function () { return DolPlay.goals(); }, null), miss = g && g.list.filter(function (x) { return !x.onTrack; })[0];
      if (miss) return { text: "Not sure what to do? This year's goal: " + miss.text + ". " + miss.how + " Your Playbook shows all three goals and your six plans." };
    },
    function noOrders(c) {
      if (year > 1763 && c.draftEmpty) return { text: "You have not given any orders yet. Orders are how your colony grows. Click a town to see what it can do." };
    }
  ];

  function adviceList() {
    if (typeof DolPlay === "undefined" || !DolPlay.preview) return [];
    var ctx = {
      pv: dol(function () { var p = DolPlay.preview(); return p && p.ok ? p : null; }, null),
      st: dol(function () { return DolPlay.standings(); }, null),
      br: dol(function () { return DolPlay.britain(); }, null),
      draftEmpty: dol(function () { return DolPlay.draft().list.length === 0; }, false)
    };
    var out = [];
    for (var i = 0; i < RULES.length && out.length < ADVICE_MAX; i++) {
      var r = dol(function () { return RULES[i](ctx); }, null);
      if (r && r.text) out.push(r);
    }
    return out;
  }

  // "Do it for me": the same call and the same bus event the player's own button would make.
  function doIt(entry) {
    if (!entry) return { ok: false };
    if (entry.policy) {
      var r1 = dol(function () { return DolPlay.setPolicy(entry.policy.key, entry.policy.value); }, { ok: false });
      if (r1 && r1.ok !== false && typeof DolBus !== "undefined") DolBus.emit("policy:set", { key: entry.policy.key, value: entry.policy.value });
      return r1 || { ok: false };
    }
    var r2 = dol(function () { return DolPlay.addOrder(entry.order); }, { ok: false });
    if (r2 && r2.ok && typeof DolBus !== "undefined") DolBus.emit("order:add", { order: r2.order || entry.order });
    return r2 || { ok: false };
  }

  // Show the tips one bubble at a time. Returns false (and shows nothing) when there is nothing to say and it was not asked for.
  function startAdvice(manual) {
    if (!started || !on) return false;
    advisorPerson = findAdvisor();
    if (!advisorPerson) return false;
    var list = adviceList();
    if (!list.length) {
      if (!manual) return false;
      advising = true;
      display({ id: "advice-none", year: year, target: null, wait: "next", oneOff: true, say: "Nothing urgent this year. " + ((DolAdvisorScript && (DolAdvisorScript.tips[year] || DolAdvisorScript.generalTip)) || "Good luck!"),
        choices: [{ label: "Thanks", run: endAdvice }] });
      return true;
    }
    advising = true;
    showAdviceItem(list, 0, "");
    return true;
  }
  function showAdviceItem(list, i, note) {
    if (i >= list.length) { endAdvice(); return; }
    var it = list[i], more = function () { showAdviceItem(list, i + 1, ""); };
    var choices = [{ label: "Thanks", run: more }];
    if (it.act && it.act.entry) {
      choices.push({ label: "Do it for me", run: function () {
        var r = doIt(it.act.entry);
        if (r && r.ok !== false) showAdviceItem(list, i + 1, "Done!");
        else showAdviceItem(list.slice(0, i).concat([{ text: "That did not work just now. Try it yourself from the town card." }], list.slice(i + 1)), i, "");
      } });
    }
    var head = (note ? note + " " : "") + (list.length > 1 ? "Advice " + (i + 1) + " of " + list.length + ". " : "My advice this year. ");
    display({ id: "advice-" + i, year: year, target: null, wait: "next", oneOff: true, advice: true, say: head + it.text + (it.act && it.act.said ? " " + it.act.said : ""), choices: choices });
  }
  function endAdvice() { advising = false; hideBubble(); maybeShow(AFTER_ACTION_MS); }

  // The round button, and "advice any time": gives the tips (or a short tip when all is well).
  function showAdvice(manual) {
    if (!started || !on) return false;
    if (advising) return true;
    return startAdvice(!!manual);
  }

  // Replay the opening tour from "Shall I show you around?" (for the Objectives card's "Show me around again" button).
  function tour() {
    if (!inited) return false;
    if (!started) { pendingJump = "tour-offer"; return true; }
    advising = false; pendingAdvice = false;
    on = true; seen = {}; finished = false; idx = indexOf("tour-offer"); save();
    hideBubble(); showCurrent();
    return true;
  }

  // Test links turn saving off, so they cannot reset or overwrite the player's real lesson progress.
  function setSaving(v) { saving = !!v; }

  function reset() {
    idx = 0; finished = false; on = true; seen = {}; advising = false; save();
    if (started) { hideBubble(); maybeShow(0); }
  }

  // Jump to a step by id (testing). Moves the year forward if needed so the step is allowed to show.
  function jump(id) {
    var i = indexOf(id);
    if (i < 0 && DolAdvisorScript.aliases) i = indexOf(DolAdvisorScript.aliases[id]);
    if (i < 0) return false;
    if (!started) { pendingJump = id; return true; }
    idx = i; finished = false; on = true; seen = {}; advising = false;
    if (steps[i].year > year) year = steps[i].year;
    save(); hideBubble(); showCurrent();
    return true;
  }

  // ---- Wiring ----------------------------------------------------------------------------------------------------------
  function onGameStart(d) {
    d = d || {};
    colony = d.colony || colony;
    started = true;
    // a brand-new game gets the lesson from the top with the advisor on; a carried-on game keeps the player's choice
    if (!d.loaded) { idx = 0; finished = false; on = !forcedOff; seen = {}; advising = false; pendingAdvice = false; year = 1763; adviceYear = 0; save(); }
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
      if (q.get("tutorial") === "off") { on = false; forcedOff = true; }   // screenshots and tests: no advisor bubble (not saved)
      if (q.get("tut")) pendingJump = q.get("tut");
    } catch (e) { /* old browser: skip the options */ }

    if (typeof DolBus === "undefined") return;
    DolBus.on("game:start", onGameStart);
    DolBus.on("year:start", function (d) {
      if (d && typeof d.year === "number") year = Math.max(year, d.year);
      // Remember where the colony stood at the start of each year, so advice can say what made the rank fall.
      var sn = takeSnap();
      if (sn && (!snapNow || snapNow.year !== sn.year)) { snapPrev = snapNow; snapNow = sn; }
      // A step left over from an earlier year (the player raced ahead) would hang on screen forever: drop it, and
      // settle() then skips every remaining step of the earlier years. A one-off tip is not progress, so it stays.
      if (started && current && !current.oneOff && current.year < year) hideBubble();
      if (started && !current) maybeShow(0);
    });
    // Every event that any step might wait for. One listener each; it only acts if the current step is waiting for it.
    steps.forEach(function (s) { if (s.wait && s.wait !== "next") names[s.wait] = true; });
    ["card:open", "card:close", "town:select", "screen:open", "screen:close", "level:change", "order:add", "order:remove", "policy:set", "news:open", "news:close"].forEach(function (n) { names[n] = true; });
    Object.keys(names).forEach(function (n) { DolBus.on(n, function (d) { onEvent(n, d); }); });

    // The map moves under the spotlight when the player drags or zooms, and the window can resize.
    window.addEventListener("resize", kick);
    // A card slides in and its contents scroll: look again when that finishes (capture: these events do not bubble).
    ["animationend", "transitionend", "scroll"].forEach(function (t) { window.addEventListener(t, kick, { passive: true, capture: true }); });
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

  return { init: init, setSaving: setSaving, isOn: function () { return on; }, setOn: setOn, reset: reset, jump: jump, tour: tour, advice: function () { return showAdvice(true); } };
})();

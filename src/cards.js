// DAWN OF LIBERTY: the cards. ONE card design for everything you can click to learn about: a person, a town, a kind of
// building, the news of a year, or a law. A card has a picture at the top, a name, a one-line role, a few plain
// sentences, a "Did you know?", and "What this can do for you" with buttons that do things.
//
// The card is a layer above the map. On wide screens it slides in on the right (and leaves the bottom 140px free for
// the Orders tray); on narrow screens it becomes a bottom sheet (see cards.css).
//
// It asks other parts for facts and never keeps game state of its own. Every other part (DolPlay, DolPeople,
// DolBus) is checked with typeof first, so a card still opens if one of them isn't loaded yet.
// All text goes on the page with textContent, never innerHTML, so game text can't turn into page code.
//
// Numbered sections: 1 word tables, 2 small helpers, 3 pictures, 4 card builders, 5 the layer, 6 public functions.
var DolCards = (function () {
  "use strict";

  // ---- 1. Word tables ----------------------------------------------------------------------------------------------
  // What each building kind is, in plain words. "story" is 2-3 sentences; "dyk" is the "Did you know?".
  // Plantations: the owner reviews the wording of hard history first, so for now the card says only that it is coming.
  const SECTORS = {
    farms:       { name: "Farms", role: "Grows food", story: "Farms grow wheat, corn and vegetables, so your people always have enough to eat. A colony with plenty of food grows faster.", dyk: "Most colonists were farmers. About nine out of every ten people lived on farms or in tiny villages." },
    plantations: { name: "Plantations", role: "Big farms for cash crops", story: "The full story of Virginia's plantations is being written for this card.", dyk: "" },
    fisheries:   { name: "Fisheries", role: "Fishing boats and drying racks", story: "Fishing boats bring in cod and other fish, which feed your people and sell well abroad. A harbour is needed.", dyk: "Fish were salted and dried so they would keep for months, even on a long sea trip." },
    lumber:      { name: "Lumber", role: "Sawmills and timber", story: "Lumberjacks cut tall trees for boards, barrels and ship masts. Timber is one of the colonies' best goods to sell.", dyk: "The tallest pine trees were saved for the Royal Navy, to be masts for warships." },
    shipyards:   { name: "Shipyards", role: "Where ships are built", story: "A shipyard builds the ships that carry your goods across the ocean. It earns some Coin, slowly, and uses plenty of timber.", dyk: "Colonial shipyards built about a third of all the ships sailing under the British flag." },
    mills:       { name: "Mills and Distilleries", role: "Grinding and brewing", story: "A mill uses a river to turn heavy stones that grind grain into flour. Distilleries turn molasses into rum, a popular trade good.", dyk: "A mill wheel could turn all day and night without anyone pushing it: the river did the work." },
    trading:     { name: "Trading Houses", role: "Merchants and warehouses", story: "Merchants buy and sell your goods and bring back things from far away. Trading houses earn Coin and help you get imported goods.", dyk: "Merchants kept careful account books, and a good name for paying debts mattered more than money in the bank." },
    schools:     { name: "Schools and Press", role: "Teaching and printing", story: "Schools teach children to read and write, and printing presses spread news and ideas. Educated people tend to speak up about their rights.", dyk: "Printers in the colonies published newspapers, almanacs and pamphlets that people read aloud in taverns." },
    militia:     { name: "Militia", role: "Neighbours who train together", story: "The militia is made of ordinary men who drill together and can be called on to protect the colony. More militia means a safer colony.", dyk: "Militia kept their own muskets at home, and drill days were part training, part neighbourhood party." },
  };
  // The Assembly's laws (policies). "what" says it in one line; each option says what it does, plainly.
  // Reuses the hints from panels.js as a starting point. These are the game's own rules, not history claims.
  const LAWS = {
    tax:     { name: "Taxes", what: "How much your colony asks its own people to pay each year.", dyk: "Colonists paid taxes to their own assemblies, and they were proud of that right.",
               options: { low: "Low taxes: people are happier, but you collect less Coin.", normal: "Normal taxes: a fair balance of Coin and happiness.", high: "High taxes: more Coin for you, but people grow unhappy." } },
    land:    { name: "Selling land", what: "The price you set for new farmland.", dyk: "Land was the colonies' great treasure, and many families came across the ocean just to own some.",
               options: { cheap: "Cheap land: draws settlers, so your colony grows, but you earn less.", normal: "Normal prices: steady growth and steady Coin.", strict: "Strict prices: more Coin, but fewer settlers arrive." } },
    tol:     { name: "Who may settle", what: "Which newcomers are welcome in your colony.", dyk: "Colonies that welcomed people of many faiths often grew the fastest.",
               options: { open: "Open to other faiths: more people come, and your colony grows.", main: "Main faith only: calmer at home, but fewer newcomers." } },
    stance:  { name: "Answer to Britain", what: "How your colony replies when the King's government makes a new law.", dyk: "Colonists often wrote letters of protest first, and sometimes saved stronger action for later.",
               options: { comply: "Obey: Britain is pleased, but your people may grumble.", petition: "Ask politely: send a respectful request. It earns respect, and sometimes it works.", defy: "Defy: your people cheer, but Britain grows suspicious." } },
    west:    { name: "Western lands", what: "Whether to keep to the Proclamation Line or push beyond it.", dyk: "The Line was meant to keep peace in the west, but many colonists wanted to settle beyond it anyway.",
               options: { honour: "Keep to the Line: Britain is pleased, and the west stays calmer.", push: "Push west: some land and newcomers, but raids wear down Defense and people, and Britain is displeased." } },
    trade:   { name: "Trade rules", what: "Whether your merchants follow Britain's trade laws.", dyk: "Smuggling was common. Ship captains often slipped goods past the customs men.",
               options: { legal: "Follow the rules: safe and steady.", smuggleLittle: "Smuggle a little: usually loses some goods to customs, and Britain grows suspicious.", smuggleLot: "Smuggle a lot: usually loses more goods to customs, and Britain watches closely." } },
    boycott: { name: "Boycott of British goods", what: "Whether your colony joins a refusal to buy British goods when one is called.", dyk: "A boycott only works if many colonies join together, and that is hard to do.",
               options: { no: "Stay out: you keep your trade, but you don't help the cause.", join: "Join: you lose some trade income, and the cause gets stronger." } },
  };
  const HELP_WORDS = {   // what a person is good at (the person's "help" key), said plainly
    petition: "Good at writing to Britain", muster: "Good at drilling the militia", trade: "Good at trade and business",
    west: "Knows the western frontier", school: "Good at schools and printing", mission: "Good at your colony's mission", advice: "A wise person to ask for advice",
  };
  // Sourced "did you know" lines for Virginia's towns (docs/history/virginia-1763.md, section 3). They replace the older
  // lines in data.js, which the history check has not confirmed. Other colonies' towns still use data.js, unchecked.
  const TOWN_FACTS = {
    williamsburg: "Williamsburg's theatre, built in 1718, was the first in colonial America.",
    norfolk: "On 1 January 1776, during the war, Norfolk was burned and almost destroyed.",
    richmond: "A 1744 law banned wooden chimneys in Richmond, because of the danger of fire.",
    fredericksburg: "George Washington's family farm from 1738 was just across the river from Fredericksburg.",
    alexandria: "A teenage George Washington drew a map of Alexandria's first town lots in 1749.",
    winchester: "George Washington won his first election at Winchester, in 1758.",
  };
  // Backup facts if the game can't tell us a year's news (the current year is read live from DolPlay.britain()).
  const NEWS_FALLBACK = "No news has reached the post for this year yet.";

  // ---- 2. Small helpers --------------------------------------------------------------------------------------------
  function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function button(label, cls, fn) { const b = el("button", cls, label); b.type = "button"; if (fn) b.addEventListener("click", fn); return b; }
  function has(obj, name) { return typeof obj !== "undefined" && obj && typeof obj[name] === "function"; }
  function say(name, data) { if (typeof DolBus !== "undefined" && DolBus && DolBus.emit) DolBus.emit(name, data); }
  function plays() { return typeof DolPlay !== "undefined" ? DolPlay : null; }
  function peopleMod() { return typeof DolPeople !== "undefined" ? DolPeople : null; }
  const NUM_FMT = typeof Intl !== "undefined" ? new Intl.NumberFormat("en-US") : { format: String };
  // DolPlay only works once a game has started: any call can throw "no game yet". A card must never break on that.
  function safe(fn, fallback) { try { const v = fn(); return v === undefined ? fallback : v; } catch (e) { return fallback; } }

  // ---- 3. Pictures (drawn on canvas, our own simple shapes) ----------------------------------------------------------
  // Each picture is painted on a 300 x 150 sheet; the canvas is scaled by CSS.
  const PW = 300, PH = 150;
  function newPicture() {
    const cv = document.createElement("canvas"); cv.width = PW * 2; cv.height = PH * 2; cv.className = "dc-pic";
    const c = cv.getContext("2d"); c.scale(2, 2); return { cv: cv, c: c };
  }
  function sky(c, top, bottom) { const g = c.createLinearGradient(0, 0, 0, PH); g.addColorStop(0, top); g.addColorStop(1, bottom); c.fillStyle = g; c.fillRect(0, 0, PW, PH); }
  function rect(c, x, y, w, h, fill, stroke) { c.fillStyle = fill; c.fillRect(x, y, w, h); if (stroke) { c.lineWidth = 1.6; c.strokeStyle = stroke; c.strokeRect(x, y, w, h); } }
  function poly(c, pts, fill, stroke) { c.beginPath(); pts.forEach(function (p, i) { i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]); }); c.closePath(); c.fillStyle = fill; c.fill(); if (stroke) { c.lineWidth = 1.6; c.strokeStyle = stroke; c.lineJoin = "round"; c.stroke(); } }
  function disc(c, x, y, r, fill) { c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fillStyle = fill; c.fill(); }
  const INK = "#2b1d14";
  // A little house; used for towns and some buildings.
  function house(c, x, y, w, h, wall, roof) { rect(c, x, y - h, w, h, wall, INK); poly(c, [[x - 3, y - h], [x + w / 2, y - h - h * 0.6], [x + w + 3, y - h]], roof, INK); rect(c, x + w * 0.4, y - h * 0.55, w * 0.2, h * 0.55, "#5a3a22"); rect(c, x + w * 0.1, y - h * 0.75, w * 0.18, h * 0.22, "#bfe0e8"); }

  // A town: sky, hills, water if it has a harbour or river, and houses (more of them for a bigger town).
  function townPicture(t, pop) {
    const p = newPicture(), c = p.c;
    sky(c, "#a9d0e0", "#f3e6c4");
    c.fillStyle = "#8fae7e"; c.beginPath(); c.moveTo(0, 100); c.quadraticCurveTo(80, 60, 160, 92); c.quadraticCurveTo(230, 70, 300, 96); c.lineTo(300, 150); c.lineTo(0, 150); c.fill();
    rect(c, 0, 108, PW, 42, "#a8c47a");
    if (t.coastal) { rect(c, 0, 120, PW, 30, "#4f89a8"); c.strokeStyle = "rgba(255,255,255,0.5)"; c.lineWidth = 1.4; for (let i = 0; i < 6; i++) { c.beginPath(); c.moveTo(10 + i * 50, 132 + (i % 2) * 8); c.quadraticCurveTo(22 + i * 50, 126 + (i % 2) * 8, 34 + i * 50, 132 + (i % 2) * 8); c.stroke(); }
      // a little ship
      poly(c, [[220, 132], [262, 132], [254, 143], [228, 143]], "#7a4a2a", INK); rect(c, 240, 104, 2.5, 28, INK); poly(c, [[243, 106], [262, 124], [243, 124]], "#fbf6e8", INK); }
    else if (t.river) { c.fillStyle = "#5f97b4"; c.beginPath(); c.moveTo(0, 150); c.quadraticCurveTo(110, 122, 170, 134); c.quadraticCurveTo(230, 146, 300, 124); c.lineTo(300, 150); c.fill(); }
    const n = pop >= 4000 ? 6 : pop >= 1500 ? 4 : 3, walls = ["#e8d9a8", "#d9b38a", "#cfd9b0", "#e3c0a0", "#dcd0b4", "#c9b08a"], roofs = ["#a8503a", "#6a4a3a", "#8a5a4a"];
    for (let i = 0; i < n; i++) house(c, 20 + i * (250 / n), 112 + (i % 2) * 6, 30 + (i % 3) * 4, 20 + (i % 2) * 6, walls[i % walls.length], roofs[i % roofs.length]);
    // a steeple for the church, always on the left-middle
    rect(c, 140, 70, 14, 40, "#f3ead0", INK); poly(c, [[138, 70], [147, 46], [156, 70]], "#6a4a3a", INK); rect(c, 146, 38, 2, 10, INK);
    disc(c, 262, 30, 15, "rgba(255,236,160,0.9)");
    return p.cv;
  }

  // A building icon for each sector: one friendly picture each.
  function buildingPicture(sector) {
    const p = newPicture(), c = p.c;
    sky(c, "#bcdbe4", "#f3e6c4"); rect(c, 0, 112, PW, 38, "#a8c47a");
    if (sector === "shipyards") { rect(c, 0, 112, PW, 38, "#4f89a8"); poly(c, [[70, 100], [230, 100], [210, 128], [90, 128]], "#7a4a2a", INK); rect(c, 148, 36, 4, 64, INK); poly(c, [[154, 40], [200, 92], [154, 92]], "#fbf6e8", INK); poly(c, [[146, 50], [110, 92], [146, 92]], "#fbf6e8", INK); rect(c, 60, 128, 180, 6, "#5a3a22"); }
    else if (sector === "farms" || sector === "plantations") { house(c, 190, 106, 70, 40, "#b5483e", "#6a4a3a"); c.strokeStyle = "#7a9a3a"; c.lineWidth = 5; for (let i = 0; i < 4; i++) { c.beginPath(); c.moveTo(20 + i * 40, 150); c.lineTo(60 + i * 30, 114); c.stroke(); } for (let i = 0; i < 5; i++) { disc(c, 30 + i * 28, 120 + (i % 2) * 10, 5, "#e6c340"); } }
    else if (sector === "fisheries") { rect(c, 0, 106, PW, 44, "#4f89a8"); poly(c, [[80, 100], [220, 100], [200, 126], [100, 126]], "#a8503a", INK); rect(c, 148, 50, 3, 50, INK); poly(c, [[152, 54], [190, 96], [152, 96]], "#f3e6c4", INK); c.fillStyle = "#e6b04a"; c.beginPath(); c.ellipse(60, 136, 16, 7, 0, 0, Math.PI * 2); c.fill(); poly(c, [[44, 136], [34, 128], [34, 144]], "#e6b04a"); disc(c, 68, 134, 2, INK); }
    else if (sector === "lumber") { for (let i = 0; i < 3; i++) { rect(c, 190 + i * 30, 70, 10, 42, "#6a4a2a", INK); poly(c, [[180 + i * 30, 76], [195 + i * 30, 30], [210 + i * 30, 76]], "#3f7a4a", INK); } for (let i = 0; i < 6; i++) { c.fillStyle = "#b0824a"; c.beginPath(); c.ellipse(40 + (i % 3) * 32, 130 - Math.floor(i / 3) * 18, 15, 9, 0, 0, Math.PI * 2); c.fill(); c.strokeStyle = INK; c.lineWidth = 1.5; c.stroke(); disc(c, 40 + (i % 3) * 32, 130 - Math.floor(i / 3) * 18, 4, "#d6aa6a"); } }
    else if (sector === "mills") { rect(c, 0, 128, PW, 22, "#5f97b4"); rect(c, 90, 56, 90, 72, "#e8d9a8", INK); poly(c, [[84, 58], [135, 20], [186, 58]], "#8a5a4a", INK); rect(c, 125, 92, 22, 36, "#5a3a22"); c.save(); c.translate(196, 108); c.strokeStyle = INK; c.lineWidth = 2; disc(c, 0, 0, 24, "#b0824a"); disc(c, 0, 0, 20, "#d6aa6a"); for (let i = 0; i < 6; i++) { c.rotate(Math.PI / 3); c.beginPath(); c.moveTo(0, 0); c.lineTo(0, 24); c.stroke(); } c.restore(); }
    else if (sector === "trading") { house(c, 90, 112, 110, 50, "#d9b38a", "#6a4a3a"); rect(c, 112, 80, 24, 24, "#bfe0e8", INK); rect(c, 154, 80, 24, 24, "#bfe0e8", INK); for (let i = 0; i < 3; i++) { c.fillStyle = "#a8743a"; c.beginPath(); c.ellipse(230 + i * 20, 128, 10, 14, 0, 0, Math.PI * 2); c.fill(); c.strokeStyle = INK; c.stroke(); } disc(c, 40, 100, 14, "#e6c340"); c.strokeStyle = INK; c.lineWidth = 1.6; c.stroke(); }
    else if (sector === "schools") { house(c, 80, 112, 120, 54, "#e8d9a8", "#8a5a4a"); rect(c, 134, 24, 14, 22, "#e8d9a8", INK); poly(c, [[130, 24], [141, 8], [152, 24]], "#8a5a4a", INK); disc(c, 141, 34, 4, "#c9a24b"); poly(c, [[210, 120], [250, 114], [250, 136], [210, 142]], "#fbf6e8", INK); poly(c, [[250, 114], [290, 120], [290, 142], [250, 136]], "#f0e6c8", INK); }
    else if (sector === "militia") { rect(c, 148, 30, 4, 100, INK); poly(c, [[152, 34], [210, 46], [152, 62]], "#b5483e", INK); disc(c, 168, 48, 3, "#fbf6e8"); c.fillStyle = "#b5483e"; c.beginPath(); c.ellipse(80, 118, 28, 18, 0, 0, Math.PI * 2); c.fill(); c.strokeStyle = INK; c.lineWidth = 1.6; c.stroke(); rect(c, 52, 112, 56, 6, "#f3e6c4", INK); rect(c, 225, 100, 50, 5, "#6a4a2a", INK); rect(c, 270, 96, 8, 13, "#6a4a2a", INK); }
    else { house(c, 100, 112, 100, 50, "#e8d9a8", "#8a5a4a"); }
    return p.cv;
  }
  // A scroll (for news) or a pair of scales (for laws).
  function scrollPicture(kind, label) {
    const p = newPicture(), c = p.c;
    sky(c, "#d9c999", "#f3e6c4");
    if (kind === "news") {
      rect(c, 50, 22, 200, 112, "#fbf6e8", INK); c.fillStyle = INK; c.font = "bold 26px Georgia, serif"; c.textAlign = "center"; c.fillText(label, 150, 56);
      c.fillRect(70, 66, 160, 2); for (let i = 0; i < 4; i++) { c.fillRect(70, 80 + i * 12, 160 - (i % 2) * 40, 5); }
      c.fillStyle = "#b5483e"; c.beginPath(); c.arc(220, 118, 11, 0, Math.PI * 2); c.fill();
    } else {   // scales of justice, a fair choice
      rect(c, 146, 30, 8, 96, "#8a6a2e", INK); rect(c, 112, 122, 76, 10, "#8a6a2e", INK); rect(c, 70, 36, 160, 6, "#c9a24b", INK);
      [78, 222].forEach(function (x) { c.strokeStyle = INK; c.lineWidth = 1.5; c.beginPath(); c.moveTo(x, 42); c.lineTo(x - 22, 90); c.moveTo(x, 42); c.lineTo(x + 22, 90); c.stroke(); poly(c, [[x - 28, 90], [x + 28, 90], [x + 18, 102], [x - 18, 102]], "#c9a24b", INK); });
    }
    return p.cv;
  }

  // ---- 3b. Linking a button to the action catalogue ------------------------------------------------------------------------------
  // A button built the old way (from DolPlay) is matched to its DolActions entry, if that exists, so it can show the written
  // "what", the full cost and the Pros · Cons · Next year fold-out. Entries nothing matched (a town hall choice, a job for a
  // Council member) get their own button, so new kinds of actions appear without any change here.
  function withAct(a, level, ctx) {
    const act = findAction(level, ctx, a.order, a.policy);
    if (act) { a.act = act; a.ctx = ctx; a.what = act.what || a.hint; a.costLine = costText(act); }
    return a;
  }
  function moreActions(card, level, ctx, afterText) {
    const shown = card.actions.map(function (x) { return x.act; }).filter(Boolean);
    actionsFor(level, ctx).forEach(function (act) {
      if (shown.indexOf(act) >= 0 || (!act.order && !act.policy)) return;
      card.actions.push({ label: act.label + (coinOf(act) > 0 ? ", " + fmt(coinOf(act)) + " Coin" : ""), legal: act.legal !== false, why: act.why, order: act.order, policy: act.policy,
        act: act, ctx: ctx, what: act.what, costLine: costText(act), after: afterText || "Added to your orders: " + act.label.toLowerCase() + "." });
    });
  }


  // ---- Tiers, needs and "Coming soon" (chunk A). Everything is guarded: before the engine sends `tier`, `needs` and comingSoon(), nothing shows. ----
  function tierOf(a) { return a && a.tier && typeof a.tier.n === "number" && typeof a.tier.of === "number" ? a.tier : null; }
  function tierLabel(label, a) {
    const t = tierOf(a);
    return t && !/tier \d/i.test(label) ? label.replace(/(, \d+ Coin)?$/, " (tier " + t.n + " of " + t.of + ")$1") : label;
  }
  function pipsNode(t, built) {
    const row = el("span", "dc-pips"); row.setAttribute("role", "img"); row.setAttribute("aria-label", "Tier " + t.n + " of " + t.of);
    for (let i = 1; i <= t.of; i++) row.appendChild(el("i", "dc-pip" + (i <= (built != null ? built : t.n - 1) ? " on" : i === t.n ? " next" : "")));
    return row;
  }
  function needsNode(needs, cls) {
    const ul = el("ul", cls || "dc-needs");
    needs.forEach(function (n) { const li = el("li", n.met ? "met" : "unmet"); li.appendChild(el("span", "dc-tick", n.met ? "\u2713" : "\u2717")); li.appendChild(document.createTextNode(" " + n.text)); ul.appendChild(li); });
    return ul;
  }
  function unmetNeeds(a) { return Array.isArray(a && a.needs) ? a.needs.filter(function (n) { return n && !n.met; }) : []; }
  // The small extras under an action's button: tier pips, the locked "Next:" line, the plantation con.
  function tierExtras(a, wrap) {
    const t = tierOf(a.srcAct || a);
    if (t) {
      const line = el("div", "dc-tier"); line.appendChild(pipsNode(t)); line.appendChild(el("span", null, (t.name ? t.name + ": " : "") + "tier " + t.n + " of " + t.of)); wrap.appendChild(line);
      const need = unmetNeeds(a.srcAct || a);
      if (t.nextName) wrap.appendChild(el("small", "dc-next", "Next: " + t.nextName + (need.length ? ". Needs " + need.map(function (n) { return n.text.charAt(0).toLowerCase() + n.text.slice(1); }).join(" and ") + "." : ".")));
    }
    if (((a.srcAct || a).welcome === false) || (((a.srcAct || a).welcome || {}).welcome === false)) wrap.appendChild(el("small", "dc-con", "Many people here dislike new plantations: mood falls."));
  }
  function soonNode(list) {
    const box = el("div", "dc-soonbox"); box.dataset.tut = "coming-soon";
    box.appendChild(el("b", "dc-label", "Coming soon"));
    list.forEach(function (it) {
      const row = el("div", "dc-soonrow");
      row.appendChild(el("span", "dc-soonname", it.label + (it.tierName && it.tierName !== it.label ? " (" + it.tierName + ")" : "")));
      if (Array.isArray(it.needs) && it.needs.length) row.appendChild(needsNode(it.needs));
      box.appendChild(row);
    });
    return box;
  }
  function comingSoonList(townId) {
    const D = plays();
    if (!has(D, "comingSoon")) return [];
    const l = safe(function () { return D.comingSoon(townId || null); }, []);
    return Array.isArray(l) ? l : [];
  }

  // ---- 4. Card builders ----------------------------------------------------------------------------------------------
  // Each builder returns a plain description: { picture, name, role, ribbon, story: [sentences], dyk, actions: [...],
  // extras: [DOM nodes], checked }. render() turns that into the one shared layout, so all card kinds look alike.
  function townSizeWord(pop) { return pop >= 4000 ? "a big port" : pop >= 1500 ? "a busy town" : "a small town"; }

  function buildPerson(id) {
    const P = peopleMod(), p = has(P, "get") ? P.get(id) : null;
    if (!p) return null;
    const card = { picture: null, portrait: p.portrait, name: p.name, role: p.role, ribbon: p.kind === "fictional" ? "Fictional" : (p.crown ? "Works for the King" : ""),
      story: [soFar(p.bio)].filter(Boolean), dyk: soFar(p.dyk), actions: [], extras: [], checked: p.checked || p.kind === "fictional", fictionalNote: p.kind === "fictional" };
    if (p.help && HELP_WORDS[p.help]) card.extras.push(el("p", "dc-help", HELP_WORDS[p.help] + "."));
    const T = typeof T13 !== "undefined" ? T13 : null, town = T && T.townById ? T.townById[p.town] : null;
    if (town) card.extras.push(el("p", "dc-where", "Lives near " + town.name + "."));
    const D = plays();
    if (p.crown) { card.actions.push({ note: "He serves the King, so he can't join your Council. He is a person to know about." }); return card; }
    const council = has(D, "council") ? safe(function () { return D.council(); }, []) : [];
    const invitable = has(D, "invitable") ? safe(function () { return D.invitable(); }, []) : [];
    if (council.indexOf(p.id) >= 0) { card.compact = true; card.actions.push({ note: "On your Council. Give one job a year; it uses an Extra hand." }); }
    else if (invitable.indexOf(p.id) >= 0) {
      const rec = safe(function () { return D.legal().recruit; }, null), cost = rec && typeof rec.cost === "number" ? Math.round(rec.cost) : null;
      card.actions.push({ label: "Invite to your Council" + (cost != null ? ", " + cost + " Coin" : ""), legal: !rec || rec.legal !== false, why: rec && rec.why, order: { type: "recruit", person: p.id },
        after: "Invitation added to your orders. They join your Council when the year ends." });
      // say what they would do for you before you pay (Fun Tester P-Q)
      const jobs = (typeof DolRules !== "undefined" && DolRules.JOBS || []).filter(function (j) { return j.person === p.id; });
      if (jobs.length && typeof DolActions !== "undefined" && DolActions.jobName) card.actions.push({ note: "On your Council they can: " + jobs.map(function (j) { return DolActions.jobName(j.id); }).join(", or ") + "." });
    } else if (p.from > safe(function () { return D.year(); }, 0) && D) card.actions.push({ note: p.name + " is not active yet." });
    else card.actions.push({ note: "You can't invite " + p.name + " right now." });
    const ctx = { person: p.id };
    card.actions.forEach(function (a) { if (a.order) withAct(a, "person", ctx); });
    if (council.indexOf(p.id) >= 0) moreActions(card, "person", ctx);   // jobs for the year, once the catalogue offers them
    return card;
  }

  function buildTown(id) {
    const T = typeof T13 !== "undefined" ? T13 : null, t = T && T.townById ? T.townById[id] : null;
    if (!t) return null;
    const D = plays(), pop = safe(function () { const n = D.townPeople(id); return typeof n === "number" ? n : t.pop; }, t.pop);
    const kind = t.coastal ? "a harbour town" : t.river ? "a river town" : "an inland town";
    const colony = T.colonyById && T.colonyById[t.colony] ? T.colonyById[t.colony].name : "";
    const card = { nav: townNav(id), picture: townPicture(t, pop), name: t.name, role: kind.charAt(0).toUpperCase() + kind.slice(1) + (colony ? " in " + colony : "") + ", about " + NUM_FMT.format(Math.round(pop)) + " people",
      story: [t.name + " is " + townSizeWord(pop) + " founded in " + t.founded + (t.coastal ? ", with a harbour where ships tie up." : t.river ? ", beside a river that carries goods and turns mill wheels." : ", where roads bring in goods and news.")],
      dyk: soFar(TOWN_FACTS[id] || t.didYouKnow || ""), actions: [], extras: [], checked: !!TOWN_FACTS[id] };
    // who lives here: little portrait buttons that open that person's card
    const P = peopleMod(), folks = has(P, "list") ? P.list(t.colony).filter(function (p) { return p.town === id; }) : [];
    if (folks.length) {
      const row = el("div", "dc-folks");
      folks.forEach(function (p) {
        const b = button("", "dc-folk", function () { open({ kind: "person", id: p.id }); });
        b.setAttribute("aria-label", "Meet " + p.name); b.title = p.name;
        if (typeof DolPortraits !== "undefined") b.appendChild(DolPortraits.canvas(p.portrait, 44));
        b.appendChild(el("span", null, p.name.replace(/^Captain /, "Capt. ")));
        row.appendChild(b);
      });
      card.extras.push(el("p", "dc-label", "People here")); card.extras.push(row);
    }
    // what stands here
    const built = has(D, "townBuildings") ? safe(function () { return D.townBuildings(id); }, {}) : {};
    const names = Object.keys(built).filter(function (k) { return built[k] > 0 && SECTORS[k]; }).map(function (k) { return SECTORS[k].name + (built[k] > 1 ? " x" + built[k] : ""); });
    if (names.length) card.extras.push(el("p", "dc-where", "Built here by you: " + names.join(", ") + "."));
    // what you can do here
    if (has(D, "townActions")) {
      const list = safe(function () { return D.townActions(id); }, []).filter(function (a) { return !a.locked; });      // shut buildings are not offered
      list.forEach(function (a) {
        card.actions.push(withAct({ label: tierLabel(a.label, a) + ", " + Math.round(a.cost) + " Coin", legal: a.legal !== false, why: a.why, hint: a.fits, order: a.order, srcAct: a,
          after: "Added to your orders: " + a.label.toLowerCase().replace(/ here$/, "") + " in " + t.name + "." }, "town", { town: id }));
      });
      moreActions(card, "town", { town: id }, "Added to your orders for " + t.name + ".");
      const soon = comingSoonList(id); if (soon.length) card.extras.push(soonNode(soon));
      if (!card.actions.length) card.actions.push({ note: "This town belongs to another colony, or nothing can be built here right now." });
    }
    // how the people feel, with the reasons (DolPlay.townMood); drawn as a face under the card's title
    const mood = has(D, "townMood") ? safe(function () { return D.townMood(id); }, null) : null;
    if (mood && mood.face) card.mood = mood;
    const mile = has(D, "townMilestone") ? safe(function () { return D.townMilestone(id); }, null) : null;
    if (mile) card.milestone = mile;
    return card;
  }

  // The town before and after this one, going round. null when there is nowhere to flip to.
  function flipList(list, id) {
    const i = list.indexOf(id), n = list.length;
    return i < 0 || n < 2 ? null : { prev: list[(i + n - 1) % n], next: list[(i + 1) % n] };
  }
  // Your towns (for a building: only those where that kind fits).
  function myTowns(sector) {
    const T = typeof T13 !== "undefined" ? T13 : null, D = plays();
    if (!T || !T.townsOf || !has(D, "townActions")) return [];
    const mine = T.page && T.page.state ? T.page.state.player : null;
    return (mine ? T.townsOf(mine) : []).filter(function (t) {
      return safe(function () { return D.townActions(t.id); }, []).some(function (a) { return !a.locked && (!sector || a.sector === sector); });
    }).map(function (t) { return t.id; });
  }
  // "< Richmond | Norfolk | Alexandria >" at the top of a town or lot card.
  function townNav(id, sector) {
    const f = flipList(myTowns(sector), id);
    if (!f || typeof T13 === "undefined" || !T13.page || !T13.page.flipTown) return null;
    const row = el("div", "dc-nav"); row.dataset.tut = "town-nav";
    const go = function (to, label, side) {
      const b = button(label, "dc-navbtn " + side, function () { T13.page.flipTown(to, sector); });
      b.setAttribute("aria-label", (side === "prev" ? "Previous town: " : "Next town: ") + T13.townById[to].name); return b;
    };
    row.appendChild(go(f.prev, "\u25c0 " + T13.townById[f.prev].name, "prev"));
    row.appendChild(el("b", null, "Your towns"));
    row.appendChild(go(f.next, T13.townById[f.next].name + " \u25b6", "next"));
    return row;
  }

  function buildBuilding(sector, townId) {
    const info = SECTORS[sector];
    if (!info) return null;
    const T = typeof T13 !== "undefined" ? T13 : null, D = plays();
    const town = townId && T && T.townById ? T.townById[townId] : null;
    const card = { picture: buildingPicture(sector), name: info.name, role: info.role + (town ? " in " + town.name : ""), story: [info.story], dyk: info.dyk, actions: [], extras: [], checked: false };
    // A lot card (chunk O): one thing in one town. No big picture and the choice comes first, so it reads at a glance.
    const here = town && has(D, "townBuildings") ? safe(function () { return D.townBuildings(townId)[sector] || 0; }, 0) : 0;
    let ordered = false;
    if (town) {
      card.lot = sector; card.noPicture = true;
      card.role = here ? "You have built " + here + " in " + town.name : "An empty lot in " + town.name + ": nothing built yet";
      card.nav = townNav(townId, sector);
      ordered = has(D, "draft") && safe(function () { return D.draft().list.some(function (o) { return o.sector === sector && o.town === townId; }); }, false);
      if (ordered) card.role = (here ? "Being improved in " : "Being built in ") + town.name + " this year";
      if (ordered) card.status = "Ordered for this year: see This Year, on the left.";
    }
    if (town && has(D, "townActions")) {
      safe(function () { return D.townActions(townId); }, []).filter(function (a) { return a.sector === sector && !a.locked; }).forEach(function (a) {
        card.actions.push(withAct({ label: (ordered ? "Order another level" : here ? "Improve it" : "Build it") + ": " + Math.round(a.cost) + " Coin", legal: a.legal !== false, why: a.why, hint: a.fits, order: a.order, srcAct: a, after: "Added to your orders: " + a.label.toLowerCase().replace(/ here$/, "") + " in " + town.name + "." }, "town", { town: townId }));
      });
      if (!card.actions.length) card.actions.push({ note: "Nothing of this kind can be built here." });
    } else card.actions.push({ note: "Open a town's card to build one there." });
    // every tier, with what it adds and what it needs (rules table DolRules.TIERS[sector], when the engine has one)
    const tt = has(D, "tierList") ? safe(function () { return D.tierList(sector, townId || null); }, []) : [];
    if (Array.isArray(tt) && tt.length) {
      const have = town && has(D, "townBuildings") ? safe(function () { return D.townBuildings(townId)[sector] || 0; }, 0) : 0;
      const ol = el("ol", "dc-tiers");
      tt.forEach(function (t, i) {
        const reached = have >= t.levels[0];
        const li = el("li", reached ? "built" : ""); li.appendChild(el("b", null, (t.name || "Tier " + (i + 1)) + (reached ? " (built)" : "")));
        if (t.what) li.appendChild(el("span", null, " " + t.what));
        if (t.needs.length) li.appendChild(needsNode(t.needs));
        ol.appendChild(li);
      });
      card.extras.push(el("p", "dc-label", "Tiers")); card.extras.push(ol);
    }
    return card;
  }

  // The advisor's line at the foot of a letter (he says it there, so no bubble has to speak over the letter).
  function advisorHere(year) {
    const D = plays(), P = peopleMod();
    return D && P && has(P, "advisor") ? safe(function () { return P.advisor(D.player(), year); }, null) : null;
  }
  function randolphSays(year) {
    const a = advisorHere(year), lines = typeof DolAdvisorScript !== "undefined" ? DolAdvisorScript.letterLines : null;
    if (!a || !lines || !lines[year] || (typeof DolAdvisor !== "undefined" && !DolAdvisor.isOn())) return null;
    return "Mr. " + a.name.split(" ").pop() + " says: " + lines[year];
  }

  // The opening note: short, from a friend, no manual and nothing about how the story may end.
  function buildNote() {
    const D = plays(); if (!D) return null;
    const id = safe(function () { return D.player(); }, null), year = safe(function () { return D.year(); }, 1763);
    const col = typeof T13 !== "undefined" ? T13.colonyById[id] : null;
    if (!col) return null;
    const town = T13.townById[col.capital].name, a = advisorHere(year);
    const card = { scroll: true, noBack: false, name: town + ", spring of " + year, role: "A note for you", extras: [] };
    ["Young leader,",
      col.name + " is yours to lead. Twelve other colonies want to be the one history remembers best. So do we.",
      "Grow our towns. Fill the Treasury. Win friends among the colonies. And keep an eye on London: the King's ministers are restless.",
      "When 1776 comes, all thirteen colonies will be ranked. Let " + col.name + " stand first."
    ].forEach(function (t) { card.extras.push(el("p", "dc-note-words", t)); });
    card.extras.push(el("p", "dc-note-sign", a ? "Your friend, " + a.name : "The Assembly of " + col.name));
    card.extras.push(el("p", "dc-note-ps", "P.S. There is a secret mission, for your eyes only. You will find it in your Overview: press your rank."));
    card.extras.push(button("Begin", "dc-btn dc-begin", close));
    return card;
  }

  // Word of trouble: what has begun, what it does now, what happens if it is left alone, and which desk can answer it.
  function buildTrouble() {
    const list = typeof DolActions !== "undefined" && DolActions.events ? safe(function () { return DolActions.events(); }, []) : [];
    const card = { scroll: true, name: "Trouble in the colony", role: "A worried letter", extras: [] };
    if (!list.length) card.extras.push(el("p", "sc-news", "The trouble has passed."));
    const DESK_WORDS = { people: "The People", trade: "Trade and Works", frontier: "Frontier" };
    list.forEach(function (t) {
      card.extras.push(el("p", "sc-news", t.name + " (stage " + t.stage + " of " + t.of + "). " + t.now));
      card.extras.push(el("h4", "sc-head", "What this means for " + colonyName()));
      card.extras.push(el("p", "sc-means", t.ifIgnored));
      if (t.desk) {
        card.extras.push(el("h4", "sc-head", "What you can do"));
        card.extras.push(doButton("Open " + (DESK_WORDS[t.desk] || "the desk"), "The answers to " + t.name + " are at the top of that desk.", t.desk, null));
      }
    });
    return card;
  }
  function colonyName() {
    const D = plays(), col = D && typeof T13 !== "undefined" ? T13.colonyById[safe(function () { return D.player(); }, null)] : null;
    return col ? col.name : "your colony";
  }
  // A "What you can do" button: it opens the desk and, for a law, lights up that choice.
  function doButton(label, why, desk, law) {
    const b = button("", "sc-do", function () { close(); goDesk(desk, law); });
    b.appendChild(el("b", null, label)); b.appendChild(el("span", null, why));
    b.setAttribute("data-desk", desk); if (law) b.setAttribute("data-law", law[0] + ":" + law[1]);
    return b;
  }
  function goDesk(desk, law) {
    if (typeof DolPanels === "undefined") return;
    if (law && law[0].indexOf("hold_") === 0) DolPanels.showBoard("treasury", "store"); else DolPanels.showDecisions(desk);
    if (!law) return;
    // The desk may draw itself again just after opening (the screen:open listeners), so light the choice once things settle.
    const light = function () {
      const t = document.querySelector('#decide [data-key="pol:' + law[0] + ":" + law[1] + '"]');
      if (t) { t.scrollIntoView({ block: "center" }); t.classList.add("dol-flash"); }
    };
    light(); setTimeout(light, 150); setTimeout(light, 600);
  }

  // The list of this year's letters (each can be opened again).
  function buildLetterList() {
    const list = typeof DolLetters !== "undefined" ? DolLetters.list() : [];
    const card = { scroll: true, noBack: true, name: "This year's letters", role: "Your post", extras: [] };
    if (!list.length) card.extras.push(el("p", "sc-news", "No letters yet this year."));
    list.forEach(function (l) {
      const title = l.kind === "note" ? "A note for you" : l.kind === "trouble" ? "Trouble in the colony" : newsTitle(l.spec.id);
      const b = button("", "sc-do sc-row", function () { DolLetters.open(l.id); });
      b.appendChild(el("b", null, title)); b.appendChild(el("span", null, l.read ? "Read" : "Not yet read"));
      card.extras.push(b);
    });
    const D = plays(), last = D && has(D, "lastResult") ? safe(function () { return D.lastResult(); }, null) : null;
    if (last) card.extras.push(button("Last year: what happened in " + last.year, "hi-card", function () { open({ kind: "yearnews", id: "yearnews" }); }));
    return card;
  }
  function newsTitle(year) {
    const w = typeof DolLetterWords !== "undefined" ? DolLetterWords.YEARS[year] : null;
    return w ? w.title : "The news of " + year;
  }
  // What is true now, for the words of a letter (letter-words.js).
  function letterFacts(b) {
    const D = plays(), lines = (b && b.lines) || [], has_ = function (re) { return lines.some(function (l) { return re.test(l); }); };
    const id = safe(function () { return D.player(); }, "");
    const eid = String(id).replace(/-/g, ""), R = rulesNow(), law = {};
    const pol = safe(function () { return D.legal().policies; }, {}) || {};
    Object.keys(pol).forEach(function (k) { law[k] = pol[k].current; });
    Object.assign(law, safe(function () { return D.draft().pol; }, {}));
    return { c: colonyName(), cash: safe(function () { return D.goodName("cash"); }, "cash crops"), west: !R || (R.FRONTIER_EXPOSURE[eid] || 0) > 0,
      def: safe(function () { return D.meters().defense; }, 0), worked: has_(/earlier boycott worked/), stampOn: has_(/Stamp Act is in force/), law: law };
  }
  function buildNews(year) {
    const D = plays(), y = Number(year);
    const card = { scroll: true, name: newsTitle(y), role: "From London, " + y, extras: [] };
    const now = safe(function () { return D.year(); }, null);
    const b = has(D, "britain") && (now === y || now == null) ? safe(function () { return D.britain(); }, null) : null;
    const w = b && typeof DolLetterWords !== "undefined" ? DolLetterWords.get(y, letterFacts(b)) : null;
    if (!w) { card.extras.push(el("p", "sc-news", b ? b.headline : NEWS_FALLBACK)); return card; }
    card.extras.push(el("p", "sc-news", w.news));
    // the live numbers from London (troops, Parliament's resolve)
    const troops = b.lines.filter(function (l) { return /^Troops in the colonies/.test(l); })[0];
    if (troops) card.extras.push(el("p", "sc-small", troops));
    card.extras.push(el("h4", "sc-head", "What this means for " + colonyName()));
    card.extras.push(el("p", "sc-means", w.means));
    card.extras.push(el("h4", "sc-head", "What you can do"));
    w.actions.forEach(function (a) { card.extras.push(doButton(a.label, a.why, a.desk, a.law)); });
    const says = randolphSays(y);
    if (says) card.extras.push(el("p", "sc-small sc-says", says));
    card.story = [w.story, "News crossed the ocean by ship, so a law passed in London could take two months or more to reach the colonies.", "Facts still being checked."];
    return card;
  }

  function buildLaw(key) {
    const law = LAWS[key];
    if (!law) return null;
    const D = plays(), pol = has(D, "legal") ? safe(function () { return D.legal().policies[key]; }, null) : null;
    const card = { picture: scrollPicture("law"), name: law.name, role: "A law of your Assembly", story: [law.what], dyk: law.dyk, actions: [], extras: [], checked: true };
    const list = el("ul", "dc-options");
    Object.keys(law.options).forEach(function (opt) {
      const li = el("li", opt === (pol && pol.current) ? "now" : null, law.options[opt]);
      if (opt === (pol && pol.current)) li.appendChild(el("em", null, " (your choice now)"));
      list.appendChild(li);
    });
    card.extras.push(el("p", "dc-label", "What each choice does")); card.extras.push(list);
    card.actions.push({ note: "Laws cost nothing, but every choice has a price somewhere else. Pick yours in the Assembly." });
    return card;
  }


  // ---- 4b. Shared words for the Overview ---------------------------------------------------------------------------------
  // Never name the ways 1776 can turn out here: the owner's rule is that they are not told before the vote.
  const PART_NAMES = { wealth: "Wealth", people: "People", service: "Service", influence: "Influence", mission: "Mission", other: "Crown and defense" };
  // One true line per part of the score (sim.js legacyOf).
  const PART_TIPS = {
    wealth: "Build farms, mills and trade. Coin beyond about a year's earnings counts half, so put it to work.",
    people: "Grow your towns, and open schools.",
    service: "Join the boycott or the Congress, or give to the common cause.",
    influence: "Keep the other colonies' goodwill, invite people to your Council and open schools.",
    mission: "Take a step on your secret Mission each year.",
    other: "The King's favor and a ready militia can add a little."
  };
  function rulesNow() { return typeof DolRules !== "undefined" ? DolRules : null; }
  function joinWords(list) { return list.length < 2 ? list.join("") : list.slice(0, -1).join(", ") + " and " + list[list.length - 1]; }
  function ordinal(n) { const v = n % 100, s = ["th", "st", "nd", "rd"]; return n + (s[(v - 20) % 10] || s[v] || s[0]); }
  function plainTable(cls, head, rows) {
    const t = el("table", cls), hr = el("tr");
    head.forEach(function (h) { hr.appendChild(el("th", null, h)); });
    const th = el("thead"); th.appendChild(hr); t.appendChild(th);
    const tb = el("tbody");
    rows.forEach(function (r) {
      const tr = el("tr", r.cls || null);
      r.cells.forEach(function (c) { tr.appendChild(el("td", null, c)); });
      tb.appendChild(tr);
    });
    t.appendChild(tb);
    return t;
  }

  // ---- 4c. The economy views (phase 1): goods, the Treasury, the Storehouse, and the numbers behind every "next year" ------------
  // All numbers come from DolPlay.preview() (next year on a copy of the game, with your orders so far) and DolPlay.lastLedger()
  // (what really happened last year). Nothing here changes the game. Every call is guarded, so before those functions exist
  // the screens still open and say "not available yet" instead of breaking.
  // `keys` lists the names the engine side may use for a good; the first one found in the preview wins.
  const GOOD_DEFS = [
    { id: "food",    name: "Food",             keys: ["food", "provisions"],                    icon: "food",    tip: "Grows families: your people eat it, and a full storehouse helps them grow. What is left is sold for Coin. If you run short, Coin buys more and towns grumble." },
    { id: "tobacco", name: "Tobacco",          keys: ["tobacco", "cash", "cashcrops", "cash_crops"], icon: "tobacco", tip: "Your colony's cash crop: shipped and sold each year for Coin (Britain takes about a tenth)." },
    { id: "timber",  name: "Timber",           keys: ["timber", "naval"],                       icon: "timber",  tip: "Builds everything: every building but the lumber camp takes some, and shipyards burn it every year." },
    { id: "furs",    name: "Furs",             keys: ["furs"],                                  icon: "furs",    tip: "Comes from the land only, and is sold; no building makes it." },
    { id: "rum",     name: "Rum",              keys: ["rum", "molasses"],                       icon: "rum",     tip: "Brings people together: market days, a muster, inviting a leader and hosting a Congress work better with some. Made by mills." },
    { id: "imports", name: "Imported Goods",   keys: ["imports", "imported", "importedgoods"],  icon: "imports", tip: "Equips your colony: cloth, tools and glass from Britain. Your people use some each year; trading houses bring some, the rest is bought. Schools, militia and trading houses need them to build. In a boycott you cannot buy them." }
  ];
  // One table of names for the whole game lives in DolPlay.goodName (the cash crop differs by colony), so every screen agrees.
  // The card's own "tobacco" is the engine's "cash" good. Fallback: the card's own plain name.
  function goodName(def) { const D = plays(); return D && typeof D.goodName === "function" ? safe(function () { return D.goodName(def.id === "tobacco" ? "cash" : def.id); }, def.name) : def.name; }
  function n0(v) { return typeof v === "number" && isFinite(v) ? v : 0; }
  // "12", "12.5", "-3" (never "12.0000001")
  function fmt(v) { v = n0(v); return Math.abs(v - Math.round(v)) < 0.05 ? NUM_FMT.format(Math.round(v)) : (Math.round(v * 10) / 10).toString(); }
  function sgn(v) { v = n0(v); return (v > 0.04 ? "+" : v < -0.04 ? "−" : "") + fmt(Math.abs(v)); }
  function pickGood(table, def) {
    if (!table || typeof table !== "object") return null;
    if (Array.isArray(table)) { for (let i = 0; i < table.length; i++) { const k = String(table[i].id || table[i].key || table[i].name || "").toLowerCase().replace(/[^a-z]/g, ""); if (def.keys.indexOf(k) >= 0 || k === def.id) return table[i]; } return null; }
    for (let i = 0; i < def.keys.length; i++) if (table[def.keys[i]] != null) return table[def.keys[i]];
    return null;
  }
  // Last year's change, for the arrows. Coin and People come from the last result; goods are remembered here from year to year
  // (a game loaded in the middle has no earlier year yet, so its goods show no arrow until the next year).
  let hist = {};   // cleared when a new game starts, so an old game's numbers never make arrows in the next one
  function remember(year, snap) { const k = (safe(function () { return plays().player(); }, "") || "") + "|" + year; if (!hist[k]) hist[k] = snap; return hist[k]; }
  function recalled(year) { return hist[(safe(function () { return plays().player(); }, "") || "") + "|" + year] || null; }
  function economy() {
    const D = plays(); if (!D) return null;
    const m = has(D, "meters") ? safe(function () { return D.meters(); }, null) : null;
    if (!m) return null;
    let p = has(D, "preview") ? safe(function () { return D.preview(); }, null) : null;
    if (p && p.ok === false) p = null;   // after 1775 the preview says "time for the vote"
    const gs = has(D, "goods") ? safe(function () { return D.goods(); }, null) : null;
    const chk = has(D, "check") ? safe(function () { return D.check(); }, null) : null;
    const cost = chk && typeof chk.cost === "number" ? chk.cost : 0;
    const year = safe(function () { return D.year(); }, 0);
    const last = has(D, "lastResult") ? safe(function () { return D.lastResult(); }, null) : null;
    const rows = GOOD_DEFS.map(function (def) {
      const g = p ? pickGood(p.goods, def) : null, s = gs ? pickGood(gs, def) : null;
      const now = g && g.now != null ? n0(g.now) : s ? n0(typeof s === "number" ? s : s.stock != null ? s.stock : s.now != null ? s.now : s.amount) : null;
      // Goods an order of yours will use up (when the preview reports them) come off the stock shown, so it goes down as you add orders.
      const ordered = g ? n0(g.ordered != null ? g.ordered : g.spent) : 0;
      return { id: def.id, name: g && g.name ? g.name : goodName(def), icon: def.icon, tip: def.tip, purpose: def.tip, never: !!(s && s.possible === false), have: !!(g || s), now: now, shown: now == null ? null : now - ordered, ordered: ordered,
        end: g && g.end != null ? n0(g.end) : null, made: g ? n0(g.made) : null, used: g ? n0(g.used) : null, sold: g ? n0(g.sold) : null, bought: g ? n0(g.bought) : null, taken: g ? n0(g.taken) : 0, last: null };
    });
    rows.forEach(function (r) { r.purpose = purposeOf(r); r.flow = flowWords(r); });
    const snap = { coin: m.coin, people: m.people }; rows.forEach(function (r) { snap[r.id] = r.now; });
    remember(year, snap);
    const prev = recalled(year - 1);
    rows.forEach(function (r) { if (prev && prev[r.id] != null && r.now != null) r.last = r.now - prev[r.id]; });
    const coinLast = last && last.before && last.after ? last.after.coin - last.before.coin : prev ? m.coin - prev.coin : null;
    const peopleLast = last && last.before && last.after ? last.after.people - last.before.people : prev ? m.people - prev.people : null;
    return { p: p, year: year, goods: rows, cost: cost,
      coin: { now: m.coin, left: m.coin - cost, end: p && p.coin && p.coin.end != null ? n0(p.coin.end) : null, last: coinLast },
      people: { now: m.people, end: p && p.people && p.people.end != null ? n0(p.people.end) : null, last: peopleLast } };
  }
  // One purpose line per good (the six goods table of the Opus review): what it is for, with this colony's real numbers when we have them.
  function purposeOf(r) {
    const used = r.used != null && r.used >= 0.5 ? " (about " + fmt(r.used) + " a year)" : "";
    if (r.id === "food") return "Your people eat it" + used + ", more as they grow. A full storehouse helps families grow. What is left is sold for Coin. If you run short, Coin buys more and towns grumble.";
    if (r.id === "tobacco") return r.name + " is your cash crop: " + (r.made != null && r.made >= 0.5 ? "about " + fmt(r.made) + " a year, " : "") + "all of it shipped and sold each year (Britain takes about a tenth). That is why the store shows 0.";
    if (r.id === "imports") return "Cloth, tools and glass from Britain. Your people use some" + used + "; trading houses bring some, the rest is bought. Schools, militia and trading houses need them to build. In a boycott you cannot buy them.";
    return r.tip;
  }
  // "+21 a year, all sold" / "+7 a year, 5 eaten, rest sold": the yearly flow shown next to the stock.
  // It adds up: made - eaten/used - sold - duty + bought (- what your orders take) = the change in the store, so "12 -> 5" is explained.
  function flowWords(r) {
    if (r.made == null) return "";
    const bits = [], eaten = r.used || 0, sold = r.sold || 0, taken = r.taken || 0, bought = r.bought || 0;
    let sum = r.made - eaten - sold - taken + bought;
    if (r.made > 0.04) bits.push("made " + fmt(r.made));
    if (eaten > 0.04) bits.push((r.id === "food" ? "eaten " : "used ") + fmt(eaten));
    if (sold > 0.04) bits.push("sold " + fmt(sold));
    if (taken > 0.04) bits.push("duty " + fmt(taken));
    if (bought > 0.04) bits.push("bought " + fmt(bought));
    if (r.end != null && r.now != null) { const extra = (r.end - r.now) - sum; if (Math.abs(extra) >= 0.05) { bits.push((extra < 0 ? "used by orders " : "from orders ") + fmt(Math.abs(extra))); sum += extra; } }
    if (!bits.length) return "";
    return "next year: " + bits.join(", ") + (bits.length > 1 ? " = " + (sum > -0.05 ? "+" : "\u2212") + fmt(Math.abs(sum)) : "");
  }

  // ---- Good for, and the small chips inside "More" (the three lines themselves are DolBoard.tile + DolActions.facts) --------------
  // Chips: a small pill with a DolMarkers icon and a few words. Green = you get, red = it costs or makes worse. `Good for` shows the plan icons.
  // The data comes from the action catalogue (entry.chips, entry.goodFor, entry.payback); nothing here works out a number.
  const PLAN_ICON = { merchant: "trading", grower: "farms", courtier: "britain", patriot: "mission", statesman: "unity", frontiersman: "frontier" };
  const PLAN_SHORT = { merchant: "Merchant", grower: "Grower", courtier: "Courtier", patriot: "Patriot", statesman: "Statesman", frontiersman: "Frontiersman" };
  const PLAN_TIP = { merchant: "The Merchant plan: get rich by trade.", grower: "The Grower plan: fill the land with happy people.", courtier: "The Courtier plan: work with the Crown.",
    patriot: "The Patriot plan: lead the cause.", statesman: "The Statesman plan: make friends among the colonies.", frontiersman: "The Frontiersman plan: expand west." };
  function chipNode(c, cls) {
    const t = el("span", "slotchip " + cls);
    if (c.icon && typeof DolMarkers !== "undefined") { const im = safe(function () { return DolMarkers.icon(c.icon, 15); }, null); if (im) t.appendChild(im); }
    t.appendChild(document.createTextNode(c.text));
    return t;
  }
  // "Good for": the ways to play this choice serves (kept under "More"; the plan set on the player mat is marked).
  function goodForNode(e) {
    const plans = typeof DolActions !== "undefined" ? DolActions.plans : null;
    if (!e || !e.goodFor || !e.goodFor.length || !plans) return null;
    const row = el("div", "dc-goodfor"); row.appendChild(el("span", "slotlabel", "Good for"));
    const lean = safe(function () { return plays().focus().current; }, "none");
    e.goodFor.forEach(function (k) { const c = chipNode({ text: plans[k] || k, icon: "" }, "goodfor" + (k === lean ? " lean" : "")); row.appendChild(c); });
    return row;
  }

  // ---- The fold-out: "Pros · Cons · Next year" ----------------------------------------------------------------------
  // Each order or law shows its "what" and cost at once. The numbers are computed ONLY when someone opens the fold-out (asking
  // the preview for every button at once would make a light laptop crawl). `acts` is one DolActions entry, or a list (a law with
  // several options shows each option's block). `ctx` names the town or person it is about, for the "people in the town" line.
  function actionsApi() { return typeof DolActions !== "undefined" && DolActions && typeof DolActions.list === "function" ? DolActions : null; }
  let actCache = {};   // lists asked for during this draw only
  function actionsFor(level, ctx) {
    const A = actionsApi(); if (!A) return [];
    ctx = ctx || {};
    const key = level + ":" + (ctx.town || "") + ":" + (ctx.person || "");
    if (!actCache[key]) actCache[key] = safe(function () { return A.list({ level: level, town: ctx.town, person: ctx.person }) || []; }, []);
    return actCache[key];
  }
  function sameJson(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
  // Find the catalogue entry for an order (or a law choice). Extra fields on the order (cost, why) are ignored.
  function findAction(level, ctx, order, policy) {
    const list = actionsFor(level, ctx);
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      if (policy) { if (a.policy && a.policy.key === policy.key && a.policy.value === policy.value) return a; continue; }
      if (!order || !a.order || a.order.type !== order.type) continue;
      const ks = Object.keys(a.order).filter(function (k) { return k !== "cost" && k !== "why" && k !== "legal"; });
      if (ks.every(function (k) { return sameJson(a.order[k], order[k]); })) return a;
    }
    return null;
  }
  function coinOf(a) { return a && a.cost ? (typeof a.cost === "number" ? a.cost : n0(a.cost.coin)) : 0; }
  function goodsWords(goods) {
    return goods ? Object.keys(goods).filter(function (k) { return goods[k] > 0; }).map(function (k) {
      const def = GOOD_DEFS.filter(function (d) { return d.keys.indexOf(k) >= 0 || d.id === k; })[0];
      return fmt(goods[k]) + " " + (def ? goodName(def) : k);
    }) : [];
  }
  // "28 Coin and 1 Timber now, 0.4 Coin a year after"
  function costText(a) {
    const now = [], c = coinOf(a); if (c > 0) now.push((c >= 1 ? Math.round(c) : fmt(c)) + " Coin");
    goodsWords(a.cost && typeof a.cost === "object" ? a.cost.goods : null).forEach(function (w) { now.push(w); });
    let s = now.length ? joinWords(now) + " now" : "Free";
    const up = a.upkeep && n0(a.upkeep.coin) > 0 ? fmt(a.upkeep.coin) + " Coin a year after" : "";
    return up ? s + ", " + up : s;
  }
  let lastRawPreview = null;   // the last DolActions.preview() answer, so the touches icons can take their colour from it
  function rankWord(r) { return r != null ? ordinal(Math.round(r)) : "?"; }
  // The preview of one action against "without it". Accepts a with/without pair, an absolute "with" preview (compared with
  // today's preview), or a ready-made difference (r.delta === true). Returns [{ label, from, to, better }] or null.
  function impactRows(act, ctx) {
    const A = actionsApi(), D = plays();
    if (!A || typeof A.preview !== "function") return null;
    const r = safe(function () { return A.preview(act); }, null);
    lastRawPreview = r;
    if (!r) return null;
    if (r.ok === false) return { error: (r.errors && r.errors[0]) || "not available" };
    let b = r.without || null, w = r.with || null; const isDelta = r.delta === true || r.diff === true;
    if (!w && !isDelta) w = r;
    if (!b && !isDelta) b = has(D, "preview") ? safe(function () { return D.preview(); }, null) : null;
    if (!isDelta && !(b && w)) return null;
    const rows = [];
    function add(label, from, to, isRank, unit) {
      if (from == null || to == null) return;
      const d = to - from; rows.push({ label: label, from: from, to: to, better: isRank ? d < 0 : d > 0, same: Math.abs(d) < 0.05, rank: !!isRank, unit: unit || "" });
    }
    const pick = function (o, path) { return path.reduce(function (x, k) { return x == null ? null : x[k]; }, o); };
    if (isDelta) {
      const dd = function (label, v, better) { if (v != null) rows.push({ label: label, delta: n0(v), better: better ? n0(v) < 0 : n0(v) > 0, same: Math.abs(n0(v)) < 0.05 }); };
      dd("Coin at year's end", pick(r, ["coin", "end"])); dd("Food", pick(r, ["goods", "food", "end"])); dd("People", pick(r, ["people", "end"])); dd("Your rank", pick(r, ["rank", "end"]), true);
      return rows;
    }
    add("Coin at year's end", pick(b, ["coin", "end"]), pick(w, ["coin", "end"]));
    const fd = GOOD_DEFS[0], bf = pickGood(b.goods, fd), wf = pickGood(w.goods, fd);
    // Goods MADE in the year, not left at its end: extra goods are sold at market automatically, so a new farm's food
    // shows up as Coin, and "Food at year's end" would look unchanged. "Made" shows what the building really does.
    add("Food made this year", bf && n0(bf.made), wf && n0(wf.made));
    GOOD_DEFS.slice(1).forEach(function (def) {   // other goods only when this action moves them
      const bg = pickGood(b.goods, def), wg = pickGood(w.goods, def);
      if (bg && wg && Math.abs(n0(wg.made) - n0(bg.made)) >= 0.5) add(goodName(def) + " made this year", n0(bg.made), n0(wg.made));
      else if (bg && wg && Math.abs(n0(wg.end) - n0(bg.end)) >= 0.5) add(goodName(def) + " at year's end", n0(bg.end), n0(wg.end));
    });
    if (ctx && ctx.town && b.towns && w.towns) {
      const bt = b.towns.filter(function (t) { return t.id === ctx.town; })[0], wt = w.towns.filter(function (t) { return t.id === ctx.town; })[0];
      if (bt && wt) add("People in " + townLabel(ctx.town), n0(bt.end), n0(wt.end));
    } else add("People in your colony", pick(b, ["people", "end"]), pick(w, ["people", "end"]));
    (A.meterRows || []).forEach(function (m) {      // Defense, Patriot feeling, Influence, Service, Goodwill, Frontier Peace: only the ones this card moves
      const bm = pick(b, [m.key, "end"]), wm = pick(w, [m.key, "end"]);
      if (bm != null && wm != null && Math.abs(wm - bm) >= 0.05) add(m.label, bm, wm);
    });
    if (act && act.yieldNow && Math.abs(act.yieldNow.perYear) >= 0.05) rows.splice(1, 0, { label: "Each year after (Coin, about)", delta: act.yieldNow.perYear, better: act.yieldNow.perYear > 0, same: false });
    if (r.slow) rows.slow = r.slow; else add("Your rank", pick(b, ["rank", "end"]), pick(w, ["rank", "end"]), true);
    return rows;
  }
  function townLabel(id) { const T = typeof T13 !== "undefined" ? T13 : null; return T && T.townById && T.townById[id] ? T.townById[id].name : id; }
  function impactNode(rows) {
    const box = el("div", "dc-numbers");
    box.appendChild(el("b", "dc-fl", "Next year if you do this"));
    if (!rows) { box.appendChild(el("p", "dc-note", "The numbers are not available yet.")); return box; }
    if (rows.slow) box.appendChild(el("p", "dc-note", rows.slow));
    if (rows.error) { box.appendChild(el("p", "dc-note", "No forecast for this one: " + rows.error)); return box; }
    if (!rows.length) { box.appendChild(el("p", "dc-note", "No big change next year.")); return box; }
    rows.forEach(function (r) {
      const line = el("p", "dc-num" + (r.same ? "" : r.better ? " up" : " down"));
      line.appendChild(el("span", null, r.label));
      line.appendChild(el("em", null, r.delta != null ? sgn(r.delta) : r.rank ? rankWord(r.from) + " → " + rankWord(r.to) : fmt(r.from) + " → " + fmt(r.to)));
      box.appendChild(line);
    });
    box.appendChild(el("p", "dc-est", "An estimate: the other colonies still move too."));
    return box;
  }
  // ---- "Touches" icons: what an action moves (Coin, goods, People, Mood, Britain, Unity, Frontier). Green = better, red = worse. ----
  // At first they show the plain direction written in actions.js (entry.touches). When the Pros / Cons / Next year fold-out is opened,
  // the ones the engine can measure are coloured again from the real numbers (recolourTouches).
  const TOUCH_ORDER = ["coin", "goods", "people", "mood", "britain", "unity", "frontier"];
  const TOUCH_NAME = { coin: "Coin", goods: "Goods", people: "People", mood: "Mood", britain: "Britain", unity: "Unity", frontier: "Frontier" };
  function paintTouch(node, dir) {
    node.className = "tch " + (dir > 0 ? "up" : dir < 0 ? "down" : "flat");
    const mark = node.querySelector(".tmark"); if (mark) mark.textContent = dir > 0 ? "\u25B2" : dir < 0 ? "\u25BC" : "=";
    node.dataset.tip = TOUCH_NAME[node.dataset.touch]; node.dataset.tipText = dir > 0 ? "This makes it better." : dir < 0 ? "This makes it worse." : "About the same.";
  }
  function touchesNode(act) {
    const t = act && act.touches; if (!t) return null;
    const keys = TOUCH_ORDER.filter(function (k) { return t[k]; }); if (!keys.length) return null;
    const row = el("span", "tches"); row.setAttribute("aria-label", "What this touches"); row.title = "What this touches: green is better, red is worse";
    row.appendChild(el("span", "tchlegend", "Touches:"));
    keys.forEach(function (k) {
      const c = el("span", "tch"); c.dataset.touch = k;
      if (typeof DolMarkers !== "undefined" && DolMarkers.icon) c.appendChild(DolMarkers.icon(k, 16));
      c.appendChild(el("span", "tname", TOUCH_NAME[k]));
      c.appendChild(el("span", "tmark", ""));
      paintTouch(c, t[k]); row.appendChild(c);
    });
    return row;
  }
  function recolourTouches(row, r) {
    const d = r && r.ok !== false && r.diff; if (!row || !d) return;
    const sign = function (v) { return v > 0.05 ? 1 : v < -0.05 ? -1 : 0; };
    let goods = 0; Object.keys(d.goods || {}).forEach(function (k) { goods += n0(d.goods[k].made) - n0(d.goods[k].used); });
    const real = { coin: sign(d.coinEnd), goods: sign(goods), people: Math.abs(d.people) >= 0.5 ? sign(d.people) : 0, mood: sign(d.mood), britain: sign(n0(d.favor) - n0(d.suspicion)) };
    Array.prototype.forEach.call(row.querySelectorAll(".tch"), function (c) { const k = c.dataset.touch; if (real[k] != null) paintTouch(c, real[k]); });
  }
  let proconMarked = false;   // the first fold-out on a card carries data-tut="procon" so the advisor can point at it
  function foldout(acts, ctx, opts) {
    const list = (Array.isArray(acts) ? acts : [acts]).filter(Boolean);
    if (!list.length) return null;
    const wrap = el("div", "dc-fold");
    const tog = button("More", "dc-foldbtn", null); tog.title = "Pros, cons and next year";
    tog.setAttribute("aria-expanded", "false");
    if (!proconMarked && !(opts && opts.noTut)) { proconMarked = true; tog.dataset.tut = "procon"; }
    const body = el("div", "dc-foldbody"); body.hidden = true;
    let built = false;
    tog.addEventListener("click", function () {
      const open = body.hidden; body.hidden = !open; tog.setAttribute("aria-expanded", open ? "true" : "false"); wrap.classList.toggle("open", open);
      if (open && !built) {
        built = true;
        list.forEach(function (a) {
          const blk = el("div", "dc-foldblk");
          if (list.length > 1) blk.appendChild(el("b", "dc-fl", a.label));
          const cols = el("div", "dc-proscons");
          const pros = el("ul", "dc-pros"), cons = el("ul", "dc-cons");
          (a.pros || []).forEach(function (t) { pros.appendChild(el("li", null, t)); });
          (a.cons || []).forEach(function (t) { cons.appendChild(el("li", null, t)); });
          if (!pros.children.length) pros.appendChild(el("li", "none", "No pros listed yet."));
          if (!cons.children.length) cons.appendChild(el("li", "none", "No cons listed yet."));
          cols.appendChild(pros); cols.appendChild(cons);
          if (a.what) blk.appendChild(el("p", "dc-what", a.what));
          blk.appendChild(cols);
          blk.appendChild(impactNode(impactRows(a, ctx)));
          if (a.payback) blk.appendChild(el("p", "dc-payback", a.payback));
          const gf = goodForNode(a); if (gf) blk.appendChild(gf);
          const tn = touchesNode(a); if (tn) { recolourTouches(tn, lastRawPreview); blk.appendChild(tn); }
          body.appendChild(blk);
        });
      }
      if (open) say("procon:open", { id: list[0].id });
    });
    wrap.appendChild(tog); wrap.appendChild(body);
    return wrap;
  }

  // ---- The books: this year's Coin, line by line (the Treasury board's last tab) ------------------------------------------------
  // Lines with coin:false are goods handed over as duty, not Coin, so they stay out of a table of Coin.
  function linesOf(x) { return (Array.isArray(x) ? x : x && Array.isArray(x.lines) ? x.lines : []).filter(function (l) { return l.coin !== false; }); }
  // Returns { coin: [nodes], earnings: [nodes] or null }, or null before a game has started.
  function books() {
    const D = plays(), e = economy();
    if (!e) return null;
    const coin = [];
    const plan = e.p ? linesOf(e.p.ledger) : [], last = has(D, "lastLedger") ? linesOf(safe(function () { return D.lastLedger(); }, [])) : [];
    coin.push(el("p", "dc-coinnow", "Coin in the chest now: " + fmt(e.coin.now)));
    if (!e.p) coin.push(el("p", "dc-note", "This year's plan is not available yet: it needs the forecast from the rules engine."));
    // rows: every label from the plan, then any label only last year had
    const labels = []; plan.concat(last).forEach(function (l) { if (labels.indexOf(l.label) < 0 && Math.abs(n0(l.amount)) >= 0.05) labels.push(l.label); });   // lines that are zero both years are left out to keep the table short
    const get = function (arr, lab) { const f = arr.filter(function (l) { return l.label === lab; })[0]; return f ? n0(f.amount) : null; };
    const rows = labels.map(function (lab) { const a = get(plan, lab), b = get(last, lab); return { cls: (a != null ? a : b) < 0 ? "out" : "in", cells: [lab, a == null ? "" : sgn(a), b == null ? "" : sgn(b)] }; });
    if (e.p && e.coin.end != null) rows.push({ cls: "total", cells: ["Coin at year's end (an estimate)", "about " + fmt(e.coin.end), ""] });
    if (rows.length) coin.push(plainTable("dc-table dc-ledger", ["Comes in (+) and goes out", "This year (plan)", "Last year"], rows));
    if (e.cost > 0) coin.push(el("p", "dc-note", "Your orders so far cost " + fmt(e.cost) + " Coin; after them you hold " + fmt(e.coin.left) + "."));
    // WHAT YOUR BUILDINGS EARN: one row per kind, from the engine's by-building report, so a new fishery's benefit is visible.
    const earn = has(D, "earnings") ? safe(function () { return D.earnings(); }, null) : null;
    let earnings = null;
    if (earn && earn.rows.length) {
      let total = 0;
      const rowsE = earn.rows.map(function (r) {
        total += r.net;
        const makes = (r.coin > 0.04 ? ["+" + fmt(r.coin) + " Coin"] : []).concat(r.made.map(function (g) { return "+" + fmt(g.units) + " " + g.name; }), r.used.map(function (g) { return "\u2212" + fmt(g.units) + " " + g.name + " burned"; }));
        return { cls: r.net < 0 ? "out" : "in", cells: [r.name + " (level " + r.level + ")", makes.join(", ") || "no goods", "\u2212" + fmt(r.upkeep), sgn(r.net)] };
      });
      rowsE.push({ cls: "total", cells: ["All buildings", "", "", sgn(total)] });
      const tb = plainTable("dc-table dc-earn", ["Building", "Makes a year", "Upkeep", "Net a year"], rowsE); tb.dataset.tut = "earnings";
      earnings = [tb, el("p", "dc-note", "Net = Coin made + goods at today's market prices - goods burned - upkeep. " + (earn.plan ? "This is this year's plan; last year's real figures appear after you end the year." : "These are last year's real figures."))];
    }
    return { coin: coin, earnings: earnings };
  }

  // ---- 4c2. The post: what happened last year, and the history so far (the right-hand tabs) --------------------------------------
  function buildYearNews() {
    const D = plays(), r = D && has(D, "lastResult") ? safe(function () { return D.lastResult(); }, null) : null;
    const card = { scroll: true, noBack: true, name: r ? "What happened in " + r.year : "No news yet", role: "News from " + colonyName(), extras: [] };
    const box = el("div", "yearnews");
    if (r && typeof DolPanels !== "undefined" && DolPanels.resultInto) DolPanels.resultInto(r, box, false);
    else box.appendChild(el("p", "sc-news", "End your first year to read what happened."));
    card.extras.push(box);
    return card;
  }
  // Your pinned goals and what each still needs, this year, the rumors you have heard, and a log of the past. It never names what is coming.
  function buildAlmanac() {
    const D = plays(); if (!D || !has(D, "pins")) return null;
    const card = { scroll: true, noBack: true, name: "The Almanac", role: "What you are working toward, and what has happened", extras: [] };
    const box = el("div", "almanac"), note = el("p", "al-note"); note.setAttribute("aria-live", "polite");
    box.appendChild(el("h4", "sc-head", "Pinned goals"));
    const pins = safe(function () { return D.pins(); }, []);
    if (!pins.length) box.appendChild(el("p", "sc-small", "Pin up to three things below. This page will list what each still needs and how to get it."));
    pins.forEach(function (p) {
      const d = el("div", "al-pin" + (p.ready ? " ready" : ""));
      d.appendChild(el("b", null, p.name + (p.ready ? "  \u2713 Ready" : "")));
      const ul = el("ul");
      p.needs.forEach(function (n) { const li = el("li", n.ok ? "ok" : "", (n.ok ? "\u2713 " : "\u2717 ") + n.text); if (n.how) li.appendChild(el("small", null, n.how)); ul.appendChild(li); });
      d.appendChild(ul);
      const row = el("div", "al-row");
      if (p.desk && typeof DolPanels !== "undefined") row.appendChild(button("Show me", "hi-card", function () { close(); if (p.tab) DolPanels.showBoard(p.desk, p.tab); else DolPanels.showScreen("desk-" + p.desk); }));
      row.appendChild(button("Unpin", "hi-card", function () { D.unpin(p.id); redraw(); }));
      d.appendChild(row); box.appendChild(d);
    });
    const al = safe(function () { return D.almanac(); }, null);
    if (al) {
      const block = function (title, lines) {
        if (!lines.length) return;
        box.appendChild(el("h4", "sc-head", title));
        const d = el("div", "al-year"), ul = el("ul"); lines.forEach(function (t) { ul.appendChild(el("li", null, t)); }); d.appendChild(ul); box.appendChild(d);
      };
      block("This year, " + al.year, al.now);
      block("Rumors you have heard", al.rumors);
      block("Years gone by", al.past.map(function (p) { return p.year + ": " + p.title; }));
    }
    const choices = safe(function () { return D.pinChoices(); }, []);
    if (choices.length && pins.length < 3) {
      box.appendChild(el("h4", "sc-head", "Pin something"));
      const row = el("div", "hi-cards");
      choices.forEach(function (c) { row.appendChild(button("\ud83d\udccc " + c.name, "hi-card", function () { const r = D.pin(c.id); if (r && !r.ok) note.textContent = r.errors.join(" "); else redraw(); })); });
      box.appendChild(row); box.appendChild(note);
    }
    card.extras.push(box);
    return card;
  }
  // The true story of every year so far, then every card with a "Did you know?" in your colony.
  function buildHistory() {
    const D = plays(); if (!D) return null;
    const card = { scroll: true, noBack: true, name: "The true history", role: "What really happened, so far", extras: [] };
    const now = safe(function () { return D.year(); }, 1763), W = typeof DolLetterWords !== "undefined" ? DolLetterWords : null;
    const years = el("div", "hi-years");
    if (W) for (let y = Math.min(now, 1775); y >= 1763; y--) {
      const t = W.YEARS[y]; if (!t || !t.story) continue;
      const d = el("details", "hi-year"); if (y === Math.min(now, 1775)) d.open = true;
      d.appendChild(el("summary", null, y + ": " + t.title)); d.appendChild(el("p", null, t.story)); years.appendChild(d);
    }
    card.extras.push(years);
    const T = typeof T13 !== "undefined" ? T13 : null, mine = safe(function () { return D.player(); }, null), P = peopleMod();
    const group = function (title, items) {
      if (!items.length) return;
      card.extras.push(el("h4", "sc-head", title));
      const row = el("div", "hi-cards");
      items.forEach(function (it) { row.appendChild(button(it.name, "hi-card", function () { open(it.spec); })); });
      card.extras.push(row);
    };
    group("Your towns", T && T.townsOf ? T.townsOf(mine).map(function (t) { return { name: t.name, spec: { kind: "town", id: t.id } }; }) : []);
    group("People", has(P, "list") ? P.list(mine).filter(function (p) { return !(p.from > now); }).map(function (p) { return { name: p.name, spec: { kind: "person", id: p.id } }; }) : []);
    group("Buildings", Object.keys(SECTORS).map(function (k) { return { name: SECTORS[k].name, spec: { kind: "building", id: k } }; }));
    group("Laws", Object.keys(LAWS).map(function (k) { return { name: LAWS[k].name, spec: { kind: "law", id: k } }; }));
    card.extras.push(el("p", "sc-small", "Facts still being checked."));
    return card;
  }

  // Sentences that speak of a year still to come are left out until that year (the rule lives in play.js).
  function soFar(text) { const D = plays(); return D && has(D, "soFar") ? safe(function () { return D.soFar(text); }, text) : text; }

  // ---- 4d. The Overview (chunk M), opened from the rank badge: four tabs -----------------------------------------------
  const OV_TABS = [["score", "Score and rank"], ["neighbors", "Neighbors"], ["mission", "Mission and powers"], ["objectives", "Objectives"], ["how", "How to play"]];
  const HOW_TO_PLAY = [
    "Each year, read your letters, then decide: build in your towns, set your laws, and use your Council.",
    "Watch the bar at the top: Coin and goods go down as you add orders.",
    "Press End the year. All thirteen colonies play out the year together, and you see how it went.",
    "Every choice shows what it Costs, what you get Now and what it builds Toward. Open More for the long numbers."
  ];
  function one1(v) { return String(Math.round(v * 10) / 10); }
  const MISSION_DESK = "mission";   // where the Mission step is ordered (panels.js ORDER_DESK)
  let ovTab = "score";
  // "Met" = the map has shown you something of that colony. With the fog off, that is every colony.
  function metColony(id) {
    const v = typeof T13 !== "undefined" && T13.page && T13.page.visibility ? T13.page.visibility[id] : null;
    return v == null || v === "seen" || v === "rumoured";
  }
  function scoreTab(add) {
    const D = plays(), b = has(D, "scoreboard") ? safe(function () { return D.scoreboard(metColony); }, null) : null;
    if (!b) return;
    const one = function (v) { return String(Math.round(v * 10) / 10); };
    const top = el("div", "ov-rank"); top.dataset.tut = "overview-rank";
    if (b.ranked) {
      top.appendChild(el("b", null, ordinal(b.rank) + " of " + b.of));
      top.appendChild(el("span", "ov-change" + (b.change > 0 ? " up" : b.change < 0 ? " down" : ""), b.change == null ? "Your first ranking" : b.change === 0 ? "Same place as last year"
        : (b.change > 0 ? "\u25b2 up " : "\u25bc down ") + Math.abs(b.change) + " since last year"));
    } else { top.appendChild(el("b", null, "Not ranked yet")); top.appendChild(el("span", "ov-change", "The thirteen colonies are ranked once you end your first year.")); }
    add(top);
    if (b.ahead) add(el("p", "dc-rankline", "Just ahead: " + (b.ahead.name || "a colony you have not met yet") + ", " + ordinal(b.ahead.rank) + ", by " + one(b.ahead.points) + " points" + (b.ahead.pile ? ", mostly in " + b.ahead.pile : "") + "."));
    else if (b.ranked) add(el("p", "dc-rankline", "No colony is ahead of you. Keep it that way."));
    add(el("h4", "dc-sec", (b.ranked ? "Your " : "You start with ") + one(b.total) + " points"));
    const most = Math.max(1, ...b.parts.map(function (p) { return p.points; }));
    const list = el("ul", "ov-parts");
    b.parts.forEach(function (p) {
      if (p.id === "other" && p.points < 0.05) return;
      const li = el("li"), head = el("div", "ov-phead"); head.appendChild(el("span", null, PART_NAMES[p.id])); head.appendChild(el("b", null, one(p.points))); li.appendChild(head);
      const bar = el("span", "ov-bar"), fill = el("i"); fill.style.width = Math.max(0, Math.round(100 * p.points / most)) + "%"; bar.appendChild(fill); li.appendChild(bar);
      li.appendChild(el("small", null, PART_TIPS[p.id])); list.appendChild(li);
    });
    add(list);
    if (b.rows.length) {
      add(el("h4", "dc-sec", "All " + b.of + " colonies"));
      const tbl = plainTable("dc-table dc-standings", ["", "Colony", "Score"], b.rows.map(function (r) { return { cls: r.you ? "you" : "", cells: [String(r.rank), (r.name || "Not met yet") + (r.you ? " (you)" : ""), String(Math.round(r.total))] }; }));
      tbl.dataset.tut = "standings-table"; add(tbl);
    }
  }
  function missionTab(add) {
    const D = plays(), R = rulesNow(), m = has(D, "mission") ? safe(function () { return D.mission(); }, null) : null;
    if (!m) { add(el("p", "dc-story", "Only you know it.")); return; }
    add(el("p", "dc-story", m.text + ". Only you know it."));
    const steps = el("div", "dc-steps"); steps.setAttribute("aria-label", m.done + " of " + m.needed + " steps done");
    for (let i = 0; i < m.needed; i++) steps.appendChild(el("span", "dc-step" + (i < m.done ? " done" : ""), i < m.done ? "\u2713" : String(i + 1)));
    steps.appendChild(el("em", null, m.done + " of " + m.needed + " steps")); add(steps);
    if (m.progress) add(el("p", "dc-rankline", "To finish it: " + m.progress + "."));
    if (R) add(el("p", "dc-where", "Worth " + one1(R.MISSION_POINTS * R.SCORE.weight.mission) + " points at the end, if all " + m.needed + " steps are done and the line above is met. Each step is worth " + one1(R.MISSION_STEP_POINTS * R.SCORE.weight.mission) + " points" + " even if not. A step costs Coin and Timber, one step a year."));
    if (typeof DolPowers !== "undefined") {      // the two roads built so far, each with its three rungs
      ["mission", "trade"].forEach(function (id) { const l = DolPowers.ladder(id, function () { redraw(); }); if (l) add(l); });
    }
    if (m.done < m.needed && typeof DolPanels !== "undefined") add(button("Go to your Secret Mission to take a step", "dc-btn", function () { close(); DolPanels.showDecisions(MISSION_DESK); }));
  }
  function objectivesTab(add) {
    const D = plays(), g = has(D, "goals") ? safe(function () { return D.goals(); }, null) : null;
    add(el("p", "dc-story", "Be ranked 1st of the 13 colonies in July 1776."));
    add(el("h4", "dc-sec", "This year's goals"));
    if (g && g.list.length) {
      const ul = el("ul", "ov-goals");
      g.list.forEach(function (x) { const li = el("li", x.onTrack ? "on" : ""); li.appendChild(el("span", "ov-star", x.onTrack ? "\u2605" : "\u2606")); li.appendChild(el("span", null, x.text)); ul.appendChild(li); });
      add(ul);
      add(el("p", "dc-where", "Stars won so far: " + g.stars + ". Stars add no points."));
    } else add(el("p", "dc-where", "No more goals: the years are over."));
    if (typeof DolMat !== "undefined") add(button("Open your Playbook: goals and six plans", "dc-btn ov-mat", function () { close(); DolMat.open(); }));
  }
  // Who the other colonies are to you: how you stand, and what each cannot make (so a swap with them counts for more).
  function neighborsTab(add) {
    const D = plays(), list = has(D, "neighbors") ? safe(function () { return D.neighbors(metColony); }, []) : [];
    add(el("p", "dc-where", "Swaps, ventures and aid make friends. A friend asks less in a swap; a rival will not deal. Give a colony a good it cannot make and your Goodwill counts double."));
    if (!list.length) { add(el("p", "dc-rankline", "You have not met another colony yet.")); return; }
    const WORD = { friend: "Friend", neutral: "Neutral", rival: "Rival" };
    list.sort(function (a, b) { return b.value - a.value || a.name.localeCompare(b.name); });
    add(plainTable("dc-table nb-table", ["Colony", "You are", "Cannot make", "Needs what you make"], list.map(function (n) {
      return { cls: "nb-" + n.word, cells: [n.name, WORD[n.word], n.lackNames.join(", ") || "Nothing", n.needNames.join(", ") || "No"] };
    })));
  }
  function howTab(add) {
    const how = el("ol", "dc-how"); HOW_TO_PLAY.forEach(function (t) { how.appendChild(el("li", null, t)); }); add(how);
    add(el("p", "dc-where", "What counts most can change with how the vote of 1776 goes."));
    add(el("h4", "dc-sec", "What each good is for"));
    const ul = el("ul", "ov-goods");
    GOOD_DEFS.forEach(function (d) { const li = el("li"); li.appendChild(el("b", null, d.name + ". ")); li.appendChild(document.createTextNode(d.tip)); ul.appendChild(li); });
    add(ul);
    if (typeof DolAdvisor !== "undefined" && DolAdvisor && typeof DolAdvisor.reset === "function") add(button("Replay the tour", "dc-btn dc-replay", function () { close(); DolAdvisor.reset(); }));
  }
  function buildOverview() {
    const D = plays(), name = safe(function () { return D.colonyName(D.player()); }, "your colony");
    const card = { noPicture: true, name: "Overview: " + name, role: "Where you stand, any time", story: [], dyk: "", actions: [], extras: [], checked: true };
    const tabs = el("div", "ov-tabs"); tabs.setAttribute("role", "tablist");
    OV_TABS.forEach(function (t) {
      const b = button(t[1], "ov-tab" + (ovTab === t[0] ? " on" : ""), function () { if (ovTab === t[0]) return; ovTab = t[0]; redraw(); layer.scrollTop = 0; });
      b.setAttribute("role", "tab"); b.setAttribute("aria-selected", ovTab === t[0] ? "true" : "false"); b.dataset.tab = t[0]; tabs.appendChild(b);
    });
    card.extras.push(tabs);
    ({ score: scoreTab, neighbors: neighborsTab, mission: missionTab, objectives: objectivesTab, how: howTab })[ovTab](function (n) { card.extras.push(n); });
    return card;
  }

  // ---- 5. The layer: one element, rebuilt each time a card opens ----------------------------------------------------
  let layer = null, current = null, openedAt = 0;
  const LIVE = { overview: 1 };
  // The old Treasury and Storehouse cards are now tabs of the Treasury board; asking for them opens the board.
  const ON_BOARD = { treasury: "books", storehouse: "store" };
  // Redraw the open card in place (scroll place kept, and an open fold-out stays closed: it is cheap to open again).
  function redraw() {
    if (!current || !layer) return;
    const top = layer.scrollTop; render({ kind: current.kind, id: current.id, town: current.town }); layer.scrollTop = top;
  }

  function ensureLayer() {
    if (layer) return layer;
    layer = el("aside", "dolcard"); layer.setAttribute("role", "dialog"); layer.setAttribute("aria-label", "Information card"); layer.tabIndex = -1;
    layer.dataset.tut = "card"; layer.hidden = true;
    document.body.appendChild(layer);
    // One Escape does one thing. The map's own key handler (game.js) listens on window and would zoom out right after
    // this closes the card, so we stop the key here and mark it handled.
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && isOpen()) { close(); e.preventDefault(); e.stopPropagation(); } });
    // A letter also closes when you press anywhere else (not on an envelope or on the advisor, who may be opening one).
    document.addEventListener("pointerdown", function (e) {
      if (!current || typeof DolLetters === "undefined" || !DolLetters.isLetter(current.kind)) return;
      if (layer.contains(e.target) || (e.target.closest && e.target.closest("#mailbox, #posttabs, #dolAdvisor"))) return;
      close();
    }, true);
    // Taking an order back out of the tray changes what the open card should offer (the button works again).
    if (typeof DolBus !== "undefined" && DolBus && DolBus.on) {
      DolBus.on("game:start", function () { hist = {}; });
      DolBus.on("order:remove", function () { if (current) redraw(); });
      // Screens that show the money follow the draft live: any order or law changing redraws them (keeping the scroll place).
      ["order:add", "policy:set"].forEach(function (n) { DolBus.on(n, function () { if (current && LIVE[current.kind]) redraw(); }); });
    }
    return layer;
  }

  function render(spec, message) {
    actCache = {}; proconMarked = false;   // the catalogue is asked once per card drawn
    const card = spec.kind === "person" ? buildPerson(spec.id) : spec.kind === "town" ? buildTown(spec.id) : spec.kind === "building" ? buildBuilding(spec.id, spec.town)
      : spec.kind === "news" ? buildNews(spec.id) : spec.kind === "note" ? buildNote() : spec.kind === "trouble" ? buildTrouble() : spec.kind === "law" ? buildLaw(spec.id) : spec.kind === "overview" ? buildOverview()
      : spec.kind === "letterlist" ? buildLetterList() : spec.kind === "yearnews" ? buildYearNews() : spec.kind === "history" ? buildHistory() : spec.kind === "almanac" ? buildAlmanac() : null;
    if (!card) return false;
    if (card.scroll) return renderScroll(spec, card);
    const L = ensureLayer(); L.textContent = ""; L.dataset.kind = spec.kind; L.classList.remove("scrollcard");
    L.appendChild(button("\u00d7", "dc-close", close)).setAttribute("aria-label", "Close card");
    // picture: a framed portrait for people, a painted scene for everything else
    const pic = el("div", "dc-picwrap" + (card.portrait ? " portrait" : "") + (card.compact ? " compact" : ""));
    if (card.portrait && typeof DolPortraits !== "undefined") pic.appendChild(DolPortraits.canvas(card.portrait, 130));
    else if (card.picture) pic.appendChild(card.picture);
    if (card.ribbon) pic.appendChild(el("span", "dc-ribbon" + (card.fictionalNote ? " fictional" : ""), card.ribbon));
    if (!card.noPicture) L.appendChild(pic);
    const body = el("div", "dc-body");
    if (card.nav) body.appendChild(card.nav);
    const name = el("h3", "dc-name", card.name);
    if (card.lot && typeof DolMarkers !== "undefined" && DolMarkers.icon) { const ic = DolMarkers.icon(card.lot, 30); ic.classList.add("dc-loticon"); name.insertBefore(ic, name.firstChild); }
    body.appendChild(name); body.appendChild(el("p", "dc-role", card.role));
    if (card.status && !(card.lot && message)) body.appendChild(el("p", "dc-done", card.status));
    if (card.mood) body.appendChild(moodNode(card.mood));
    if (card.milestone) body.appendChild(milestoneNode(card.milestone));
    const story = function () { card.story.forEach(function (s) { body.appendChild(el("p", "dc-story", s)); }); };
    if (!card.lot && !card.compact) story();
    // The actions come right after the short story, so "what can I do here?" is on screen without scrolling (the advisor
    // points at them); the extras and the "Did you know?" follow for anyone who wants more.
    if (card.actions.length) {
      const box = el("div", "dc-actions"); box.dataset.tut = "card-actions"; box.appendChild(el("b", "dc-label", "What this can do for you"));
      if (message) box.appendChild(el("p", "dc-done", message));
      card.actions.forEach(function (a) { box.appendChild(actionNode(a, spec)); });
      body.appendChild(box);
    }
    if (card.lot || card.compact) story();
    card.extras.forEach(function (n) { body.appendChild(n); });
    if (card.dyk) { const d = el("div", "dc-dyk"); d.dataset.tut = "card-dyk"; d.appendChild(el("b", null, "Did you know?")); d.appendChild(el("span", null, card.dyk)); body.appendChild(d); }
    if (card.checked === false) body.appendChild(el("p", "dc-check", "Facts still being checked"));
    L.appendChild(body);
    L.hidden = false;
    return true;
  }

  // Town milestones (chunk K): a bar toward the next size that opens better buildings, with the words ("Richmond 1,380 / 1,500: a grammar school opens").
  function milestoneNode(m) {
    const box = el("div", "dc-mile"); box.dataset.tut = "town-milestone";
    box.appendChild(el("b", null, m.next ? "Growing toward " + m.next.name.toLowerCase() : "A great town"));
    const bar = el("span", "dc-milebar"); const fill = el("i"); fill.style.width = Math.max(3, m.pct) + "%"; bar.appendChild(fill);
    (m.next ? [] : []).forEach(function () {}); box.appendChild(bar);
    box.appendChild(el("span", "dc-miletext", m.text));
    if (m.passed.length) box.appendChild(el("small", null, "Passed: " + m.passed.map(function (p) { return NUM_FMT.format(p.at) + " people"; }).join(", ") + ". Growing needs happy, well-fed people: see the People desk."));
    return box;
  }

  // How the people of a town feel: a face and the reasons, in plain words.
  function moodNode(mood) {
    const box = el("div", "dc-mood " + mood.face); box.dataset.tut = "town-mood";
    const M = typeof DolMarkers !== "undefined" ? DolMarkers : null;
    if (M && M.face) box.appendChild(M.face(mood.face, 30));
    const words = el("div", "dc-moodtext");
    words.appendChild(el("b", null, "Mood: " + (M && M.moodWord ? M.moodWord(mood.face) : mood.face)));
    (mood.reasons || []).slice(0, 4).forEach(function (r) { words.appendChild(el("span", null, r)); });
    box.appendChild(words);
    return box;
  }

  // One action: a button that adds an order or sets a law, a greyed button with its reason, or a plain note. Under the button:
  // what it does, what it costs, and (when the catalogue knows it) the Pros · Cons · Next year fold-out.
  function actionNode(a, spec) {
    if (a.note) return el("p", "dc-note", a.note);
    const wrap = el("div", "dc-act");
    const run = function () {
      const D = plays(); if (!D) return;
      let r;
      if (a.policy && has(D, "setPolicy")) { r = safe(function () { return D.setPolicy(a.policy.key, a.policy.value); }, { ok: false, errors: ["The game isn't ready yet."] }); if (r && r.ok !== false) { say("policy:set", { key: a.policy.key, value: a.policy.value }); render(spec, a.after || "Law set."); return; } }
      else if (has(D, "addOrder")) {
        r = safe(function () { return D.pickOrder ? D.pickOrder(a.order) : D.addOrder(a.order); }, { ok: false, errors: ["The game isn't ready yet."] });
        if (r && r.ok) { say("order:add", { order: r.order || a.order }); render(spec, a.after || "Added to your orders."); return; }
      }
      render(spec, "That didn't work: " + ((r && r.errors && r.errors[0]) || "try again") + ".");
    };
    if (a.act && typeof DolBoard !== "undefined" && DolBoard.tile && typeof DolActions !== "undefined" && DolActions.facts) {
      const f = safe(function () { return DolActions.facts(a.act); }, null);
      if (f) {
        const off = !a.legal;
        if (off && a.why) f.why = /^(Not now|Opens|First)/.test(a.why) ? a.why : "Not now: " + a.why + ".";
        if (off) f.toward = "";
        const t = DolBoard.tile({ key: "card:" + a.act.id, name: a.label.replace(/: \d+ Coin$/, ""), sub: off ? "" : a.hint || "", facts: f, off: off, press: off ? function () {} : run,
          ghost: a.policy ? { key: a.policy.key, value: a.policy.value } : a.order,
          extra: [foldout(a.act, a.ctx, {})] });
        wrap.appendChild(t); tierExtras(a, wrap);
        return wrap;
      }
    }
    const b = button(a.label, "dc-btn", run);
    if (!a.legal) { b.disabled = true; wrap.classList.add("off"); }
    wrap.appendChild(b);
    tierExtras(a, wrap);
    const why = !a.legal ? (a.why ? (/^Not now/.test(a.why) ? a.why : "Not now: " + a.why + ".") : "Not possible right now.") : (a.what || a.hint || "");
    if (why) wrap.appendChild(el("small", null, why));
    const toward = typeof DolPowers !== "undefined" ? DolPowers.line(a.order) : null; if (toward) wrap.appendChild(toward);
    if (a.costLine) wrap.appendChild(el("small", "dc-cost", "Costs: " + a.costLine + "."));
    return wrap;
  }

  // A letter: an old scroll with a quill and an ink blot (our own drawing), and the same three ways out under every one.
  const QUILL = '<svg viewBox="0 0 92 92" aria-hidden="true"><path d="M84 6C60 10 38 34 28 66l5 2C58 60 80 36 84 6z" fill="#fff8e2" stroke="#6a4f24" stroke-width="1.5"/><path d="M84 6L24 76M70 14l-6 14M58 26l-7 16M47 40l-6 15" fill="none" stroke="#6a4f24" stroke-width="1.3"/><path d="M14 76c5-7 16-6 19 0 6 0 7 9 0 10-4 5-15 4-17-1-7 0-8-8-2-9z" fill="#1f1a2c"/><circle cx="43" cy="82" r="2.4" fill="#1f1a2c"/><circle cx="7" cy="70" r="1.6" fill="#1f1a2c"/></svg>';
  function renderScroll(spec, card) {
    const L = ensureLayer(); L.textContent = ""; L.dataset.kind = spec.kind; L.classList.add("scrollcard");
    const body = el("div", "dc-body sc-body");
    const quill = el("span", "sc-quill"); quill.innerHTML = QUILL; body.appendChild(quill);
    body.appendChild(el("p", "dc-role", card.role)); body.appendChild(el("h3", "dc-name", card.name));
    card.extras.forEach(function (n) { body.appendChild(n); });
    let story = null;
    if (card.story) {
      story = el("div", "sc-story"); story.hidden = true;
      card.story.forEach(function (t) { story.appendChild(el("p", null, t)); });
      body.appendChild(story);
    }
    L.appendChild(body);
    const foot = el("div", "sc-foot");
    if (!card.noBack) foot.appendChild(button("Back to all letters", "sc-link sc-back", function () { close(); open({ kind: "letterlist" }); }));
    if (story) {
      const t = button("The true story", "sc-link sc-true", function () {
        story.hidden = !story.hidden; t.setAttribute("aria-expanded", story.hidden ? "false" : "true");
        t.textContent = story.hidden ? "The true story" : "Hide the true story";
        if (!story.hidden) story.scrollIntoView({ block: "nearest" });
      });
      t.setAttribute("aria-expanded", "false"); foot.appendChild(t);
    }
    foot.appendChild(button("Close", "sc-link sc-close", close));
    L.appendChild(foot);
    L.hidden = false;
    return true;
  }

  // ---- 6. Public functions ----------------------------------------------------------------------------------------
  // The goal card, the standings table and the Objectives book are all the Overview now; the old names still work.
  const ALIAS = { goal: "overview", standings: "overview", objectives: "overview" };
  function open(spec) {
    if (!spec || !spec.kind) return false;
    if (ALIAS[spec.kind]) spec = { kind: ALIAS[spec.kind], id: spec.id, town: spec.town };
    if (ON_BOARD[spec.kind]) {
      if (typeof DolPanels === "undefined" || !DolPanels.showBoard) return false;
      if (current) close();
      DolPanels.showBoard("treasury", ON_BOARD[spec.kind]);
      return true;
    }
    // On a narrow screen a board and a card would sit on top of each other: the newest one wins.
    if (typeof window !== "undefined" && window.innerWidth <= 900 && typeof DolPanels !== "undefined" && DolPanels.isDecisionsOpen && DolPanels.isDecisionsOpen()) DolPanels.hide();
    if (spec.kind === "overview") {
      ovTab = OV_TABS.some(function (t) { return t[0] === spec.id; }) ? spec.id : "score";   // id may name a tab; otherwise the first
      spec = { kind: "overview", id: "overview", town: spec.town };   // one id, so reopening it is never "a different card"
      // One pop-up at a time: the Overview takes the place of the mat or a desk.
      if (typeof DolMat !== "undefined" && DolMat.isOpen()) DolMat.close();
      if (typeof DolPanels !== "undefined" && DolPanels.isDecisionsOpen && DolPanels.isDecisionsOpen()) DolPanels.hide();
    }
    const was = current;
    if (!render(spec)) return false;
    // `current` is updated BEFORE the close events go out: a listener that opens another card (the game's news) then sees the
    // right card as open, and the outer open() can no longer overwrite what that listener did.
    current = { kind: spec.kind, id: spec.id, town: spec.town };
    if (was && (was.kind !== spec.kind || was.id !== spec.id)) { say("card:close", { kind: was.kind, id: was.id }); if (was.kind === "overview") say("goal:close", {}); }
    openedAt = Date.now();
    layer.classList.remove("show"); void layer.offsetWidth; layer.classList.add("show");   // restart the slide-in
    layer.scrollTop = 0; const body = layer.querySelector(".dc-body"); if (body) body.scrollTop = 0;
    say("card:open", { kind: spec.kind, id: spec.id });
    return true;
  }
  function close() {
    if (!current) return;
    const was = current; current = null;
    if (layer) { layer.hidden = true; layer.classList.remove("show"); }
    say("card:close", { kind: was.kind, id: was.id });
    if (was.kind === "overview") say("goal:close", {});   // the game shows the 1763 news next; the advisor's "goal" step waits for this
  }
  function isOpen() { return !!current; }
  // economy() and foldout() are shared with panels.js (resource bar, Assembly, Ledger) so the numbers are worked out in one place.
  return { _flipList: flipList, open: open, close: close, isOpen: isOpen, economy: economy, books: books, goodDefs: GOOD_DEFS, goodForNode: goodForNode, purposeOf: purposeOf, flowWords: flowWords, foldout: foldout, touchesNode: touchesNode, recolourTouches: recolourTouches, findAction: findAction, actionsFor: actionsFor, fmt: fmt, sgn: sgn, costText: costText, soonNode: soonNode, comingSoonList: comingSoonList,
    beginDraw: function () { actCache = {}; proconMarked = false; } };
})();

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
    shipyards:   { name: "Shipyards", role: "Where ships are built", story: "A shipyard builds the ships that carry your goods across the ocean. It earns Coin and uses plenty of timber.", dyk: "Colonial shipyards built about a third of all the ships sailing under the British flag." },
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
               options: { honour: "Keep to the Line: Britain is pleased, and the west stays calmer.", push: "Push west: your colony gains room to grow, but Britain is displeased." } },
    trade:   { name: "Trade rules", what: "Whether your merchants follow Britain's trade laws.", dyk: "Smuggling was common. Ship captains often slipped goods past the customs men.",
               options: { legal: "Follow the rules: safe and steady.", smuggleLittle: "Smuggle a little: a bit more Coin, a bit more suspicion.", smuggleLot: "Smuggle a lot: much more Coin, but Britain watches closely." } },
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

  // ---- 4. Card builders ----------------------------------------------------------------------------------------------
  // Each builder returns a plain description: { picture, name, role, ribbon, story: [sentences], dyk, actions: [...],
  // extras: [DOM nodes], checked }. render() turns that into the one shared layout, so all card kinds look alike.
  function townSizeWord(pop) { return pop >= 4000 ? "a big port" : pop >= 1500 ? "a busy town" : "a small town"; }

  function buildPerson(id) {
    const P = peopleMod(), p = has(P, "get") ? P.get(id) : null;
    if (!p) return null;
    const card = { picture: null, portrait: p.portrait, name: p.name, role: p.role, ribbon: p.kind === "fictional" ? "Fictional" : (p.crown ? "Works for the King" : ""),
      story: [p.bio], dyk: p.dyk, actions: [], extras: [], checked: p.checked || p.kind === "fictional", fictionalNote: p.kind === "fictional" };
    if (p.help && HELP_WORDS[p.help]) card.extras.push(el("p", "dc-help", HELP_WORDS[p.help] + "."));
    const T = typeof T13 !== "undefined" ? T13 : null, town = T && T.townById ? T.townById[p.town] : null;
    if (town) card.extras.push(el("p", "dc-where", "Lives near " + town.name + "."));
    const D = plays();
    if (p.crown) { card.actions.push({ note: "He serves the King, so he can't join your Council. He is a person to know about." }); return card; }
    const council = has(D, "council") ? safe(function () { return D.council(); }, []) : [];
    const invitable = has(D, "invitable") ? safe(function () { return D.invitable(); }, []) : [];
    if (council.indexOf(p.id) >= 0) card.actions.push({ note: p.name + " is already on your Council." });
    else if (invitable.indexOf(p.id) >= 0) {
      const rec = safe(function () { return D.legal().recruit; }, null), cost = rec && typeof rec.cost === "number" ? Math.round(rec.cost) : null;
      card.actions.push({ label: "Invite to your Council" + (cost != null ? ", " + cost + " Coin" : ""), legal: !rec || rec.legal !== false, why: rec && rec.why, order: { type: "recruit", person: p.id },
        after: "Invitation added to your orders. They join your Council when the year ends." });
    } else if (p.from > safe(function () { return D.year(); }, 0) && D) card.actions.push({ note: p.name + " only becomes active in " + p.from + "." });
    else card.actions.push({ note: "You can't invite " + p.name + " right now." });
    return card;
  }

  function buildTown(id) {
    const T = typeof T13 !== "undefined" ? T13 : null, t = T && T.townById ? T.townById[id] : null;
    if (!t) return null;
    const D = plays(), pop = safe(function () { const n = D.townPeople(id); return typeof n === "number" ? n : t.pop; }, t.pop);
    const kind = t.coastal ? "a harbour town" : t.river ? "a river town" : "an inland town";
    const colony = T.colonyById && T.colonyById[t.colony] ? T.colonyById[t.colony].name : "";
    const card = { picture: townPicture(t, pop), name: t.name, role: kind.charAt(0).toUpperCase() + kind.slice(1) + (colony ? " in " + colony : "") + ", about " + NUM_FMT.format(Math.round(pop)) + " people",
      story: [t.name + " is " + townSizeWord(pop) + " founded in " + t.founded + (t.coastal ? ", with a harbour where ships tie up." : t.river ? ", beside a river that carries goods and turns mill wheels." : ", where roads bring in goods and news.")],
      dyk: TOWN_FACTS[id] || t.didYouKnow || "", actions: [], extras: [], checked: !!TOWN_FACTS[id] };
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
      const list = safe(function () { return D.townActions(id); }, []);
      list.forEach(function (a) {
        card.actions.push({ label: a.label + ", " + Math.round(a.cost) + " Coin", legal: a.legal !== false, why: a.why, hint: a.fits, order: a.order,
          after: "Added to your orders: " + a.label.toLowerCase().replace(/ here$/, "") + " in " + t.name + "." });
      });
      if (!list.length) card.actions.push({ note: "This town belongs to another colony, or nothing can be built here right now." });
    }
    return card;
  }

  function buildBuilding(sector, townId) {
    const info = SECTORS[sector];
    if (!info) return null;
    const T = typeof T13 !== "undefined" ? T13 : null, D = plays();
    const town = townId && T && T.townById ? T.townById[townId] : null;
    const card = { picture: buildingPicture(sector), name: info.name, role: info.role + (town ? " in " + town.name : ""), story: [info.story], dyk: info.dyk, actions: [], extras: [], checked: false };
    if (town && has(D, "townBuildings")) { const n = safe(function () { return D.townBuildings(townId)[sector] || 0; }, 0); if (n) card.extras.push(el("p", "dc-where", "You have built " + n + " here so far.")); }
    if (town && has(D, "townActions")) {
      safe(function () { return D.townActions(townId); }, []).filter(function (a) { return a.sector === sector; }).forEach(function (a) {
        card.actions.push({ label: a.label + ", " + Math.round(a.cost) + " Coin", legal: a.legal !== false, why: a.why, hint: a.fits, order: a.order, after: "Added to your orders: " + a.label.toLowerCase().replace(/ here$/, "") + " in " + town.name + "." });
      });
    } else card.actions.push({ note: "Open a town's card to build one there." });
    return card;
  }

  function buildNews(year) {
    const D = plays(), y = Number(year);
    const card = { picture: scrollPicture("news", String(y)), name: "The news of " + y, role: "Letters and newspapers", story: [], dyk: "", actions: [], extras: [], checked: false };
    const now = safe(function () { return D.year(); }, null);
    const b = has(D, "britain") && (now === y || now == null) ? safe(function () { return D.britain(); }, null) : null;
    if (b) { card.name = b.headline; card.story.push("Each year begins with news from Britain. Here is what it means for you."); b.lines.forEach(function (l) { card.story.push(l); }); }
    else card.story.push(NEWS_FALLBACK);
    card.dyk = "News crossed the ocean by ship, so a law passed in London could take two months or more to reach the colonies.";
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


  // ---- 4b. The goal and the standings (spec: docs/decisions/2026-12-27-goal-and-standings.md) -------------------------
  // The four endings in plain words: what makes each happen (design doc section 10.2). The "what counts extra" part is NOT
  // typed here: it is worked out from the engine's own numbers (DolRules.ENDINGS), so the card can never disagree with the scoring.
  const ENDING_ORDER = ["declaration", "divided", "olive", "peace"];
  const ENDING_HOW = {
    declaration: "9 or more colonies vote yes, and the colonies are united and strong.",
    divided: "Independence passes, but narrowly or while the colonies are weak.",
    olive: "The vote fails, but Parliament backs down.",
    peace: "The vote fails, and Britain is far stronger."
  };
  const PART_NAMES = { wealth: "Wealth", people: "People", service: "Service", influence: "Influence", mission: "Mission" };
  // One plain tip per part of your Legacy.
  const PART_TIPS = {
    wealth: "Build farms, mills and trade, and keep your Coin growing.",
    people: "Grow your towns, and open schools.",
    service: "Give to the common cause or join a boycott.",
    influence: "Keep Britain's goodwill, invite people to your Council and open schools.",
    mission: "Spend your Mission slot each year on your secret errand."
  };
  function rulesNow() { return typeof DolRules !== "undefined" ? DolRules : null; }
  // "Service and Influence count extra" / "Service counts less", read from an ending's multipliers.
  function joinWords(list) { return list.length < 2 ? list.join("") : list.slice(0, -1).join(", ") + " and " + list[list.length - 1]; }
  function countsText(E) {
    const more = [], less = [];
    Object.keys(PART_NAMES).forEach(function (k) { const m = E.mult[k]; if (m > 1) more.push(PART_NAMES[k]); else if (m < 1) less.push(PART_NAMES[k]); });
    if (E.favor) more.push("the King's Favor");
    if (E.defenseBonus) more.push("Defense");
    const out = [];
    if (more.length) out.push(joinWords(more) + (more.length > 1 ? " count" : " counts") + " extra");
    if (less.length) out.push(joinWords(less) + (less.length > 1 ? " count" : " counts") + " less");
    return out.length ? out.join("; ") : "Everything counts the same";
  }
  function ordinal(n) { const v = n % 100, s = ["th", "st", "nd", "rd"]; return n + (s[(v - 20) % 10] || s[v] || s[0]); }
  function podiumPicture() {
    const p = newPicture(), c = p.c;
    sky(c, "#d9c999", "#f3e6c4");
    rect(c, 112, 62, 76, 70, "#c9a24b", INK); rect(c, 36, 84, 76, 48, "#bfae8a", INK); rect(c, 188, 98, 76, 34, "#b0855a", INK);
    c.fillStyle = INK; c.font = "bold 28px Georgia, serif"; c.textAlign = "center"; c.fillText("1", 150, 100); c.fillText("2", 74, 114); c.fillText("3", 226, 124);
    poly(c, [[150, 20], [156, 36], [172, 36], [159, 46], [164, 60], [150, 51], [136, 60], [141, 46], [128, 36], [144, 36]], "#e8c24b", INK);
    return p.cv;
  }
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

  function buildGoal() {
    const D = plays(), R = rulesNow();
    const name = safe(function () { return D.colonyName(D.player()); }, "your colony");
    const card = { picture: podiumPicture(), name: "Your goal: make " + name + " the colony history remembers best", role: "What you are playing for",
      story: ["In July 1776 all thirteen colonies are ranked 1 to 13 by their Legacy: Wealth, People, Service to the common cause, Influence, and your secret Mission. Every colony is racing you, and they all decide at the same time you do.",
        "But you also decide America's fate. In 1776 the colonies vote on independence. How that vote goes picks one of four endings, and each ending changes what counts most. So you race the others while steering where all thirteen are heading."],
      dyk: "", actions: [], extras: [], checked: true };
    if (R && R.ENDINGS) {
      const rows = ENDING_ORDER.filter(function (k) { return R.ENDINGS[k]; }).map(function (k) { return { cells: [R.ENDINGS[k].name, ENDING_HOW[k], countsText(R.ENDINGS[k])] }; });
      const tbl = plainTable("dc-table dc-endings", ["Ending", "What makes it happen", "What counts"], rows); tbl.dataset.tut = "endings-table";
      card.extras.push(el("p", "dc-label", "The four endings")); card.extras.push(tbl);
    }
    const m = safe(function () { return D.mission(); }, null);
    card.extras.push(el("p", "dc-label", "Your secret Mission"));
    card.extras.push(el("p", "dc-where", m ? m.text + " (" + m.done + " of " + m.needed + " steps done). Only you know it." : "Only you know it."));
    card.extras.push(el("p", "dc-where", "Click the Standings badge under your Council any time to see how you are doing."));
    return card;
  }

  function buildStandings() {
    const D = plays(), st = has(D, "standings") ? safe(function () { return D.standings(); }, null) : null;
    if (!st) return null;
    const card = { picture: podiumPicture(), name: "You are " + ordinal(st.rank) + " of " + st.of, role: "Standings if the game ended today",
      story: [st.rank === 1 ? "You lead the thirteen colonies, but a lot can change before 1776." : st.leader.name + " leads right now. A lot can change before 1776."],
      dyk: "", actions: [], extras: [], checked: true };
    const tbl = plainTable("dc-table dc-standings", ["", "Colony", "Legacy"], st.rows.map(function (r) {
      return { cls: r.you ? "you" : "", cells: [String(r.rank), r.name + (r.you ? " (you)" : ""), String(Math.round(r.total))] };
    }));
    tbl.dataset.tut = "standings-table";
    card.extras.push(tbl);
    // your five parts, each with one plain tip
    const R = rulesNow(), E = R && R.ENDINGS ? R.ENDINGS[st.ending] : null;
    card.extras.push(el("p", "dc-label", "Your Legacy in five parts"));
    const list = el("ul", "dc-options dc-parts");
    Object.keys(PART_NAMES).forEach(function (k) {
      const li = el("li", null, PART_NAMES[k] + ": " + Math.round(st.mine[k]) + (st.mult[k] !== 1 ? " (counts x" + st.mult[k] + ")" : "") + ". ");
      li.appendChild(el("em", null, PART_TIPS[k]));
      list.appendChild(li);
    });
    card.extras.push(list);
    card.extras.push(el("p", "dc-label", "Heading for: " + st.endingName));
    card.extras.push(el("p", "dc-where", E ? countsText(E) + " in this ending. The vote can still move: see the Forecast in Letters from London." : "The vote can still move."));
    card.extras.push(button("Read your goal again", "dc-btn", function () { open({ kind: "goal", id: "goal" }); }));
    card.extras.push(el("p", "dc-check", "All colonies' standings are shown for now; later, fog of war will hide some."));
    return card;
  }

  // ---- 5. The layer: one element, rebuilt each time a card opens ----------------------------------------------------
  let layer = null, current = null, openedAt = 0;

  function ensureLayer() {
    if (layer) return layer;
    layer = el("aside", "dolcard"); layer.setAttribute("role", "dialog"); layer.setAttribute("aria-label", "Information card"); layer.tabIndex = -1;
    layer.dataset.tut = "card"; layer.hidden = true;
    document.body.appendChild(layer);
    // One Escape does one thing. The map's own key handler (game.js) listens on window and would zoom out right after
    // this closes the card, so we stop the key here and mark it handled.
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && isOpen()) { close(); e.preventDefault(); e.stopPropagation(); } });
    // Taking an order back out of the tray changes what the open card should offer (the button works again).
    if (typeof DolBus !== "undefined" && DolBus && DolBus.on) DolBus.on("order:remove", function () { if (current) render({ kind: current.kind, id: current.id, town: current.town }); });
    return layer;
  }

  function render(spec, message) {
    const card = spec.kind === "person" ? buildPerson(spec.id) : spec.kind === "town" ? buildTown(spec.id) : spec.kind === "building" ? buildBuilding(spec.id, spec.town)
      : spec.kind === "news" ? buildNews(spec.id) : spec.kind === "law" ? buildLaw(spec.id) : spec.kind === "goal" ? buildGoal() : spec.kind === "standings" ? buildStandings() : null;
    if (!card) return false;
    const L = ensureLayer(); L.textContent = ""; L.dataset.kind = spec.kind;
    L.appendChild(button("\u00d7", "dc-close", close)).setAttribute("aria-label", "Close card");
    // picture: a framed portrait for people, a painted scene for everything else
    const pic = el("div", "dc-picwrap" + (card.portrait ? " portrait" : ""));
    if (card.portrait && typeof DolPortraits !== "undefined") pic.appendChild(DolPortraits.canvas(card.portrait, 130));
    else if (card.picture) pic.appendChild(card.picture);
    if (card.ribbon) pic.appendChild(el("span", "dc-ribbon" + (card.fictionalNote ? " fictional" : ""), card.ribbon));
    L.appendChild(pic);
    const body = el("div", "dc-body");
    body.appendChild(el("h3", "dc-name", card.name)); body.appendChild(el("p", "dc-role", card.role));
    card.story.forEach(function (s) { body.appendChild(el("p", "dc-story", s)); });
    // The actions come right after the short story, so "what can I do here?" is on screen without scrolling (the advisor
    // points at them); the extras and the "Did you know?" follow for anyone who wants more.
    if (card.actions.length) {
      const box = el("div", "dc-actions"); box.dataset.tut = "card-actions"; box.appendChild(el("b", "dc-label", "What this can do for you"));
      if (message) box.appendChild(el("p", "dc-done", message));
      card.actions.forEach(function (a) { box.appendChild(actionNode(a, spec)); });
      body.appendChild(box);
    }
    card.extras.forEach(function (n) { body.appendChild(n); });
    if (card.dyk) { const d = el("div", "dc-dyk"); d.dataset.tut = "card-dyk"; d.appendChild(el("b", null, "Did you know?")); d.appendChild(el("span", null, card.dyk)); body.appendChild(d); }
    if (card.checked === false) body.appendChild(el("p", "dc-check", "Facts still being checked"));
    L.appendChild(body);
    L.hidden = false;
    return true;
  }

  // One action: a button that adds an order, a greyed button with its reason, or a plain note.
  function actionNode(a, spec) {
    if (a.note) return el("p", "dc-note", a.note);
    const wrap = el("div", "dc-act");
    const b = button(a.label, "dc-btn", function () {
      const D = plays(); if (!D || !has(D, "addOrder")) return;
      const r = safe(function () { return D.addOrder(a.order); }, { ok: false, errors: ["The game isn't ready yet."] });
      if (r && r.ok) { say("order:add", { order: r.order || a.order }); render(spec, a.after || "Added to your orders."); }
      else render(spec, "That didn't work: " + ((r && r.errors && r.errors[0]) || "try again") + ".");
    });
    if (!a.legal) { b.disabled = true; wrap.classList.add("off"); }
    wrap.appendChild(b);
    const why = !a.legal ? (a.why ? "Not now: " + a.why + "." : "Not possible right now.") : (a.hint || "");
    if (why) wrap.appendChild(el("small", null, why));
    return wrap;
  }

  // ---- 6. Public functions ----------------------------------------------------------------------------------------
  function open(spec) {
    if (!spec || !spec.kind) return false;
    const was = current;
    if (!render(spec)) return false;
    if (was && (was.kind !== spec.kind || was.id !== spec.id)) { say("card:close", { kind: was.kind, id: was.id }); if (was.kind === "goal") say("goal:close", {}); }
    current = { kind: spec.kind, id: spec.id, town: spec.town };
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
    if (was.kind === "goal") say("goal:close", {});   // the game shows the 1763 news next; the advisor's "goal" step waits for this
  }
  function isOpen() { return !!current; }
  return { open: open, close: close, isOpen: isOpen };
})();

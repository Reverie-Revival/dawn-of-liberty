// DAWN OF LIBERTY: markers. The small badges that float over your colony's towns on the map, and the little icons
// (drawn here, in code, with the canvas: no pictures are downloaded) that the Orders tray, the badges and the cards share.
//
// What a badge says: only how the town feels (a mood face), plus a red mark for trouble and a tick for an order placed.
// Hover it (or tap once) for the labelled list of what can be built there, why the town feels so, and how it is growing;
// click (or tap again), or click the town itself, to open the town card.
//
// The badges are ordinary HTML elements laid over the map canvas. They follow the map because map.js tells us when the
// camera moved (map.onCamera); nothing runs on a timer, so an idle map costs nothing.
//
// Global: DolMarkers = { init, refresh, update, setHidden, icon, face, moodWord, iconKinds, kindName, pulse }.
var DolMarkers = (function () {
  "use strict";

  // ---- 1. Settings -------------------------------------------------------------------------------------------
  var FACE_H = 24, FACE_W = 24;  // the badge is just the mood face (wider when it also carries a tick or a trouble mark)
  var CLOSE_MS = 260;            // the list stays this long after the pointer leaves, so it can be reached
  var BADGE_LEVEL = 2;          // badges show only at the colony zoom level
  var SECTOR_RANK = ["shipyards", "trading", "fisheries", "mills", "schools", "plantations", "farms", "lumber", "militia"]; // most interesting first

  // The words for each icon (used for tooltips and the tray).
  var KIND_NAMES = {
    shipyards: "Shipyard", fisheries: "Fishery", trading: "Trading house", mills: "Mill", schools: "School", militia: "Militia",
    farms: "Farms", plantations: "Plantation", lumber: "Lumber", petition: "Petition", aid: "Aid", sympathy: "Aid", muster: "Muster",
    recruit: "Invite", deal: "Trade deal", mission: "Mission", tick: "Order placed", coin: "Coin",
    goods: "Goods", mood: "Mood", britain: "Britain", unity: "Unity", frontier: "Frontier",
    deskTreasury: "Treasury", deskWorks: "Trade and Works", deskPeople: "The People", deskAssembly: "The Assembly", deskLetters: "Diplomacy", deskMilitia: "Militia", deskFrontier: "Frontier",
    food: "Food", tobacco: "Tobacco", timber: "Timber", furs: "Furs", rum: "Rum", imports: "Imported Goods", people: "People"
  };
  // Town mood faces (phase 1): green smile, yellow straight face, red frown. The words are what a tag or screen reader says.
  var MOODS = {
    happy:  { fill: "#5fae5a", rim: "#2f6a2c", word: "Content" },
    uneasy: { fill: "#e3b93c", rim: "#8a6a12", word: "Uneasy" },
    angry:  { fill: "#c8473d", rim: "#6e1f19", word: "Angry" }
  };

  // ---- 2. The icons: little pictures drawn in a 24 x 24 box --------------------------------------------------------
  // Each function paints one glyph with the current fill/stroke colours. They are deliberately simple shapes.
  var GLYPHS = {
    shipyards: function (c) { // a ship: hull, mast, sail
      c.beginPath(); c.moveTo(3, 15); c.lineTo(21, 15); c.lineTo(17.5, 20); c.lineTo(6.5, 20); c.closePath(); c.fill();
      c.fillRect(11.4, 3.5, 1.4, 12);
      c.beginPath(); c.moveTo(13.6, 4.5); c.lineTo(20, 13.5); c.lineTo(13.6, 13.5); c.closePath(); c.fill();
      c.beginPath(); c.moveTo(10.6, 6.5); c.lineTo(5, 13.5); c.lineTo(10.6, 13.5); c.closePath(); c.fill();
    },
    fisheries: function (c) { // a fish
      c.beginPath(); c.ellipse(11, 12, 7.5, 4.6, 0, 0, 6.2832); c.fill();
      c.beginPath(); c.moveTo(17, 12); c.lineTo(22.5, 6.5); c.lineTo(22.5, 17.5); c.closePath(); c.fill();
      c.save(); c.globalCompositeOperation = "destination-out"; c.beginPath(); c.arc(7, 10.8, 1.2, 0, 6.2832); c.fill(); c.restore();
    },
    trading: function (c) { // a crate with a cross-brace, and a small coin
      c.fillRect(3.5, 8, 14, 12);
      c.save(); c.globalCompositeOperation = "destination-out"; c.lineWidth = 1.5; c.beginPath(); c.moveTo(4.5, 9); c.lineTo(16.5, 19); c.moveTo(16.5, 9); c.lineTo(4.5, 19); c.stroke(); c.restore();
      c.beginPath(); c.arc(18, 7, 4, 0, 6.2832); c.fill();
      c.save(); c.globalCompositeOperation = "destination-out"; c.beginPath(); c.arc(18, 7, 1.7, 0, 6.2832); c.fill(); c.restore();
    },
    mills: function (c) { // a water wheel
      c.lineWidth = 2; c.beginPath(); c.arc(12, 12, 7.5, 0, 6.2832); c.stroke();
      c.lineWidth = 1.6; c.beginPath();
      for (var i = 0; i < 4; i++) { var a = i * Math.PI / 4; c.moveTo(12 + Math.cos(a) * 7.5, 12 + Math.sin(a) * 7.5); c.lineTo(12 - Math.cos(a) * 7.5, 12 - Math.sin(a) * 7.5); }
      c.stroke(); c.beginPath(); c.arc(12, 12, 2.2, 0, 6.2832); c.fill();
    },
    schools: function (c) { // an open book
      c.beginPath(); c.moveTo(12, 7); c.quadraticCurveTo(7, 4.5, 2.5, 6.5); c.lineTo(2.5, 19); c.quadraticCurveTo(7, 17, 12, 19.5); c.closePath(); c.fill();
      c.beginPath(); c.moveTo(12, 7); c.quadraticCurveTo(17, 4.5, 21.5, 6.5); c.lineTo(21.5, 19); c.quadraticCurveTo(17, 17, 12, 19.5); c.closePath(); c.fill();
      c.save(); c.globalCompositeOperation = "destination-out"; c.fillRect(11.3, 6, 1.4, 15); c.restore();
    },
    militia: function (c) { // a flag on a pole
      c.fillRect(5, 3, 1.8, 19);
      c.beginPath(); c.moveTo(6.8, 4); c.quadraticCurveTo(12, 2, 15, 5); c.quadraticCurveTo(18, 8, 21.5, 6); c.lineTo(21.5, 14.5); c.quadraticCurveTo(18, 16.5, 15, 13.5); c.quadraticCurveTo(12, 10.5, 6.8, 12.5); c.closePath(); c.fill();
    },
    farms: function (c) { // a sheaf of wheat
      c.lineWidth = 1.5; c.beginPath(); c.moveTo(12, 21); c.lineTo(12, 6); c.moveTo(12, 21); c.lineTo(6, 8); c.moveTo(12, 21); c.lineTo(18, 8); c.stroke();
      [[12, 5, 0], [6, 7, -0.5], [18, 7, 0.5]].forEach(function (p) { c.beginPath(); c.ellipse(p[0], p[1], 1.9, 4, p[2], 0, 6.2832); c.fill(); });
      c.fillRect(7.5, 15.5, 9, 1.8);
    },
    plantations: function (c) { // a leaf
      c.beginPath(); c.moveTo(4, 20); c.quadraticCurveTo(2, 7, 14, 3.5); c.quadraticCurveTo(22.5, 3, 21, 12); c.quadraticCurveTo(18, 21, 4, 20); c.closePath(); c.fill();
      c.save(); c.globalCompositeOperation = "destination-out"; c.lineWidth = 1.3; c.beginPath(); c.moveTo(4.5, 19.5); c.quadraticCurveTo(11, 14, 18, 7); c.stroke(); c.restore();
    },
    lumber: function (c) { // logs
      [[3, 12, 15, 6], [3, 18, 15, 5]].forEach(function (r) { c.beginPath(); c.rect(r[0], r[1] - 3, r[2], r[3]); c.fill(); });
      c.beginPath(); c.arc(19.5, 11, 3.6, 0, 6.2832); c.fill(); c.beginPath(); c.arc(19.5, 18.2, 3.2, 0, 6.2832); c.fill();
      c.save(); c.globalCompositeOperation = "destination-out"; c.beginPath(); c.arc(19.5, 11, 1.3, 0, 6.2832); c.arc(19.5, 18.2, 1.1, 0, 6.2832); c.fill(); c.restore();
      c.beginPath(); c.moveTo(4, 4); c.lineTo(16, 4); c.lineTo(16, 7); c.lineTo(4, 7); c.closePath(); c.fill();
    },
    petition: function (c) { // a scroll with lines of writing
      c.beginPath(); c.rect(5, 4, 14, 16); c.fill();
      c.beginPath(); c.arc(5, 6, 2.6, 0, 6.2832); c.arc(19, 18, 2.6, 0, 6.2832); c.fill();
      c.save(); c.globalCompositeOperation = "destination-out"; c.lineWidth = 1.3; c.beginPath(); [8.5, 11.5, 14.5].forEach(function (y) { c.moveTo(8, y); c.lineTo(16, y); }); c.stroke(); c.restore();
    },
    aid: function (c) { // a pair of coins
      c.beginPath(); c.arc(9.5, 13.5, 6, 0, 6.2832); c.fill(); c.beginPath(); c.arc(15, 9.5, 6, 0, 6.2832); c.fill();
      c.save(); c.globalCompositeOperation = "destination-out"; c.lineWidth = 1.2; c.beginPath(); c.arc(15, 9.5, 3.4, 0, 6.2832); c.stroke(); c.restore();
    },
    muster: function (c) { // a drum with sticks
      c.beginPath(); c.ellipse(12, 10.5, 8, 3.4, 0, 0, 6.2832); c.fill();
      c.beginPath(); c.moveTo(4, 10.5); c.lineTo(4, 17.5); c.quadraticCurveTo(12, 23, 20, 17.5); c.lineTo(20, 10.5); c.quadraticCurveTo(12, 16, 4, 10.5); c.fill();
      c.lineWidth = 1.5; c.beginPath(); c.moveTo(9, 2.5); c.lineTo(13.5, 8.5); c.moveTo(16, 2.5); c.lineTo(11.5, 8.5); c.stroke();
    },
    recruit: function (c) { // a person: head and shoulders
      c.beginPath(); c.arc(12, 8, 4.4, 0, 6.2832); c.fill();
      c.beginPath(); c.moveTo(3.5, 21); c.quadraticCurveTo(4.5, 12.5, 12, 12.5); c.quadraticCurveTo(19.5, 12.5, 20.5, 21); c.closePath(); c.fill();
    },
    deal: function (c) { // two arrows, one each way
      c.lineWidth = 2; c.beginPath(); c.moveTo(3.5, 8); c.lineTo(19, 8); c.moveTo(20.5, 16); c.lineTo(5, 16); c.stroke();
      c.beginPath(); c.moveTo(21.5, 8); c.lineTo(16, 3.8); c.lineTo(16, 12.2); c.closePath(); c.fill();
      c.beginPath(); c.moveTo(2.5, 16); c.lineTo(8, 11.8); c.lineTo(8, 20.2); c.closePath(); c.fill();
    },
    mission: function (c) { // a five-pointed star
      c.beginPath(); for (var i = 0; i < 10; i++) { var a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 4.7 : 10; c.lineTo(12 + Math.cos(a) * r, 12.8 + Math.sin(a) * r); } c.closePath(); c.fill();
    },
    coin: function (c) { c.beginPath(); c.arc(12, 12, 8.5, 0, 6.2832); c.fill(); c.save(); c.globalCompositeOperation = "destination-out"; c.lineWidth = 1.5; c.beginPath(); c.arc(12, 12, 5.2, 0, 6.2832); c.stroke(); c.restore(); },
    tick: function (c) { c.lineWidth = 3.4; c.lineCap = "round"; c.lineJoin = "round"; c.beginPath(); c.moveTo(5.5, 12.5); c.lineTo(10.2, 17.2); c.lineTo(18.8, 7); c.stroke(); }
  };
  GLYPHS.hammer = function (c) { // a hammer: head and slanted handle
    c.lineWidth = 2.6; c.lineCap = "round"; c.beginPath(); c.moveTo(5, 20); c.lineTo(14, 10); c.stroke();
    c.save(); c.translate(14.5, 8.5); c.rotate(Math.PI / 4); c.fillRect(-7, -3.2, 14, 6.4); c.restore();
  };
  GLYPHS.sympathy = GLYPHS.aid;
  // Desk icons (the seven desks on the tray) and "touches" icons (what an action moves: Coin, goods, People, Mood, Britain, Unity, Frontier).
  GLYPHS.deskTreasury = function (c) { // a stack of coins
    [15.5, 11, 6.5].forEach(function (y) { c.fillRect(4.5, y, 15, 3.6); c.beginPath(); c.ellipse(12, y + 3.6, 7.5, 2.6, 0, 0, 6.2832); c.fill(); c.beginPath(); c.ellipse(12, y, 7.5, 2.6, 0, 0, 6.2832); c.fill(); });
    c.save(); c.globalCompositeOperation = "destination-out"; c.lineWidth = 1; [14.1, 9.6].forEach(function (y) { c.beginPath(); c.ellipse(12, y + 3.6, 7.5, 2.6, 0, 0.1, 3.04); c.stroke(); }); c.restore();
  };
  GLYPHS.deskWorks = function (c) { // a crane: tower, jib, hook
    c.fillRect(6, 7, 2, 14.5); c.fillRect(3.5, 20, 7, 2);
    c.beginPath(); c.moveTo(4, 7); c.lineTo(21.5, 7); c.lineTo(21.5, 9); c.lineTo(4, 9); c.closePath(); c.fill();
    c.beginPath(); c.moveTo(7, 3); c.lineTo(13, 7); c.lineTo(7, 7); c.closePath(); c.fill();
    c.lineWidth = 1.2; c.beginPath(); c.moveTo(19, 9); c.lineTo(19, 14.5); c.stroke(); c.fillRect(16.5, 14.5, 5, 4);
  };
  GLYPHS.deskPeople = function (c) { // a family: two grown-ups and a child
    [7, 17].forEach(function (x) { c.beginPath(); c.arc(x, 6.5, 2.8, 0, 6.2832); c.fill(); c.beginPath(); c.moveTo(x - 4.4, 19.5); c.quadraticCurveTo(x - 4, 10.5, x, 10.5); c.quadraticCurveTo(x + 4, 10.5, x + 4.4, 19.5); c.closePath(); c.fill(); });
    c.beginPath(); c.arc(12, 12.5, 2.3, 0, 6.2832); c.fill(); c.beginPath(); c.moveTo(8.8, 21); c.quadraticCurveTo(9, 15.5, 12, 15.5); c.quadraticCurveTo(15, 15.5, 15.2, 21); c.closePath(); c.fill();
  };
  GLYPHS.deskAssembly = function (c) { // a Capitol dome on columns
    c.beginPath(); c.moveTo(5.5, 11.5); c.quadraticCurveTo(5.5, 4.5, 12, 4.5); c.quadraticCurveTo(18.5, 4.5, 18.5, 11.5); c.closePath(); c.fill();
    c.fillRect(11.4, 1.5, 1.2, 3.2); c.fillRect(3.5, 12.5, 17, 1.8);
    [5.5, 9.5, 13.5, 17.5].forEach(function (x) { c.fillRect(x, 14.8, 1.6, 5); }); c.fillRect(3, 20.2, 18, 1.8);
  };
  GLYPHS.deskLetters = function (c) { // a quill pen
    c.beginPath(); c.moveTo(20.5, 2.5); c.quadraticCurveTo(9, 3, 7.5, 13.5); c.lineTo(10.5, 16.5); c.quadraticCurveTo(21, 14, 20.5, 2.5); c.closePath(); c.fill();
    c.lineWidth = 1.6; c.beginPath(); c.moveTo(8.5, 15.5); c.lineTo(3, 21.5); c.stroke();
    c.save(); c.globalCompositeOperation = "destination-out"; c.lineWidth = 1; c.beginPath(); c.moveTo(18, 5); c.lineTo(9.5, 14.5); c.stroke(); c.restore();
  };
  GLYPHS.deskMilitia = GLYPHS.muster;
  GLYPHS.deskFrontier = function (c) { // a compass: ring, needle
    c.lineWidth = 1.8; c.beginPath(); c.arc(12, 12, 9, 0, 6.2832); c.stroke();
    c.beginPath(); c.moveTo(12, 3.8); c.lineTo(15, 12); c.lineTo(12, 20.2); c.lineTo(9, 12); c.closePath(); c.fill();
    c.save(); c.globalCompositeOperation = "destination-out"; c.beginPath(); c.moveTo(12, 12); c.lineTo(15, 12); c.lineTo(12, 20.2); c.lineTo(9, 12); c.closePath(); c.fill(); c.restore();
    c.beginPath(); c.arc(12, 12, 1.5, 0, 6.2832); c.fill();
  };
  GLYPHS.goods = GLYPHS.trading;
  GLYPHS.mood = function (c) { // a smiling face outline
    c.lineWidth = 1.9; c.beginPath(); c.arc(12, 12, 8.5, 0, 6.2832); c.stroke();
    c.beginPath(); c.arc(9, 9.8, 1.3, 0, 6.2832); c.arc(15, 9.8, 1.3, 0, 6.2832); c.fill();
    c.lineWidth = 1.7; c.lineCap = "round"; c.beginPath(); c.moveTo(7.5, 14); c.quadraticCurveTo(12, 19, 16.5, 14); c.stroke();
  };
  GLYPHS.britain = function (c) { // a crown
    c.beginPath(); c.moveTo(3.5, 18.5); c.lineTo(3.5, 7.5); c.lineTo(8, 12); c.lineTo(12, 5); c.lineTo(16, 12); c.lineTo(20.5, 7.5); c.lineTo(20.5, 18.5); c.closePath(); c.fill();
    c.fillRect(3.5, 19.5, 17, 2);
  };
  GLYPHS.unity = function (c) { // two linked rings
    c.lineWidth = 2.2; c.beginPath(); c.arc(8.5, 12, 5.8, 0, 6.2832); c.stroke(); c.beginPath(); c.arc(15.5, 12, 5.8, 0, 6.2832); c.stroke();
  };
  GLYPHS.frontier = function (c) { // a pine tree
    [[3, 10, 7.5], [7.5, 14, 9.5], [11.5, 18, 11.5]].forEach(function (t) { c.beginPath(); c.moveTo(12, t[0] - 0.5); c.lineTo(12 + t[2] / 2, t[1] + 1.5); c.lineTo(12 - t[2] / 2, t[1] + 1.5); c.closePath(); c.fill(); });
    c.fillRect(11, 17.5, 2, 4.5);
  };
  // The goods on the resource bar. Most reuse the building glyphs (food = wheat, tobacco = leaf, timber = logs, imports = crate),
  // so one set of drawings serves the whole game; furs and rum are new.
  GLYPHS.food = GLYPHS.farms; GLYPHS.tobacco = GLYPHS.plantations; GLYPHS.timber = GLYPHS.lumber; GLYPHS.imports = GLYPHS.trading; GLYPHS.people = GLYPHS.recruit;
  GLYPHS.furs = function (c) { // a pelt: body with four paws and a tail
    c.beginPath(); c.moveTo(7, 5); c.lineTo(17, 5); c.quadraticCurveTo(19, 9, 17.5, 12); c.lineTo(21, 17); c.lineTo(17, 18); c.lineTo(16, 21); c.lineTo(12, 18.5);
    c.lineTo(8, 21); c.lineTo(7, 18); c.lineTo(3, 17); c.lineTo(6.5, 12); c.quadraticCurveTo(5, 9, 7, 5); c.closePath(); c.fill();
  };
  GLYPHS.rum = function (c) { // a barrel with two hoops
    c.beginPath(); c.moveTo(6, 3.5); c.lineTo(18, 3.5); c.quadraticCurveTo(21.5, 12, 18, 20.5); c.lineTo(6, 20.5); c.quadraticCurveTo(2.5, 12, 6, 3.5); c.closePath(); c.fill();
    c.save(); c.globalCompositeOperation = "destination-out"; c.lineWidth = 1.4; c.beginPath(); [8, 16].forEach(function (y) { c.moveTo(3.5, y); c.lineTo(20.5, y); }); c.stroke(); c.restore();
  };
  
  // Paint one icon onto a canvas. Look: a navy disc with a gold rim and a parchment-coloured picture (or a gold disc with a dark tick).
  function paint(canvas, kind, px) {
    var dpr = Math.min(2, (typeof window !== "undefined" && window.devicePixelRatio) || 1);
    canvas.width = canvas.height = Math.round(px * dpr);
    var c = canvas.getContext("2d");
    c.scale(canvas.width / 24, canvas.width / 24);
    var gold = kind === "tick";
    c.beginPath(); c.arc(12, 12, 11.2, 0, 6.2832);
    c.fillStyle = gold ? "#e0bd65" : "#1a2430"; c.fill();
    c.lineWidth = 1.3; c.strokeStyle = gold ? "#8a6a2e" : "#c9a24b"; c.stroke();
    // The picture is painted on its own transparent canvas first (some glyphs cut holes with destination-out, which must
    // not cut through the disc), then stamped onto the disc a little smaller.
    var pic = document.createElement("canvas"); pic.width = pic.height = canvas.width;
    var pc = pic.getContext("2d");
    pc.scale(canvas.width / 24, canvas.width / 24);
    pc.fillStyle = gold ? "#2a1d0a" : "#f3e6c4"; pc.strokeStyle = pc.fillStyle; pc.lineWidth = 1.6;
    (GLYPHS[kind] || GLYPHS.coin)(pc);
    var inset = canvas.width * 0.18;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.drawImage(pic, inset, inset, canvas.width - 2 * inset, canvas.width - 2 * inset);
  }
  var iconCache = {};
  // icon(kind, px) -> an <img> element showing the icon. Pictures are made once per kind and size, then reused.
  function icon(kind, px) {
    px = px || 24;
    if (typeof DolArt !== "undefined" && DolArt.has(kind)) return DolArt.icon(kind, px);      // goods and Coin are full pictures (art.js)
    var key = kind + ":" + px;
    if (!iconCache[key]) { var cv = document.createElement("canvas"); paint(cv, kind, px); iconCache[key] = cv.toDataURL("image/png"); }
    var img = document.createElement("img");
    img.src = iconCache[key]; img.width = px; img.height = px; img.alt = ""; img.draggable = false; img.className = "dolicon";
    return img;
  }

  // face(mood, px) -> an <img> with a mood face drawn by code: "happy" (green smile), "uneasy" (yellow, straight mouth), "angry" (red frown).
  var faceCache = {};
  function face(mood, px) {
    px = px || 18;
    var m = MOODS[mood] || MOODS.uneasy, key = mood + ":" + px;
    if (!faceCache[key]) {
      var cv = document.createElement("canvas"), dpr = Math.min(2, (typeof window !== "undefined" && window.devicePixelRatio) || 1);
      cv.width = cv.height = Math.round(px * dpr);
      var c = cv.getContext("2d"); c.scale(cv.width / 24, cv.width / 24);
      c.beginPath(); c.arc(12, 12, 10.6, 0, 6.2832); c.fillStyle = m.fill; c.fill(); c.lineWidth = 1.8; c.strokeStyle = m.rim; c.stroke();
      c.fillStyle = "#1d1a10"; c.beginPath(); c.arc(8.4, 9.6, 1.5, 0, 6.2832); c.arc(15.6, 9.6, 1.5, 0, 6.2832); c.fill();
      c.lineWidth = 2; c.lineCap = "round"; c.strokeStyle = "#1d1a10"; c.beginPath();
      if (mood === "happy") { c.moveTo(7, 14); c.quadraticCurveTo(12, 19.5, 17, 14); }
      else if (mood === "angry") { c.moveTo(7, 17.5); c.quadraticCurveTo(12, 12, 17, 17.5); c.moveTo(6.2, 7); c.lineTo(10, 8.4); c.moveTo(17.8, 7); c.lineTo(14, 8.4); }
      else { c.moveTo(7.5, 16); c.lineTo(16.5, 16); }
      c.stroke();
      faceCache[key] = cv.toDataURL("image/png");
    }
    var img = document.createElement("img");
    img.src = faceCache[key]; img.width = px; img.height = px; img.alt = ""; img.draggable = false; img.className = "dolface " + mood;
    return img;
  }
  function moodWord(mood) { return (MOODS[mood] || MOODS.uneasy).word; }

  // ---- 3. The badges on the map ---------------------------------------------------------------------------------
  var map = null, layer = null, opts = null, badges = {}, hidden = false, towns = [];
  var pop = null, popTown = null, popTimer = 0, lastPointer = "mouse";

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function havePlay() { return typeof DolPlay !== "undefined"; }

  // ---- Lot pins (chunk O): at street level, a finger-sized "build here" button on each empty lot and on each of your buildings.
  var PIN_W = 84, PIN_H = 52, PIN_GAP = 4;
  var pinLayer = null, pins = {}, townInfo = {};   // townInfo[town] = { sectors: {sector: action}, ordered: {sector: n} }
  // Place pin centres so no two overlap and all stay inside box { l, t, r, b }: each takes the free spot nearest to where it
  // wants to be (searched in small steps, ring by ring). Pure; changes and returns the list.
  function spreadPins(list, w, h, box, blocked) {
    var step = 10, placed = [];   // blocked: screen rectangles { l, t, r, b } pins must keep off (buttons floating over the map)
    function hold(v, lo, hi) { return box ? Math.max(lo, Math.min(hi, v)) : v; }
    function free(x, y) {
      return placed.every(function (q) { return Math.abs(q.x - x) >= w || Math.abs(q.y - y) >= h; }) &&
        (blocked || []).every(function (k) { return x + w / 2 <= k.l || x - w / 2 >= k.r || y + h / 2 <= k.t || y - h / 2 >= k.b; });
    }
    list.forEach(function (p) {
      var x0 = p.x, y0 = p.y, best = null;
      for (var r = 0; r <= 60 && !best; r++) for (var i = -r; i <= r; i++) for (var j = -r; j <= r; j++) {
        if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue;
        var x = hold(x0 + i * step, box && box.l + w / 2, box && box.r - w / 2), y = hold(y0 + j * step, box && box.t + h / 2, box && box.b - h / 2);
        if (free(x, y) && (!best || Math.hypot(x - x0, y - y0) < Math.hypot(best.x - x0, best.y - y0))) best = { x: x, y: y };
      }
      if (best) { p.x = best.x; p.y = best.y; }
      placed.push(p);
    });
    return list;
  }
  function makePin(town, sector, built, ordered) {
    var name = KIND_NAMES[sector] || sector, b = el("button", "lotpin" + (built ? " built" : "") + (ordered ? " ordered" : ""));
    b.type = "button"; b.setAttribute("data-lot", town + ":" + sector);
    b.appendChild(icon(ordered ? "tick" : sector, 22));
    b.appendChild(el("span", null, (ordered || built ? "" : "+ ") + name));
    b.title = ordered ? name + ": ordered" : built ? name + ": improve it" : "Build here: " + name.toLowerCase();
    b.setAttribute("aria-label", b.title);
    b.addEventListener("click", function (e) { e.stopPropagation(); if (opts.onLot) opts.onLot(town, sector); });
    return b;
  }
  const PIN_AVOID = "#decide, #tray, .posttabs, .adv-btn, #zoomBtns, .zoombtns";
  function floating() {
    if (!document.querySelectorAll) return [];
    return Array.prototype.map.call(document.querySelectorAll(PIN_AVOID), function (e) { var r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; })
      .filter(function (r) { return r.r > r.l && r.b > r.t; });
  }
  function updatePins() {
    var at = !hidden && map.lotsOnScreen ? map.lotsOnScreen() : null, info = at && townInfo[at.town], show = [];
    var w = window.innerWidth, h = window.innerHeight;
    if (info) at.list.forEach(function (l) {
      // a lot just past the edge of the screen still gets its pin, held at the edge, so nothing you can build is out of sight
      if (!info.sectors[l.sector] || l.x < -w / 2 || l.x > w * 1.5 || l.y < -h / 2 || l.y > h * 1.5) return;
      var ordered = !!info.ordered[l.sector], key = at.town + ":" + l.sector, sig = (l.built ? "b" : "e") + (ordered ? "o" : ""), p = pins[key];
      if (!p || p.sig !== sig) { if (p) pinLayer.removeChild(p.root); p = pins[key] = { sig: sig, root: makePin(at.town, l.sector, l.built, ordered) }; pinLayer.appendChild(p.root); }
      show.push({ key: key, x: l.x, y: l.y - PIN_H / 2 - 4 });
    });
    var band = opts.band ? opts.band() : { l: 0, t: 0, r: 0, b: 0 };
    spreadPins(show, PIN_W + PIN_GAP, PIN_H + PIN_GAP, { l: band.l, t: band.t, r: w - band.r, b: h - band.b }, show.length ? floating().concat(at.sign ? [at.sign] : []) : []);
    var on = {};
    show.forEach(function (s) { on[s.key] = 1; var r = pins[s.key].root; r.style.display = ""; r.style.transform = "translate(" + Math.round(s.x - PIN_W / 2) + "px," + Math.round(s.y - PIN_H / 2) + "px)"; });
    Object.keys(pins).forEach(function (k) { if (!on[k]) pins[k].root.style.display = "none"; });
  }

  function init(o) {
    opts = o; map = o.map;
    pinLayer = el("div", "badgelayer pinlayer"); pinLayer.setAttribute("data-layer", "pins");
    document.body.appendChild(pinLayer);
    layer = el("div", "badgelayer"); layer.setAttribute("data-layer", "badges");
    document.body.appendChild(layer);
    pop = el("div", "townpop"); pop.hidden = true; pop.setAttribute("role", "dialog");
    pop.addEventListener("mouseenter", function () { clearTimeout(popTimer); });
    pop.addEventListener("mouseleave", function () { closeSoon(); });
    document.body.appendChild(pop);
    // a press anywhere else, or Esc, puts the list away
    document.addEventListener("pointerdown", function (e) { lastPointer = e.pointerType || "mouse"; if (popTown && !pop.contains(e.target) && !(badges[popTown] && badges[popTown].root.contains(e.target))) closePop(); }, true);
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && popTown) { closePop(); e.stopPropagation(); e.preventDefault(); } }, true);
    if (typeof DolBus !== "undefined") ["card:open", "screen:open", "year:done"].forEach(function (n) { DolBus.on(n, function () { closePop(); }); });
    map.onCamera(update);
  }

  // ---- The list behind a face: what can be built here, how the town feels and why, and how close it is to the next size.
  function openPop(id) {
    var b = badges[id]; if (!b || !pop) return;
    clearTimeout(popTimer); popTown = id; fillPop(id);
    pop.hidden = false; placePop(b.root);
  }
  function closePop() { clearTimeout(popTimer); popTown = null; if (pop) pop.hidden = true; }
  function closeSoon() { clearTimeout(popTimer); popTimer = setTimeout(closePop, CLOSE_MS); }
  function goTownCard(id) { closePop(); if (opts.onTown) opts.onTown(id); }
  function fillPop(id) {
    var i = badges[id].info; pop.textContent = "";
    pop.appendChild(el("b", "tp-name", i.name));
    if (i.hit) {
      var warn = el("button", "tp-trouble", "! " + i.hit.name + " (stage " + i.hit.stage + " of 3): what you can do"); warn.type = "button";
      warn.addEventListener("click", function () { closePop(); if (typeof DolPanels !== "undefined") DolPanels.showDecisions(i.hit.desk); });
      pop.appendChild(warn);
    }
    if (i.mood && MOODS[i.mood.face]) {
      var m = el("div", "tp-mood"); m.appendChild(face(i.mood.face, 20));
      var words = el("div"); words.appendChild(el("b", null, "Mood: " + moodWord(i.mood.face)));
      (i.mood.reasons || []).slice(0, 4).forEach(function (r) { words.appendChild(el("span", null, r)); });
      m.appendChild(words); pop.appendChild(m);
    }
    if (i.placed) pop.appendChild(el("span", "tp-placed", "Order placed here" + (i.placed > 1 ? " (x" + i.placed + ")" : "")));
    pop.appendChild(el("span", "tp-label", "Can be built here"));
    var ul = el("ul", "tp-list");
    i.list.forEach(function (a) {
      var li = el("li", a.legal ? null : "off"); li.appendChild(icon(a.sector, 20));
      li.appendChild(el("span", null, KIND_NAMES[a.sector] || a.sector));
      if (!a.legal) li.title = "Not possible right now: open the town to see why";
      ul.appendChild(li);
    });
    if (!i.list.length) ul.appendChild(el("li", "off", "Nothing just now"));
    pop.appendChild(ul);
    if (i.list.some(function (a) { return !a.legal; })) pop.appendChild(el("span", "tp-faded", "Faded ones can't be built right now."));
    if (i.mile) {
      var mb = el("div", "tp-mile");
      if (i.mile.next) { var bar = el("span", "tp-bar"), fill = el("i"); fill.style.width = Math.max(4, i.mile.pct) + "%"; bar.appendChild(fill); mb.appendChild(bar); }
      mb.appendChild(el("span", null, i.mile.text));
      pop.appendChild(mb);
    }
    var go = el("button", "tp-open", "Open " + i.name); go.type = "button"; go.addEventListener("click", function () { goTownCard(id); });
    pop.appendChild(go);
  }
  function placePop(anchor) {
    var a = anchor.getBoundingClientRect(), w = pop.offsetWidth, h = pop.offsetHeight, vw = window.innerWidth, vh = window.innerHeight;
    var band = opts.band ? opts.band() : { t: 0 };
    // open on the side away from the town, so the list does not sit on the town it is about
    var town = popTown && map ? map.townScreen(popTown) : null, goLeft = town ? (a.left + a.right) / 2 < town[0] : false;
    var x = goLeft ? (a.left - 8 - w >= 8 ? a.left - 8 - w : a.right + 8) : (a.right + 8 + w <= vw - 8 ? a.right + 8 : a.left - 8 - w);
    var y = Math.min(Math.max(a.top - 10, (band.t || 0) + 4), vh - h - 8);
    pop.style.left = Math.round(Math.max(8, x)) + "px"; pop.style.top = Math.round(Math.max(8, y)) + "px";
  }

  // Where each face goes: the first spot round its town that covers no town name, no town symbol and no other face.
  // towns: [{ id, x, y, w }] in screen pixels; boxes: the map's town symbols and names { l, t, r, b }. Pure.
  function placeFaces(list, boxes, h) {
    var taken = boxes.slice(), out = {};
    var hits = function (r) { return taken.some(function (q) { return r.l < q.r && r.r > q.l && r.t < q.b && r.b > q.t; }); };
    list.forEach(function (p) {
      var own = boxes.filter(function (q) { return q.id === p.id && q.part === "glyph"; })[0];
      var gx = own ? (own.r - own.l) / 2 : 12, gy = own ? (own.b - own.t) / 2 : 12, w = p.w, best = null;
      for (var far = 0; far < 2 && !best; far++) {
        var dx = gx + w / 2 + 1 + far * 4, dy = gy + h / 2 + 1 + far * 4;      // a second try only a hair further out: still touching
        // above left, above right, left, right, above, below right, below left, below
        // (the two side spots sit a little high, clear of the town's own name under its symbol)
        var spots = [[-dx * 0.85, -dy * 0.85], [dx * 0.85, -dy * 0.85], [-dx, -3], [dx, -3], [0, -dy], [dx * 0.85, dy * 0.85], [-dx * 0.85, dy * 0.85], [0, dy]];
        for (var i = 0; i < spots.length && !best; i++) {
          var cx = p.x + spots[i][0], cy = p.y + spots[i][1], r = { l: cx - w / 2, r: cx + w / 2, t: cy - h / 2, b: cy + h / 2 };
          if (!hits(r)) best = r;
        }
      }
      // No room beside its own town: no face (one far from its town seems to belong to another). A badge carrying news (trouble, or an order
      // of yours) is never lost: it sits just above its own town, whatever is under it.
      if (!best && p.must) best = { l: p.x - w / 2, r: p.x + w / 2, t: p.y - gy - h - 1, b: p.y - gy - 1 };
      if (!best) return;
      taken.push(best); out[p.id] = { x: best.l, y: best.t };
    });
    return out;
  }

  // Rebuild what each badge says (call after orders change, or a new year starts).
  function refresh() {
    if (!layer || !havePlay()) return;
    var ids = opts.townIds ? opts.townIds() : [];
    towns = ids;
    var draft = [];
    try { draft = DolPlay.draft().list; } catch (e) { draft = []; }
    // remove badges for towns that are no longer yours (a new game)
    Object.keys(badges).forEach(function (id) { if (ids.indexOf(id) < 0) { layer.removeChild(badges[id].root); delete badges[id]; } });
    var fits = {}; townInfo = {};
    var trouble = {};      // one town per trouble wears a red mark (juice.js says which)
    if (typeof DolJuice !== "undefined" && typeof DolActions !== "undefined" && DolActions.events) {
      try {
        var sizes = DolPlay.allTownPeople();
        trouble = DolJuice.troubleTowns(DolActions.events(), ids.map(function (id) { return { id: id, people: sizes[id] || 0, lon: T13.townById[id].lon }; }));
      } catch (e) { trouble = {}; }
    }
    ids.forEach(function (id) {
      var actions = [];
      if (typeof DolPlay.townActions === "function") { try { actions = (DolPlay.townActions(id) || []).filter(function (a) { return !a.locked; }); } catch (e) { actions = []; } }
      var placed = draft.filter(function (o) { return o.town === id; }).length;
      var info = townInfo[id] = { sectors: {}, ordered: {} };
      fits[id] = {};
      actions.forEach(function (a) { info.sectors[a.sector] = a; fits[id][a.sector] = true; });
      draft.forEach(function (o) { if (o.town === id && o.sector) info.ordered[o.sector] = 1; });
      var name = opts.townName ? opts.townName(id) : id;
      var b = badges[id];
      if (!b) {
        var root = el("button", "tbadge"); root.type = "button"; root.setAttribute("data-town", id);
        makeBadgeEvents(root, id);
        layer.appendChild(root); b = badges[id] = { root: root, key: "", info: null };
      }
      // actions the player can actually do come first, then the ones that cost too much right now
      var list = actions.slice().sort(function (p, q) {
        if (!!q.legal !== !!p.legal) return q.legal ? 1 : -1;
        return SECTOR_RANK.indexOf(p.sector) - SECTOR_RANK.indexOf(q.sector);
      });
      // The town's mood face (DolPlay.townMood): the only thing on the badge; the reasons are in the list behind it.
      var mood = null;
      if (typeof DolPlay.townMood === "function") { try { mood = DolPlay.townMood(id); } catch (e) { mood = null; } }
      var mile = null;
      if (typeof DolPlay.townMilestone === "function") { try { mile = DolPlay.townMilestone(id); } catch (e) { mile = null; } }
      var hit = trouble[id], building = draft.some(function (o) { return o.town === id && o.type === "invest"; });
      b.info = { name: name, list: list, mood: mood, mile: mile, hit: hit, placed: placed };
      var key = (mood ? mood.face : "") + "|" + placed + "|" + (hit ? hit.id + hit.stage : "");
      if (key !== b.key) {
        var fresh = placed > (b.placed || 0); b.key = key; b.placed = placed; b.root.textContent = "";
        if (hit) { var warn = el("span", "bchip btrouble", "!"); b.root.appendChild(warn); }
        var fc = el("span", "bchip bface"); fc.appendChild(face(mood && MOODS[mood.face] ? mood.face : "uneasy", 20)); b.root.appendChild(fc);
        if (placed) { var t = el("span", "bchip tick" + (fresh ? " new" : "")); t.appendChild(icon(building ? "hammer" : "tick", 18)); if (placed > 1) t.appendChild(el("b", null, "x" + placed)); b.root.appendChild(t); }
      }
      var words = list.map(function (a) { return KIND_NAMES[a.sector] || a.sector; }).join(", ");
      var moodText = mood && MOODS[mood.face] ? moodWord(mood.face) + (mood.reasons && mood.reasons.length ? " (" + mood.reasons.join("; ") + ")" : "") : "";
      b.root.setAttribute("aria-label", name + (hit ? ", trouble: " + hit.name : "") + (moodText ? ", mood: " + moodText : "") + (words ? ", can do: " + words : "") + (mile ? ". " + mile.text : "") + (placed ? ", order placed" : "") + ". Open the town card.");
    });
    if (JSON.stringify(map.view.lotFit) !== JSON.stringify(fits)) { map.view.lotFit = fits; map.view.version++; map.requestDraw(); }
    update();
    if (popTown) { if (badges[popTown]) fillPop(popTown); else closePop(); }
  }

  function makeBadgeEvents(root, id) {
    root.addEventListener("mouseenter", function () { if (lastPointer === "mouse") openPop(id); });
    root.addEventListener("mouseleave", function () { if (lastPointer === "mouse") closeSoon(); });
    root.addEventListener("focus", function () { if (lastPointer === "mouse") openPop(id); });
    root.addEventListener("click", function (e) {
      e.stopPropagation();
      // a finger has no hover: the first tap opens the list, the second the town card
      if (lastPointer !== "mouse" && popTown !== id) { openPop(id); return; }
      goTownCard(id);
    });
  }

  // Put each badge beside its town (or hide it). Called whenever the camera moves.
  function update() {
    if (!layer || !map) return;
    updatePins();
    var show = !hidden && map.level() === BADGE_LEVEL;
    layer.hidden = !show;
    if (!show) { closePop(); return; }
    var w = window.innerWidth, h = window.innerHeight;
    var list = [];
    towns.forEach(function (id) {
      var b = badges[id]; if (!b) return;
      var p = map.townScreen(id), inView = p[0] > -40 && p[0] < w + 40 && p[1] > -40 && p[1] < h + 40;
      b.root.style.display = inView ? "" : "none";
      if (inView) list.push({ id: id, x: p[0], y: p[1], w: b.root.offsetWidth || FACE_W, must: !!(b.info && (b.info.hit || b.info.placed)) });
    });
    var at = placeFaces(list, map.townBoxes ? map.townBoxes() : [], FACE_H);
    list.forEach(function (p) { if (!at[p.id]) { badges[p.id].root.style.display = "none"; return; } badges[p.id].root.style.transform = "translate(" + Math.round(at[p.id].x) + "px," + Math.round(at[p.id].y) + "px)"; });
    if (popTown && badges[popTown]) placePop(badges[popTown].root);
  }
  function setHidden(on) { hidden = !!on; update(); }
  // Make the badges bounce once (used when an empty order slot is clicked: "pick a town").
  function pulse() {
    Object.keys(badges).forEach(function (id) { var r = badges[id].root; r.classList.remove("pulse"); void r.offsetWidth; r.classList.add("pulse"); });
  }

  return { init: init, _placeFaces: placeFaces, openList: openPop, _spreadPins: spreadPins, refresh: refresh, update: update, setHidden: setHidden, icon: icon, face: face, moodWord: moodWord, iconKinds: Object.keys(GLYPHS), kindName: function (k) { return KIND_NAMES[k] || k; }, pulse: pulse };
})();

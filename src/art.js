// DAWN OF LIBERTY: pictures drawn by our own code (no downloads, no image files). The six goods and Coin, each a small full-colour
// picture in a 64 x 64 box, drawn once per size and then kept. Every screen gets them through DolMarkers.icon, which asks here first.
// Global: DolArt = { has, key, icon, good, draw }. Ids may be the engine's (provisions, cash) or the screen's (food, tobacco).
var DolArt = (function () {
  "use strict";
  var LINE = "#3b2712";   // one warm dark outline round everything, so the pictures read on parchment and on navy
  var ALIAS = { provisions: "food", cash: "tobacco" };

  function path(c, pts) { c.beginPath(); pts.forEach(function (p, i) { if (!i) c.moveTo(p[0], p[1]); else if (p.length === 2) c.lineTo(p[0], p[1]); else c.quadraticCurveTo(p[0], p[1], p[2], p[3]); }); c.closePath(); }
  function fill(c, colour, width) { c.fillStyle = colour; c.fill(); c.lineWidth = width || 2.5; c.strokeStyle = LINE; c.stroke(); }
  function line(c, pts, colour, width) { c.beginPath(); pts.forEach(function (p, i) { if (i) c.lineTo(p[0], p[1]); else c.moveTo(p[0], p[1]); }); c.lineWidth = width; c.strokeStyle = colour; c.stroke(); }
  function oval(c, x, y, rx, ry, turn, colour, width) { c.beginPath(); c.ellipse(x, y, rx, ry, turn || 0, 0, Math.PI * 2); fill(c, colour, width); }
  function ear(c, x, y, lean) {   // one ear of wheat
    line(c, [[x, y + 22], [x + lean * 4, y + 4]], "#8a6a1c", 2.5);
    for (var n = 0; n < 3; n++) { var yy = y + n * 5, xx = x + lean * (4 - n); oval(c, xx - 3.5, yy, 2.4, 4.4, -0.6, "#f0c33c", 1.5); oval(c, xx + 3.5, yy, 2.4, 4.4, 0.6, "#f0c33c", 1.5); }
    oval(c, x + lean * 5, y - 4, 2.4, 4.6, lean * 0.3, "#f0c33c", 1.5);
  }

  var DRAW = {
    food: function (c) {      // a sack of grain with wheat standing out of it
      ear(c, 24, 7, -1.6); ear(c, 40, 7, 1.6); ear(c, 32, 5, 0);
      path(c, [[22, 26], [42, 26], [57, 40, 52, 56], [32, 63, 12, 56], [7, 40, 22, 26]]); fill(c, "#d8ae6a");
      path(c, [[20, 24], [44, 24], [42, 30], [22, 30]]); fill(c, "#8c5a28", 2);
      line(c, [[20, 40], [18, 52]], "#a97d40", 2.5); line(c, [[44, 40], [47, 50]], "#a97d40", 2.5);
      oval(c, 32, 46, 8, 8, 0, "#efd9a6", 2); line(c, [[32, 52], [32, 40]], "#8a6a1c", 2);
      [[28, 43], [36, 43], [28, 48], [36, 48]].forEach(function (p) { oval(c, p[0], p[1], 1.6, 3, p[0] < 32 ? -0.7 : 0.7, "#c8941f", 0.8); });
    },
    tobacco: function (c) {   // a tied bundle of leaves
      [[-0.75, "#6f8f36"], [0.75, "#7f9d3c"], [0, "#93ad48"]].forEach(function (l) {
        c.save(); c.translate(32, 50); c.rotate(l[0]);
        path(c, [[0, 0], [-17, -14, -10, -32], [-5, -42, 0, -46], [5, -42, 10, -32], [17, -14, 0, 0]]); fill(c, l[1]);
        line(c, [[0, -2], [0, -38]], "#4f6a24", 2);
        [-14, -24].forEach(function (y) { line(c, [[0, y], [-7, y - 6]], "#4f6a24", 1.5); line(c, [[0, y], [7, y - 6]], "#4f6a24", 1.5); });
        c.restore();
      });
      path(c, [[24, 46], [40, 46], [39, 54], [25, 54]]); fill(c, "#c8473d", 2);
      line(c, [[29, 53], [25, 62]], "#8a2f28", 3); line(c, [[35, 53], [39, 62]], "#8a2f28", 3);
    },
    rice: function (c) {      // rice and indigo: a golden sheaf with a sprig of blue
      [[-0.55, "#d9b23f"], [0.55, "#d9b23f"], [-0.2, "#ecca55"], [0.2, "#ecca55"], [0, "#f5d96f"]].forEach(function (l) {
        c.save(); c.translate(32, 48); c.rotate(l[0]); line(c, [[0, 12], [0, -28]], "#8a6a1c", 3); oval(c, 0, -34, 4, 10, 0, l[1], 2); c.restore();
      });
      path(c, [[22, 42], [42, 42], [41, 50], [23, 50]]); fill(c, "#8c5a28", 2);
      [[46, 30], [52, 36], [46, 39], [53, 27]].forEach(function (p) { oval(c, p[0], p[1], 4, 4, 0, "#4a62b8", 1.5); });
    },
    timber: function (c) {    // three logs, ends toward us
      function log(x, y) {
        path(c, [[x, y - 11], [x + 24, y - 15], [x + 24, y + 7], [x, y + 11]]); fill(c, "#9a6331");
        line(c, [[x + 6, y - 6], [x + 20, y - 8]], "#6f4520", 2); line(c, [[x + 8, y + 3], [x + 19, y + 1]], "#6f4520", 2);
        oval(c, x, y, 9, 11, 0, "#e4bd7e"); oval(c, x, y, 4.5, 6, 0, "#e4bd7e", 1.2); oval(c, x, y, 1.2, 1.6, 0, "#8a5a2c", 0.8);
      }
      log(12, 48); log(32, 46); log(22, 24);
    },
    furs: function (c) {      // a stretched beaver pelt
      path(c, [[32, 4], [39, 6, 40, 13], [47, 15], [59, 8], [60, 17], [50, 24], [52, 33, 50, 42], [59, 52], [54, 59], [43, 52], [38, 55, 37, 61], [27, 61], [26, 55, 21, 52], [10, 59], [5, 52], [14, 42], [12, 33, 14, 24], [4, 17], [5, 8], [17, 15], [24, 13], [25, 6, 32, 4]]);
      fill(c, "#8b5a34");
      path(c, [[32, 16], [44, 22, 42, 36], [41, 48, 32, 50], [23, 48, 22, 36], [20, 22, 32, 16]]); c.fillStyle = "#a87348"; c.fill();
      [[27, 26], [36, 24], [31, 34], [38, 40], [26, 42]].forEach(function (p) { line(c, [p, [p[0] - 1.5, p[1] + 5]], "#6b4024", 2); });
    },
    rum: function (c) {       // a barrel with iron hoops
      path(c, [[19, 7], [45, 7], [59, 32, 45, 58], [19, 58], [5, 32, 19, 7]]); fill(c, "#a9682d");
      [[24, 8], [32, 8], [40, 8]].forEach(function (p, i) { c.beginPath(); c.moveTo(p[0], 8); c.quadraticCurveTo(p[0] + (i - 1) * 9, 32, p[0], 57); c.lineWidth = 1.5; c.strokeStyle = "#6f4018"; c.stroke(); });
      [[17, 1], [48, 1]].forEach(function (h) { var y = h[0], in2 = y < 30 ? 13 : 13; path(c, [[in2 - 1, y - 3], [32, y - 1, 65 - in2, y - 3], [65 - in2, y + 3], [32, y + 5, in2 - 1, y + 3]]); fill(c, "#5d6670", 1.8); });
      oval(c, 32, 32, 6, 6, 0, "#e9d29a", 2); oval(c, 32, 32, 2, 2, 0, "#6f4018", 1);
    },
    imports: function (c) {   // a shipping crate of goods from London, with a bolt of cloth on top
      path(c, [[14, 8], [46, 8], [50, 14, 46, 20], [14, 20]]); fill(c, "#3f6fb0"); oval(c, 14, 14, 4, 6, 0, "#86b0e0", 2);
      path(c, [[7, 20], [57, 20], [57, 59], [7, 59]]); fill(c, "#c99a58");
      path(c, [[13, 26], [51, 26], [51, 53], [13, 53]]); fill(c, "#ddb674", 2);
      line(c, [[15, 51], [49, 28]], "#9a6c34", 6);
      line(c, [[7, 20], [57, 20]], LINE, 3);
      oval(c, 41, 45, 8, 8, 0, "#b8403a", 2); line(c, [[37, 45], [45, 45]], "#f4dfb0", 2.5); line(c, [[41, 41], [41, 49]], "#f4dfb0", 2.5);
      [[10, 23], [54, 23], [10, 56], [54, 56]].forEach(function (p) { oval(c, p[0], p[1], 1.4, 1.4, 0, "#6b4a22", 1); });
    },
    coin: function (c) {      // a gold piece in front of a short stack
      [50, 42].forEach(function (y) { oval(c, 40, y, 20, 8, 0, "#c8922a"); });
      oval(c, 40, 34, 20, 8, 0, "#e8bb4c");
      oval(c, 25, 30, 22, 22, 0, "#f2c755"); oval(c, 25, 30, 15, 15, 0, "#ffdd7a", 2);
      path(c, [[18, 36], [17, 24], [22, 29], [25, 20], [28, 29], [33, 24], [32, 36]]); fill(c, "#c8922a", 1.8);
    }
  };

  // Rice colonies see a rice sheaf where the others see leaves.
  function key(kind) {
    var k = ALIAS[kind] || kind;
    if (k === "tobacco" && typeof DolPlay !== "undefined") { try { if (/^Rice/.test(DolPlay.goodName("cash"))) return "rice"; } catch (e) { /* no game yet */ } }
    return k;
  }
  function has(kind) { return !!DRAW[ALIAS[kind] || kind]; }
  // draw(ctx, kind, x, y, px): paint the picture straight onto a canvas (the map uses this).
  function draw(c, kind, x, y, px) {
    var f = DRAW[key(kind)]; if (!f) return;
    c.save(); c.translate(x, y); c.scale(px / 64, px / 64); c.lineJoin = "round"; c.lineCap = "round"; f(c); c.restore();
  }
  var cache = {};
  // icon(kind, px) -> an <img> of the picture.
  function icon(kind, px) {
    px = px || 24;
    var k = key(kind), id = k + ":" + px;
    if (!cache[id]) {
      var cv = document.createElement("canvas"), dpr = Math.min(3, Math.max(2, (typeof window !== "undefined" && window.devicePixelRatio) || 1));
      cv.width = cv.height = Math.round(px * dpr);
      draw(cv.getContext("2d"), k, 0, 0, cv.width);
      cache[id] = cv.toDataURL("image/png");
    }
    var img = document.createElement("img");
    img.src = cache[id]; img.width = px; img.height = px; img.alt = ""; img.draggable = false; img.className = "dolart";
    return img;
  }

  return { has: has, key: key, icon: icon, good: icon, draw: draw };
})();

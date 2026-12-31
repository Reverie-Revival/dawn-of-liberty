// DAWN OF LIBERTY: the map painter and camera.
//
// createMap(canvas, options) gives an object that draws the whole map and answers "where is the camera" questions.
// The look: an 18th-century hand-coloured map (parchment land, banded engraved sea, inked borders, hatched hills)
// with a modern strategy-game finish.
//
// Drawing happens only when something changes (pan, zoom, click, animation). While nothing moves, no frames run.
// The map itself is painted into a hidden canvas (the "base" layer) and reused for hover effects.
//
// Numbered sections: 1 settings, 2 geometry prep, 3 textures, 4 camera, 5 text helpers, 6 base-layer painting,
// 7 labels and towns, 8 decorations, 9 picking, 10 frame loop and public API.
(function () {
  "use strict";
  const T13 = (globalThis.T13 = globalThis.T13 || {});
  const GEO = T13.GEO, Town = T13.Town, proj = T13.proj;

  // ---- 1. Settings --------------------------------------------------------------------------------------
  const FONT = '"Baskerville", "Hoefler Text", "Georgia", serif';
  const INK = "#2d2418", INK_SOFT = "#5a432a";
  const PARCHMENT = "#eadfbb";
  const SEA = { deep: "#1d4a58", mid: "#2a6371", shallow: "#4c8e96" };
  // What "The Colonies" (level 1) frames: the thirteen colonies themselves. The zoom-out limit is wider (see computeFit).
  const FRAME = { lon0: -83.8, lon1: -66.2, lat0: 30.6, lat1: 47.6 };
  const FIT_ALL = { lon0: -87.5, lon1: -62.4, lat0: 27.0, lat1: 48.0 };   // what "The Colonies" shows
  // The camera never shows anything outside this box. The land is drawn far to the west of the data (so the left edge is always
  // land) and the box ends a little way into the Atlantic and Gulf.
  const WORLD_LIMITS = GEO.worldBox;
  const MAX_EAST = -30;           // wide windows may show Atlantic out to here (and no further)
  const LEVEL2_FACTOR = 1.5;      // zoom beyond (fit-all x this) counts as "The Colony"
  const LEVEL3_ZOOM = 9000;       // pixels per degree where "The Town" begins
  const MAX_ZOOM = 420000;
  const METRES_PER_UNIT = proj.metersPerUnit;
  const ANIM_MS = { short: 520, long: 1250 };

  // ---- 2. Geometry prepared once ---------------------------------------------------------------------------------
  // Everything is converted to flat arrays of world coordinates [x0, y0, x1, y1, ...] so drawing can be fast.
  function toWorld(list) {
    const a = new Float64Array(list.length * 2);
    for (let i = 0; i < list.length; i++) { const p = proj.fwd(list[i][0], list[i][1]); a[2 * i] = p[0]; a[2 * i + 1] = p[1]; }
    return a;
  }
  const W = {
    land: (GEO.land || [GEO.continent]).filter(function (r) { return r.length >= 4; }).map(toWorld),   // every piece of land (mainland and islands)
    rings: {}, islands: GEO.islands.map(function (i) { return { colony: i.colony, w: toWorld(i.ring) }; }),
    lakes: GEO.lakes.map(function (l) { return { name: l.name, area: l.area || 99, w: toWorld(l.ring) }; }),
    rivers: GEO.rivers.map(function (r) { return { name: r.name, width: r.w, rank: r.rank || 0, major: !!r.major, w: toWorld(r.pts) }; }),
    ridges: GEO.ridges.map(function (r) { return toWorld(r); }),
    borders: [], lines: [], coasts: [],
  };
  Object.keys(GEO.rings).forEach(function (id) { W.rings[id] = GEO.rings[id].map(toWorld); });
  W.rivers.forEach(function (r) { // bounding box, so rivers off the screen are skipped quickly
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (let i = 0; i < r.w.length; i += 2) { x0 = Math.min(x0, r.w[i]); x1 = Math.max(x1, r.w[i]); y0 = Math.min(y0, r.w[i + 1]); y1 = Math.max(y1, r.w[i + 1]); }
    r.bb = [x0, y0, x1, y1];
  });
  // River names: the big hand-drawn rivers always, and the longest piece of each longer named Natural Earth river.
  W.riverLabels = (function () {
    const out = [], best = {};
    W.rivers.forEach(function (r) {
      if (!r.name) return;
      const n = r.w.length / 2;
      if (r.major) { out.push({ name: r.name, tier: 1, r: r }); return; }
      if (n >= 9 && (!best[r.name] || n > best[r.name].w.length / 2)) best[r.name] = r;
    });
    Object.keys(best).forEach(function (k) { out.push({ name: k.replace(/\s+/g, " "), tier: 2, r: best[k] }); });
    out.forEach(function (o) {
      const w = o.r.w, n = w.length / 2, i = Math.max(1, Math.floor(n / 2));
      o.x = w[2 * i]; o.y = w[2 * i + 1];
      let ang = Math.atan2(w[2 * Math.min(n - 1, i + 1) + 1] - w[2 * (i - 1) + 1], w[2 * Math.min(n - 1, i + 1)] - w[2 * (i - 1)]) * 180 / Math.PI;
      if (ang > 90) ang -= 180; if (ang < -90) ang += 180;
      o.ang = ang;
    });
    return out;
  })();
  GEO.segmentNames.forEach(function (n) {
    const w = toWorld(GEO.segments[n]);
    if (GEO.isLineName(n)) W.lines.push(w);
    else if (!GEO.isCoastName(n) && !GEO.isFarName(n)) W.borders.push(w);
  });
  const regionColor = {};
  T13.COLONIES.forEach(function (c) { regionColor[c.id] = c.color; });
  T13.NEIGHBOURS.forEach(function (n) { regionColor[n.id] = n.color; });
  const REGION_IDS = Object.keys(W.rings);

  function worldPoint(lon, lat) { return proj.fwd(lon, lat); }
  // Town positions in world units.
  const townWorld = {};
  T13.TOWNS.forEach(function (t) { const p = proj.fwd(t.lon, t.lat); townWorld[t.id] = { x: p[0], y: p[1] }; });
  const colonyBox = {};
  T13.COLONIES.forEach(function (c) {
    const b = GEO.regionBounds(c.id), a = proj.fwd(b.lon0, b.lat1), z = proj.fwd(b.lon1, b.lat0);
    colonyBox[c.id] = { x0: a[0], y0: a[1], x1: z[0], y1: z[1] };
  });

  // Roads: a minimum spanning tree over the towns (shortest set of links that joins them all), skipping any link
  // that would run through the sea, plus a few short extra links. Drawn dotted at the colony zoom.
  const roads = (function () {
    const towns = T13.TOWNS, edges = [];
    function onLand(x, y) { const l = proj.inv(x, y); return GEO.pointInRing(l[0], l[1], GEO.continent) || GEO.regionAt(l[0], l[1]) !== null; }
    for (let i = 0; i < towns.length; i++) for (let j = i + 1; j < towns.length; j++) {
      const a = townWorld[towns[i].id], b = townWorld[towns[j].id], d = Math.hypot(a.x - b.x, a.y - b.y);
      if (d > 3.2) continue;
      // test several points along the link
      let land = true;
      for (let k = 1; k < 6 && land; k++) land = onLand(a.x + (b.x - a.x) * k / 6, a.y + (b.y - a.y) * k / 6);
      if (land) edges.push({ i: i, j: j, d: d });
    }
    edges.sort(function (p, q) { return p.d - q.d; });
    const parent = towns.map(function (_, i) { return i; });
    const find = function (x) { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; };
    const chosen = [], degree = {};
    edges.forEach(function (e) { const a = find(e.i), b = find(e.j); if (a !== b) { parent[a] = b; chosen.push(e); degree[e.i] = (degree[e.i] || 0) + 1; degree[e.j] = (degree[e.j] || 0) + 1; } });
    edges.forEach(function (e) { // extra short links give a net rather than a tree
      if (e.d < 0.5 && chosen.indexOf(e) < 0 && (degree[e.i] || 0) < 3 && (degree[e.j] || 0) < 3) { chosen.push(e); degree[e.i] = (degree[e.i] || 0) + 1; degree[e.j] = (degree[e.j] || 0) + 1; }
    });
    return chosen.map(function (e) {
      const a = townWorld[towns[e.i].id], b = townWorld[towns[e.j].id];
      const r = Town.rng(Town.hashStr(towns[e.i].id + towns[e.j].id)), bend = (r() - 0.5) * e.d * 0.18;
      const mx = (a.x + b.x) / 2 - (b.y - a.y) / (e.d || 1) * bend, my = (a.y + b.y) / 2 + (b.x - a.x) / (e.d || 1) * bend;
      return { ax: a.x, ay: a.y, bx: b.x, by: b.y, cx: mx, cy: my };
    });
  })();

  // ---- 3. Textures (made once, in code: nothing is downloaded) -------------------------------------------------------
  function noiseTile(size, seed, octaves) {
    // Tileable value noise: a grid of random numbers, smoothly blended, repeated.
    const rand = Town.rng(seed), grids = [];
    for (let o = 0; o < octaves.length; o++) { const n = octaves[o], g = new Float32Array(n * n); for (let i = 0; i < g.length; i++) g[i] = rand(); grids.push({ n: n, g: g }); }
    const out = new Float32Array(size * size);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      let v = 0, amp = 1, tot = 0;
      for (let o = 0; o < grids.length; o++) {
        const n = grids[o].n, g = grids[o].g, fx = x / size * n, fy = y / size * n, x0 = Math.floor(fx), y0 = Math.floor(fy);
        let tx = fx - x0, ty = fy - y0; tx = tx * tx * (3 - 2 * tx); ty = ty * ty * (3 - 2 * ty);
        const x1 = (x0 + 1) % n, y1 = (y0 + 1) % n, xa = x0 % n, ya = y0 % n;
        const top = g[ya * n + xa] * (1 - tx) + g[ya * n + x1] * tx, bot = g[y1 * n + xa] * (1 - tx) + g[y1 * n + x1] * tx;
        v += (top * (1 - ty) + bot * ty) * amp; tot += amp; amp *= 0.55;
      }
      out[y * size + x] = v / tot;
    }
    return out;
  }
  let textures = null;
  function makeTextures() {
    if (textures) return textures;
    const size = 320;
    const mk = function () { const c = document.createElement("canvas"); c.width = c.height = size; return c; };
    // Parchment: warm paper with mottling, fibres and a few age spots.
    const pc = mk(), pctx = pc.getContext("2d"), img = pctx.createImageData(size, size), nz = noiseTile(size, 77, [4, 9, 20]);
    for (let i = 0; i < size * size; i++) {
      const n = nz[i], f = 0.9 + 0.2 * n;
      img.data[i * 4] = Math.min(255, 238 * f); img.data[i * 4 + 1] = Math.min(255, 224 * f); img.data[i * 4 + 2] = Math.min(255, 186 * f * (0.97 + 0.06 * n)); img.data[i * 4 + 3] = 255;
    }
    pctx.putImageData(img, 0, 0);
    const r = Town.rng(5);
    pctx.strokeStyle = "rgba(120,90,50,0.10)"; pctx.lineWidth = 0.7;
    for (let i = 0; i < 420; i++) { const x = r() * size, y = r() * size, a = r() * 6.28, l = 3 + r() * 9; pctx.beginPath(); pctx.moveTo(x, y); pctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); pctx.stroke(); }
    for (let i = 0; i < 16; i++) { const x = r() * size, y = r() * size, rad = 2 + r() * 5; const g = pctx.createRadialGradient(x, y, 0, x, y, rad); g.addColorStop(0, "rgba(150,110,60,0.18)"); g.addColorStop(1, "rgba(150,110,60,0)"); pctx.fillStyle = g; pctx.fillRect(x - rad, y - rad, rad * 2, rad * 2); }
    // Sea: deep blue-green with engraved little wave marks.
    const sc = mk(), sctx = sc.getContext("2d"), simg = sctx.createImageData(size, size), sn = noiseTile(size, 191, [3, 7, 15]);
    for (let i = 0; i < size * size; i++) {
      const n = sn[i], f = 0.9 + 0.2 * n;
      simg.data[i * 4] = 29 * f; simg.data[i * 4 + 1] = 78 * f; simg.data[i * 4 + 2] = 92 * f; simg.data[i * 4 + 3] = 255;
    }
    sctx.putImageData(simg, 0, 0);
    sctx.strokeStyle = "rgba(205,232,232,0.2)"; sctx.lineWidth = 0.9; sctx.lineCap = "round";
    const r2 = Town.rng(31);
    for (let i = 0; i < 150; i++) {
      const x = 14 + r2() * (size - 28), y = 8 + r2() * (size - 16), l = 7 + r2() * 8;
      sctx.beginPath(); sctx.moveTo(x - l, y); sctx.quadraticCurveTo(x - l / 2, y - 3, x, y); sctx.quadraticCurveTo(x + l / 2, y + 3, x + l, y); sctx.stroke();
    }
    // Indian Reserve: faint diagonal hatching so it reads as "set aside".
    const hc = document.createElement("canvas"); hc.width = hc.height = 14; const hx = hc.getContext("2d");
    hx.strokeStyle = "rgba(95,110,70,0.20)"; hx.lineWidth = 1; hx.beginPath(); hx.moveTo(-2, 16); hx.lineTo(16, -2); hx.moveTo(-2, 9); hx.lineTo(9, -2); hx.moveTo(5, 16); hx.lineTo(16, 5); hx.stroke();
    // Cloud puffs for the fog of the map: six soft, billowing clusters with warm grey shadows and a few inked curls.
    const clouds = [];
    for (let k = 0; k < 6; k++) {
      const cv = document.createElement("canvas"); cv.width = cv.height = 256; const cx = cv.getContext("2d"), rr = Town.rng(900 + k * 17);
      const circles = [];
      const n = 8 + Math.floor(rr() * 3);
      for (let i = 0; i < n; i++) { const ang = rr() * 6.283, d = rr() * 62; circles.push({ x: 128 + Math.cos(ang) * d, y: 136 + Math.sin(ang) * d * 0.55, r: 40 + rr() * 30 }); }
      circles.sort(function (p, q) { return p.y - q.y; });
      circles.forEach(function (ci) { // shadow underneath (warm grey, lower and to the right)
        const g = cx.createRadialGradient(ci.x + 5, ci.y + 12, ci.r * 0.2, ci.x + 5, ci.y + 12, ci.r * 1.02);
        g.addColorStop(0, "rgba(140,126,106,0.55)"); g.addColorStop(0.7, "rgba(150,136,116,0.3)"); g.addColorStop(1, "rgba(150,136,116,0)");
        cx.fillStyle = g; cx.beginPath(); cx.arc(ci.x + 5, ci.y + 12, ci.r * 1.02, 0, 6.2832); cx.fill();
      });
      circles.forEach(function (ci) { // the billow itself: bright top-left, warm grey rim, soft edge
        const g = cx.createRadialGradient(ci.x - ci.r * 0.28, ci.y - ci.r * 0.32, ci.r * 0.08, ci.x, ci.y, ci.r);
        g.addColorStop(0, "rgba(255,254,248,1)"); g.addColorStop(0.5, "rgba(247,242,229,1)"); g.addColorStop(0.82, "rgba(222,212,192,0.97)"); g.addColorStop(1, "rgba(196,184,162,0)");
        cx.fillStyle = g; cx.beginPath(); cx.arc(ci.x, ci.y, ci.r, 0, 6.2832); cx.fill();
      });
      cx.strokeStyle = "rgba(110,92,64,0.28)"; cx.lineWidth = 1.6; cx.lineCap = "round"; // hand-inked curls on the lower right of some billows
      circles.forEach(function (ci, i) { if (i % 2) return; cx.beginPath(); cx.arc(ci.x, ci.y, ci.r * 0.72, 0.15, 1.2); cx.stroke(); });
      clouds.push(cv);
    }
    textures = { parchment: pc, sea: sc, hatch: hc, clouds: clouds };
    return textures;
  }

  // ---- 5. Text helpers -----------------------------------------------------------------------------------------------
  const widthCache = {};
  function charWidth(ctx, ch, font) {
    const k = font + "|" + ch;
    if (widthCache[k] === undefined) { ctx.font = font; widthCache[k] = ctx.measureText(ch).width; }
    return widthCache[k];
  }
  // Letter-spaced small capitals with a halo (so labels stay readable on any colour).
  // opts: size, spacing (extra pixels between letters), rot (degrees), fill, halo, haloWidth, italic, weight, caps, alpha
  function drawLabel(ctx, text, x, y, o) {
    const size = o.size || 12, spacing = o.spacing || 0, weight = o.weight || "600", style = o.italic ? "italic " : "";
    const chars = [];
    const words = (o.caps === false ? [text] : text.toUpperCase().split(" "));
    if (o.caps === false) { for (let i = 0; i < text.length; i++) chars.push({ ch: text[i], fs: size }); }
    else {
      const orig = text.split(" ");
      words.forEach(function (w, wi) {
        for (let i = 0; i < w.length; i++) chars.push({ ch: w[i], fs: i === 0 || orig[wi][i] !== orig[wi][i].toLowerCase() ? size : size * 0.78 });
        if (wi < words.length - 1) chars.push({ ch: " ", fs: size * 0.8 });
      });
    }
    let total = 0;
    chars.forEach(function (c, i) { c.font = style + weight + " " + c.fs.toFixed(1) + "px " + FONT; c.w = charWidth(ctx, c.ch, c.font); total += c.w + (i < chars.length - 1 ? spacing : 0); });
    ctx.save();
    ctx.translate(x, y);
    if (o.rot) ctx.rotate(o.rot * Math.PI / 180);
    ctx.globalAlpha *= (o.alpha == null ? 1 : o.alpha);
    ctx.textBaseline = "alphabetic"; ctx.textAlign = "left"; ctx.lineJoin = "round";
    const align = o.align || "center";
    let cx = align === "center" ? -total / 2 : align === "right" ? -total : 0;
    if (o.halo !== false) {
      ctx.strokeStyle = o.halo || "rgba(240,230,195,0.85)"; ctx.lineWidth = o.haloWidth || Math.max(2.5, size * 0.28);
      let hx = cx; chars.forEach(function (c) { ctx.font = c.font; ctx.strokeText(c.ch, hx, 0); hx += c.w + spacing; });
    }
    ctx.fillStyle = o.fill || INK;
    chars.forEach(function (c) { ctx.font = c.font; ctx.fillText(c.ch, cx, 0); cx += c.w + spacing; });
    ctx.restore();
    return total;
  }
  function textWidth(ctx, text, size, italic) { ctx.font = (italic ? "italic " : "") + "600 " + size + "px " + FONT; return ctx.measureText(text).width; }
  function smooth01(a, b, v) { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  // ---- 10 (first half). The map object ---------------------------------------------------------------------------------
  T13.createMap = function (canvas, options) {
    options = options || {};
    const ctx = canvas.getContext("2d");
    const baseCanvas = document.createElement("canvas"), bctx = baseCanvas.getContext("2d");
    let width = 800, height = 600, dpr = 1;
    const cam = { x: 0, y: 0, z: 40 };
    let insets = { l: 0, r: 0, t: 0, b: 0 };
    const view = {
      pops: {}, selected: null, hover: null, player: null, titleMode: false, version: 0, glow: null,
    };
    let fogK = 1, fogDrift = 0, fogTimer = 0; // how strong the fog is (0 to 1) and how far the clouds have drifted
    let lowQ = false; // while the map is moving, skip the costly decorations; the full picture returns when it stops
    let anim = null, glide = null, pendingZoom = null, rafId = 0, lastBaseKey = "", vignette = null, lastLevelInfo = "", lastCamKey = "";
    const cameraListeners = [];
    let zFit = 40;

    // ---- 4. Camera --------------------------------------------------------------------------------------------------
    function anchor() { return { x: (insets.l + width - insets.r) / 2, y: (insets.t + height - insets.b) / 2 }; }
    function availSize() { return { w: Math.max(100, width - insets.l - insets.r), h: Math.max(100, height - insets.t - insets.b) }; }
    function fitBox(x0, y0, x1, y1, pad) {
      const a = availSize(), bw = Math.max(1e-6, x1 - x0), bh = Math.max(1e-6, y1 - y0);
      return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: Math.min(a.w / (bw * (1 + pad)), a.h / (bh * (1 + pad))) };
    }
    function boxFromLonLat(b) { const p = proj.fwd(b.lon0, b.lat1), q = proj.fwd(b.lon1, b.lat0); return { x0: p[0], y0: p[1], x1: q[0], y1: q[1] }; }
    // The opening view and level 1: the thirteen colonies fill the screen (never closer than... never further out than the limit).
    function frameTarget() {
      computeFit();
      const b = boxFromLonLat(FRAME), f = fitBox(b.x0, b.y0, b.x1, b.y1, 0.05);
      return clampCam({ x: f.x, y: f.y, z: Math.max(f.z, zFit) });
    }
    // The "cover" fit: the most zoomed-out view is the one where the world box just fills the screen in BOTH directions, so
    // nothing outside the box can ever be seen, whatever the window shape. On wide windows the box is stretched eastwards into
    // the Atlantic (up to MAX_EAST) so the whole north-south run of colonies still fits; beyond that the view is cropped
    // top and bottom instead. The starting view is the most zoomed-out view, centred on the colonies.
    function computeFit() {
      const b = boxFromLonLat(FIT_ALL);
      const lo = proj.fwd(WORLD_LIMITS.lon0, WORLD_LIMITS.lat1), hi = proj.fwd(WORLD_LIMITS.lon1, WORLD_LIMITS.lat0);
      const boxH = hi[1] - lo[1], baseW = hi[0] - lo[0], maxW = proj.fwd(MAX_EAST, 0)[0] - lo[0];
      const wantW = clamp(width * boxH / Math.max(1, height), baseW, maxW);
      limits.x0 = lo[0]; limits.x1 = lo[0] + wantW; limits.y0 = lo[1]; limits.y1 = hi[1];
      zFit = Math.max(width / wantW, height / boxH);
      return clampCam({ x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2, z: zFit });
    }
    const limits = (function () { const a = proj.fwd(WORLD_LIMITS.lon0, WORLD_LIMITS.lat1), b = proj.fwd(WORLD_LIMITS.lon1, WORLD_LIMITS.lat0); return { x0: a[0], y0: a[1], x1: b[0], y1: b[1] }; })(); // updated by computeFit
    // Keep the whole picture inside the world box. The furthest you can zoom out is the starting "The Colonies" view.
    function clampCam(c) {
      c.z = clamp(c.z, zFit, MAX_ZOOM);
      const a = anchor(), bd = view.bandClamp ? insets : { l: 0, r: 0, t: 0, b: 0 };   // while playing, only the free band (not what the bars and pop-ups cover) must stay inside the world box, so a colony at the map's edge (Georgia) can still be centred
      const vl = (a.x - bd.l) / c.z, vr = (width - bd.r - a.x) / c.z, vt = (a.y - bd.t) / c.z, vb = (height - bd.b - a.y) / c.z;
      const fit = function (pos, before, after, lo, hi) { // centre if the box is smaller than the view, otherwise stay inside it
        const room = hi - lo - before - after;
        return room <= 0 ? lo + before + room / 2 : clamp(pos, lo + before, hi - after);
      };
      c.x = fit(c.x, vl, vr, limits.x0, limits.x1); c.y = fit(c.y, vt, vb, limits.y0, limits.y1);
      return c;
    }
    function toScreen(wx, wy) { const a = anchor(); return [a.x + (wx - cam.x) * cam.z, a.y + (wy - cam.y) * cam.z]; }
    function toWorldXY(sx, sy) { const a = anchor(); return [cam.x + (sx - a.x) / cam.z, cam.y + (sy - a.y) / cam.z]; }
    function levelOf(z) { return z < zFit * LEVEL2_FACTOR ? 1 : z < LEVEL3_ZOOM ? 2 : 3; }

    function colonyTarget(id) {
      const b = colonyBox[id];
      return fitBox(b.x0, b.y0, b.x1, b.y1, 0.2);
    }
    function townTarget(id) {
      const t = T13.townById[id], p = townWorld[id], pop = view.pops[id] || t.pop;
      const a = availSize(), r = Town.viewRadius(pop) / METRES_PER_UNIT;
      return { x: p.x, y: p.y, z: Math.min(MAX_ZOOM, Math.min(a.w, a.h) / 2 / r) };
    }
    function nearestColonyToCenter() {
      const a = anchor(), w = toWorldXY(a.x, a.y), l = proj.inv(w[0], w[1]);
      const hit = GEO.regionAt(l[0], l[1]);
      if (hit && T13.colonyById[hit]) return hit;
      let best = null, bd = 1e9;
      T13.COLONIES.forEach(function (c) { const b = colonyBox[c.id], d = Math.hypot((b.x0 + b.x1) / 2 - w[0], (b.y0 + b.y1) / 2 - w[1]); if (d < bd) { bd = d; best = c.id; } });
      return best;
    }
    function nearestTownToCenter(colonyId) {
      const a = anchor(), w = toWorldXY(a.x, a.y);
      let best = null, bd = 1e9;
      T13.TOWNS.forEach(function (t) { if (colonyId && t.colony !== colonyId) return; const p = townWorld[t.id], d = Math.hypot(p.x - w[0], p.y - w[1]); if (d < bd) { bd = d; best = t.id; } });
      return best;
    }

    let flown = null;   // the last place the camera was sent: { colony, x, y, z } (colony is set for "zoom to colony"), so the game can tell the player has not moved it since
    function flyTo(target, ms, instant, colony) {
      target = clampCam({ x: target.x, y: target.y, z: target.z });
      flown = { colony: colony || null, x: target.x, y: target.y, z: target.z };
      glide = null; pendingZoom = null;
      if (instant || !ms) { cam.x = target.x; cam.y = target.y; cam.z = target.z; anim = null; requestDraw(); return; }
      anim = { t0: performance.now(), dur: ms, from: { x: cam.x, y: cam.y, lz: Math.log(cam.z) }, to: { x: target.x, y: target.y, lz: Math.log(target.z) } };
      requestDraw();
    }
    function easeInOut(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
    function tickAnim(now) {
      if (!anim) return false;
      const t = clamp((now - anim.t0) / anim.dur, 0, 1), e = easeInOut(t);
      const lz = anim.from.lz + (anim.to.lz - anim.from.lz) * e, z = Math.exp(lz);
      // Moving the centre in step with the zoom keeps the target on a straight line across the screen.
      let s = e;
      const z0 = Math.exp(anim.from.lz), z1 = Math.exp(anim.to.lz);
      if (Math.abs(Math.log(z1 / z0)) > 0.02) s = (1 / z0 - 1 / z) / (1 / z0 - 1 / z1);
      cam.x = anim.from.x + (anim.to.x - anim.from.x) * s; cam.y = anim.from.y + (anim.to.y - anim.from.y) * s; cam.z = z;
      if (t >= 1) { anim = null; return false; }
      return true;
    }
    function tickGlide() {
      if (!glide) return false;
      cam.x -= glide.vx / cam.z; cam.y -= glide.vy / cam.z;
      glide.vx *= 0.92; glide.vy *= 0.92;
      clampCam(cam);
      if (Math.hypot(glide.vx, glide.vy) < 0.15) { glide = null; return false; }
      return true;
    }
    function tickZoom() {
      if (!pendingZoom) return false;
      const step = pendingZoom.amount * 0.3;
      zoomAtScreen(pendingZoom.sx, pendingZoom.sy, Math.exp(step), true);
      pendingZoom.amount -= step;
      if (Math.abs(pendingZoom.amount) < 0.004) { pendingZoom = null; return false; }
      return true;
    }
    function zoomAtScreen(sx, sy, factor, quiet) {
      const before = toWorldXY(sx, sy);
      cam.z = clamp(cam.z * factor, zFit, MAX_ZOOM);
      const a = anchor();
      cam.x = before[0] - (sx - a.x) / cam.z; cam.y = before[1] - (sy - a.y) / cam.z;
      clampCam(cam);
      if (!quiet) requestDraw();
    }

    // ---- 6. Painting the base layer (sea, land, regions, rivers, hills, borders) ----------------------------------------------
    // Draw a flat world-coordinate list as a path (optionally smoothed with quadratic curves).
    function trace(path, w, closed, smoothIt, a, minPx) {
      const n = w.length / 2, z = cam.z, cx = cam.x, cy = cam.y;
      const X = function (i) { return a.x + (w[2 * i] - cx) * z; }, Y = function (i) { return a.y + (w[2 * i + 1] - cy) * z; };
      if (minPx && !smoothIt) { // drop points closer together than minPx pixels (same picture, far fewer points to draw)
        let lx = X(0), ly = Y(0);
        path.moveTo(lx, ly);
        const min2 = minPx * minPx;
        for (let i = 1; i < n; i++) {
          const x = X(i), y = Y(i);
          if (i < n - 1 && (x - lx) * (x - lx) + (y - ly) * (y - ly) < min2) continue;
          path.lineTo(x, y); lx = x; ly = y;
        }
        if (closed) path.closePath();
        return;
      }
      if (!smoothIt || n < 3) {
        path.moveTo(X(0), Y(0));
        for (let i = 1; i < n; i++) path.lineTo(X(i), Y(i));
        if (closed) path.closePath();
        return;
      }
      if (closed) {
        path.moveTo((X(n - 1) + X(0)) / 2, (Y(n - 1) + Y(0)) / 2);
        for (let i = 0; i < n; i++) { const j = (i + 1) % n; path.quadraticCurveTo(X(i), Y(i), (X(i) + X(j)) / 2, (Y(i) + Y(j)) / 2); }
        path.closePath();
      } else {
        path.moveTo(X(0), Y(0));
        for (let i = 1; i < n - 1; i++) path.quadraticCurveTo(X(i), Y(i), (X(i) + X(i + 1)) / 2, (Y(i) + Y(i + 1)) / 2);
        path.lineTo(X(n - 1), Y(n - 1));
      }
    }
    function makePath(lists, closed, smoothIt, a, minPx) { const p = new Path2D(); lists.forEach(function (w) { trace(p, w, closed, smoothIt, a, minPx); }); return p; }

    // Fog of the map: how much of a colony we may show ("seen" unless the page says otherwise).
    function visOf(colonyId) { return (view.visibility && view.visibility[colonyId]) || "seen"; }
    function townShown(t) { return T13.townInfo(t.id, visOf(t.colony), view.pops[t.id]) !== null; }
    function colonyColor(id) { return regionColor[id] || "#cdbfa0"; }
    function rgba(hex, a) { const n = parseInt(hex.slice(1), 16); return "rgba(" + ((n >> 16) & 255) + "," + ((n >> 8) & 255) + "," + (n & 255) + "," + a + ")"; }

    function renderBase() {
      const c = bctx, a = anchor(), T = makeTextures(), z = cam.z, zr = z / zFit, level = levelOf(z);
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      c.globalAlpha = 1; c.globalCompositeOperation = "source-over";

      // If a town fills the screen, the map underneath is not needed: draw only the town.
      const detail = townDetails(a);
      const tm = {}; let tmLast = performance.now(); const mark = function (k) { if (api.profile) c.getImageData(0, 0, 1, 1); const n = performance.now(); tm[k] = (tm[k] || 0) + n - tmLast; tmLast = n; }; api.lastTimes = tm;
      if (detail.pending) setTimeout(invalidate, 0);
      if (detail.cover) {
        c.fillStyle = PARCHMENT; c.fillRect(0, 0, width, height);
        drawTownDetails(c, detail);
        drawTownBanner(c, detail);
        drawFrame(c);
        return;
      }

      mark("sea");
      // 1. Sea
      c.fillStyle = c.createPattern(T.sea, "repeat") || SEA.deep;
      c.fillRect(0, 0, width, height);
      const landPath = makePath(W.land, true, false, a, 1.6);
      // banded shallows with engraved lines, widest first
      c.lineJoin = "round";
      const bands = [[34, "rgba(70,140,150,0.13)"], [23, "rgba(85,155,162,0.16)"], [14, "rgba(105,170,175,0.2)"], [7, "rgba(135,190,190,0.26)"]];
      (lowQ ? bands.slice(1, 2) : bands).forEach(function (b, i) {
        if (i % 2 === 0) { c.lineWidth = b[0] * 2 + 1.6; c.strokeStyle = "rgba(225,240,235,0.2)"; c.stroke(landPath); } // engraved line (every other band)
        c.lineWidth = b[0] * 2; c.strokeStyle = b[1]; c.stroke(landPath);
      });

      mark("bands");
      // rhumb lines: faint compass lines fanning out over the open sea, as on old charts (the land covers them)
      const rh = smooth01(4, 1.8, zr);
      if (rh > 0.03) {
        c.save(); c.globalAlpha = rh; c.strokeStyle = "rgba(200,228,228,0.13)"; c.lineWidth = 0.8;
        [[-66.5, 34.2], [-71.5, 41.3]].forEach(function (pt, k) {
          const p = sp(pt[0], pt[1], a);
          c.beginPath();
          for (let i = 0; i < 16; i++) { const ang = i * Math.PI / 8 + k * 0.1; c.moveTo(p[0], p[1]); c.lineTo(p[0] + Math.cos(ang) * 2400, p[1] + Math.sin(ang) * 2400); }
          c.stroke();
        });
        c.restore();
      }

      mark("rhumb");
      // 2. Land: parchment, with the Indian Reserve hatched
      const parch = c.createPattern(T.parchment, "repeat"), hatchPattern = c.createPattern(T.hatch, "repeat");
      c.fillStyle = parch; c.fill(landPath);
      c.fillStyle = c.createPattern(T.hatch, "repeat"); c.fill(landPath);
      c.fillStyle = "rgba(150,165,110,0.10)"; c.fill(landPath);

      mark("land");
      // 3. Regions: parchment, then a colour wash, then a soft coloured band along the edges
      c.save();
      c.clip(landPath);
      // Focus mode: the selected colony shows in full colour with a glowing edge; every other colony fades to grey.
      const focusId = view.focus || null;
      REGION_IDS.forEach(function (id) {
        const p = makePath(W.rings[id], true, false, a);
        const isColony = !!T13.colonyById[id];
        const mine = id === view.player, hov = view.hover && view.hover.type === "colony" && view.hover.id === id, isFocus = id === focusId;
        const faded = !!focusId && isColony && !isFocus;
        const vis = isColony ? visOf(id) : "seen", hidden = vis !== "seen", isKnown = vis === "known";
        c.fillStyle = parch; c.fill(p);
        c.globalAlpha = isColony ? (hidden ? (0.64 + ((isKnown ? 0.26 : 0.5) - 0.64) * fogK) : faded ? 0.2 : 0.64 + (isFocus ? 0.1 : 0) + (hov ? 0.1 : 0)) : 0.32;
        c.fillStyle = colonyColor(id); c.fill(p);
        c.globalAlpha = 1;
        if (faded && !hidden) { c.globalAlpha = 0.5; c.fillStyle = "#d9d1b6"; c.fill(p); c.globalAlpha = 1; }
        if (hidden) { // fog: a grey-brown mist over the wash, with a faint stipple, so the colony reads as "not yet explored"
          c.globalAlpha = (isKnown ? 0.6 : 0.3) * fogK; c.fillStyle = "#d8d1ba"; c.fill(p);
          c.globalAlpha = (isKnown ? 0.55 : 0.3) * fogK; c.fillStyle = hatchPattern; c.fill(p); c.globalAlpha = 1;
        }
        if (level <= 2 && !(lowQ && !isFocus && !mine)) {
          c.save(); c.clip(p);
          if (hidden) { // a soft vignette creeping in from the edges, like the unexplored margins of an old chart
            [[52, 0.07], [34, 0.09], [18, 0.12], [7, 0.16]].forEach(function (g) { c.lineWidth = g[0]; c.strokeStyle = "rgba(96,80,52," + (isKnown ? g[1] * 0.9 : g[1] * 0.55) + ")"; c.stroke(p); });
          }
          if (!faded && !hidden) {
            c.lineWidth = isColony ? 14 : 10; c.strokeStyle = isColony ? "rgba(90,55,25,0.18)" : "rgba(120,100,70,0.12)"; c.stroke(p);
            c.lineWidth = isColony ? 6 : 4; c.strokeStyle = colonyColor(id); c.globalAlpha = 0.6; c.stroke(p); c.globalAlpha = 1;
          }
          if (isFocus) { // a glow in the colony's own colour creeping in from its border
            const glowColor = isKnown ? "#d8c78a" : colonyColor(id);
            [[44, 0.07], [30, 0.11], [19, 0.17], [10, 0.28], [4, 0.6]].forEach(function (g) { c.lineWidth = g[0]; c.strokeStyle = rgba(glowColor, g[1]); c.stroke(p); });
          }
          if (mine) { // your own colony always keeps a thin gold edge
            c.lineWidth = isFocus ? 3 : 5; c.strokeStyle = "rgba(232,184,64," + (faded ? 0.75 : 0.9) + ")"; c.stroke(p);
          }
          c.restore();
        }
      });
      mark("regions");
      // islands wear their colony's wash
      W.islands.forEach(function (isl) {
        const p = makePath([isl.w], true, false, a);
        c.globalAlpha = 0.5; c.fillStyle = colonyColor(isl.colony); c.fill(p); c.globalAlpha = 1;
      });
      if (!lowQ) drawForest(c, a, zr);
      // inked borders between colonies (dash-dot). They are cut off at the real coast by the land clip.
      c.lineJoin = "round"; c.lineCap = "round";
      c.strokeStyle = "rgba(45,27,12,0.95)"; c.lineWidth = level === 1 ? 1.5 : 2; c.setLineDash([8, 3, 2, 3]);
      W.borders.forEach(function (w) { const p = new Path2D(); trace(p, w, false, false, a); c.stroke(p); });
      c.setLineDash([]);
      c.restore();

      mark("forest");
      // 4. Lakes (small ones appear only when zoomed in) and rivers
      c.save();
      const minLake = zr < 2.3 ? 0.04 : zr < 6 ? 0.004 : zr < 20 ? 0.0006 : 0;
      const sea = c.createPattern(T.sea, "repeat");
      W.lakes.forEach(function (l) {
        if (l.area < minLake) return;
        const p = makePath([l.w], true, false, a);
        c.fillStyle = sea; c.fill(p);
        if (l.area < 0.3) { c.fillStyle = "rgba(115,170,180,0.4)"; c.fill(p); }
        if (l.area > 0.3) { c.lineJoin = "round"; c.lineWidth = 12; c.strokeStyle = "rgba(110,170,175,0.26)"; c.save(); c.clip(p); c.stroke(p); c.restore(); }
        c.lineWidth = 1.2; c.strokeStyle = INK; c.stroke(p);
      });
      c.restore();
      mark("lakes");
      drawRivers(c, a, zr);

      mark("rivers");
      // 5. Hills
      drawRidges(c, a, zr);

      mark("hills");
      // 6. Borders (dash-dot ink), the coast, and the Proclamation Line
      c.lineJoin = "round"; c.lineCap = "round";
      c.strokeStyle = INK; c.lineWidth = 1.4; c.stroke(landPath);
      // the Line
      c.save();
      c.lineCap = "butt";
      c.strokeStyle = "rgba(255,245,215,0.7)"; c.lineWidth = 4.6; c.setLineDash([]);
      W.lines.forEach(function (w) { const p = new Path2D(); trace(p, w, false, false, a); c.stroke(p); });
      c.strokeStyle = "#a82a22"; c.lineWidth = 2.2; c.setLineDash([9, 5]);
      W.lines.forEach(function (w) { const p = new Path2D(); trace(p, w, false, false, a); c.stroke(p); });
      c.restore();

      mark("coastline");
      // 7. Roads, towns, labels
      drawRoads(c, a, zr);
      drawClouds(c, a, zr, level);
      drawLabels(c, a, zr, level);
      mark("labels");
      drawTowns(c, a, zr, level, detail);
      drawTownDetails(c, detail);
      drawTownBanner(c, detail);

      mark("towns");
      // 8. Decorations
      if (!view.titleMode) drawDecorations(c, a, zr, level, detail);
      drawFrame(c);
    }


    // Little engraved trees scattered over the land at the colony zoom (the clip around this call keeps them on land).
    function drawForest(c, a, zr) {
      const al = smooth01(2.6, 4.2, zr) * (1 - smooth01(40, 90, zr));
      if (al < 0.03) return;
      const cell = 0.085, z = cam.z, size = clamp(2.4 + Math.pow(zr, 0.35), 3, 6);
      const gx0 = Math.floor((cam.x - (a.x) / z) / cell), gx1 = Math.floor((cam.x + (width - a.x) / z) / cell);
      const gy0 = Math.floor((cam.y - (a.y) / z) / cell), gy1 = Math.floor((cam.y + (height - a.y) / z) / cell);
      if ((gx1 - gx0) * (gy1 - gy0) > 9000) return;
      const towns = [];
      T13.TOWNS.forEach(function (t) { const p = townWorld[t.id], x = a.x + (p.x - cam.x) * z, y = a.y + (p.y - cam.y) * z; if (visible(x, y, 80)) towns.push([x, y]); });
      const path = new Path2D();
      for (let gx = gx0; gx <= gx1; gx++) for (let gy = gy0; gy <= gy1; gy++) {
        const h = Math.sin(gx * 127.1 + gy * 311.7) * 43758.5453, r1 = h - Math.floor(h), r2 = (h * 7.13) - Math.floor(h * 7.13), r3 = (h * 3.71) - Math.floor(h * 3.71);
        if (r1 > 0.27) continue;
        const x = a.x + ((gx + r2) * cell - cam.x) * z, y = a.y + ((gy + r3) * cell - cam.y) * z;
        let near = false;
        for (let i = 0; i < towns.length && !near; i++) near = Math.abs(towns[i][0] - x) < 34 && Math.abs(towns[i][1] - y) < 30;
        if (near) continue;
        const s = size * (0.8 + r3 * 0.5);
        path.moveTo(x + s, y - s); path.arc(x, y - s, s, 0, 6.2832); path.moveTo(x, y - s * 0.1); path.lineTo(x, y + s * 0.9);
      }
      c.save(); c.globalAlpha = al * 0.6; c.strokeStyle = "rgba(60,75,35,0.9)"; c.lineWidth = 0.9; c.stroke(path); c.restore();
    }

    function drawRivers(c, a, zr) {
      const grow = clamp(Math.pow(zr, 0.38), 1, 3.6);
      c.lineJoin = "round"; c.lineCap = "round";
      // Natural Earth's thin rivers: the biggest class always, smaller classes as we zoom in
      const maxRank = zr < 2.4 ? 10 : zr < 5.5 ? 11 : 12;
      const wx0 = cam.x - a.x / cam.z, wx1 = cam.x + (width - a.x) / cam.z, wy0 = cam.y - a.y / cam.z, wy1 = cam.y + (height - a.y) / cam.z;
      const thin = new Path2D();
      W.rivers.forEach(function (r) {
        if (r.major || r.rank > maxRank) return;
        if (r.bb[2] < wx0 || r.bb[0] > wx1 || r.bb[3] < wy0 || r.bb[1] > wy1) return;
        trace(thin, r.w, false, true, a);
      });
      c.strokeStyle = "rgba(58,123,160,0.8)"; c.lineWidth = 0.8 * clamp(Math.pow(zr, 0.25), 1, 1.8); c.stroke(thin);
      // the big hand-drawn rivers (Natural Earth leaves out the Hudson, Delaware, Susquehanna and so on)
      W.rivers.forEach(function (r) {
        if (!r.major) return;
        const p = new Path2D(); trace(p, r.w, false, true, a);
        const wpx = (0.7 + r.width * 0.55) * grow;
        c.lineWidth = wpx + 1.6; c.strokeStyle = "rgba(235,245,240,0.35)"; c.stroke(p);
        c.lineWidth = wpx; c.strokeStyle = "#3a7ba0"; c.stroke(p);
      });
      // names along the rivers
      const al1 = smooth01(2.2, 3.4, zr) * (1 - smooth01(30, 80, zr)), al2 = smooth01(6, 9, zr) * (1 - smooth01(40, 90, zr));
      W.riverLabels.forEach(function (o) {
        const al = o.tier === 1 ? al1 : al2;
        if (al < 0.05) return;
        const x = a.x + (o.x - cam.x) * cam.z, y = a.y + (o.y - cam.y) * cam.z;
        if (!visible(x, y, 40)) return;
        drawLabel(c, o.name, x, y - 4, { size: o.tier === 1 ? 11 : 9.5, spacing: 1, rot: o.ang, italic: true, caps: false, fill: "#255d80", halo: "rgba(240,230,195,0.85)", alpha: al, weight: "500" });
      });
    }

    // Hills: little hatched humps spaced along each ridge line, drawn in two batches (outline, shading).
    function drawRidges(c, a, zr) {
      const size = clamp(6 + Math.pow(zr, 0.55) * 2.6, 6, 30), step = size * 1.55;
      const outline = new Path2D(), shade = new Path2D(), wash = new Path2D();
      let idx = 0;
      W.ridges.forEach(function (w) {
        const n = w.length / 2;
        let carry = 0;
        for (let i = 0; i + 1 < n; i++) {
          const x0 = a.x + (w[2 * i] - cam.x) * cam.z, y0 = a.y + (w[2 * i + 1] - cam.y) * cam.z, x1 = a.x + (w[2 * i + 2] - cam.x) * cam.z, y1 = a.y + (w[2 * i + 3] - cam.y) * cam.z;
          const len = Math.hypot(x1 - x0, y1 - y0);
          if (Math.max(x0, x1) < -40 || Math.min(x0, x1) > width + 40 || Math.max(y0, y1) < -40 || Math.min(y0, y1) > height + 40) { carry = 0; continue; }
          let pos = carry;
          while (pos < len) {
            const t = pos / len, jx = Math.sin(idx * 12.9898) * 0.5, jy = Math.cos(idx * 78.233) * 0.5;
            const px = x0 + (x1 - x0) * t + jx * size * 0.5 + 0, py = y0 + (y1 - y0) * t + jy * size * 0.45;
            const h = size * (0.78 + 0.35 * Math.abs(Math.sin(idx * 3.7))), hw = h * 0.95;
            // a hump with two peaks of different height
            outline.moveTo(px - hw, py); outline.quadraticCurveTo(px - hw * 0.35, py - h * 1.1, px, py - h);
            outline.quadraticCurveTo(px + hw * 0.35, py - h * 0.9, px + hw, py);
            // hatching on the shaded (right-hand) side
            for (let k = 1; k <= 3; k++) { const f = k / 4; shade.moveTo(px + hw * f * 0.9, py - h * (1 - f) * 0.9 + 0.5); shade.lineTo(px + hw * f * 0.9 + 1.2, py + (k === 1 ? 0 : -0.5)); }
            wash.moveTo(px - hw, py); wash.quadraticCurveTo(px - hw * 0.35, py - h * 1.1, px, py - h); wash.quadraticCurveTo(px + hw * 0.35, py - h * 0.9, px + hw, py); wash.closePath();
            idx++; pos += step * (0.9 + 0.3 * Math.abs(Math.sin(idx * 5.1)));
          }
          carry = pos - len;
        }
      });
      c.fillStyle = "rgba(150,110,70,0.20)"; c.fill(wash);
      c.strokeStyle = "rgba(75,50,28,0.85)"; c.lineWidth = zr > 4 ? 1.3 : 1; c.lineCap = "round"; c.stroke(outline);
      c.strokeStyle = "rgba(75,50,28,0.6)"; c.lineWidth = 0.9; c.stroke(shade);
    }

    // ---- Fog of the map: cloud banks over colonies we only know of, thin haze over rumoured ones ----------------------------
    const cloudCache = {};
    function pipFlat(rings, x, y) {
      let inside = false;
      rings.forEach(function (w) {
        const n = w.length / 2;
        for (let i = 0, j = n - 1; i < n; j = i++) {
          const xi = w[2 * i], yi = w[2 * i + 1], xj = w[2 * j], yj = w[2 * j + 1];
          if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
        }
      });
      return inside;
    }
    // Where the puffs of one colony go (world units). Seeded, so the clouds look the same every time.
    function cloudBlobs(id, kind) {
      const key = id + kind;
      if (cloudCache[key]) return cloudCache[key];
      const rings = W.rings[id], rnd = Town.rng(Town.hashStr("cloud:" + key)), list = [], dense = kind === "dense";
      let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
      rings.forEach(function (w) { for (let i = 0; i < w.length; i += 2) { x0 = Math.min(x0, w[i]); x1 = Math.max(x1, w[i]); y0 = Math.min(y0, w[i + 1]); y1 = Math.max(y1, w[i + 1]); } });
      const layer = function (sp, rmin, rmax, lay) {
        for (let y = y0; y <= y1; y += sp) for (let x = x0; x <= x1; x += sp) {
          const px = x + (rnd() - 0.5) * sp * 0.9, py = y + (rnd() - 0.5) * sp * 0.9;
          if (pipFlat(rings, px, py)) list.push({ x: px, y: py, r: rmin + rnd() * (rmax - rmin), s: Math.floor(rnd() * 6), l: lay });
        }
      };
      if (dense) { layer(0.6, 0.75, 1.0, 0); layer(0.42, 0.42, 0.6, 1); } else layer(0.7, 0.55, 0.75, 0);
      // spill: puffs along the border, pushed a little outward, so the cloud edge follows the colony loosely and overlaps its neighbours
      rings.forEach(function (w) {
        const n = w.length / 2; let acc = 0;
        for (let i = 0; i < n; i++) {
          const j = (i + 1) % n, h = (i + n - 1) % n;
          acc += Math.hypot(w[2 * j] - w[2 * i], w[2 * j + 1] - w[2 * i + 1]);
          if (acc < (dense ? 0.4 : 0.6)) continue;
          acc = 0;
          let nx = w[2 * j + 1] - w[2 * h + 1], ny = -(w[2 * j] - w[2 * h]); const len = Math.hypot(nx, ny) || 1; nx /= len; ny /= len;
          if (pipFlat(rings, w[2 * i] + nx * 0.04, w[2 * i + 1] + ny * 0.04)) { nx = -nx; ny = -ny; }
          const push = 0.02 + rnd() * 0.14;
          list.push({ x: w[2 * i] + nx * push, y: w[2 * i + 1] + ny * push, r: (dense ? 0.5 : 0.45) + rnd() * 0.3, s: Math.floor(rnd() * 6), l: rnd() < 0.5 ? 0 : 1 });
        }
      });
      list.sort(function (p, q) { return p.l - q.l || p.y - q.y; });
      return (cloudCache[key] = list);
    }
    function drawClouds(c, a, zr, level) {
      if (level > 2 || fogK <= 0.01) return;
      const T = makeTextures();
      let any = false;
      T13.COLONIES.forEach(function (col) {
        const vis = visOf(col.id);
        if (vis === "seen") return;
        any = true;
        const dense = vis === "known", blobs = cloudBlobs(col.id, dense ? "dense" : "haze");
        const alpha = (dense ? 0.97 : 0.42) * fogK;
        c.save(); c.globalAlpha = alpha;
        for (let i = 0; i < blobs.length; i++) {
          const b = blobs[i], dx = fogDrift * (b.l ? 0.09 : 0.05) * (b.s % 2 ? 1 : -0.7);
          const rpx = b.r * cam.z, x = a.x + (b.x + dx - cam.x) * cam.z, y = a.y + (b.y - cam.y) * cam.z;
          if (x + rpx < 0 || x - rpx > width || y + rpx < 0 || y - rpx > height) continue;
          c.drawImage(T.clouds[b.s], x - rpx, y - rpx * 0.9, rpx * 2, rpx * 1.9);
        }
        c.restore();
        if (dense) { // the colony's outline still shows faintly through the cloud
          const p = makePath(W.rings[col.id], true, false, a);
          c.save(); c.globalAlpha = 0.5 * fogK; c.strokeStyle = "rgba(60,40,20,0.7)"; c.lineWidth = 1.2; c.setLineDash([6, 4]); c.stroke(p); c.restore();
        }
      });
    }

    function drawRoads(c, a, zr) {
      const al = smooth01(1.7, 3.0, zr) * (1 - smooth01(60, 160, zr));
      if (al <= 0.02) return;
      c.save(); c.globalAlpha = al * 0.9; c.lineCap = "round";
      const p = new Path2D();
      roads.forEach(function (r) {
        p.moveTo(a.x + (r.ax - cam.x) * cam.z, a.y + (r.ay - cam.y) * cam.z);
        p.quadraticCurveTo(a.x + (r.cx - cam.x) * cam.z, a.y + (r.cy - cam.y) * cam.z, a.x + (r.bx - cam.x) * cam.z, a.y + (r.by - cam.y) * cam.z);
      });
      c.strokeStyle = "rgba(245,235,200,0.65)"; c.lineWidth = 3.4; c.stroke(p);
      c.strokeStyle = "#6b4a2b"; c.lineWidth = 1.5; c.setLineDash([1.6, 4]); c.stroke(p); c.setLineDash([]);
      c.restore();
    }

    // ---- 7. Labels and towns ---------------------------------------------------------------------------------------------
    function sp(lon, lat, a) { const p = proj.fwd(lon, lat); return [a.x + (p[0] - cam.x) * cam.z, a.y + (p[1] - cam.y) * cam.z]; }
    function visible(x, y, m) { return x > -m && x < width + m && y > -m && y < height + m; }

    function drawLabels(c, a, zr, level) {
      const l1 = 1 - smooth01(1.9, 3.4, zr);         // big names fade away as we zoom in
      const seaA = 1 - smooth01(2.5, 6, zr);
      // sea names
      const seaNames = [
        ["Atlantic Ocean", -70.0, 36.4, -4, 17, 9], ["Gulf of St. Lawrence", -62.6, 48.9, 8, 11, 4], ["Gulf of Mexico", -86.4, 28.8, 0, 13, 6],
        ["Bay of Fundy", -66.2, 44.55, 25, 8, 2, 1], ["Lake Ontario", -77.8, 43.62, 0, 9, 3, 1], ["Lake Erie", -81.3, 42.12, -18, 9, 3, 1], ["Lake Huron", -82.2, 44.9, -80, 10, 4, 1], 
        ["Chesapeake Bay", -76.28, 38.55, 82, 7.5, 1, 2], ["Delaware Bay", -75.3, 39.05, 62, 6.5, 1, 2], ["Long Island Sound", -72.7, 41.09, -4, 7, 1, 2],
        ["Pamlico Sound", -76.0, 35.25, -2, 6.5, 1, 2], ["Albemarle Sound", -76.1, 35.99, 0, 6, 1, 2],
      ];
      seaNames.forEach(function (s) {
        const p = sp(s[1], s[2], a);
        if (!visible(p[0], p[1], 200)) return;
        const tiny = s[6] === 2, kind = s[6];
        const alpha = (tiny ? smooth01(2.6, 4.5, zr) * (1 - smooth01(60, 140, zr)) : seaA * (1 - smooth01(20, 60, zr))) * 0.9;
        if (alpha < 0.03) return;
        const size = tiny ? s[4] + Math.min(6, zr * 0.15) : s[4] * Math.min(1.5, 0.55 + zr * 0.45);
        drawLabel(c, s[0], p[0], p[1], { size: size, spacing: s[5] * Math.min(1.3, 0.4 + zr * 0.6) * (kind === 2 ? 0.6 : 1), rot: s[3], italic: true, caps: false, fill: kind === 1 || tiny ? "#d6ecee" : "#cfe6e8", halo: "rgba(20,60,72,0.55)", haloWidth: 3, alpha: alpha, weight: "500" });
      });

      // colony names
      T13.COLONIES.forEach(function (col) {
        const lb = col.label, p = sp(lb.lon, lb.lat, a), mine = col.id === view.player, hov = view.hover && view.hover.type === "colony" && view.hover.id === col.id;
        let alpha = l1;
        if (view.focus && view.focus !== col.id) alpha *= 0.3;
        if (visOf(col.id) === "known") alpha *= 0.8;
        if (alpha < 0.03 || !visible(p[0], p[1], 200)) return;
        const size = (lb.size || 1) * clamp(12.5 + zr * 2.2, 12.5, 24) * Math.max(0.75, uiScale());
        if (lb.out) { // small colonies: name floats over the sea with a thin leader line to the colony
          const b = colonyBox[col.id], cx = a.x + ((b.x0 + b.x1) / 2 - cam.x) * cam.z, cy = a.y + ((b.y0 + b.y1) / 2 - cam.y) * cam.z;
          c.save(); c.globalAlpha = alpha * 0.8; c.strokeStyle = "rgba(240,230,195,0.75)"; c.lineWidth = 1; c.beginPath(); c.moveTo(p[0] - 4, p[1] - 4); c.lineTo(cx + 3, cy); c.stroke(); c.restore();
          drawLabel(c, col.name, p[0], p[1], { size: size, spacing: 1.5, fill: "#f3e7c3", halo: "rgba(18,52,64,0.7)", alpha: alpha, align: "left" });
          return;
        }
        drawLabel(c, col.name, p[0], p[1], { size: size, spacing: size * 0.18 + 1, rot: lb.rot, fill: hov || mine ? "#4a2f0b" : "#3a2a14", alpha: alpha * 0.92, halo: "rgba(244,234,200,0.75)" });
      });
      // neighbours
      T13.NEIGHBOURS.forEach(function (n) {
        const lb = n.label, p = sp(lb.lon, lb.lat, a);
        const alpha = 1 - smooth01(3.5, 9, zr);
        if (alpha < 0.03 || !visible(p[0], p[1], 200)) return;
        drawLabel(c, n.name, p[0], p[1], { size: (lb.size || 1) * clamp(10.5 + zr * 1.3, 10.5, 19), spacing: 3, rot: lb.rot, fill: "#6a6040", alpha: alpha * 0.9 });
      });
      // the Indian Reserve and the Native nations
      const resA = 1 - smooth01(4.5, 10, zr);
      const rp = sp(-86.1, 38.6, a);
      if (resA > 0.03 && visible(rp[0], rp[1], 300)) {
        const s = clamp(11 + zr * 1.8, 11, 22);
        drawLabel(c, "The Indian Reserve", rp[0], rp[1], { size: s, spacing: s * 0.4, rot: -90, fill: "#5d6f45", alpha: resA * 0.85, halo: "rgba(244,234,200,0.6)" });
        drawLabel(c, "lands of many Native nations", rp[0] + s * 1.5, rp[1], { size: s * 0.6, spacing: 1, rot: -90, fill: "#5d6f45", italic: true, caps: false, alpha: resA * 0.8, weight: "500", halo: "rgba(244,234,200,0.5)" });
      }
      const natA = 1 - smooth01(45, 130, zr);
      T13.NATIONS.forEach(function (nn) {
        const p = sp(nn.lon, nn.lat, a);
        if (natA < 0.03 || !visible(p[0], p[1], 150)) return;
        const s = clamp((nn.small ? 8 : 9.5) + zr * 0.7, 8, 17);
        drawLabel(c, nn.name, p[0], p[1], { size: s, spacing: 1.6, fill: "#4a5a36", italic: true, alpha: natA * 0.92, halo: "rgba(240,232,200,0.7)" });
        if (nn.sub) drawLabel(c, nn.sub, p[0], p[1] + s * 1.15, { size: s * 0.8, spacing: 0.4, fill: "#4a5a36", italic: true, caps: false, alpha: natA * 0.85, weight: "500", halo: "rgba(240,232,200,0.6)" });
      });
      // the Line itself
      const lineP = sp(-80.5, 37.45, a), lineA = 1 - smooth01(20, 90, zr);
      if (lineA > 0.03 && visible(lineP[0], lineP[1], 200)) drawLabel(c, "Proclamation Line, 1763", lineP[0] - 16, lineP[1] + 14, { size: clamp(8.5 + zr * 0.5, 8.5, 14), spacing: 1.3, rot: -62, fill: "#8d221b", italic: true, caps: false, alpha: lineA, weight: "600", halo: "rgba(244,234,200,0.8)" });
      // places in neighbouring lands
      const plA = smooth01(1.6, 2.6, zr) * (1 - smooth01(40, 120, zr));
      if (plA > 0.03) T13.PLACES.forEach(function (pl) {
        const p = sp(pl.lon, pl.lat, a);
        if (!visible(p[0], p[1], 60)) return;
        c.save(); c.globalAlpha = plA; c.fillStyle = INK; c.beginPath(); c.arc(p[0], p[1], 2.2, 0, 6.2832); c.fill(); c.restore();
        drawLabel(c, pl.name, p[0] + 6, p[1] + 3, { size: 10.5, italic: true, caps: false, fill: "#4a3a22", alpha: plA, align: "left", weight: "500" });
      });
      // colony watermark in the colony view
      const focus = view.focus || view.player || null;
      const wm = smooth01(2.2, 3.4, zr) * (1 - smooth01(20, 50, zr));
      if (wm > 0.03 && focus) {
        const col = T13.colonyById[focus], lb = col.label, p = sp(lb.lon, lb.lat, a);
        drawLabel(c, col.name, p[0], p[1], { size: clamp(26 + zr * 1.2, 26, 56), spacing: 14, rot: lb.rot, fill: "rgba(70,45,20,0.5)", halo: "rgba(250,240,205,0.35)", alpha: wm * 0.55, weight: "500" });
      }
    }

    // Towns on the map: a little symbol sized by population, named when there is room.
    function uiScale() { return clamp(Math.min(width, height) / 760, 0.6, 1); } // smaller symbols and labels on small screens
    function glyphSize(pop, zr) { return (12 + 5 * Math.sqrt(pop / 1000)) * clamp(Math.pow(Math.max(zr, 1) / 2.3, 0.28), 0.9, 1.8) * uiScale(); }
    let townBoxList = [];   // screen boxes of the town symbols and names in the last picture: markers.js keeps its badges off them
    function drawTowns(c, a, zr, level, detail) {
      const showAll = level >= 2;
      const placed = [];
      townBoxList = [];
      const list = T13.TOWNS.slice().sort(function (p, q) { return (view.pops[q.id] || q.pop) - (view.pops[p.id] || p.pop); });
      const baseA = 1;
      list.forEach(function (t) {
        const col = T13.colonyById[t.colony];
        const isCap = col.capital === t.id;
        if (!showAll && !isCap) return;
        if (!townShown(t)) return; // hidden by the fog
        const p = townWorld[t.id], x = a.x + (p.x - cam.x) * cam.z, y = a.y + (p.y - cam.y) * cam.z;
        if (!visible(x, y, 60)) return;
        const vis = visOf(t.colony), realPop = view.pops[t.id] || t.pop, cls = T13.sizeClass(realPop);
        // unless we have seen the colony, only a rough size class is used (small, middling or large), never the real number
        const pop = vis === "seen" ? realPop : { small: 400, middling: 2800, large: 9000 }[cls];
        const dAlpha = detail.alpha[t.id] || 0;
        const size = vis !== "seen" ? ({ small: 12, middling: 18, large: 25 }[cls] * uiScale() * (showAll ? 1 : 0.8)) : showAll ? glyphSize(pop, zr) : (9 + 2.8 * Math.sqrt(pop / 1000)) * uiScale();
        const sel = view.selected && view.selected.type === "town" && view.selected.id === t.id;
        const hov = view.hover && view.hover.type === "town" && view.hover.id === t.id;
        const fade = showAll ? smooth01(1.7, 2.3, zr) : 1;
        const dim = view.focus && view.focus !== t.colony ? 0.5 : 1; // towns of colonies that are not in focus fade too
        const al = baseA * (1 - dAlpha) * dim * (showAll || isCap ? 1 : fade);
        if (al > 0.02) {
          c.save(); c.globalAlpha = al;
          Town.drawGlyph(c, x, y, size, t, pop, { selected: sel, hover: hov, capital: isCap });
          c.restore();
          townBoxList.push({ id: t.id, part: "glyph", l: x - size * 0.6, t: y - size * 0.6, r: x + size * 0.6, b: y + size * 0.55 });
          // name, placed where it does not collide with one already placed
          const fs = (showAll ? clamp(11 + zr * 0.16, 11, 14.5) : 9.5) * Math.max(0.82, uiScale());
          const tw = textWidth(c, t.name, fs, true);
          const r = size * 0.58 + 3;
          const spots = [[0, r + fs * 0.85, "center"], [r + 3, fs * 0.3, "left"], [-r - 3, fs * 0.3, "right"], [0, -r - 3, "center"]];
          for (let i = 0; i < spots.length; i++) {
            const s = spots[i];
            const bx = s[2] === "center" ? x - tw / 2 : s[2] === "left" ? x + s[0] : x + s[0] - tw, by = y + s[1] - fs;
            const box = [bx - 2, by - 1, bx + tw + 2, by + fs + 3];
            let clash = false;
            for (let k = 0; k < placed.length && !clash; k++) { const q = placed[k]; clash = !(box[2] < q[0] || box[0] > q[2] || box[3] < q[1] || box[1] > q[3]); }
            if (clash) continue;
            placed.push(box);
            townBoxList.push({ id: t.id, part: "name", l: box[0], t: box[1], r: box[2], b: box[3] });
            drawLabel(c, t.name, s[2] === "center" ? x : s[2] === "left" ? x + s[0] : x + s[0], y + s[1], { size: fs, italic: true, caps: false, fill: sel ? "#5a3a05" : "#2d2418", align: s[2], alpha: al * (isCap ? 1 : 0.95), weight: isCap ? "700" : "600", halo: "rgba(244,234,200,0.85)", haloWidth: 3.2 });
            break;
          }
          // the capital's gold star beside its symbol
          if (isCap) { c.save(); c.globalAlpha = al; c.fillStyle = "#f2c230"; c.strokeStyle = "#2d2418"; c.lineWidth = 1.3; star(c, x + size * 0.52, y - size * 0.55, showAll ? 7.5 : 5.6, showAll ? 3.2 : 2.4, 5); c.fill(); c.stroke(); c.restore(); }
        }
      });
    }
    function star(c, x, y, r1, r2, n) { c.beginPath(); for (let i = 0; i < n * 2; i++) { const a = -Math.PI / 2 + i * Math.PI / n, r = i % 2 ? r2 : r1; c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } c.closePath(); }

    // ---- Town detail (street level) ------------------------------------------------------------------------------------------
    // Which towns are close enough to draw in detail, and does one cover the whole screen?
    function townDetails(a) {
      const res = { alpha: {}, list: [], cover: false, focus: null };
      const s = cam.z / METRES_PER_UNIT; // pixels per metre
      if (s < 0.05) return res;
      const am = clamp((s - 0.05) / 0.07, 0, 1);
      let bestD = 1e9, building = 0;
      T13.TOWNS.forEach(function (t) {
        const p = townWorld[t.id], x = a.x + (p.x - cam.x) * cam.z, y = a.y + (p.y - cam.y) * cam.z;
        if (visOf(t.colony) !== "seen") return; // no street view for places we have only heard about
        const R = Town.R_MAX * s;
        if (x < -R || x > width + R || y < -R || y > height + R) return;
        // Making a town's plan takes a moment, so build at most one new one per picture; the next picture builds the next.
        if (!Town.planFor(t, T13.colonyById[t.colony], true)) {
          if (building >= 1) { res.pending = true; return; }
          building++; res.pending = true;
        }
        res.alpha[t.id] = am; res.list.push({ town: t, x: x, y: y });
        const d = Math.hypot(x - a.x, y - a.y);
        if (d < bestD) { bestD = d; res.focus = t; res.focusPos = { x: x, y: y }; }
        const Rg = Town.R_MAX * 0.9 * s;
        if (am >= 1 && [[0, 0], [width, 0], [width, height], [0, height]].every(function (cc) { return Math.hypot(cc[0] - x, cc[1] - y) < Rg; })) res.cover = true;
      });
      res.s = s;
      return res;
    }
    // The town's fixed extras (t.buildings) plus whatever the player has built there (view.built[town id] = { shipyards: 1 ... }).
    function withBuilt(t) {
      const b = view.built && view.built[t.id];
      if (!b || !Object.keys(b).length) return t.buildings;
      return Object.assign({}, t.buildings || {}, { built: b });
    }
    // Lots show once the street view is big enough to click buildings (the same zoom that allows picking), and only for towns you may see.
    function lotsShown(detail, t) { return detail.s >= 0.12 && (detail.alpha[t.id] || 0) >= 0.9; }
    // view.lotFit (set by markers.js): per town, the kinds of building you can put there. Towns not listed show no empty lot.
    function lotsOf(plan, sl, t) { return Town.lots(plan, sl, view.lotFit ? view.lotFit[t.id] || {} : undefined); }
    // The lots and your buildings of the town in the middle of a street view, in screen pixels: { town, list: [{ sector, built, x, y }] }.
    function lotsOnScreen() {
      const detail = townDetails(anchor()), t = detail.focus;
      if (!t || levelOf(cam.z) !== 3 || !lotsShown(detail, t)) return null;
      const plan = Town.planFor(t, T13.colonyById[t.colony], true);
      if (!plan) return null;
      const sl = Town.slice(plan, view.pops[t.id] || t.pop, withBuilt(t)), s = detail.s, ct = Math.cos(plan.theta), st = Math.sin(plan.theta), list = [], seen = {};
      function add(sector, built, u, v) { seen[sector] = 1; list.push({ sector: sector, built: built, x: detail.focusPos.x + (u * ct - v * st) * s, y: detail.focusPos.y + (u * st + v * ct) * s - 1.5 * s }); }
      sl.specials.forEach(function (sp) { if (sp.built && sp.sector && !seen[sp.sector]) add(sp.sector, true, sp.u, sp.kind === "wharf" ? sp.shoreV : sp.v); });
      lotsOf(plan, sl, t).forEach(function (l) { if (!seen[l.sector]) add(l.sector, false, l.u, l.v); });
      return { town: t.id, list: list, sign: detail.s >= 0.18 ? signRect(t) : null };
    }
    // Where the town's name sign is drawn (drawTownBanner), so the build-here pins can keep off it.
    function signSize(t) {
      const pop = view.pops[t.id] || t.pop;
      const sub = T13.colonyById[t.colony].name + "  ·  about " + (Math.round(pop / 10) * 10).toLocaleString("en-US") + " people";
      ctx.save();
      ctx.font = "700 21px " + FONT; const w1 = ctx.measureText(t.name).width; ctx.font = "italic 13px " + FONT; const w2 = ctx.measureText(sub).width;
      ctx.restore();
      return { sub: sub, w: Math.max(w1, w2) + 56, h: 56 };
    }
    function signRect(t) {
      const z = signSize(t), cx = anchor().x, y = insets.t + 22;
      return { l: cx - z.w / 2 - 12, r: cx + z.w / 2 + 12, t: y, b: y + z.h };
    }
    // POINTING AT A GOOD (chunk 5): the map dims, the towns that make it stay bright with how much each adds a year, and gold roads run to the port.
    // Drawn over the finished picture, so it never repaints the map.
    function drawGoodGlow() {
      const gg = view.goodGlow;
      if (!gg || view.titleMode) return;
      const spot = function (id) { const w = townWorld[id]; return w ? toScreen(w.x, w.y) : null; };
      const lit = gg.towns.map(function (t) { return { p: spot(t.id), units: t.units, id: t.id }; }).filter(function (t) { return t.p; });
      const port = gg.port ? spot(gg.port) : null, R = 24;
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = "rgba(8,14,28,0.5)"; ctx.fillRect(0, 0, width, height);
      if (lit.length) {                 // the lit towns show through the shade
        ctx.save(); ctx.beginPath();
        lit.forEach(function (t) { ctx.moveTo(t.p[0] + R, t.p[1]); ctx.arc(t.p[0], t.p[1], R, 0, 6.2832); });
        ctx.clip(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(baseCanvas, 0, 0); ctx.restore();
      }
      if (port) {                       // the way to market
        ctx.strokeStyle = "#f2c755"; ctx.lineWidth = 3; ctx.setLineDash([7, 5]); ctx.lineCap = "round";
        lit.forEach(function (t) { const dx = port[0] - t.p[0], dy = port[1] - t.p[1], d = Math.hypot(dx, dy); if (d < R * 2) return; ctx.beginPath(); ctx.moveTo(t.p[0] + dx * R / d, t.p[1] + dy * R / d); ctx.lineTo(port[0] - dx * R / d, port[1] - dy * R / d); ctx.stroke(); });
        ctx.setLineDash([]);
      }
      const pill = function (x, y, words) {
        ctx.font = "bold 15px " + FONT; const w = ctx.measureText(words).width + 36, h = 26;
        ctx.beginPath(); const l = x - w / 2, t = y - h / 2, r = h / 2;
        ctx.moveTo(l + r, t); ctx.arcTo(l + w, t, l + w, t + h, r); ctx.arcTo(l + w, t + h, l, t + h, r); ctx.arcTo(l, t + h, l, t, r); ctx.arcTo(l, t, l + w, t, r); ctx.closePath();
        ctx.fillStyle = "#131d31"; ctx.fill(); ctx.lineWidth = 1.6; ctx.strokeStyle = "#e0bd65"; ctx.stroke();
        if (typeof DolArt !== "undefined") DolArt.draw(ctx, gg.good, l + 5, t + 3, 20);
        ctx.fillStyle = "#f7ead0"; ctx.textAlign = "left"; ctx.textBaseline = "middle"; ctx.fillText(words, l + 29, y + 1);
      };
      lit.forEach(function (t) {
        ctx.beginPath(); ctx.arc(t.p[0], t.p[1], R, 0, 6.2832); ctx.lineWidth = 3; ctx.strokeStyle = "#ffd766"; ctx.stroke();
        pill(t.p[0], t.p[1] - R - 12, "+" + t.units);
      });
      pill((insets.l + width - insets.r) / 2, insets.t + 22, gg.total > 0.05 ? gg.name + ": +" + gg.total + " a year" : "No town makes " + gg.name);
      ctx.restore();
    }
    function drawHoverOverlay() {
      const h = view.hover;
      if (!h || (h.type !== "building" && h.type !== "lot")) return;
      const detail = townDetails(anchor()), d = detail.list.filter(function (e) { return e.town.id === h.town; })[0];
      if (!d || !lotsShown(detail, d.town)) return;
      const plan = Town.planFor(d.town, T13.colonyById[d.town.colony], true);
      if (!plan) return;
      const sl = Town.slice(plan, view.pops[d.town.id] || d.town.pop, withBuilt(d.town));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      lotsOf(plan, sl, d.town);
      Town.drawOverlay(ctx, plan, sl, { x: d.x, y: d.y, s: detail.s, hoverOrder: h.type === "building" ? h.order : null, hoverLot: h.type === "lot" ? h.sector : null });
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    }
    function drawTownDetails(c, detail) {
      if (!detail.list.length) return;
      detail.list.forEach(function (d) {
        const t = d.town, colony = T13.colonyById[t.colony];
        const plan = Town.planFor(t, colony), pop = view.pops[t.id] || t.pop;
        const sl = Town.slice(plan, pop, withBuilt(t));
        // Hovering a building or lot is drawn on top of the finished picture (drawHoverOverlay), so it never repaints the whole map.
        Town.draw(c, plan, sl, { x: d.x, y: d.y, s: detail.s, W: width, H: height, alpha: detail.alpha[t.id], lots: lotsShown(detail, t) ? lotsOf(plan, sl, t) : null });
      });
    }
    function drawTownBanner(c, detail) {
      if (!detail.focus && cam.z / METRES_PER_UNIT >= 0.09) { // zoomed far into a place hidden by the fog: show a parchment "rumours only" card
        const a = anchor(), cxw = cam.x, cyw = cam.y;
        let near = null, bd = 0.03;
        T13.TOWNS.forEach(function (t) { if (visOf(t.colony) === "seen" || !townShown(t)) return; const p = townWorld[t.id], d = Math.hypot(p.x - cxw, p.y - cyw); if (d < bd) { bd = d; near = t; } });
        if (near) {
          const info = T13.townInfo(near.id, visOf(near.colony), view.pops[near.id]);
          c.save();
          const w = 430, h = 96, x = a.x - w / 2, y = insets.t + 24;
          ribbon(c, x, y, w, h);
          c.textAlign = "center"; c.textBaseline = "alphabetic"; c.fillStyle = INK;
          c.font = "700 20px " + FONT; c.fillText(info.name + (info.size ? " \u00b7 a " + info.size + " place" : ""), a.x, y + 30);
          c.fillStyle = INK_SOFT; c.font = "italic 13px " + FONT;
          wrapText(c, T13.FOG_CARD, a.x, y + 52, w - 50, 17);
          c.restore();
        }
        return;
      }
      if (!detail.focus || detail.s < 0.18) return;
      const t = detail.focus, al = clamp((detail.s - 0.18) / 0.25, 0, 1);
      const cx = anchor().x, y = insets.t + 22;
      c.save(); c.globalAlpha = al;
      const title = t.name, z = signSize(t), sub = z.sub, w = z.w, h = z.h;
      ribbon(c, cx - w / 2, y, w, h);
      c.textAlign = "center"; c.textBaseline = "alphabetic"; c.fillStyle = INK; c.font = "700 21px " + FONT; c.fillText(title, cx, y + 26);
      c.fillStyle = INK_SOFT; c.font = "italic 13px " + FONT; c.fillText(sub, cx, y + 44);
      c.restore();
    }
    function wrapText(c, text, x, y, maxW, lineH) {
      const words = text.split(" "); let line = "";
      words.forEach(function (w) { const test = line ? line + " " + w : w; if (c.measureText(test).width > maxW && line) { c.fillText(line, x, y); line = w; y += lineH; } else line = test; });
      if (line) c.fillText(line, x, y);
    }
    function ribbon(c, x, y, w, h) {
      c.save();
      c.shadowColor = "rgba(0,0,0,0.35)"; c.shadowBlur = 10; c.shadowOffsetY = 3;
      c.fillStyle = "#f1e5c0"; c.beginPath(); c.moveTo(x, y); c.lineTo(x + w, y); c.lineTo(x + w + 12, y + h / 2); c.lineTo(x + w, y + h); c.lineTo(x, y + h); c.lineTo(x - 12, y + h / 2); c.closePath(); c.fill();
      c.shadowColor = "transparent";
      c.strokeStyle = "#8a6a2e"; c.lineWidth = 2; c.stroke();
      c.strokeStyle = "rgba(138,106,46,0.6)"; c.lineWidth = 1; c.beginPath(); c.moveTo(x + 5, y + 5); c.lineTo(x + w - 5, y + 5); c.lineTo(x + w - 5, y + h - 5); c.lineTo(x + 5, y + h - 5); c.closePath(); c.stroke();
      c.restore();
    }

    // ---- 8. Decorations: title cartouche, compass rose, scale bar, frame --------------------------------------------------------
    function drawDecorations(c, a, zr, level, detail) {
      const al = 1 - smooth01(2000, 7000, cam.z);
      if (al <= 0.02) return;
      c.save(); c.globalAlpha = al;
      const compact = height < 520 || width < 700;
      // The "Thirteen Colonies" cartouche belongs to the title screen only: in play it sat on top of the colony's land.
      const cw = compact ? 230 : 300, ch = compact ? 46 : 70, cx = 16, cy = insets.t + 12;
      if (view.titleMode) {
      c.save();
      c.shadowColor = "rgba(0,0,0,0.3)"; c.shadowBlur = 9; c.shadowOffsetY = 3;
      c.fillStyle = "#f2e6c2";
      c.beginPath(); c.roundRect ? c.roundRect(cx, cy, cw, ch, 9) : c.rect(cx, cy, cw, ch); c.fill();
      c.restore();
      c.strokeStyle = "#7d5a24"; c.lineWidth = 2.2; c.beginPath(); c.roundRect ? c.roundRect(cx, cy, cw, ch, 9) : c.rect(cx, cy, cw, ch); c.stroke();
      c.strokeStyle = "rgba(125,90,36,0.7)"; c.lineWidth = 1; c.beginPath(); c.roundRect ? c.roundRect(cx + 5, cy + 5, cw - 10, ch - 10, 5) : c.rect(cx + 5, cy + 5, cw - 10, ch - 10); c.stroke();
      [[cx + 5, cy + 5], [cx + cw - 5, cy + 5], [cx + 5, cy + ch - 5], [cx + cw - 5, cy + ch - 5]].forEach(function (p) { c.fillStyle = "#b8862b"; c.beginPath(); c.arc(p[0], p[1], 2.6, 0, 6.2832); c.fill(); });
      drawLabel(c, "The Thirteen Colonies", cx + cw / 2, cy + (compact ? 24 : 30), { size: compact ? 14 : 18, spacing: 1.6, halo: false, fill: "#2d2418" });
      if (!compact) drawLabel(c, "1763", cx + cw / 2, cy + 55, { size: 15, spacing: 8, halo: false, fill: "#7d5a24", weight: "600" });
      else drawLabel(c, "1763", cx + cw / 2, cy + 39, { size: 10, spacing: 5, halo: false, fill: "#7d5a24" });
      }
      // compass rose and scale bar (bottom-left)
      if (!compact) { drawCompass(c, width - 84, height - 218, 46); } // bottom right, over the Atlantic, so it never hides West Florida
      drawScale(c, compact ? 20 : 24, height - (compact ? 56 : 62));
      c.restore();
    }
    function drawCompass(c, x, y, R) {
      c.save(); c.translate(x, y);
      c.globalAlpha *= 0.92;
      c.fillStyle = "rgba(244,234,200,0.55)"; c.beginPath(); c.arc(0, 0, R + 8, 0, 6.2832); c.fill();
      c.strokeStyle = "#5a432a"; c.lineWidth = 1.2; c.beginPath(); c.arc(0, 0, R, 0, 6.2832); c.stroke();
      c.lineWidth = 0.7; c.beginPath(); c.arc(0, 0, R * 0.72, 0, 6.2832); c.stroke();
      for (let i = 0; i < 16; i++) {
        const ang = i * Math.PI / 8 - Math.PI / 2, long = i % 4 === 0 ? 1 : i % 2 === 0 ? 0.72 : 0.5, w = 0.1;
        const tip = R * 1.0 * long + (i % 4 === 0 ? 4 : 0);
        for (let side = -1; side <= 1; side += 2) {
          c.fillStyle = side < 0 ? "#2d2418" : "#e7d8a8"; c.strokeStyle = "#2d2418"; c.lineWidth = 0.7;
          c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(ang) * tip, Math.sin(ang) * tip); c.lineTo(Math.cos(ang + side * w * 1.8) * R * 0.2, Math.sin(ang + side * w * 1.8) * R * 0.2); c.closePath(); c.fill(); c.stroke();
        }
      }
      c.fillStyle = "#a82a22"; c.beginPath(); c.moveTo(0, -R - 12); c.lineTo(5, -R - 2); c.lineTo(-5, -R - 2); c.closePath(); c.fill();
      drawLabel(c, "N", 0, -R - 16, { size: 13, halo: "rgba(244,234,200,0.8)", weight: "700" });
      c.restore();
    }
    function drawScale(c, x, y) {
      // 1 degree of latitude is about 69 miles; show a bar of a round number of miles (or feet when very close).
      const pxPerMile = cam.z / 69;
      let units = "miles", per = pxPerMile;
      if (pxPerMile > 60) { units = "feet"; per = pxPerMile / 5280; }
      const nice = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000];
      let pick = nice[0];
      for (let i = 0; i < nice.length; i++) if (nice[i] * per <= 170) pick = nice[i];
      const w = pick * per;
      c.save(); c.strokeStyle = INK; c.fillStyle = INK; c.lineWidth = 1.5;
      c.fillStyle = "rgba(244,234,200,0.6)"; c.fillRect(x - 6, y - 16, w + 70, 30);
      c.fillStyle = INK; c.fillRect(x, y - 3, w / 2, 4); c.strokeRect(x, y - 3, w, 4);
      c.beginPath(); c.moveTo(x, y - 7); c.lineTo(x, y + 4); c.moveTo(x + w, y - 7); c.lineTo(x + w, y + 4); c.stroke();
      c.font = "italic 600 11px " + FONT; c.textBaseline = "alphabetic"; c.textAlign = "left"; c.fillText(pick.toLocaleString("en-US") + " " + units, x + w + 8, y + 3);
      c.restore();
    }
    function drawFrame(c) {
      if (!vignette || vignette.w !== width || vignette.h !== height) {
        const g = c.createRadialGradient(width / 2, height / 2, Math.min(width, height) * 0.45, width / 2, height / 2, Math.hypot(width, height) * 0.62);
        g.addColorStop(0, "rgba(30,18,5,0)"); g.addColorStop(1, "rgba(30,18,5,0.42)");
        vignette = { w: width, h: height, g: g };
      }
      c.fillStyle = vignette.g; c.fillRect(0, 0, width, height);
      c.strokeStyle = "rgba(60,40,15,0.85)"; c.lineWidth = 2.4; c.strokeRect(6, 6, width - 12, height - 12);
      c.strokeStyle = "rgba(60,40,15,0.6)"; c.lineWidth = 0.9; c.strokeRect(11, 11, width - 22, height - 22);
    }

    // ---- 9. Picking: what is under a screen point? ----------------------------------------------------------------------------------
    // touch: true makes hit areas bigger (a fingertip needs about 44 pixels).
    function pick(sx, sy, touch) {
      const a = anchor(), zr = cam.z / zFit, level = levelOf(cam.z), showAll = level >= 2;
      // street level: a building under the pointer?
      const detail = townDetails(a);
      if (detail.focus && detail.s >= 0.12 && (detail.alpha[detail.focus.id] || 0) >= 0.9) {
        const t = detail.focus, plan = Town.planFor(t, T13.colonyById[t.colony], true);
        if (plan) {
          const sl = Town.slice(plan, view.pops[t.id] || t.pop, withBuilt(t)), s = detail.s, ct = Math.cos(plan.theta), st = Math.sin(plan.theta);
          const dx = (sx - detail.focusPos.x) / s, dy = (sy - detail.focusPos.y) / s, u = dx * ct + dy * st, v = -dx * st + dy * ct;
          const pad = Math.max(2, (touch ? 22 : 10) / s), lift = 2.2; // buildings are drawn a little "up the screen", so allow for that
          const up = [-st, -ct];
          const lots = lotsOf(plan, sl, t);
          for (let i = 0; i < lots.length; i++) {   // empty lots first: they never overlap a building
            const lt = lots[i], lu = u - up[0] * 1.5, lv = v - up[1] * 1.5;
            if (Math.abs(lu - lt.u) <= lt.w / 2 + pad * 0.5 && Math.abs(lv - lt.v) <= lt.d / 2 + pad * 0.5) return { type: "lot", id: t.id + ":lot:" + lt.sector, town: t.id, sector: lt.sector, kind: lt.kind, name: "Empty lot: build here" };
          }
          for (let i = sl.specials.length - 1; i >= 0; i--) {
            const sp = sl.specials[i];
            const lu = u - up[0] * lift, lv = v - up[1] * lift;
            const hw = sp.w / 2 + pad, hd = (sp.kind === "wharf" ? sp.len / 2 + 4 : sp.d / 2) + pad, cvv = sp.kind === "wharf" ? sp.shoreV - 6 + (sp.len + 6) / 2 : sp.v;
            if (Math.abs(lu - sp.u) <= hw && Math.abs(lv - cvv) <= hd) {
              const info = T13.BUILDING_INFO[sp.kind] || ["Building", ""];
              return { type: "building", id: t.id + ":" + sp.order, town: t.id, kind: sp.kind, order: sp.order, sector: sp.sector || null, name: sp.sector ? (sp.tierName || Town.BUILT_NAMES[sp.sector]) : sp.kind === "notable" ? (T13.NOTABLE[t.id] || info[0]) : info[0] };
            }
          }
        }
      }
      let best = null, bd = 1e9;
      T13.TOWNS.forEach(function (t) {
        const col = T13.colonyById[t.colony];
        if (!showAll && col.capital !== t.id) return;
        if (!townShown(t)) return;
        const p = townWorld[t.id], x = a.x + (p.x - cam.x) * cam.z, y = a.y + (p.y - cam.y) * cam.z;
        const pop = view.pops[t.id] || t.pop, rad = Math.max(touch ? 26 : 16, (showAll ? glyphSize(pop, zr) : 16) * 0.62 + 6);
        const d = Math.hypot(x - sx, y - sy);
        if (d < rad && d < bd) { bd = d; best = t.id; }
      });
      if (best) return { type: "town", id: best };
      if (detail.focus && detail.s >= 0.12 && (detail.alpha[detail.focus.id] || 0) >= 0.9) return { type: "town", id: detail.focus.id }; // empty ground inside a town view
      const w = toWorldXY(sx, sy), l = proj.inv(w[0], w[1]);
      for (let i = 0; i < GEO.islands.length; i++) if (GEO.pointInRing(l[0], l[1], GEO.islands[i].ring)) { const isl = GEO.islands[i]; return T13.colonyById[isl.colony] ? { type: "colony", id: isl.colony } : { type: "neighbour", id: isl.colony }; }
      const id = GEO.regionAt(l[0], l[1]);
      if (id) return T13.colonyById[id] ? { type: "colony", id: id } : { type: "neighbour", id: id };
      if (GEO.pointInRing(l[0], l[1], GEO.continent)) return { type: "reserve", id: "reserve" };
      return null;
    }

    // ---- 10. Frame loop and public API -----------------------------------------------------------------------------------------------
    function baseKey() {
      return [width, height, dpr, cam.x.toFixed(7), cam.y.toFixed(7), cam.z.toFixed(4), insets.l | 0, insets.r | 0, insets.t | 0, insets.b | 0, view.version,
        view.selected ? view.selected.type + view.selected.id : "", view.hover && view.hover.type !== "building" && view.hover.type !== "lot" ? view.hover.type + view.hover.id : "", view.player || "", view.focus || "", view.titleMode ? 1 : 0, lowQ ? 1 : 0, fogK.toFixed(2), fogDrift.toFixed(2)].join("|");
    }
    function frame(now) {
      rafId = 0;
      let more = false;
      more = tickAnim(now) || more;
      more = tickGlide() || more;
      more = tickZoom() || more;
      lowQ = more || !!view.dragging; // the last frame of a motion (more = false) is drawn in full quality
      draw();
      if (more) requestDraw();
    }
    function draw() {
      if (!width) return;
      const key = baseKey();
      if (key !== lastBaseKey) { const t0 = performance.now(); renderBase(); lastBaseKey = key; document.body.dataset.renderMs = (performance.now() - t0).toFixed(1); }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(baseCanvas, 0, 0);
      drawHoverOverlay();
      drawGoodGlow();
      document.body.dataset.state = view.titleMode ? "title" : "map";
      // Tell anything floating over the map (town badges) that the camera moved: only when it really did, so no constant loop.
      const camKey = [cam.x, cam.y, cam.z, width, height, insets.l, insets.r, insets.t, insets.b].join("|");
      if (camKey !== lastCamKey) { lastCamKey = camKey; cameraListeners.slice().forEach(function (fn) { try { fn(); } catch (e) { if (window.console) console.error(e); } }); }
      const info = levelOf(cam.z) + "|" + nearestColonyToCenter();
      if (info !== lastLevelInfo) { lastLevelInfo = info; if (options.onViewChange) options.onViewChange(levelOf(cam.z), nearestColonyToCenter()); }
    }
    function requestDraw() { if (!rafId) rafId = requestAnimationFrame(frame); }
    function invalidate() { lastBaseKey = ""; requestDraw(); }

    function resize() {
      const r = canvas.getBoundingClientRect();
      const nw = Math.max(200, Math.round(r.width)), nh = Math.max(200, Math.round(r.height)), nd = Math.min(2, window.devicePixelRatio || 1);
      if (nw === width && nh === height && nd === dpr) return;
      const before = zFit;
      width = nw; height = nh; dpr = nd;
      canvas.width = Math.round(width * dpr); canvas.height = Math.round(height * dpr);
      baseCanvas.width = canvas.width; baseCanvas.height = canvas.height;
      vignette = null;
      computeFit();
      if (before && before !== zFit) cam.z = clamp(cam.z * zFit / before, zFit, MAX_ZOOM);
      clampCam(cam);
      invalidate();
    }

    const api = {
      cam: cam, view: view,
      resize: resize, requestDraw: requestDraw, invalidate: invalidate,
      get zFit() { return zFit; },
      level: function () { return levelOf(cam.z); },
      screenToWorld: toWorldXY, worldToScreen: toScreen,
      pick: pick,
      setInsets: function (ins) { // change the usable area without moving the map on the screen
        const a0 = anchor(); insets = { l: ins.l || 0, r: ins.r || 0, t: ins.t || 0, b: ins.b || 0 };
        const a1 = anchor(); cam.x += (a1.x - a0.x) / cam.z; cam.y += (a1.y - a0.y) / cam.z;
        computeFit();
        invalidate();
      },
      fitAllTarget: frameTarget, limitTarget: computeFit,
      // Fade the fog in or out over `ms` milliseconds (and let the clouds drift a little meanwhile). Runs at about 10 frames a second, then stops.
      fadeFog: function (to, ms, done) {
        const from = to > 0.5 ? 0 : fogK, start = performance.now();
        if (to > 0.5) fogK = 0;
        clearTimeout(fogTimer);
        const step = function () {
          const t = Math.min(1, (performance.now() - start) / ms);
          fogK = from + (to - from) * (t * t * (3 - 2 * t)); fogDrift = Math.min(3, (performance.now() - start) / 1000 * 1.2);
          invalidate();
          if (t < 1) fogTimer = setTimeout(step, 100); else { fogK = to; if (done) done(); invalidate(); }
        };
        step();
      },
      lotsOnScreen: lotsOnScreen,
      setGoodGlow: function (sources) { view.goodGlow = sources || null; requestDraw(); },   // the towns that make one good (chunk 5)
      limits: function () { const a = proj.inv(limits.x0, limits.y0), b = proj.inv(limits.x1, limits.y1); return { lon0: a[0], lon1: b[0], lat0: b[1], lat1: a[1] }; }, // the box the camera must stay inside
      colonyTarget: colonyTarget, townTarget: townTarget,
      flyTo: flyTo,
      goColony: function (id, instant) { flyTo(colonyTarget(id), ANIM_MS.short, instant, id); },
      // The colony the camera was last sent to and has not been moved from (still flying there, or sitting on it), else null.
      colonyFlown: function () { return flown && flown.colony && (anim || (Math.abs(cam.x - flown.x) < 2 && Math.abs(cam.y - flown.y) < 2 && Math.abs(cam.z / flown.z - 1) < 0.02)) ? flown.colony : null; },
      goTown: function (id, instant) { flyTo(townTarget(id), ANIM_MS.short, instant); },
      goAll: function (instant) { flyTo(frameTarget(), ANIM_MS.short, instant); },
      goLevel: function (level, colonyId, townId) {
        if (level === 1) { api.goAll(); return; }
        const col = colonyId || nearestColonyToCenter();
        if (level === 2) { flyTo(colonyTarget(col), ANIM_MS.short, false, col); return; }
        const tid = townId || nearestTownToCenter(null) || T13.colonyById[col].capital;
        flyTo(townTarget(tid), ANIM_MS.short);
      },
      nearestColony: nearestColonyToCenter,
      nearestTown: function () { return nearestTownToCenter(null); },
      panBy: function (dx, dy) { anim = null; glide = null; cam.x -= dx / cam.z; cam.y -= dy / cam.z; clampCam(cam); requestDraw(); },
      fling: function (vx, vy) { if (Math.hypot(vx, vy) > 1.2) { anim = null; glide = { vx: vx, vy: vy }; requestDraw(); } },
      zoomAt: function (sx, sy, factor) { anim = null; glide = null; zoomAtScreen(sx, sy, factor); },
      wheelZoom: function (sx, sy, logAmount) { // smooth: the zoom eases in over a few frames
        anim = null; glide = null;
        if (pendingZoom && Math.sign(pendingZoom.amount) === Math.sign(logAmount)) pendingZoom.amount += logAmount; else pendingZoom = { amount: logAmount, sx: sx, sy: sy };
        pendingZoom.sx = sx; pendingZoom.sy = sy;
        requestDraw();
      },
      stopMotion: function () { anim = null; glide = null; pendingZoom = null; },
      isAnimating: function () { return !!(anim || glide || pendingZoom); },
      setView: function (x, y, z) { cam.x = x; cam.y = y; cam.z = z; clampCam(cam); invalidate(); },
      benchmark: function (n) { // average milliseconds to paint the base layer (used by performance checks)
        renderBase(); bctx.getImageData(0, 0, 1, 1); const t0 = performance.now(); for (let i = 0; i < n; i++) { renderBase(); bctx.getImageData(0, 0, 1, 1); } return (performance.now() - t0) / n; // reading a pixel forces the drawing to really finish
      },
      townScreen: function (id) { const p = townWorld[id]; return toScreen(p.x, p.y); },
      townBoxes: function () { return townBoxList; },
      townWorldPos: function (id) { const p = townWorld[id]; return p ? { x: p.x, y: p.y } : null; },
      level3Zoom: LEVEL3_ZOOM,
      // onCamera(fn): fn() runs after a picture is drawn in which the camera (or the window) changed. Returns a function that stops it.
      onCamera: function (fn) { cameraListeners.push(fn); return function () { const i = cameraListeners.indexOf(fn); if (i >= 0) cameraListeners.splice(i, 1); }; },
    };
    return api;
  };
})();

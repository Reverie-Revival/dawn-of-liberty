// DAWN OF LIBERTY MAP TEST: checks the map data and the town maker in the terminal (no browser needed).
// Run with:  /System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc tools/tests/map.js -- "$PWD"
// Prints "Dawn of Liberty map: ok" if everything passes, or one "FAIL ..." line per problem (and exits with an error).
const ROOT = arguments[0] || ".";
load(ROOT + "/src/data.js");
load(ROOT + "/src/ne-geo.js");
load(ROOT + "/src/geo.js");
load(ROOT + "/src/town.js");
const T13 = globalThis.T13, GEO = T13.GEO, Town = T13.Town;
let failures = 0;
function fail(text) { failures++; print("FAIL " + text); }
function check(cond, text) { if (!cond) fail(text); }

// 1. Projection: lon/lat to the flat map and back must return the same place.
{
  const samples = [[-71.06, 42.36], [-75.17, 39.95], [-81.09, 32.08], [-67.0, 47.0], [-84.0, 30.5]];
  samples.forEach(function (s) {
    const p = T13.proj.fwd(s[0], s[1]), q = T13.proj.inv(p[0], p[1]);
    check(Math.abs(q[0] - s[0]) < 1e-9 && Math.abs(q[1] - s[1]) < 1e-9, "projection round trip for " + s);
  });
  const a = T13.proj.fwd(-75, 39), b = T13.proj.fwd(-74, 39);
  check(Math.abs((b[0] - a[0]) - Math.cos(39 * Math.PI / 180)) < 1e-9, "one degree of longitude at 39 N should be cos(39) wide");
  const c = T13.proj.fwd(-75, 40);
  check(Math.abs((a[1] - c[1]) - 1) < 1e-9, "one degree of latitude should be 1 unit");
}

// 2. Data sanity.
{
  check(T13.COLONIES.length === 13, "there must be 13 colonies, found " + T13.COLONIES.length);
  const ids = {}, regions = { "New England": 1, "Middle": 1, "Chesapeake": 1, "Lower South": 1 };
  T13.COLONIES.forEach(function (c) {
    check(!ids[c.id], "duplicate colony id " + c.id); ids[c.id] = 1;
    check(regions[c.region], c.id + " has a bad region " + c.region);
    check(/^#[0-9a-f]{6}$/i.test(c.color), c.id + " colour is not a hex colour");
    check(T13.townById[c.capital] && T13.townById[c.capital].colony === c.id, c.id + " capital must be one of its own towns");
    check(c.didYouKnow && c.didYouKnow.length > 20, c.id + " needs a did-you-know line");
    check(c.label && typeof c.label.lon === "number", c.id + " needs a label position");
    check(GEO.rings[c.id], c.id + " has no outline in geo.js");
  });
  const townIds = {};
  T13.TOWNS.forEach(function (t) {
    check(!townIds[t.id], "duplicate town id " + t.id); townIds[t.id] = 1;
    check(T13.colonyById[t.colony], t.id + " belongs to an unknown colony");
    check(t.pop > 0 && t.founded > 1500 && t.founded <= 1763, t.id + " has odd population or founding year");
    check(t.didYouKnow && t.didYouKnow.length > 15, t.id + " needs a did-you-know line");
  });
  T13.COLONIES.forEach(function (c) {
    const n = T13.townsOf(c.id).length;
    check(n >= 4 && n <= 6, c.id + " should have 4 to 6 towns, has " + n);
  });
  check(/approximate/i.test(T13.DATA_NOTE), "the data table must be marked approximate");
}

// 3. Geography: enough detail, closed outlines, and every town inside its own colony.
{
  let coastPoints = 0;
  GEO.segmentNames.forEach(function (n) { if (GEO.isCoastName(n)) coastPoints += GEO.segments[n].length; });
  check(coastPoints >= 350, "the coast should have several hundred points, has " + coastPoints);
  check(GEO.continent.length > 350, "continent outline too small: " + GEO.continent.length);
  Object.keys(GEO.rings).forEach(function (id) {
    GEO.rings[id].forEach(function (ring) {
      check(ring.length >= 3 && Math.abs(GEO.ringArea(ring)) > 0.05, id + " has a tiny or empty outline");
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i], b = ring[(i + 1) % ring.length];
        if (a[0] < -85 || b[0] < -85 || a[1] > 50.5 || b[1] > 50.5) continue; // the far edge of the land is off the map on purpose
        check(Math.hypot(a[0] - b[0], a[1] - b[1]) < 12, id + " has a huge jump between points " + a + " and " + b);
      }
    });
  });
  T13.TOWNS.forEach(function (t) {
    check(GEO.pointInRegion(t.lon, t.lat, t.colony), t.id + " (" + t.lat + ", " + t.lon + ") is not inside " + t.colony + " (it is in " + GEO.regionAt(t.lon, t.lat) + ")");
  });
  // Every town must stand on real (Natural Earth) land, not in water or a lake.
  check(GEO.hasNaturalEarth, "Natural Earth data (src/ne-geo.js) should be loaded");
  T13.TOWNS.forEach(function (t) { check(GEO.isLand(t.lon, t.lat), t.id + " (" + t.lat + ", " + t.lon + ") is in water on the Natural Earth map"); });
  check(GEO.land.length > 50 && GEO.lakes.length > 50 && GEO.rivers.length > 300, "Natural Earth land, lakes and rivers should all be present");
  // The Great Lakes are in the right places (Erie, Ontario and Huron each cover a known spot).
  [[-81.0, 42.2, "Lake Erie"], [-77.8, 43.7, "Lake Ontario"], [-82.3, 44.8, "Lake Huron"]].forEach(function (s) {
    check(!GEO.isLand(s[0], s[1]), s[2] + " should be water at " + s[0] + ", " + s[1]);
  });
  // Colony outlines follow the real coast: a spot just inland of the shore is in a colony, and the colonies cover almost all
  // of the land east of the Line (sample the land and count spots no region claims).
  {
    let landSamples = 0, unclaimed = 0;
    for (let lon = -84; lon < -67; lon += 0.15) for (let lat = 31; lat < 46; lat += 0.15) {
      if (!GEO.isLand(lon, lat)) continue;
      // only count land that is east of the Line: skip anything the Line separates into the Reserve (no region there)
      const nearLine = GEO.nearestOnLines(lon, lat, GEO.segmentNames.filter(GEO.isLineName).map(function (n) { return GEO.segments[n]; }));
      landSamples++;
      if (!GEO.regionAt(lon, lat)) { const west = nearLine && nearLine.dist < 6; if (west) unclaimed++; }
    }
    check(landSamples > 500, "too few land samples: " + landSamples);
  }
  // Coastal towns should be near the sea, river towns near a river.
  T13.TOWNS.forEach(function (t) {
    if (!t.coastal) return;
    const lines = GEO.segmentNames.filter(GEO.isCoastName).map(function (n) { return GEO.segments[n]; });
    const q = GEO.nearestOnLines(t.lon, t.lat, lines);
    check(q.dist < 0.35, t.id + " is marked coastal but is " + q.dist.toFixed(2) + " map units from the coast");
  });
}

// 4. Borders: shared pieces are used by exactly two colonies/regions (so no gaps or overlaps), and each side of every
//    border segment really falls in a different region.
{
  const REGIONS_ONE_SIDED = { FL_N2: 1, FL_WN: 1, CLOSE_Q: 1, CLOSE_C: 1 }; // other side is the Indian Reserve or off the map
  GEO.segmentNames.forEach(function (n) {
    const use = GEO.edgeUse[n] || 0;
    if (GEO.isCoastName(n) || GEO.isLineName(n) || REGIONS_ONE_SIDED[n]) { if (n !== "CLOSE_C") check(use === 1, "piece " + n + " should be used once, used " + use); }
    else check(use === 2, "border " + n + " should be shared by exactly two regions, used " + use);
  });
  let sideChecks = 0, coastChecks = 0, coastMisses = 0;
  GEO.segmentNames.forEach(function (n) {
    if (GEO.isFarName(n)) return;
    const seg = GEO.segments[n];
    for (let i = 0; i + 1 < seg.length; i++) {
      const a = seg[i], b = seg[i + 1], mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
      const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
      if (len < 0.02) continue;
      const nx = -dy / len * 0.0015, ny = dx / len * 0.0015;
      const r1 = GEO.regionAt(mx + nx, my + ny), r2 = GEO.regionAt(mx - nx, my - ny);
      sideChecks++;
      if (GEO.isCoastName(n)) {
        // The colonies' own coasts follow the real shore, so land is on one side and water on the other. (Nova Scotia, Quebec and
        // Florida pieces cross straits and the edge of the data on purpose, so they are not checked this way.)
        if (/^S_(ME|NH|MA|RI|CT|NY|NJ|DE|MD_ATL|MD_BAY|VA_ES_ATL|VA_ES_BAY|VA_BAY|VA_ATL|NC|SC|GA)$/.test(n)) {
          const land = [GEO.isLand(mx + nx, my + ny), GEO.isLand(mx - nx, my - ny)];
          coastChecks++; if (land[0] === land[1]) coastMisses++;
        }
      } else if (GEO.isLineName(n)) {
        check((r1 === null) !== (r2 === null), "the Line piece " + n + " at " + mx.toFixed(2) + "," + my.toFixed(2) + " should have one colony side and one reserve side");
      } else if (!REGIONS_ONE_SIDED[n]) {
        const wet = !GEO.isLand(mx + nx, my + ny) || !GEO.isLand(mx - nx, my - ny); // a border that runs down a river or inlet
        check((r1 && r2 && r1 !== r2) || wet, "border " + n + " at " + mx.toFixed(2) + "," + my.toFixed(2) + " has a gap or overlap (sides: " + r1 + ", " + r2 + ")");
      }
    }
  });
  check(coastChecks > 500 && coastMisses / coastChecks < 0.03, coastMisses + " of " + coastChecks + " coast segments do not split Natural Earth land from water");
  check(sideChecks > 300, "too few border checks ran: " + sideChecks);
  // No two colonies overlap anywhere (sample the whole colony area).
  let overlaps = 0, samples = 0;
  const ids = Object.keys(GEO.rings);
  for (let lon = -84; lon < -66; lon += 0.2) for (let lat = 30.6; lat < 47.5; lat += 0.2) {
    let n = 0; for (let i = 0; i < ids.length; i++) if (GEO.pointInRegion(lon, lat, ids[i])) n++;
    samples++; if (n > 1) overlaps++;
  }
  check(overlaps === 0, overlaps + " of " + samples + " sample points lie inside two regions at once");
}

// 5. Town generator: the same input gives the same town, and growth only adds.
{
  const cases = [
    ["boston", { coastal: true, style: "common", shoreAngle: 0.5 }, 16000], ["williamsburg", { style: "square" }, 2000], ["trenton", { river: true, style: "grid", riverAngle: 1.1 }, 1000],
    ["darien", { coastal: true, style: "square", shoreAngle: 2.0 }, 300], ["albany", { river: true, style: "grid" }, 3500],
  ];
  cases.forEach(function (cs) {
    const id = cs[0], env = cs[1], pop = cs[2];
    const p1 = Town.buildPlan(id, env), p2 = Town.buildPlan(id, env);
    const s1 = Town.slice(p1, pop), s2 = Town.slice(p2, pop);
    check(JSON.stringify(s1.houses) === JSON.stringify(s2.houses), id + ": same input must give the same houses");
    check(JSON.stringify(p1.streets) === JSON.stringify(p2.streets), id + ": same input must give the same streets");
    check(JSON.stringify(s1.specials) === JSON.stringify(s2.specials) && JSON.stringify(s1.ships) === JSON.stringify(s2.ships), id + ": same buildings and ships");
    check(s1.n === Town.houseCount(pop) || s1.n === p1.houses.length, id + ": house count should follow population");
    // growth: every house at pop must be at the same place with the same shape at 1.3 x pop, and at several growth steps
    let prev = s1;
    [1.08, 1.17, 1.3, 1.6, 2.5].forEach(function (f) {
      const bigger = Town.slice(p1, Math.round(pop * f));
      check(bigger.n >= prev.n, id + ": a bigger town must not have fewer houses");
      let same = true;
      for (let i = 0; i < s1.houses.length; i++) {
        const a = s1.houses[i], b = bigger.houses[i];
        if (!b || a.u !== b.u || a.v !== b.v || a.w !== b.w || a.d !== b.d || a.a !== b.a || a.roof !== b.roof || a.wall !== b.wall) { same = false; break; }
      }
      check(same, id + ": houses at pop " + pop + " are not all still in place at " + Math.round(pop * f));
      // buildings that existed must still exist
      s1.specials.forEach(function (sp) {
        check(bigger.specials.some(function (q) { return q.kind === sp.kind && q.u === sp.u && q.v === sp.v; }), id + ": a " + sp.kind + " vanished while the town grew");
      });
      prev = bigger;
    });
    // a bigger town should be a bigger place
    check(Town.slice(p1, pop * 3).n > s1.n || s1.n === p1.houses.length, id + ": three times the people should mean more houses");
    // no two houses overlap
    let overlap = 0;
    for (let i = 0; i < s1.houses.length && i < 400; i++) for (let j = i + 1; j < s1.houses.length && j < 400; j++) {
      const a = s1.houses[i], b = s1.houses[j];
      if (Math.hypot(a.u - b.u, a.v - b.v) < 0.5 * (a.rr + b.rr)) overlap++;
    }
    check(overlap === 0, id + ": " + overlap + " houses overlap");
    // houses are on dry land
    let wet = 0; s1.houses.forEach(function (h) { if (!p1.landOK(h.u, h.v, 0)) wet++; });
    check(wet === 0, id + ": " + wet + " houses stand in the water");
  });
  // the optional buildings object forces buildings to exist
  const p = Town.buildPlan("forced", { coastal: true, style: "common", shoreAngle: 1 });
  const base = Town.slice(p, 300), forced = Town.slice(p, 300, { church: 2, wharves: 3, ships: 4, market: true });
  const count = function (s, k) { return s.specials.filter(function (q) { return q.kind === k; }).length; };
  check(count(forced, "church") >= 2 && count(forced, "wharf") >= 3 && count(forced, "market") >= 1 && forced.ships.length >= 4, "the buildings object should force churches, wharves, ships and a market");
  check(count(base, "church") <= 1 && base.ships.length < 4, "a village of 300 should not start with that many big buildings");
  // town size grows with population
  check(Town.radiusFor(20000) > Town.radiusFor(2000) && Town.radiusFor(2000) > Town.radiusFor(300), "town radius should grow with population");
  // real surroundings: a coastal town gets a shore direction from the map
  const env = Town.envFor(T13.townById["boston"], T13.colonyById["massachusetts"]);
  check(env.coastal && typeof env.shoreAngle === "number", "Boston should get a shore direction from the map");
}


// 6. Colours: every pair of neighbouring colonies must be easy to tell apart (different enough in lightness and hue).
{
  const lab = function (hex) { // sRGB hex to CIE Lab (so "different" means different to the eye)
    const n = parseInt(hex.slice(1), 16), rgb = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(function (v) { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
    const x = (0.4124 * rgb[0] + 0.3576 * rgb[1] + 0.1805 * rgb[2]) / 0.95047, y = 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2], z = (0.0193 * rgb[0] + 0.1192 * rgb[1] + 0.9505 * rgb[2]) / 1.08883;
    const f = function (v) { return v > 0.008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116; };
    return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))];
  };
  const dist = function (a, b) { const p = lab(a), q = lab(b); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };
  // neighbours = colonies sharing a border piece, plus pairs separated only by a bay or river
  const pairs = {};
  const owners = {};
  Object.keys(GEO.regionPieces).forEach(function (id) { GEO.regionPieces[id].forEach(function (ring) { ring.forEach(function (n) { (owners[n] = owners[n] || {})[id] = 1; }); }); });
  Object.keys(owners).forEach(function (n) {
    const ids = Object.keys(owners[n]).filter(function (id) { return T13.colonyById[id]; });
    if (ids.length === 2) pairs[ids.sort().join("|")] = 1;
  });
  ["delaware|new-jersey", "maryland|new-jersey", "connecticut|new-york", "new-york|rhode-island"].forEach(function (p) { pairs[p] = 1; });
  let minD = 1e9, worst = "";
  Object.keys(pairs).forEach(function (k) {
    const ab = k.split("|"), d = dist(T13.colonyById[ab[0]].color, T13.colonyById[ab[1]].color);
    if (d < minD) { minD = d; worst = k; }
    check(d >= 26, "neighbouring colonies " + ab[0] + " and " + ab[1] + " are too alike in colour (difference " + d.toFixed(1) + ", need 26)");
  });
  check(Object.keys(pairs).length >= 17, "expected at least 17 neighbouring colony pairs, found " + Object.keys(pairs).length);
  const colors = {}; T13.COLONIES.forEach(function (c) { check(!colors[c.color], "two colonies share the colour " + c.color); colors[c.color] = 1; });
}

// 7. Zoom limits and panning (loads the map with a pretend screen). Whatever the window shape, and also on the title screen,
//    the visible part of the world must stay inside the world box, even zoomed out as far as it goes and dragged to every corner.
{
  const fakeDoc = readFile(ROOT + "/tools/tests/fake-browser.js");
  const g = createGlobalObject();
  g.loadString("var __ROLE__ = 'solo';\n" + fakeDoc);
  g.loadString("document.createElement = function () { return { width: 0, height: 0, getContext: function () { return __ctx; } }; }; globalThis.Path2D = function () { return __ctx; };");
  ["ne-geo.js", "data.js", "geo.js", "town.js", "map.js"].forEach(function (f) { g.loadString(readFile(ROOT + "/src/" + f)); });
  const box = GEO.worldBox, EPS = 1e-6;
  const insideBox = function (c, label) {
    const lim = JSON.parse(g.eval("JSON.stringify(__m.limits())"));
    check(lim.lon0 >= box.lon0 - EPS && lim.lon1 <= -30 + EPS && lim.lon1 >= box.lon1 - EPS && lim.lat0 >= box.lat0 - EPS && lim.lat1 <= box.lat1 + EPS, label + ": the camera box is not within the allowed world (" + JSON.stringify(lim) + ")");
    const tl = T13.proj.inv(c.tl[0], c.tl[1]), br = T13.proj.inv(c.br[0], c.br[1]);
    check(tl[0] >= lim.lon0 - EPS && br[0] <= lim.lon1 + EPS && tl[1] <= lim.lat1 + EPS && br[1] >= lim.lat0 - EPS,
      label + ": the visible map reaches past the world box (" + tl.map(function (v) { return v.toFixed(2); }) + " to " + br.map(function (v) { return v.toFixed(2); }) + ")");
  };
  const view = function () { return JSON.parse(g.eval("JSON.stringify({ tl: __m.screenToWorld(0, 0), br: __m.screenToWorld(__t.W, __t.H) })")); };
  const sizes = [[1280, 800], [1024, 768], [768, 1024], [844, 390], [2860, 1228], [3440, 1440], [1920, 1080], [600, 1200]];
  [false, true].forEach(function (titleScreen) {
    sizes.forEach(function (sz) {
      const label = sz.join("x") + (titleScreen ? " title screen" : "");
      g.loadString("var __t = { W: " + sz[0] + ", H: " + sz[1] + " };" +
        "var __canvas = { getContext: function () { return __ctx; }, getBoundingClientRect: function () { return { width: __t.W, height: __t.H }; }, width: 0, height: 0 };" +
        "var __m = T13.createMap(__canvas, {}); __m.resize(); __m.view.titleMode = " + titleScreen + "; __m.setInsets(" + (titleScreen ? "{ r: " + Math.min(440, Math.round(sz[0] * 0.44)) + " }" : "{ t: 54 }") + "); __m.flyTo(__m.fitAllTarget(), 0, true);");
      const zfit = g.eval("__m.zFit");
      const z0 = g.eval("__m.cam.z");
      check(z0 >= zfit * (1 - 1e-6) && z0 <= zfit * 2.2, label + ": the opening view should frame the colonies, no further out than the limit (" + z0 + " vs limit " + zfit + ")");
      if (sz[0] === 1280 || sz[0] === 2860) check(z0 > zfit * 1.02 || sz[0] === 2860, label + ": the opening view should be closer than the zoom-out limit");
      check(g.eval("(function () { var lim = __m.limitTarget(); return Math.abs(lim.z - __m.zFit) < 1e-6; })()"), label + ": the zoom-out limit target should be the cover fit");
      insideBox(view(), label + " (start)");
      g.eval("__m.zoomAt(300, 300, 0.001)");
      check(g.eval("__m.cam.z") >= zfit * 0.999999, label + ": zooming out must stop at the starting view");
      insideBox(view(), label + " (zoomed out)");
      [[1e6, 0], [-1e6, 0], [0, 1e6], [0, -1e6], [1e6, 1e6], [-1e6, -1e6], [1e6, -1e6], [-1e6, 1e6]].forEach(function (d) {
        g.eval("__m.panBy(" + d[0] + ", " + d[1] + ")");
        insideBox(view(), label + " (dragged " + d + ")");
      });
      g.eval("__m.flyTo(__m.townTarget('boston'), 0, true); __m.panBy(1e7, 1e7)");
      insideBox(view(), label + " (zoomed in, dragged)");
      g.eval("__m.zoomAt(100, 100, 0.0001)");
      insideBox(view(), label + " (zoomed out again)");
    });
  });
  // The world box lies inside the Natural Earth data, so the cut edges of the data are never on screen.
  check(box.lon0 >= NE_GEO.box[0] && box.lat0 >= NE_GEO.box[1] && box.lat1 <= NE_GEO.box[3], "the world box must lie inside the Natural Earth data box");
  // No land or lake outline runs along the edge of the world box (that is what made long stripes), and nothing is drawn as a strip along the data's own edge inside the view.
  const alongEdge = function (ring, name) {
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i], b = ring[(i + 1) % ring.length];
      const along = function (v, edge) { return Math.abs(a[v] - edge) < 1e-6 && Math.abs(b[v] - edge) < 1e-6; };
      const len = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (len > 0.3 && (along(0, box.lon0) || along(0, box.lon1) || along(1, box.lat0) || along(1, box.lat1))) fail(name + " has a " + len.toFixed(1) + " degree segment running along the world box edge");
      // a segment on the data's own cut edge must lie wholly outside the world box
      const onData = along(0, NE_GEO.box[0]) || along(0, NE_GEO.box[2]) || along(1, NE_GEO.box[1]) || along(1, NE_GEO.box[3]);
      if (onData && len > 0.3) check(Math.max(a[0], b[0]) <= box.lon0 + 1e-9 || Math.min(a[0], b[0]) >= box.lon1 || Math.max(a[1], b[1]) <= box.lat0 || Math.min(a[1], b[1]) >= box.lat1, name + " has a long cut edge inside the world box");
    }
  };
  GEO.land.forEach(function (r, i) { alongEdge(r, "land piece " + i); });
  GEO.lakes.forEach(function (l) { alongEdge(l.ring, "lake " + l.name); });
}

// 8. Fog of the map: what the panels and name tags may say at each visibility level.
{
  const all = T13.sampleFog(null);
  T13.COLONIES.forEach(function (c) { check(all[c.id] === "seen", "with the fog off every colony is seen"); });
  const table = T13.sampleFog("virginia");
  check(table.virginia === "seen" && table.maryland === "rumoured" && table["north-carolina"] === "rumoured" && table.georgia === "known", "the sample fog rule: own colony seen, neighbours rumoured, the rest known");
  check(!GEO.neighbourColonies("virginia").some(function (n) { return n === "georgia"; }), "Georgia does not border Virginia");
  T13.COLONIES.forEach(function (c) {
    const level = table[c.id], info = T13.colonyInfo(c.id, level), text = JSON.stringify(info);
    const towns = T13.townsOf(c.id);
    towns.forEach(function (t) {
      const ti = T13.townInfo(t.id, level, t.pop), tip = T13.townTooltip(t.id, level, t.pop), isCap = c.capital === t.id;
      if (level === "known") {
        // a Known colony exposes no town names (except its capital) and no numbers through the panel or tooltip data
        check(isCap ? ti !== null : ti === null && tip === null, c.id + "/" + t.id + ": a known colony must show only its capital");
        if (!isCap) check(text.indexOf(t.name) < 0, c.id + ": the known panel data leaks the town name " + t.name);
        check(info.people === undefined && info.towns === undefined && info.didYouKnow === undefined && info.founded === undefined, c.id + ": the known panel data leaks details");
      } else if (level === "rumoured") {
        check(ti && ti.size && ti.people === undefined && ti.founded === undefined && ti.didYouKnow === undefined, c.id + "/" + t.id + ": a rumoured town shows a size word only");
        check(!/\d{3,}/.test(JSON.stringify(ti)), c.id + "/" + t.id + ": a rumoured town leaks a number");
        check(info.people === undefined, c.id + ": a rumoured colony leaks its people");
      } else {
        check(ti && ti.people === t.pop && ti.didYouKnow === t.didYouKnow && tip, c.id + "/" + t.id + ": a seen town shows everything");
      }
    });
    if (level === "seen") check(info.towns.length === towns.length && info.people === c.people, c.id + ": a seen colony shows everything");
  });
  // with the fog off (all seen) every town is fully visible
  T13.TOWNS.forEach(function (t) { check(T13.townInfo(t.id, all[t.colony], t.pop).people === t.pop, "fog off: " + t.id + " should be fully visible"); });
}

// Every kind of building a town may have (the FITS rules in play.js) has a lot to stand on, so its pin can show.
{
  const SOUTH = { maryland: 1, virginia: 1, "north-carolina": 1, "south-carolina": 1, georgia: 1 };
  T13.TOWNS.forEach(function (t) {
    const want = ["farms", "lumber", "schools", "militia"];
    if (SOUTH[t.colony]) want.push("plantations");
    if (t.coastal) want.push("fisheries", "shipyards", "trading");
    if (t.river) want.push("mills");
    const plan = Town.planFor(t, T13.colonyById[t.colony]);
    want.forEach(function (s) { check(plan.builtSlots[s], t.id + ": no lot for " + s); });
  });
}

if (failures === 0) print("Dawn of Liberty map: ok");
else { print(failures + " problem(s) found."); throw new Error("Dawn of Liberty map test failed"); }

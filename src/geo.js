// DAWN OF LIBERTY: geography (coastline, colony borders, rivers, mountains, lakes).
//
// The coast, lakes and small rivers now come from Natural Earth (public domain), loaded from ne-geo.js (see MAP-DATA.md).
// The 1763 colony borders and the Proclamation Line are still written by hand (below), and are approximate. When
// ne-geo.js is present, the hand-written COAST pieces are snapped onto the real Natural Earth coastline (see snapToNaturalEarth).
//
// OLD NOTE (still true for the hand-written parts): every point here was written by hand from known geography (longitude, latitude).
// It is good enough to recognise Cape Cod, Long Island, Chesapeake Bay and the Outer Banks, but it is not survey
// accurate. It may later be replaced by Natural Earth data (free, public domain) in a one-time conversion; nothing
// else would need to change, because everything else only reads T13.GEO.
//
// How borders stay gap-free: each border or stretch of coast is written ONCE as a named point list (SEG below).
// A colony's outline is built by joining those named pieces end to end (buildRing). Two colonies that share a
// border use the very same points, so there can be no gap or overlap. buildRing stops with an error if two
// pieces do not meet exactly, and the test in tools/tests/map.js checks it all again.
(function () {
  "use strict";
  const T13 = (globalThis.T13 = globalThis.T13 || {});
  const GEO = (T13.GEO = {});

  // ---- 1. Projection -------------------------------------------------------------------------------
  // Flat "equirectangular" map: x grows east and y grows south, measured in degrees of latitude.
  // East-west distances are squeezed by cos(latitude) around 39 N so shapes do not look stretched.
  const LON0 = -75, LAT0 = 39;
  const COS0 = Math.cos(LAT0 * Math.PI / 180);
  T13.proj = {
    LON0: LON0, LAT0: LAT0, COS0: COS0,
    fwd: function (lon, lat) { return [(lon - LON0) * COS0, LAT0 - lat]; },
    inv: function (x, y) { return [x / COS0 + LON0, LAT0 - y]; },
    metersPerUnit: 111000, // one world unit (one degree of latitude) is about 111 km
  };

  // ---- 2. Point-list helpers -------------------------------------------------------------------------
  // pts("lon lat, lon lat, ...") makes a list of [lon, lat] pairs. Easier to write and check by eye.
  function pts(text) {
    return text.split(",").map(function (pair) {
      const p = pair.trim().split(/\s+/);
      return [parseFloat(p[0]), parseFloat(p[1])];
    });
  }
  function same(a, b) { return Math.abs(a[0] - b[0]) < 1e-6 && Math.abs(a[1] - b[1]) < 1e-6; }

  // A small island drawn as a rotated ellipse (for the many tiny Sea Islands).
  function island(cx, cy, rx, ry, rotDeg, n) {
    const out = [], r = rotDeg * Math.PI / 180;
    n = n || 9;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const wob = 1 + 0.18 * Math.sin(i * 2.7 + cx * 13);
      const ex = Math.cos(a) * rx * wob, ey = Math.sin(a) * ry * wob;
      out.push([cx + ex * Math.cos(r) - ey * Math.sin(r), cy + ex * Math.sin(r) + ey * Math.cos(r)]);
    }
    return out;
  }

  // ---- 3. Named pieces of coast and border -----------------------------------------------------------------
  // Coast pieces (names start with S_) run in ONE direction all the way around the continent:
  // north shore of the St. Lawrence, then down the Atlantic coast, then around Florida to the Gulf of Mexico.
  const SEG = {
    // Quebec and the St. Lawrence
    S_QC_N: pts("-62.0 50.4, -64.0 50.3, -65.5 50.25, -66.4 50.15, -67.4 49.55, -68.2 49.2, -69.1 48.75, -69.75 48.15, -70.4 47.5, -70.85 47.05, -71.2 46.83"),
    S_QC_S: pts("-71.2 46.83, -70.55 46.98, -70.3 47.15, -69.9 47.5, -69.5 47.85, -68.5 48.45, -67.5 48.85, -66.6 49.1, -65.7 49.2, -64.9 49.1, -64.2 48.88"),
    S_QC_CHAL: pts("-64.2 48.88, -64.15 48.7, -64.2 48.5, -64.6 48.25, -65.1 48.1, -65.5 48.05, -66.1 48.1, -66.75 47.98"),
    // Nova Scotia and New Brunswick (one colony in 1763)
    S_NS: pts("-66.75 47.98, -66.4 48.0, -65.9 47.92, -65.65 47.65, -65.3 47.7, -64.95 47.82, -64.6 47.85, -64.55 47.7, -64.9 47.5, -65.05 47.25, -64.95 47.0, -64.75 46.7, -64.55 46.25, -63.8 46.1, -64.0 45.88, -63.5 45.75, -62.7 45.68, -61.9 45.78, -61.4 45.65, " +
      "-61.55 46.0, -61.3 46.3, -61.05 46.65, -60.5 47.0, -60.4 46.65, -60.4 46.3, -60.0 46.15, -59.95 45.9, -60.4 45.75, -61.0 45.65, -61.0 45.35, -61.5 45.3, -62.5 44.9, -63.5 44.55, -64.3 44.3, -64.7 44.0, -65.3 43.7, -65.6 43.4, -66.15 43.75, -66.05 44.2, -65.76 44.62, -65.3 44.85, -64.9 45.1, -64.45 45.35, -64.2 45.25, -63.7 45.3, -63.95 45.4, -64.3 45.43, -64.75 45.35, -65.3 45.3, -64.75 45.72, -64.3 45.78, -64.8 45.7, -65.1 45.6, -65.5 45.35, -66.0 45.25, -66.5 45.1, -66.9 44.95, -67.05 44.85"),
    // Maine (a district of Massachusetts), New Hampshire, Massachusetts
    S_ME: pts("-67.05 44.85, -67.35 44.65, -67.75 44.5, -68.1 44.42, -68.35 44.45, -68.55 44.35, -68.8 44.45, -69.0 44.3, -69.1 44.1, -69.4 43.95, -69.6 43.85, -69.8 43.78, -70.05 43.78, -70.12 43.72, -70.18 43.65, -70.22 43.56, -70.35 43.52, -70.5 43.4, -70.6 43.25, -70.7 43.15, -70.72 43.07"),
    S_NH: pts("-70.72 43.07, -70.78 42.97, -70.82 42.87"),
    S_MA: pts("-70.82 42.87, -70.88 42.8, -70.77 42.7, -70.6 42.66, -70.6 42.62, -70.67 42.58, -70.78 42.57, -70.85 42.55, -70.82 42.5, -70.93 42.46, -70.92 42.43, -70.98 42.4, -71.02 42.37, -71.03 42.3, -70.9 42.28, -70.8 42.25, -70.7 42.2, -70.65 42.05, -70.6 41.98, -70.55 41.9, -70.5 41.78, " +
      "-70.2 41.76, -70.0 41.78, -70.03 41.9, -70.08 42.0, -70.18 42.07, -70.22 42.07, -70.14 42.03, -70.02 41.95, -69.95 41.8, -69.93 41.7, -69.97 41.65, -70.1 41.64, -70.3 41.63, -70.5 41.58, -70.65 41.52, -70.65 41.62, -70.7 41.77, -70.8 41.65, -70.93 41.58, -71.05 41.52, -71.13 41.5"),
    S_RI: pts("-71.13 41.5, -71.2 41.45, -71.3 41.43, -71.36 41.47, -71.35 41.58, -71.3 41.66, -71.33 41.76, -71.38 41.8, -71.43 41.8, -71.45 41.72, -71.42 41.6, -71.45 41.5, -71.5 41.38, -71.6 41.36, -71.75 41.33, -71.84 41.32"),
    S_CT: pts("-71.84 41.32, -71.95 41.31, -72.1 41.3, -72.2 41.28, -72.35 41.27, -72.55 41.25, -72.8 41.25, -72.92 41.25, -73.1 41.17, -73.2 41.15, -73.4 41.07, -73.55 41.02, -73.66 41.0"),
    S_NY: pts("-73.66 41.0, -73.74 40.92, -73.8 40.85, -73.83 40.8, -73.93 40.79, -73.97 40.73, -74.0 40.7, -74.03 40.69"),
    S_NJ: pts("-74.03 40.69, -74.1 40.66, -74.17 40.62, -74.2 40.58, -74.2 40.5, -74.15 40.46, -74.07 40.43, -74.0 40.4, -73.98 40.3, -74.05 40.1, -74.1 39.75, -74.2 39.65, -74.3 39.5, -74.42 39.35, -74.6 39.25, -74.85 38.97, -74.96 38.93, " +
      "-74.9 39.05, -75.0 39.2, -75.15 39.25, -75.32 39.4, -75.4 39.5, -75.47 39.6, -75.49 39.68, -75.47 39.75, -75.41 39.81"),
    S_DE: pts("-75.41 39.81, -75.45 39.78, -75.52 39.72, -75.53 39.65, -75.5 39.55, -75.45 39.4, -75.42 39.25, -75.4 39.1, -75.35 39.0, -75.2 38.9, -75.09 38.78, -75.07 38.65, -75.07 38.5, -75.05 38.45"),
    // The Delmarva peninsula and Chesapeake Bay
    S_MD_ATL: pts("-75.05 38.45, -75.09 38.33, -75.2 38.1, -75.25 38.03"),
    S_VA_ES_ATL: pts("-75.25 38.03, -75.4 37.85, -75.6 37.6, -75.8 37.35, -75.95 37.15, -75.97 37.12"),
    S_VA_ES_BAY: pts("-75.97 37.12, -75.93 37.35, -75.85 37.6, -75.8 37.8, -75.88 37.92"),
    S_MD_BAY: pts("-75.88 37.92, -75.85 38.15, -76.0 38.3, -76.1 38.5, -76.2 38.7, -76.3 38.9, -76.25 39.1, -76.15 39.3, -76.05 39.45, -76.07 39.57, -76.18 39.47, -76.3 39.4, -76.4 39.3, -76.42 39.2, -76.48 39.1, -76.45 38.97, -76.5 38.75, -76.5 38.55, -76.42 38.35, -76.32 38.04"),
    S_VA_BAY: pts("-76.32 38.04, -76.25 37.88, -76.28 37.75, -76.3 37.6, -76.3 37.4, -76.35 37.25, -76.3 37.05, -76.3 36.97, -76.15 36.96, -76.0 36.93"),
    S_VA_ATL: pts("-76.0 36.93, -75.95 36.8, -75.9 36.65, -75.87 36.55"),
    // North Carolina: mainland shore of the sounds (the Outer Banks are separate islands below)
    S_NC: pts("-75.87 36.55, -75.95 36.4, -76.0 36.25, -76.1 36.12, -76.3 36.06, -76.5 36.03, -76.7 36.03, -76.8 36.02, -76.75 35.9, -76.5 35.88, -76.2 35.9, -75.95 35.92, -75.8 35.85, -75.75 35.7, -75.85 35.55, -75.95 35.48, -76.1 35.45, -76.33 35.4, -76.55 35.4, -76.65 35.3, -76.62 35.15, -76.55 35.05, -76.45 34.98, -76.35 34.97, -76.4 34.92, -76.45 34.8, -76.55 34.7, -76.65 34.72, -76.7 34.72, -77.0 34.68, -77.3 34.58, -77.6 34.4, -77.8 34.2, -77.9 34.05, -77.92 33.97, -77.97 33.84, " +
      "-78.2 33.9, -78.3 33.88, -78.5 33.86, -78.54 33.85"),
    S_SC: pts("-78.54 33.85, -78.7 33.8, -78.9 33.7, -79.05 33.6, -79.2 33.3, -79.3 33.1, -79.4 33.0, -79.6 32.9, -79.8 32.78, -79.88 32.72, -80.0 32.65, -80.15 32.6, -80.25 32.55, -80.4 32.5, -80.5 32.45, -80.62 32.38, -80.75 32.3, -80.85 32.2, -80.88 32.04"),
    S_GA: pts("-80.88 32.04, -80.95 31.95, -81.05 31.88, -81.12 31.7, -81.2 31.55, -81.27 31.4, -81.35 31.25, -81.45 31.1, -81.5 30.9, -81.47 30.73"),
    // Florida (East and West), round to the Gulf of Mexico
    S_FL_E: pts("-81.47 30.73, -81.4 30.4, -81.3 29.95, -81.2 29.6, -81.05 29.2, -80.85 28.9, -80.6 28.45, -80.55 28.3, -80.45 27.9, -80.35 27.5, -80.15 26.95, -80.05 26.5, -80.03 26.0, -80.12 25.7, -80.35 25.3, -80.5 25.15, -81.1 25.15, -81.35 25.8, -81.8 26.1, -82.2 26.8, -82.4 27.2, -82.6 27.55, -82.75 27.75, -82.7 28.0, -82.8 28.5, -82.7 29.0, -83.05 29.2, -83.4 29.7, -83.85 30.05, -84.3 30.05, -84.4 29.9, -84.8 29.75, -85.0 29.7"),
    S_FL_W: pts("-85.0 29.7, -85.37 29.67, -85.4 29.85, -85.7 30.1, -86.5 30.4, -87.2 30.32, -87.55 30.28, -88.0 30.25, -88.4 30.35, -89.0 30.35, -89.6 30.2, -90.1 30.15"),
    // Far edge of the land (outside the picture). Closes the continent outline.
    CLOSE_C: pts("-90.1 30.15, -95 30.15, -95 52, -62 52, -62.0 50.4"),
    CLOSE_Q: pts("-62.0 50.4, -62 52, -79.5 52, -79.5 46.4, -74.7 45.0"),

    // Borders (names are PLACE_PLACE). Each is written once and shared by both neighbours.
    NY_QC: pts("-74.7 45.0, -73.35 45.0, -71.5 45.01"),
    NH_QC: pts("-71.5 45.01, -71.1 45.3"),
    ME_QC: pts("-71.1 45.3, -70.8 45.4, -70.4 46.0, -70.0 46.7, -69.2 47.45, -68.2 47.35, -67.8 47.07"),
    NS_QC: pts("-67.8 47.07, -67.2 47.6, -66.75 47.98"),
    ME_NS: pts("-67.8 47.07, -67.78 45.67, -67.45 45.4, -67.25 45.1, -67.05 44.85"),
    NH_ME: pts("-70.72 43.07, -70.82 43.2, -70.95 43.5, -70.96 43.8, -71.0 44.3, -71.08 44.7, -71.1 45.3"),
    NH_NY: pts("-71.5 45.01, -71.65 44.65, -71.85 44.35, -72.05 44.05, -72.3 43.7, -72.4 43.4, -72.45 43.2, -72.5 42.95, -72.55 42.85, -72.46 42.73"),
    NH_MA: pts("-72.46 42.73, -71.5 42.7, -71.2 42.7, -70.95 42.82, -70.82 42.87"),
    NY_MA2: pts("-73.26 42.745, -72.46 42.73"),
    MA_NY: pts("-73.26 42.745, -73.28 42.5, -73.4 42.2, -73.5 42.05"),
    CT_NY: pts("-73.5 42.05, -73.5 41.3, -73.55 41.2, -73.66 41.0"),
    MA_CT: pts("-73.5 42.05, -72.76 42.03, -71.8 42.02"),
    MA_RI: pts("-71.8 42.02, -71.38 42.02, -71.38 41.9, -71.15 41.72, -71.13 41.5"),
    RI_CT: pts("-71.84 41.32, -71.86 41.38, -71.84 41.43, -71.8 41.5, -71.8 41.6, -71.8 42.02"),
    NJ_NY: pts("-74.03 40.69, -74.02 40.74, -73.96 40.85, -73.93 40.95, -73.91 41.0, -74.69 41.36"),
    NY_PA: pts("-74.69 41.36, -74.95 41.5, -75.07 41.65, -75.2 41.85, -75.35 42.0, -76.1 42.0"),
    PA_NJ: pts("-74.69 41.36, -74.9 41.1, -75.14 40.97, -75.2 40.69, -75.05 40.53, -74.95 40.37, -74.8 40.22, -74.86 40.15, -74.9 40.08, -75.0 40.03, -75.08 39.98, -75.12 39.95, -75.17 39.9, -75.25 39.86, -75.35 39.83, -75.41 39.81"),
    DE_PA: pts("-75.78 39.72, -75.74 39.8, -75.66 39.85, -75.56 39.86, -75.46 39.83, -75.41 39.81"),
    DE_MD: pts("-75.05 38.45, -75.7 38.45, -75.75 39.0, -75.78 39.72"),
    MD_PA: pts("-79.47 39.72, -77.0 39.72, -75.78 39.72"),
    MD_VA_ES: pts("-75.25 38.03, -75.62 37.98, -75.88 37.92"),
    POTOMAC: pts("-79.49 39.2, -78.76 39.65, -78.0 39.6, -77.73 39.32, -77.3 39.05, -77.03 38.9, -77.03 38.8, -77.1 38.7, -77.28 38.5, -77.0 38.35, -76.75 38.2, -76.32 38.04"),
    VA_NC: pts("-75.87 36.55, -77.0 36.55, -78.0 36.55, -79.0 36.55, -80.0 36.54, -81.0 36.58, -81.7 36.59"),
    NC_SC: pts("-78.54 33.85, -79.1 34.3, -79.67 34.8, -80.8 35.1, -81.04 35.15, -82.35 35.2, -83.1 35.0"),
    SC_GA: pts("-80.88 32.04, -81.05 32.15, -81.2 32.35, -81.3 32.55, -81.45 32.85, -81.6 33.1, -81.92 33.47, -82.3 33.85, -82.7 34.3, -83.05 34.75, -83.1 35.0"),
    GA_FL: pts("-81.47 30.73, -81.9 30.78, -82.2 30.55"),
    FL_N2: pts("-82.2 30.55, -83.5 30.7, -85.0 31.0"),
    FL_EW: pts("-85.0 29.7, -85.0 31.0"),
    FL_WN: pts("-90.1 30.15, -91.1 30.3, -91.2 31.0, -85.0 31.0"),

    // The 1763 Proclamation Line, in pieces (north to south). West of it is the Indian Reserve.
    L_NY: pts("-74.7 45.0, -75.3 43.8, -75.45 43.2, -75.6 42.6, -76.1 42.0"),
    L_PA: pts("-76.1 42.0, -77.2 41.3, -78.2 40.7, -78.9 40.2, -79.47 39.72"),
    L_MD: pts("-79.47 39.72, -79.49 39.2"),
    L_VA: pts("-79.49 39.2, -79.4 38.6, -79.9 38.1, -80.3 37.6, -80.9 37.1, -81.7 36.59"),
    L_NC: pts("-81.7 36.59, -82.0 36.2, -82.5 35.95, -82.85 35.55, -83.1 35.0"),
    L_GA: pts("-83.1 35.0, -83.45 34.6, -83.3 33.9, -83.0 33.0, -82.5 32.3, -82.2 31.5, -82.0 30.9, -82.2 30.55"),
  };

  // buildRing joins named pieces end to end into one closed outline. Pieces may be used forwards or backwards:
  // it picks whichever direction starts where the previous piece ended. A mismatch is a bug, so it throws.
  function buildRing(names, label) {
    let out = null;
    for (let i = 0; i < names.length; i++) {
      const seg = SEG[names[i]];
      if (!seg) throw new Error("geo: unknown piece " + names[i] + " in " + label);
      let part = seg;
      if (out === null) {
        // First piece: look ahead to decide its direction.
        const next = SEG[names[1]];
        const end = seg[seg.length - 1], start = seg[0];
        const hitsEnd = same(end, next[0]) || same(end, next[next.length - 1]);
        const hitsStart = same(start, next[0]) || same(start, next[next.length - 1]);
        if (!hitsEnd && hitsStart) part = seg.slice().reverse();
        out = part.slice();
        continue;
      }
      const tail = out[out.length - 1];
      if (same(seg[0], tail)) part = seg;
      else if (same(seg[seg.length - 1], tail)) part = seg.slice().reverse();
      else throw new Error("geo: piece " + names[i] + " does not meet the end of the previous piece in " + label + " at " + tail);
      for (let k = 1; k < part.length; k++) out.push(part[k]);
    }
    if (!same(out[0], out[out.length - 1])) throw new Error("geo: " + label + " does not close up");
    out.pop(); // the last point repeats the first
    return out;
  }

  // ---- 3b. Natural Earth: snap the hand-written coast onto the real coastline ---------------------------------------
  // NE_GEO (ne-geo.js) holds real land outlines, lakes and rivers for the East Coast. Each hand-written coast piece
  // is moved onto the nearest real coast points, and the real coast points between them are added, so colony outlines
  // follow the true shore exactly and neighbouring colonies still share the very same points. Border pieces that end
  // at the coast are moved to the same snapped point. Anything too far from the real coast (north of the data box)
  // is left as written.
  const NE = globalThis.NE_GEO || null;
  GEO.hasNaturalEarth = !!NE;
  const SNAP_MAX = 0.12;      // furthest (in degrees) a hand-written point may move to reach the real coast
  function keyOf(p) { return p[0].toFixed(5) + "," + p[1].toFixed(5); }
  if (NE) {
    const W0 = NE.box[0], S0 = NE.box[1], E0 = NE.box[2], N0 = NE.box[3], FAR = 0;
    // (the data box is bigger than the world box on every side the camera can reach, so the cut edges of the data are never seen)
    const pushOut = function (ring) {
      return ring.map(function (p) {
        let x = p[0], y = p[1];
        return [x, y];
      });
    };
    const onEdge = function (p) { return p[0] <= W0 + 1e-6 || p[0] >= E0 - 1e-6 || p[1] <= S0 + 1e-6 || p[1] >= N0 - 1e-6; };
    GEO.land = NE.land.map(pushOut);
    // grid of real coast vertices for nearest-point searches
    const CELL = 0.25, grid = {};
    NE.land.forEach(function (ring, ri) {
      for (let i = 0; i < ring.length; i++) {
        if (onEdge(ring[i])) continue;
        const k = Math.floor(ring[i][0] / CELL) + "," + Math.floor(ring[i][1] / CELL);
        (grid[k] = grid[k] || []).push([ri, i]);
      }
    });
    const nearestReal = function (p) {
      let best = null, bd = SNAP_MAX;
      const cx = Math.floor(p[0] / CELL), cy = Math.floor(p[1] / CELL);
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
        const list = grid[(cx + dx) + "," + (cy + dy)];
        if (!list) continue;
        for (let j = 0; j < list.length; j++) {
          const q = NE.land[list[j][0]][list[j][1]], d = Math.hypot(q[0] - p[0], q[1] - p[1]);
          if (d < bd) { bd = d; best = list[j]; }
        }
      }
      return best;
    };
    // 1. work out where every hand-written coast vertex goes (same input point -> same snapped point, everywhere)
    const snapped = {};
    GEO.segmentNames = Object.keys(SEG);
    Object.keys(SEG).forEach(function (n) {
      if (n.indexOf("S_") !== 0) return;
      SEG[n].forEach(function (p) { const k = keyOf(p); if (!(k in snapped)) snapped[k] = nearestReal(p); });
    });
    const realPt = function (ref) { return NE.land[ref[0]][ref[1]]; };
    // 2. rebuild each coast piece, adding the real coast points between consecutive snapped points
    Object.keys(SEG).forEach(function (n) {
      if (n.indexOf("S_") !== 0) return;
      const piece = SEG[n], out = [];
      const add = function (p) { const last = out[out.length - 1]; if (!last || last[0] !== p[0] || last[1] !== p[1]) out.push(p); };
      for (let i = 0; i < piece.length; i++) {
        const ref = snapped[keyOf(piece[i])], cur = ref ? realPt(ref) : piece[i];
        if (i > 0) {
          const pref = snapped[keyOf(piece[i - 1])];
          if (pref && ref && pref[0] === ref[0] && pref[1] !== ref[1]) {
            const ring = NE.land[ref[0]], N = ring.length, a = pref[1], b = ref[1];
            const fwd = (b - a + N) % N, back = (a - b + N) % N, step = fwd <= back ? 1 : N - 1, count = Math.min(fwd, back);
            // only follow the real coast if it is about as long as the hand-written stretch (otherwise it took a wrong turn)
            let arcLen = 0, handLen = Math.hypot(piece[i][0] - piece[i - 1][0], piece[i][1] - piece[i - 1][1]);
            for (let k = 0, idx = a; k < count; k++) { const nxt = (idx + step) % N; arcLen += Math.hypot(ring[nxt][0] - ring[idx][0], ring[nxt][1] - ring[idx][1]); idx = nxt; }
            if (count > 0 && count < 1200 && arcLen < handLen * 8 + 0.6) {
              for (let k = 1, idx = a; k < count; k++) { idx = (idx + step) % N; add(ring[idx]); }
            }
          }
        }
        add(cur);
      }
      SEG[n] = out;
    });
    // 3. border pieces that end on the coast move to the same snapped point
    Object.keys(SEG).forEach(function (n) {
      if (n.indexOf("S_") === 0 || n.indexOf("CLOSE_") === 0) return;
      const piece = SEG[n];
      [0, piece.length - 1].forEach(function (i) { const ref = snapped[keyOf(piece[i])]; if (ref) piece[i] = realPt(ref); });
    });
  }

  // ---- 4. The land outline and every region ------------------------------------------------------------------
  const COAST_ORDER = ["S_QC_N", "S_QC_S", "S_QC_CHAL", "S_NS", "S_ME", "S_NH", "S_MA", "S_RI", "S_CT", "S_NY", "S_NJ", "S_DE", "S_MD_ATL",
    "S_VA_ES_ATL", "S_VA_ES_BAY", "S_MD_BAY", "S_VA_BAY", "S_VA_ATL", "S_NC", "S_SC", "S_GA", "S_FL_E", "S_FL_W", "CLOSE_C"];
  GEO.continent = buildRing(COAST_ORDER, "continent");

  // Each region lists its rings (a colony may have more than one piece, like Massachusetts and Maine).
  const REGION_RINGS = {
    "new-hampshire": [["S_NH", "NH_MA", "NH_NY", "NH_QC", "NH_ME"]],
    "massachusetts": [["S_MA", "MA_RI", "MA_CT", "MA_NY", "NY_MA2", "NH_MA"], ["S_ME", "NH_ME", "ME_QC", "ME_NS"]],
    "rhode-island": [["S_RI", "RI_CT", "MA_RI"]],
    "connecticut": [["S_CT", "CT_NY", "MA_CT", "RI_CT"]],
    "new-york": [["S_NY", "NJ_NY", "NY_PA", "L_NY", "NY_QC", "NH_NY", "NY_MA2", "MA_NY", "CT_NY"]],
    "new-jersey": [["S_NJ", "PA_NJ", "NJ_NY"]],
    "pennsylvania": [["NY_PA", "L_PA", "MD_PA", "DE_PA", "PA_NJ"]],
    "delaware": [["S_DE", "DE_MD", "DE_PA"]],
    "maryland": [["DE_MD", "MD_PA", "L_MD", "POTOMAC", "S_MD_BAY", "MD_VA_ES", "S_MD_ATL"]],
    "virginia": [["S_VA_BAY", "S_VA_ATL", "VA_NC", "L_VA", "POTOMAC"], ["S_VA_ES_ATL", "S_VA_ES_BAY", "MD_VA_ES"]],
    "north-carolina": [["S_NC", "NC_SC", "L_NC", "VA_NC"]],
    "south-carolina": [["S_SC", "SC_GA", "NC_SC"]],
    "georgia": [["S_GA", "GA_FL", "L_GA", "SC_GA"]],
    "quebec": [["NY_QC", "NH_QC", "ME_QC", "NS_QC", "S_QC_CHAL", "S_QC_S", "S_QC_N", "CLOSE_Q"]],
    "nova-scotia": [["NS_QC", "S_NS", "ME_NS"]],
    "east-florida": [["S_FL_E", "FL_EW", "FL_N2", "GA_FL"]],
    "west-florida": [["S_FL_W", "FL_WN", "FL_EW"]],
  };
  GEO.rings = {};
  GEO.edgeUse = {}; // how many region rings use each piece (the test checks shared borders appear twice)
  Object.keys(REGION_RINGS).forEach(function (id) {
    GEO.rings[id] = REGION_RINGS[id].map(function (names, k) {
      names.forEach(function (n) { GEO.edgeUse[n] = (GEO.edgeUse[n] || 0) + 1; });
      return buildRing(names, id + "#" + k);
    });
  });
  // The part of the world the game shows. West: past Kentucky, east Tennessee and the Gulf coast to the Mississippi's edge.
  // East: a stretch of Atlantic. South: Florida's peninsula and the Gulf coast to Mobile. North: Quebec City, the St. Lawrence and Lake Ontario. It sits inside the
  // Natural Earth data box (-86 to -59 east-west is the land; anything east of that is open sea), so the edge of the map is the
  // edge of the picture: nothing is ever drawn past it.
  GEO.worldBox = { lon0: -89.9, lon1: -53, lat0: 26.5, lat1: 48.5 };
  GEO.segments = SEG;
  GEO.regionPieces = REGION_RINGS; // which named pieces make up each region (the tests use it to find neighbours)
  GEO.segmentNames = Object.keys(SEG);

  // Which pieces are coast, which are borders between regions, and which are the Proclamation Line.
  GEO.isCoastName = function (n) { return n.indexOf("S_") === 0; };
  GEO.isLineName = function (n) { return n.indexOf("L_") === 0; };
  GEO.isFarName = function (n) { return n.indexOf("CLOSE_") === 0; };

  // ---- 5. Islands, lakes, rivers, mountains ---------------------------------------------------------------------
  // Islands belong to the colony named first.
  GEO.islands = [
    { colony: "new-york", name: "Long Island", ring: pts("-74.04 40.6, -73.95 40.58, -73.7 40.58, -73.4 40.62, -73.0 40.7, -72.6 40.8, -72.3 40.85, -71.95 40.97, -71.87 41.05, -72.1 41.03, -72.4 40.98, -72.55 40.93, -72.6 40.99, -72.4 41.08, -72.28 41.16, -72.5 41.08, -72.8 40.98, -73.2 40.96, -73.5 40.9, -73.75 40.83, -73.95 40.7") },
    { colony: "massachusetts", name: "Martha's Vineyard", ring: pts("-70.85 41.4, -70.75 41.47, -70.55 41.47, -70.45 41.4, -70.5 41.35, -70.7 41.33, -70.8 41.35") },
    { colony: "massachusetts", name: "Nantucket", ring: pts("-70.25 41.29, -70.15 41.32, -69.97 41.3, -69.96 41.26, -70.1 41.24, -70.2 41.25") },
    { colony: "massachusetts", name: "Mount Desert", ring: pts("-68.4 44.3, -68.3 44.42, -68.2 44.4, -68.2 44.3, -68.3 44.27") },
    { colony: "rhode-island", name: "Block Island", ring: pts("-71.62 41.15, -71.58 41.2, -71.55 41.17, -71.58 41.14") },
    { colony: "north-carolina", name: "Currituck Banks", ring: pts("-75.83 36.55, -75.8 36.3, -75.65 36.0, -75.53 35.78, -75.57 35.77, -75.7 36.0, -75.82 36.3, -75.87 36.5") },
    { colony: "north-carolina", name: "Hatteras Island", ring: pts("-75.53 35.76, -75.47 35.5, -75.48 35.25, -75.52 35.2, -75.65 35.22, -75.7 35.4, -75.62 35.62, -75.56 35.74") },
    { colony: "north-carolina", name: "Ocracoke", ring: pts("-76.05 35.05, -75.85 35.18, -75.8 35.16, -75.98 35.03") },
    { colony: "north-carolina", name: "Core Banks", ring: pts("-76.1 35.0, -76.32 34.85, -76.55 34.63, -76.52 34.58, -76.3 34.79, -76.08 34.96") },
    { colony: "north-carolina", name: "Bogue Banks", ring: pts("-76.7 34.68, -77.0 34.64, -77.2 34.6, -77.0 34.62, -76.7 34.66") },
    { colony: "south-carolina", name: "Edisto", ring: island(-80.3, 32.5, 0.08, 0.05, -30) },
    { colony: "south-carolina", name: "St. Helena", ring: island(-80.5, 32.37, 0.06, 0.07, 20) },
    { colony: "south-carolina", name: "Hilton Head", ring: island(-80.74, 32.2, 0.05, 0.07, -25) },
    { colony: "south-carolina", name: "Johns Island", ring: island(-80.05, 32.68, 0.07, 0.05, -35) },
    { colony: "georgia", name: "Ossabaw", ring: island(-80.98, 31.8, 0.05, 0.04, -40) },
    { colony: "georgia", name: "St. Catherines", ring: island(-81.11, 31.62, 0.03, 0.06, 15) },
    { colony: "georgia", name: "Sapelo", ring: island(-81.17, 31.45, 0.04, 0.07, 18) },
    { colony: "georgia", name: "St. Simons", ring: island(-81.27, 31.2, 0.04, 0.08, 25) },
    { colony: "georgia", name: "Jekyll", ring: island(-81.4, 31.05, 0.03, 0.06, 20) },
    { colony: "georgia", name: "Cumberland", ring: island(-81.43, 30.8, 0.04, 0.1, 10) },
    { colony: "nova-scotia", name: "Prince Edward Island", ring: pts("-64.4 46.45, -64.35 46.75, -64.0 47.05, -63.5 46.6, -62.9 46.45, -62.0 46.45, -62.2 46.2, -62.7 46.0, -63.2 46.15, -63.8 46.4") },
  ];

  // Lakes (filled like the sea) and wide rivers are drawn over the land.
  GEO.lakes = [
    { name: "Lake Ontario", ring: pts("-79.8 43.3, -79.4 43.62, -78.8 43.85, -78.15 43.95, -77.3 43.9, -76.9 44.0, -76.5 44.2, -76.3 44.1, -76.2 43.9, -76.35 43.6, -76.5 43.47, -77.0 43.3, -77.6 43.27, -78.3 43.37, -79.05 43.27") },
    { name: "Lake Erie", ring: pts("-78.9 42.87, -79.25 42.87, -79.9 42.85, -80.4 42.62, -81.2 42.65, -81.9 42.3, -82.5 41.95, -83.15 42.0, -83.4 41.75, -83.0 41.6, -82.7 41.45, -82.2 41.48, -81.7 41.5, -80.8 41.9, -80.1 42.15, -79.35 42.5") },
    { name: "Lake Huron", ring: pts("-82.45 43.0, -82.65 43.4, -82.55 43.7, -83.0 44.05, -83.4 43.65, -83.9 43.65, -83.55 44.0, -83.3 44.3, -83.4 44.8, -83.9 45.35, -84.3 45.6, -84.7 45.78, -84.2 46.0, -83.6 46.2, -82.5 46.15, -81.8 46.1, -81.0 46.0, -80.7 45.7, -80.1 45.3, -79.9 44.8, -80.2 44.5, -80.9 44.55, -81.4 45.2, -81.7 44.9, -81.7 44.5, -81.6 43.9, -81.7 43.7, -82.3 43.2") },
    { name: "Lake Michigan", ring: pts("-84.75 45.78, -85.4 45.2, -85.5 44.7, -86.2 44.7, -86.5 43.6, -86.3 42.6, -86.9 41.8, -87.5 41.7, -90 41.7, -90 46.2, -85.0 46.0") },
  ];
  GEO.rivers = [
    { name: "Hudson", w: 3, pts: pts("-74.03 40.69, -74.02 40.74, -73.96 40.85, -73.93 40.95, -73.93 41.1, -73.97 41.4, -73.94 41.7, -73.95 42.0, -73.8 42.25, -73.75 42.65, -73.65 43.1, -73.65 43.3, -74.0 43.8") },
    { name: "Mohawk", w: 2, pts: pts("-73.75 42.65, -74.3 42.95, -74.9 42.95, -75.0 43.0, -75.45 43.2") },
    { name: "Connecticut", w: 3, pts: pts("-72.35 41.27, -72.5 41.55, -72.65 41.75, -72.6 42.1, -72.65 42.3, -72.6 42.5, -72.46 42.73, -72.55 42.85, -72.5 42.95, -72.45 43.2, -72.4 43.4, -72.3 43.7, -72.05 44.05, -71.85 44.35, -71.65 44.65, -71.5 45.01") },
    { name: "Merrimack", w: 2, pts: pts("-70.82 42.82, -71.07 42.77, -71.3 42.65, -71.45 43.0, -71.5 43.2, -71.6 43.65") },
    { name: "Kennebec", w: 2, pts: pts("-69.8 43.78, -69.8 44.3, -69.8 45.0, -70.0 45.6") },
    { name: "Penobscot", w: 2, pts: pts("-68.8 44.45, -68.7 45.0, -68.6 45.6, -68.8 46.4") },
    { name: "Delaware", w: 3, pts: pts("-75.41 39.81, -75.35 39.83, -75.25 39.86, -75.17 39.9, -75.12 39.95, -75.08 39.98, -75.0 40.03, -74.9 40.08, -74.86 40.15, -74.8 40.22, -74.95 40.37, -75.05 40.53, -75.2 40.69, -75.14 40.97, -74.9 41.1, -74.69 41.36, -74.95 41.5, -75.07 41.65, -75.2 41.85, -75.35 42.0, -75.28 42.25") },
    { name: "Susquehanna", w: 3, pts: pts("-76.07 39.57, -76.17 39.7, -76.4 40.0, -76.5 40.1, -76.88 40.26, -76.85 40.6, -76.8 40.85, -76.4 41.1, -75.88 41.25, -76.0 41.5, -76.4 41.75, -76.3 42.05, -75.92 42.1, -75.6 42.25, -75.07 42.45, -74.9 42.7") },
    { name: "Schuylkill", w: 1, pts: pts("-75.2 39.95, -75.4 40.1, -75.7 40.25, -75.93 40.34") },
    { name: "Potomac", w: 3, pts: pts("-76.32 38.04, -76.75 38.2, -77.0 38.35, -77.28 38.5, -77.1 38.7, -77.03 38.8, -77.03 38.9, -77.3 39.05, -77.73 39.32, -78.0 39.6, -78.76 39.65, -79.49 39.2") },
    { name: "Rappahannock", w: 1, pts: pts("-76.3 37.6, -76.7 37.75, -77.0 38.0, -77.46 38.3, -78.0 38.4") },
    { name: "James", w: 3, pts: pts("-76.3 36.99, -76.55 37.05, -76.78 37.22, -77.1 37.35, -77.45 37.53, -78.0 37.6, -78.6 37.5, -79.14 37.4, -79.7 37.7") },
    { name: "York", w: 1, pts: pts("-76.4 37.25, -76.7 37.5, -76.8 37.55, -77.3 37.7") },
    { name: "Roanoke", w: 2, pts: pts("-76.75 35.95, -77.2 36.2, -77.6 36.4, -78.5 36.55, -79.3 36.7") },
    { name: "Neuse", w: 2, pts: pts("-76.55 35.05, -77.04 35.1, -77.8 35.3, -78.6 35.8") },
    { name: "Cape Fear", w: 2, pts: pts("-77.97 33.9, -77.95 34.23, -78.3 34.5, -78.88 35.05, -79.4 35.5, -79.7 35.9") },
    { name: "Pee Dee", w: 2, pts: pts("-79.2 33.3, -79.5 33.9, -79.9 34.5, -80.1 35.1, -80.4 35.8") },
    { name: "Santee", w: 2, pts: pts("-79.3 33.15, -80.0 33.5, -80.5 33.7, -81.04 34.0, -81.5 34.4, -81.8 34.8") },
    { name: "Savannah", w: 3, pts: SEG.SC_GA },
    { name: "Altamaha", w: 2, pts: pts("-81.35 31.3, -81.7 31.5, -82.0 31.7, -82.5 32.0") },
    { name: "Ohio", w: 3, pts: pts("-80.0 40.44, -80.5 40.6, -80.75 40.2, -81.1 39.7, -81.45 39.4, -82.0 38.95, -82.6 38.4") },
    { name: "Allegheny", w: 2, pts: pts("-80.0 40.44, -79.8 40.9, -79.4 41.4, -78.9 41.9, -78.5 42.2") },
    { name: "St. Lawrence", w: 5, pts: pts("-71.2 46.83, -71.9 46.65, -72.55 46.35, -73.1 46.05, -73.55 45.5, -74.1 45.3, -74.7 45.0, -75.5 44.7, -76.1 44.3, -76.35 44.15") },
    { name: "Richelieu", w: 2, pts: pts("-73.1 46.05, -73.25 45.6, -73.35 45.05") },
    { name: "Lake Champlain", w: 5, pts: pts("-73.35 45.05, -73.35 44.7, -73.4 44.3, -73.4 43.95, -73.35 43.6") },
  ];

  // Mountains: each line is drawn as a chain of little hatched hills.
  GEO.ridges = [
    pts("-77.7 39.3, -78.1 38.8, -78.7 38.2, -79.3 37.5, -80.0 36.9, -80.6 36.5, -81.2 36.2, -82.0 35.85, -82.7 35.5, -83.1 35.1"),
    pts("-76.2 40.55, -77.0 40.35, -77.8 40.0, -78.4 39.65"),
    pts("-75.2 40.85, -76.0 40.6, -76.7 40.45"),
    pts("-77.5 41.3, -78.0 40.9, -78.7 40.4, -79.2 39.9, -79.5 39.4"),
    pts("-79.4 38.6, -79.9 38.1, -80.3 37.6, -80.9 37.1, -81.5 36.8"),
    pts("-82.4 36.6, -83.0 36.3, -83.6 35.9, -84.0 35.5"),
    pts("-83.2 35.5, -83.8 35.2, -84.3 34.9"),
    pts("-73.0 43.0, -72.9 43.6, -72.8 44.2, -72.7 44.8"),
    pts("-71.8 44.2, -71.3 44.2, -70.9 44.45"),
    pts("-74.6 44.0, -74.0 44.0, -73.8 44.3, -74.3 44.4"),
    pts("-74.55 42.15, -74.2 42.2"),
    pts("-73.25 42.7, -73.15 42.35, -73.3 42.1"),
    pts("-80.6 35.9, -81.3 36.1"),
    pts("-70.3 45.4, -69.6 45.8"),
    pts("-83.2 36.2, -83.9 36.7, -84.5 37.0"),
  ];

  // ---- 6. Geometry helpers (used by the map, the town placer and the tests) -----------------------------------
  // Is a point inside a ring? Standard "ray crossing" test, in longitude and latitude.
  GEO.pointInRing = function (lon, lat, ring) {
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const xi = ring[i][0], yi = ring[i][1], xj = ring[j][0], yj = ring[j][1];
      if ((yi > lat) !== (yj > lat) && lon < (xj - xi) * (lat - yi) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  };
  GEO.pointInRegion = function (lon, lat, regionId) {
    const rings = GEO.rings[regionId];
    for (let i = 0; i < rings.length; i++) if (GEO.pointInRing(lon, lat, rings[i])) return true;
    return false;
  };
  GEO.regionAt = function (lon, lat) {
    const ids = Object.keys(GEO.rings);
    for (let i = 0; i < ids.length; i++) if (GEO.pointInRegion(lon, lat, ids[i])) return ids[i];
    return null;
  };
  // Signed ring area in square degrees (positive or negative by direction).
  GEO.ringArea = function (ring) {
    let a = 0;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) a += (ring[j][0] + ring[i][0]) * (ring[j][1] - ring[i][1]);
    return a / 2;
  };
  // Box around a region (lon/lat).
  GEO.regionBounds = function (regionId) {
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    GEO.rings[regionId].forEach(function (r) {
      r.forEach(function (p) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); });
    });
    return { lon0: x0, lon1: x1, lat0: y0, lat1: y1 };
  };
  // Closest point on a set of lon/lat lines to a given point (in world units). Used to turn a town beside the
  // water so its streets run along the shore.
  GEO.nearestOnLines = function (lon, lat, lines) {
    const p = T13.proj.fwd(lon, lat);
    let best = null;
    lines.forEach(function (line) {
      for (let i = 0; i + 1 < line.length; i++) {
        const a = T13.proj.fwd(line[i][0], line[i][1]), b = T13.proj.fwd(line[i + 1][0], line[i + 1][1]);
        const dx = b[0] - a[0], dy = b[1] - a[1], len2 = dx * dx + dy * dy;
        let t = len2 ? ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2 : 0;
        t = Math.max(0, Math.min(1, t));
        const qx = a[0] + dx * t, qy = a[1] + dy * t, d = Math.hypot(p[0] - qx, p[1] - qy);
        if (!best || d < best.dist) best = { dist: d, x: qx, y: qy, tx: dx, ty: dy };
      }
    });
    return best; // dist is in world units (degrees of latitude); tx,ty is the line direction
  };

  // ---- 7. Natural Earth islands, lakes and rivers (replace the hand-drawn ones when the data is loaded) ---------------------
  function ringArea(r) { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += (r[j][0] + r[i][0]) * (r[j][1] - r[i][1]); return Math.abs(a / 2); }
  function bboxOf(r) { let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; r.forEach(function (p) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }); return [x0, y0, x1, y1]; }
  if (NE) {
    const W0 = NE.box[0], S0 = NE.box[1], E0 = NE.box[2], N0 = NE.box[3], FAR = 0;
    const pushOut = function (ring) {
      return ring.map(function (p) {
        let x = p[0], y = p[1];
        return [x, y];
      });
    };
    GEO.lakes = NE.lakes.map(function (l) { const ring = pushOut(l.ring); return { name: l.name, ring: ring, area: ringArea(l.ring), bbox: bboxOf(l.ring) }; })
      .filter(function (l) { return l.ring.length >= 4; });
    // Real rivers (thin lines) plus our few hand-drawn big ones, which Natural Earth's North America set leaves out.
    // The hand-drawn big rivers also show where the 1763 borders run.
    const handMajors = GEO.rivers.filter(function (r) { return r.name !== "St. Lawrence" && r.name !== "Lake Champlain" && r.name !== "Richelieu"; })
      .map(function (r) { return { name: r.name, w: r.w, pts: r.pts, rank: 0, major: true }; });
    GEO.rivers = handMajors.concat(NE.rivers.map(function (r) { return { name: r.name, w: 0.2, pts: r.line, rank: r.rank, major: false }; }));
    // Islands: every land piece except the mainland (the biggest one), given to the nearest colony.
    const regionIds = Object.keys(GEO.rings);
    const mainland = NE.land.reduce(function (best, r, i) { return r.length > NE.land[best].length ? i : best; }, 0);
    GEO.islands = [];
    NE.land.forEach(function (ring, i) {
      if (i === mainland || ring.length < 5) return;
      let cx = 0, cy = 0; ring.forEach(function (p) { cx += p[0]; cy += p[1]; });
      cx /= ring.length; cy /= ring.length;
      let owner = GEO.regionAt(cx, cy), bd = 1e9;
      // islands that belong to a colony other than the nearest one on the map (lon0, lat0, lon1, lat1 boxes)
      const OWNERS = [[-74.4, 40.45, -71.8, 41.3, "new-york"], [-70.95, 41.2, -69.9, 41.6, "massachusetts"], [-71.7, 41.1, -71.5, 41.25, "rhode-island"], [-73.6, 40.9, -73.3, 41.1, "connecticut"]];
      OWNERS.forEach(function (o) { if (cx >= o[0] && cx <= o[2] && cy >= o[1] && cy <= o[3]) owner = o[4]; });
      if (!owner) regionIds.forEach(function (id) {
        GEO.rings[id].forEach(function (rr) { for (let k = 0; k < rr.length; k++) { const d = Math.hypot(rr[k][0] - cx, (rr[k][1] - cy)); if (d < bd) { bd = d; owner = id; } } });
      });
      if (owner && (bd < 0.6 || GEO.regionAt(cx, cy) || OWNERS.some(function (o) { return cx >= o[0] && cx <= o[2] && cy >= o[1] && cy <= o[3]; }))) GEO.islands.push({ colony: owner, name: "island " + i, ring: ring });
    });
  }
  // Is a spot dry land (on the Natural Earth land and not in a lake)? Falls back to the hand-drawn outline.
  GEO.isLand = function (lon, lat) {
    if (!NE) return GEO.pointInRing(lon, lat, GEO.continent);
    let on = false;
    for (let i = 0; i < GEO.land.length && !on; i++) {
      const r = GEO.land[i];
      if (r.length < 4) continue;
      on = GEO.pointInRing(lon, lat, r);
    }
    if (!on) return false;
    for (let i = 0; i < GEO.lakes.length; i++) { const l = GEO.lakes[i], b = l.bbox; if (lon >= b[0] && lon <= b[2] && lat >= b[1] && lat <= b[3] && GEO.pointInRing(lon, lat, l.ring)) return false; }
    return true;
  };

  // Colonies that share a border with this one (a border piece used by both), plus pairs separated only by a bay or river.
  const EXTRA_NEIGHBOURS = [["delaware", "new-jersey"], ["maryland", "new-jersey"], ["connecticut", "new-york"], ["new-york", "rhode-island"]];
  GEO.neighbourColonies = function (id) {
    const mine = {};
    GEO.regionPieces[id].forEach(function (ring) { ring.forEach(function (n) { mine[n] = 1; }); });
    const out = {};
    Object.keys(GEO.regionPieces).forEach(function (other) {
      if (other === id || !T13.colonyById[other]) return;
      GEO.regionPieces[other].forEach(function (ring) { ring.forEach(function (n) { if (mine[n] && !GEO.isCoastName(n) && !GEO.isLineName(n) && !GEO.isFarName(n)) out[other] = 1; }); });
    });
    EXTRA_NEIGHBOURS.forEach(function (p) { if (p[0] === id) out[p[1]] = 1; if (p[1] === id) out[p[0]] = 1; });
    return Object.keys(out);
  };
})();

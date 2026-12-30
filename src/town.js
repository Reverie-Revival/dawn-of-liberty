// DAWN OF LIBERTY: the town maker and the town painter.
//
// plan(...)   builds one whole town layout once, for the BIGGEST size the town could reach (streets, every possible
//             house lot in order, wharves, fields, trees). The layout depends only on the town's seed, so the same
//             town always looks the same.
// slice(...)  picks what exists at a given population. Houses are taken from the front of the plan's list, so a
//             town that grows keeps every house it had and only gains new ones (the test checks this).
// draw(...)   paints a slice onto a canvas at street level. drawGlyph(...) paints the little town symbol used on
//             the colony map.
//
// All town maths is in metres, in the town's own frame: "u" runs along the main street and "v" across it
// (towards the water for a harbour town). draw() turns that frame to match the real shoreline.
(function () {
  "use strict";
  const T13 = (globalThis.T13 = globalThis.T13 || {});
  const Town = (T13.Town = {});

  // ---- 1. Settings --------------------------------------------------------------------------------------
  const R_MAX = 1000;            // the layout reaches this far from the town centre (metres)
  const HOUSE_CAP = 3600;        // most houses a town can ever have
  const PEOPLE_PER_HOUSE = 7.5;  // a household in 1763 (includes servants and enslaved people)
  const LOT_STEP = 17;           // distance between house lots along a street (metres)
  const ROAD_HALF = 4;           // half the width of a street (metres)
  const COLORS = {
    ground: "#d9d19c", grass: "#b8c282", common: "#a8ba70", dirt: "#efe2ba", dirtEdge: "#b79f6a",
    sea: "#2f6b78", seaShallow: "#4f9096", foam: "#eef4e8", river: "#4b8a9c", riverEdge: "#2f6477",
    wall: ["#ece1c6", "#d3bf93", "#dccdaa", "#c26c4e"],
    roof: ["#a9482f", "#7b5738", "#626d78", "#c3a35e", "#8d3c2d"],
    treeA: "#6f9a52", treeB: "#5d8a47", treeC: "#7ea65c", ink: "#4a3523",
  };

  // What the player can build in a town (the sectors DolPlay.townBuildings reports). Each one has a building kind drawn
  // at street level, a size in metres, and how many of them the town has room to show (more orders than that just
  // reuse the last spot). `near` says where it likes to stand: the shore, the river, or anywhere inland (from `phase`
  // degrees round the town, `from` metres out, so the different kinds do not all crowd the same side).
  const BUILT = {
    shipyards:   { kind: "shipyard",     name: "Shipyard",       w: 52, d: 44, count: 1, near: "shore" },
    fisheries:   { kind: "fishery",      name: "Fishery",        w: 46, d: 30, count: 1, near: "shore" },
    trading:     { kind: "tradinghouse", name: "Trading house",  w: 44, d: 30, count: 1, near: "shore" },
    mills:       { kind: "gristmill",    name: "Mill",           w: 28, d: 20, count: 1, near: "river" },
    schools:     { kind: "schoolhouse",  name: "School",         w: 32, d: 24, count: 1, near: "inland", phase: 200, from: 150 },
    militia:     { kind: "drillgreen",   name: "Militia drill green", w: 52, d: 42, count: 1, near: "inland", phase: 80, from: 150 },
    farms:       { kind: "farm",         name: "Farm",           w: 62, d: 46, count: 1, near: "inland", phase: 300, from: 260 },
    plantations: { kind: "plantation",   name: "Plantation",     w: 74, d: 54, count: 1, near: "inland", phase: 340, from: 300 },
    lumber:      { kind: "logyard",      name: "Lumber yard",    w: 40, d: 30, count: 1, near: "inland", phase: 150, from: 200 },
  };
  Town.BUILT = BUILT;
  Town.BUILT_NAMES = {}; Object.keys(BUILT).forEach(function (k) { Town.BUILT_NAMES[k] = BUILT[k].name; });
  const BUILT_SCALE = 1.4;       // built things are drawn this much bigger than their table size, so they read well at street level
  const BUILT_ORDER_BASE = 1000;   // special.order numbers from here up belong to built buildings (plan specials use 0, 1, 2 ...)

  // ---- 2. Small helpers --------------------------------------------------------------------------------
  function hashStr(s) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    return h >>> 0;
  }
  // mulberry32: a tiny seeded random number generator (same seed, same numbers, on every computer).
  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  const shadeCache = {};
  // Make a colour lighter (f > 1) or darker (f < 1).
  function shade(hex, f) {
    const key = hex + f;
    if (shadeCache[key]) return shadeCache[key];
    const n = parseInt(hex.slice(1), 16);
    const r = clamp(Math.round(((n >> 16) & 255) * f), 0, 255), g = clamp(Math.round(((n >> 8) & 255) * f), 0, 255), b = clamp(Math.round((n & 255) * f), 0, 255);
    return (shadeCache[key] = "rgb(" + r + "," + g + "," + b + ")");
  }
  Town.hashStr = hashStr; Town.rng = rng; Town.shade = shade;

  Town.houseCount = function (pop) { return clamp(Math.round(pop / PEOPLE_PER_HOUSE), 3, HOUSE_CAP); };
  // About how far the built-up part of a town reaches (metres).
  Town.radiusFor = function (pop) { return Math.sqrt(Town.houseCount(pop) * 420 / Math.PI) * 1.08 + 35; };
  // How much of the town the "Town" zoom level shows (radius in metres).
  Town.viewRadius = function (pop) { return clamp(Town.radiusFor(pop) * 0.9 + 60, 130, 260); };
  Town.R_MAX = R_MAX;

  // ---- 3. Building the whole plan ---------------------------------------------------------------------------
  // env: { coastal, river, style ("common", "grid" or "square"), shoreAngle (radians, points towards the sea),
  //        riverAngle (radians, direction the river runs) }
  const planCache = {};
  Town.buildPlan = function (seed, env) { return buildPlan(String(seed), env || {}); }; // uncached (the tests use it)
  Town.plan = function (seed, env, peekOnly) {
    env = env || {};
    const key = seed + "|" + (env.coastal ? "c" : "") + (env.river ? "r" : "") + (env.style || "") + "|" +
      (env.shoreAngle != null ? env.shoreAngle.toFixed(2) : "") + (env.shoreDist != null ? "d" + env.shoreDist : "") + "|" + (env.riverAngle != null ? env.riverAngle.toFixed(2) : "") + (env.notable ? "n" : "") + (env.pop ? "p" + env.pop : "");
    if (planCache[key]) return planCache[key];
    if (peekOnly) return null; // the caller only wanted to know whether the plan already exists
    return (planCache[key] = buildPlan(String(seed), env));
  };

  function buildPlan(seed, env) {
    const rand = rng(hashStr("town:" + seed));
    const coastal = !!env.coastal, river = !coastal && !!env.river;
    const style = env.style || ["common", "grid", "square"][Math.floor(rand() * 3)];
    const plan = { seed: seed, style: style, coastal: coastal, river: river };

    // The town's frame. For a harbour, +v points to the sea; for a river town, the streets run along the river.
    let theta;
    if (coastal) theta = (env.shoreAngle != null ? env.shoreAngle : rand() * Math.PI * 2) - Math.PI / 2;
    else if (river) theta = env.riverAngle != null ? env.riverAngle : rand() * Math.PI;
    else theta = (rand() - 0.5) * 0.7;
    plan.theta = theta;

    // Water. shoreV(u) is where the sea begins; riverC(u) is the middle of the river.
    const ph1 = rand() * 6.28, ph2 = rand() * 6.28, ph3 = rand() * 6.28;
    const shoreRandom = 80 + rand() * 50, shoreBase = env.shoreDist != null ? env.shoreDist : shoreRandom, riverBase = (rand() < 0.5 ? -1 : 1) * (95 + rand() * 60), riverHalf = 20 + rand() * 12;
    plan.shoreV = function (u) { return shoreBase + 16 * Math.sin(u / 150 + ph1) + 8 * Math.sin(u / 61 + ph2) + 34 * Math.sin(u / 340 + ph3); };
    plan.riverC = function (u) { return riverBase + 24 * Math.sin(u / 210 + ph1) + 9 * Math.sin(u / 83 + ph2); };
    plan.riverHalf = riverHalf;
    // Is this spot dry land with at least `margin` metres to spare?
    plan.landOK = function (u, v, margin) {
      if (coastal) return v < plan.shoreV(u) - margin;
      if (river) return Math.abs(v - plan.riverC(u)) > riverHalf + margin;
      return true;
    };

    // The central open space (the green, or the market or courthouse square), and the street sizes.
    const half = style === "common" ? { u: 52, v: 24 } : style === "grid" ? { u: 40, v: 28 } : { u: 36, v: 36 };
    plan.centre = { hu: half.u, hv: half.v };
    const blockV = style === "grid" ? 66 : style === "common" ? 72 : 80;
    const blockU = style === "grid" ? 96 : style === "common" ? 88 : 112;
    const wobble = style === "grid" ? 0 : style === "common" ? 7 : 3.5;

    // Streets: first the four that ring the central space (they also run on as country roads), then more outwards.
    const streets = [];
    function addStreet(kind, offset, sign, cls, country, bridge) {
      const phase = rand() * 6.28, wl = 90 + rand() * 90, amp = wobble * (0.6 + rand() * 0.8);
      const pts = [];
      for (let s = -R_MAX; s <= R_MAX; s += 8) {
        const w = amp * Math.sin(s / wl + phase) + amp * 0.4 * Math.sin(s / 31 + phase * 2);
        const u = kind === "along" ? s : offset + w, v = kind === "along" ? offset + w : s;
        if (Math.hypot(u, v) > R_MAX) continue;
        pts.push([u, v]);
      }
      // Split into pieces wherever the street would run into water (unless it has a bridge).
      let piece = [];
      const pieces = [];
      pts.forEach(function (p) {
        if (plan.landOK(p[0], p[1], 6) || (bridge && !(coastal && !plan.landOK(p[0], p[1], 6)))) piece.push(p);
        else { if (piece.length > 1) pieces.push(piece); piece = []; }
      });
      if (piece.length > 1) pieces.push(piece);
      pieces.forEach(function (pc) { streets.push({ id: streets.length, kind: kind, cls: cls, country: !!country, bridge: !!bridge, pts: pc }); });
    }
    const kV = Math.floor(R_MAX / blockV), kU = Math.floor(R_MAX / blockU);
    for (let k = 0; k <= kV; k++) {
      [-1, 1].forEach(function (sg) {
        if (k === 0 && sg === 1) { addStreet("along", half.v + 8, 1, "main", true, false); return; }
        addStreet("along", sg * (half.v + 8 + k * blockV), sg, k === 0 ? "main" : "side", k === 0, false);
      });
    }
    for (let k = 0; k <= kU; k++) {
      [-1, 1].forEach(function (sg) {
        const bridge = river && k === 0;
        addStreet("across", sg * (half.u + 8 + k * blockU * (0.9 + rand() * 0.2)), sg, k === 0 ? "main" : "side", k === 0, bridge);
      });
    }
    // Harbour towns get a Front Street that follows the shore.
    if (coastal) {
      const pts = [];
      for (let s = -R_MAX; s <= R_MAX; s += 8) {
        const v = plan.shoreV(s) - 30;
        if (Math.hypot(s, v) <= R_MAX) pts.push([s, v]);
      }
      streets.push({ id: streets.length, kind: "front", cls: "main", country: true, bridge: false, pts: pts });
    }
    plan.streets = streets;

    // Reserved spots houses must stay out of (the central space and every special building), as boxes in (u,v).
    const reserved = [{ u0: -half.u, u1: half.u, v0: -half.v, v1: half.v }];
    const specials = [];
    function addSpecial(kind, u, v, w, d, ang, unlock, extra) {
      const sp = { kind: kind, u: u, v: v, w: w, d: d, a: ang || 0, unlock: unlock, order: specials.length };
      if (extra) for (const k in extra) sp[k] = extra[k];
      specials.push(sp);
      reserved.push({ u0: u - w / 2 - 6, u1: u + w / 2 + 6, v0: v - d / 2 - 6, v1: v + d / 2 + 6 });
      return sp;
    }
    if (style === "common") {
      addSpecial("meeting", -half.u * 0.45, 0, 17, 13, 0, 0);
      addSpecial("church", half.u * 0.35, -2, 15, 9, 0, 250, { tower: 1 });
      addSpecial("market", half.u + 30, -half.v - 44, 24, 9, 0, 1500);
    } else if (style === "grid") {
      addSpecial("market", 0, 0, 30, 10, 0, 900);
      addSpecial("church", -half.u - 40, half.v + 40, 18, 10, 0, 250, { tower: 1 });
      addSpecial("meeting", half.u + 44, half.v + 44, 16, 12, 0, 0);
    } else {
      addSpecial("courthouse", 0, 0, 20, 14, 0, 250);
      addSpecial("church", -half.u - 38, -half.v - 40, 16, 10, 0, 250, { tower: 1 });
      addSpecial("market", half.u + 36, half.v + 40, 24, 9, 0, 1800);
    }
    // one landmark per notable town (Faneuil Hall, the State House ...): a bigger brick building with a cupola, always standing
    if (env.notable) {
      const nu = style === "common" ? -half.u - 36 : half.u + 42, nv = style === "grid" ? -half.v - 40 : -half.v - 38;
      addSpecial("notable", nu, nv, 22, 13, 0, 0, { label: env.notable });
    }
    addSpecial("church", -half.u - 150, -half.v - 120, 16, 10, 0, 3000, { tower: 1 });
    addSpecial("school", half.u + 110, -half.v - 90, 12, 8, 0, 900);
    addSpecial("tavern", -half.u - 90, half.v + 20, 14, 9, 0, 150, { sign: 1 });

    // Wharves, warehouses and ships for harbour towns; a mill for river towns.
    // The player's harbour buildings are given the best waterfront first; a wharf or warehouse that would sit on one is left out.
    plan.builtSlots = {};
    if (coastal) placeWaterSlots(plan, reserved, env.pop || 1500);
    plan.ships = [];
    if (coastal) {
      const wu = [0, 60, -62, 124, -128, 190, -196, 250];
      wu.forEach(function (u, i) {
        const sv = plan.shoreV(u);
        const len = 38 + rand() * 40;
        if (!onSlot(plan, u, sv - 8, 7, 12)) addSpecial("wharf", u, sv - 6 + len / 2, 7, len + 12, 0, 300 + i * 1500, { len: len, shoreV: sv });
        if (!onSlot(plan, u + 17, sv - 24, 20, 11)) addSpecial("warehouse", u + 17, sv - 24, 20, 11, 0, 700 + i * 1500);
        plan.ships.push({ u: u - 11, v: sv + len * 0.55, len: 22 + rand() * 8, a: Math.PI / 2 + (rand() - 0.5) * 0.15, unlock: 400 + i * 1600 });
        plan.ships.push({ u: u + 12, v: sv + len * 0.8, len: 14 + rand() * 7, a: Math.PI / 2 + (rand() - 0.5) * 0.2, unlock: 1100 + i * 1500 });
      });
      for (let i = 0; i < 6; i++) plan.ships.push({ u: (rand() - 0.5) * 460, v: plan.shoreV(0) + 120 + rand() * 120, len: 18 + rand() * 12, a: rand() * 6.28, unlock: 2500 + i * 1900, anchored: true });
    }
    if (river) {
      const mu = 30 + rand() * 80, sgn = plan.riverC(mu) > 0 ? 1 : -1;
      const bankV = plan.riverC(mu) - sgn * (riverHalf + 9);
      addSpecial("mill", mu, bankV, 14, 10, 0, 400, { wheelSide: sgn });
    }
    plan.specials = specials;
    plan.reserved = reserved;
    plan.open = [];
    placeBuiltSlots(plan, streets, coastal, river, riverHalf, env.pop || 1500);
    cutStreets(plan);

    // Every possible house lot along every street (both sides). They are filtered and ordered in finishPlan.
    const spots = [];
    plan.streets.forEach(function (st) {
      let carry = LOT_STEP * 0.5;
      for (let i = 0; i + 1 < st.pts.length; i++) {
        const a = st.pts[i], b = st.pts[i + 1], du = b[0] - a[0], dv = b[1] - a[1], seg = Math.hypot(du, dv) || 1;
        const tu = du / seg, tv = dv / seg;
        let pos = carry;
        while (pos < seg) {
          const cu = a[0] + tu * pos, cv = a[1] + tv * pos;
          [-1, 1].forEach(function (side) {
            if (st.kind === "front" && side === 1) return; // a front street only has houses on its land side
            const w = 8.5 + rand() * 4.5, d = 6.5 + rand() * 3, off = ROAD_HALF + 3 + d / 2;
            spots.push({ u: cu - tv * side * off, v: cv + tu * side * off, w: w, d: d, a: Math.atan2(tv, tu), street: st.id, front: st.kind === "front", r1: rand(), r2: rand(), r3: rand() });
          });
          pos += LOT_STEP + (rand() - 0.5) * 5;
        }
        carry = pos - seg;
      }
    });
    return finishPlan(plan, spots, rand);
  }

  // A simple "neighbourhood" lookup so we can ask "is anything close to here?" quickly.
  // Where things the player builds will stand. Worked out once when the town's plan is made (always the same places, no
  // dice), and kept free of houses, fields and trees by adding each spot to plan.reserved. A kind a town cannot use
  // (no harbour: no shipyard) gets no spot. Spots are tried in order and the first free one is used.
  // The rule (tools/tests/town.js checks it for every town): harbour buildings stand on dry land with their front at the
  // water; mills by the river or the shore; schools and drill greens inside town; farms, plantations and lumber yards past
  // the last houses, by the fields and trees. Each of those three keeps a wedge of open country behind it (plan.open): no
  // house is ever built there, at any size, and side streets stop at its edge. So in a town too big to show its real edge,
  // the countryside reaches in to a lot that a street view can still show.
  const HARBOUR_AT = { shipyards: -64, trading: 62, fisheries: -146, mills: 146 };   // favourite places along the shore (metres from the middle)
  const WATER_GAP = 6;            // metres of beach between a waterfront building and the water
  const OUTER_MIN = 150, OUTER_MAX = 235;   // how far out farms and lumber stand: past a small town's houses, never off the screen
  const OUTER_AT = { farms: 0, plantations: 180, lumber: 150 };   // favourite direction ON SCREEN (degrees, 0 = east): sideways, where there is most room
  const INNER_AT = { schools: 200, militia: 80 };   // favourite direction in the town's own frame
  const OPEN_IN = 30, OPEN_SIDE = 55, OPEN_SPREAD = 0.75;   // open country: metres kept clear on the town side and beside the lot, and how it widens going out
  const DRY_AROUND = 75;          // metres a field or lumber yard keeps from the water, so it is not part of the waterfront
  const COUNTRY_BEHIND = 230;     // and the land must run on this far behind it (inland, never out to sea or over the river)
  // Is this spot in the open country behind a farm, plantation or lumber yard (give or take `pad` metres)?
  function inOpen(plan, u, v, pad) {
    for (let i = 0; i < plan.open.length; i++) {
      const o = plan.open[i], along = u * o.du + v * o.dv;
      if (along < o.start - pad) continue;
      if (Math.abs(v * o.du - u * o.dv) < o.half + OPEN_SPREAD * Math.max(0, along - o.start) + pad) return true;
    }
    return false;
  }
  function wedgeFor(u, v, w, d) {
    const dist = Math.hypot(u, v) || 1, r = Math.max(w, d) / 2;
    return { du: u / dist, dv: v / dist, start: dist - r - OPEN_IN, half: r + OPEN_SIDE };
  }

  // The town's name sign floats over the top middle of a street view: a lot there would have its pin pushed somewhere else.
  function underSign(plan, u, v, pop) {
    const r = Town.viewRadius(pop), x = u * Math.cos(plan.theta) - v * Math.sin(plan.theta), y = u * Math.sin(plan.theta) + v * Math.cos(plan.theta);
    return Math.abs(x) < r * 0.6 && y < -r * 0.55;
  }
  function boxFree(plan, u, v, w, d, pad) {
    for (let i = 0; i < plan.reservedList.length; i++) {
      const r = plan.reservedList[i];
      if (u + w / 2 + pad > r.u0 && u - w / 2 - pad < r.u1 && v + d / 2 + pad > r.v0 && v - d / 2 - pad < r.v1) return false;
    }
    return true;
  }
  function dryBox(plan, u, v, w, d) {
    return [[-1, -1], [1, -1], [1, 1], [-1, 1]].every(function (c) { return plan.landOK(u + c[0] * w / 2, v + c[1] * d / 2, 5); });
  }
  // A river can run between the corners of a box: all of it must be on one bank.
  function oneBankOnly(plan, u, v, w, d) {
    if (!plan.river) return true;
    const side = function (x, y) { return y > plan.riverC(x); };
    const first = side(u, v);
    return [-0.5, -0.25, 0, 0.25, 0.5].every(function (f) { return side(u + f * w, v - d / 2) === first && side(u + f * w, v + d / 2) === first; });
  }
  function onSlot(plan, u, v, w, d) {
    return Object.keys(plan.builtSlots).some(function (k) {
      return plan.builtSlots[k].some(function (s) { return Math.abs(s.u - u) < (s.w + w) / 2 + 3 && Math.abs(s.v - v) < (s.d + d) / 2 + 3; });
    });
  }
  function takeSlot(plan, sector, u, v, w, d, extra) {
    const slot = { kind: BUILT[sector].kind, sector: sector, u: u, v: v, w: w, d: d, a: 0, slot: 0 };
    if (extra) for (const k in extra) slot[k] = extra[k];
    plan.builtSlots[sector] = [slot];
    plan.reservedList.push({ u0: u - w / 2, u1: u + w / 2, v0: v - d / 2, v1: v + d / 2 });
  }
  // Harbour towns: shipyard, trading house, fishery and mill along the shore, near the middle of the town.
  function placeWaterSlots(plan, reserved, pop) {
    plan.reservedList = reserved;
    Object.keys(HARBOUR_AT).forEach(function (sector) {
      const b = BUILT[sector];
      let w = b.w * BUILT_SCALE, d = b.d * BUILT_SCALE;
      for (let shrink = 0; shrink < 5; shrink++, w *= 0.85, d *= 0.85) {
        const far = shrink < 4 ? 190 : 400;   // shrink rather than wander off; the last try looks further
        for (let k = 0; k < 120; k++) {
          const u = HARBOUR_AT[sector] + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 8;
          if (Math.abs(u) > far) continue;
          if (shrink < 2 && underSign(plan, u, plan.shoreV(u) - WATER_GAP - d / 2, pop)) continue;
          const v = Math.min(plan.shoreV(u - w / 2), plan.shoreV(u), plan.shoreV(u + w / 2)) - WATER_GAP - d / 2;
          if (dryBox(plan, u, v, w, d) && boxFree(plan, u, v, w, d, 3)) { takeSlot(plan, sector, u, v, w, d, { wheel: 1 }); return; }
        }
      }
    });
  }
  function placeBuiltSlots(plan, streets, coastal, river, riverHalf, pop) {
    plan.reservedList = plan.reserved;
    function offStreets(u, v, w, d, which) {
      const reach = Math.max(w, d) / 2 + 4, list = which || streets;
      for (let i = 0; i < list.length; i++) {
        const pts = list[i].pts;
        for (let k = 0; k < pts.length; k++) if (Math.abs(pts[k][0] - u) < w / 2 + 5 && Math.abs(pts[k][1] - v) < d / 2 + 5 && Math.hypot(pts[k][0] - u, pts[k][1] - v) < reach + 4) return false;
      }
      return true;
    }
    // Try each candidate; if a crowded town has no free ground, try again a fifth smaller, up to three times, so that
    // everything you may build here has a lot (and a pin). The last try may cross a street.
    function place(sector, candidates) {
      const b = BUILT[sector];
      let w = b.w * BUILT_SCALE, d = b.d * BUILT_SCALE;
      for (let shrink = 0; shrink < 5; shrink++, w *= 0.8, d *= 0.8) {
        const list = candidates(w, d);
        for (let i = 0; i < list.length; i++) {
          const c = list[i];
          if (Math.hypot(c[0], c[1]) > R_MAX * 0.8 || !dryBox(plan, c[0], c[1], w, d) || !boxFree(plan, c[0], c[1], w, d, 5)) continue;
          if (shrink < 2 && underSign(plan, c[0], c[1], pop)) continue;
          if (shrink < 3 && sector !== "mills" && !offStreets(c[0], c[1], w, d)) continue;   // a mill stands on the bank, road or no road
          takeSlot(plan, sector, c[0], c[1], w, d, c[2]);
          return;
        }
      }
    }
    if (river) place("mills", function (w, d) {
      const out = [];
      for (let k = 0; k < 60; k++) {
        const u = 40 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 14;
        const rc = plan.riverC(u), sg = rc > 0 ? 1 : -1;   // which side of the river the town is on (the wheel faces the water)
        out.push([u, rc - sg * (riverHalf + WATER_GAP + d / 2), { wheel: sg }]);
      }
      return out;
    });
    const houses = Town.radiusFor(pop);
    Object.keys(INNER_AT).forEach(function (sector) {
      place(sector, function () {
        const out = [], from = clamp(houses * 0.55, 80, 130);
        for (let ring = 0; ring < 24; ring++) for (let k = 0; k < 48; k++) {
          const R = from + ring * 8, ang = (INNER_AT[sector] + k * 7.5) * Math.PI / 180;
          out.push([Math.cos(ang) * R, Math.sin(ang) * R]);
        }
        return out;
      });
    });
    const outer = clamp(houses + 30, OUTER_MIN, OUTER_MAX), rim = clamp(houses - 10, 120, 180), ct = Math.cos(plan.theta), st = Math.sin(plan.theta);
    const roads = streets.filter(function (s) { return s.country; });   // side streets give way to farmland; the country roads do not
    // Fields and lumber: well back from the water, off the roads, and with open country that swallows no school or drill green.
    // A town hemmed in by water or roads gives up, in turn, some size, then the margin from the water.
    Object.keys(OUTER_AT).forEach(function (sector) {
      const b = BUILT[sector];
      let w = b.w * BUILT_SCALE, d = b.d * BUILT_SCALE;
      for (let shrink = 0; shrink < 7; shrink++, w *= 0.85, d *= 0.85) {
        const dry = shrink < 3 ? DRY_AROUND : shrink < 4 ? 40 : shrink < 5 ? 14 : 0;
        for (const dr of [0, 18, -18, 36, -36, 55, 80]) {
          for (let k = 0; k < 37; k++) {
            const a = (OUTER_AT[sector] + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 10) * Math.PI / 180;
            const x = Math.cos(a) * (outer + dr), y = Math.sin(a) * (outer + dr) * 0.8;   // screens are wider than tall
            if (Math.hypot(x, y) < (shrink < 5 ? rim : 110)) continue;
            const u = x * ct + y * st, v = -x * st + y * ct;                               // screen direction into the town's frame
            if (!dryBox(plan, u, v, w, d) || !dryBox(plan, u, v, w + dry * 2, d + dry * 2) || oneBankOnly(plan, u, v, w + dry * 2, d + dry * 2) === false || !boxFree(plan, u, v, w, d, 5)) continue;
            if (shrink < 4 && underSign(plan, u, v, pop)) continue;
            if (shrink < 6 && !offStreets(u, v, w, d, roads)) continue;
            const wedge = wedgeFor(u, v, w, d), before = plan.open, back = Math.hypot(u, v) + COUNTRY_BEHIND;
            if (shrink < 6 && !(plan.landOK(wedge.du * back, wedge.dv * back, dry) && oneBankOnly(plan, (u + wedge.du * back) / 2, (v + wedge.dv * back) / 2, Math.abs(wedge.du * back - u), Math.abs(wedge.dv * back - v)))) continue;
            plan.open = [wedge];
            const swallows = ["schools", "militia"].some(function (k2) { const s = plan.builtSlots[k2]; return s && inOpen(plan, s[0].u, s[0].v, 20); });
            plan.open = before;
            if (swallows && shrink < 6) continue;
            plan.open.push(wedge);
            takeSlot(plan, sector, u, v, w, d);
            return;
          }
        }
      }
    });
    delete plan.reservedList;
  }
  // Side streets stop where the open country begins.
  function cutStreets(plan) {
    const out = [];
    plan.streets.forEach(function (s) {
      if (s.country) { s.id = out.length; out.push(s); return; }
      let piece = [];
      const end = function () { if (piece.length > 1) out.push({ id: out.length, kind: s.kind, cls: s.cls, country: false, bridge: s.bridge, pts: piece }); piece = []; };
      s.pts.forEach(function (p) { if (inOpen(plan, p[0], p[1], 0)) end(); else piece.push(p); });
      end();
    });
    plan.streets = out;
  }

  function makeHash(cell) {
    const map = {};
    return {
      cell: cell,
      add: function (item, u, v) { const k = Math.floor(u / cell) * 4096 + Math.floor(v / cell); (map[k] = map[k] || []).push(item); },
      near: function (u, v, r, fn) { // calls fn(item) for every item in the cells touching the box around (u,v)
        const c0 = Math.floor((u - r) / cell), c1 = Math.floor((u + r) / cell), d0 = Math.floor((v - r) / cell), d1 = Math.floor((v + r) / cell);
        for (let cu = c0; cu <= c1; cu++) for (let cv = d0; cv <= d1; cv++) {
          const list = map[cu * 4096 + cv];
          if (list) for (let i = 0; i < list.length; i++) if (fn(list[i]) === true) return true;
        }
        return false;
      },
    };
  }

  function finishPlan(plan, spots, rand) {
    // Street sample points, so a house can tell if it sits on some other street.
    const streetHash = makeHash(16);
    plan.streets.forEach(function (st) { st.pts.forEach(function (p) { streetHash.add({ s: st.id, u: p[0], v: p[1] }, p[0], p[1]); }); });

    const cand = [];
    spots.forEach(function (s) {
      if (Math.hypot(s.u, s.v) > R_MAX * 0.9) return;
      if (!plan.landOK(s.u, s.v, 10) || inOpen(plan, s.u, s.v, 10)) return;
      for (let i = 0; i < plan.reserved.length; i++) {
        const r = plan.reserved[i];
        if (s.u > r.u0 - 5 && s.u < r.u1 + 5 && s.v > r.v0 - 5 && s.v < r.v1 + 5) return;
      }
      const onOther = streetHash.near(s.u, s.v, 11, function (q) { return q.s !== s.street && Math.hypot(q.u - s.u, q.v - s.v) < 10.6; });
      if (onOther) return;
      const dist = Math.hypot(s.u, s.v);
      s.dist = dist;
      s.priority = dist * (0.85 + 0.3 * s.r1) - (s.front ? 30 : 0);
      cand.push(s);
    });
    cand.sort(function (a, b) { return a.priority - b.priority || a.u - b.u || a.v - b.v; });

    // Accept lots in order, skipping any that would overlap a house already accepted.
    const houseHash = makeHash(24);
    const houses = [];
    const prefMax = [];
    let runMax = 0;
    for (let i = 0; i < cand.length && houses.length < HOUSE_CAP; i++) {
      const s = cand[i], rr = 0.5 * Math.hypot(s.w, s.d) * 0.88;
      const clash = houseHash.near(s.u, s.v, 14, function (h) { return Math.hypot(h.u - s.u, h.v - s.v) < rr + h.rr + 1.2; });
      if (clash) continue;
      const rank = houses.length, grand = rank < 40 && s.r2 < 0.5;
      const h = {
        u: s.u, v: s.v, w: grand ? s.w + 3 : s.w, d: grand ? s.d + 1.5 : s.d, rr: rr, ca: Math.cos(s.a), sa: Math.sin(s.a), a: s.a, rank: rank,
        roof: s.dist < 260 ? (s.r2 < 0.4 ? 2 : s.r2 < 0.7 ? 0 : s.r2 < 0.9 ? 4 : 1) : (s.r2 < 0.55 ? 1 : s.r2 < 0.8 ? 3 : 0),
        wall: Math.floor(s.r3 * 4), chimney: s.r3 > 0.15 ? (s.r1 < 0.5 ? -1 : 1) : 0, grand: grand,
      };
      houseHash.add(h, h.u, h.v);
      houses.push(h);
      runMax = Math.max(runMax, s.dist);
      prefMax.push(runMax);
    }
    plan.houses = houses;
    plan.prefMax = prefMax;
    plan.maxHouses = houses.length;

    // Trees (a fixed shuffled list; the ones beside new houses are dropped when a slice is made).
    const trees = [];
    for (let i = 0; i < 1500; i++) {
      const ang = rand() * 6.28, rad = Math.sqrt(rand()) * R_MAX * 0.97;
      const u = Math.cos(ang) * rad, v = Math.sin(ang) * rad, r = 2.2 + rand() * 3.4;
      if (!plan.landOK(u, v, 5)) continue;
      let blocked = false;
      for (let k = 0; k < plan.reserved.length; k++) {
        const q = plan.reserved[k];
        if (u > q.u0 && u < q.u1 && v > q.v0 && v < q.v1 && k !== 0) { blocked = true; break; }
      }
      if (blocked || (plan.reserved[0].u0 < u && u < plan.reserved[0].u1 && plan.reserved[0].v0 < v && v < plan.reserved[0].v1)) continue;
      if (streetHash.near(u, v, 9, function (q) { return Math.hypot(q.u - u, q.v - v) < ROAD_HALF + r + 1.5; })) continue;
      trees.push({ u: u, v: v, r: r, c: Math.floor(rand() * 3), dist: Math.hypot(u, v) });
    }
    // A few trees on the green itself.
    const c0 = plan.reserved[0];
    for (let i = 0; i < 16; i++) {
      const u = c0.u0 + 6 + rand() * (c0.u1 - c0.u0 - 12), v = c0.v0 + 5 + rand() * (c0.v1 - c0.v0 - 10);
      let okTree = true;
      plan.specials.forEach(function (sp) { if (Math.abs(sp.u - u) < sp.w / 2 + 6 && Math.abs(sp.v - v) < sp.d / 2 + 6) okTree = false; });
      if (okTree) trees.push({ u: u, v: v, r: 3 + rand() * 2.2, c: Math.floor(rand() * 3), dist: 0, green: true });
    }
    // A wood beside the lumber yard: on its flanks and behind it (the side away from town).
    const yard = plan.builtSlots.lumber && plan.builtSlots.lumber[0];
    if (yard) {
      const out = Math.hypot(yard.u, yard.v) || 1, du = yard.u / out, dv = yard.v / out, wood = rng(hashStr("wood:" + plan.seed));
      for (let i = 0; i < 90; i++) {
        const along = -10 + wood() * 100, across = (wood() < 0.5 ? -1 : 1) * wood() * (yard.w / 2 + 55);
        const u = yard.u + du * along - dv * across, v = yard.v + dv * along + du * across, r = 2.8 + wood() * 3.2;
        if (!plan.landOK(u, v, 5) || Math.abs(u - yard.u) < yard.w / 2 + r + 2 && Math.abs(v - yard.v) < yard.d / 2 + r + 2) continue;
        if (plan.reserved.some(function (q, k) { return k > 0 && u > q.u0 - r && u < q.u1 + r && v > q.v0 - r && v < q.v1 + r; })) continue;
        if (streetHash.near(u, v, 9, function (q) { return Math.hypot(q.u - u, q.v - v) < ROAD_HALF + r + 1.5; })) continue;
        trees.push({ u: u, v: v, r: r, c: Math.floor(wood() * 3), dist: Math.hypot(u, v), wood: true });
      }
    }
    plan.trees = trees;

    // Fields on a loose grid. Which ones show depends on which houses exist (see slice).
    const fields = [];
    const cu = 104, cv = 76;
    for (let u = -R_MAX; u < R_MAX; u += cu) for (let v = -R_MAX; v < R_MAX; v += cv) {
      const w = 62 + rand() * 34, d = 46 + rand() * 24;
      const fu = u + cu / 2 + (rand() - 0.5) * 14, fv = v + cv / 2 + (rand() - 0.5) * 12;
      if (Math.hypot(fu, fv) > R_MAX * 0.94 || Math.hypot(fu, fv) < 60) continue;
      const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
      let ok = true;
      for (let i = 0; i < 4 && ok; i++) ok = plan.landOK(fu + corners[i][0] * w / 2, fv + corners[i][1] * d / 2, 8);
      for (let k = 0; k < plan.reserved.length && ok; k++) {
        const q = plan.reserved[k];
        if (fu + w / 2 > q.u0 && fu - w / 2 < q.u1 && fv + d / 2 > q.v0 && fv - d / 2 < q.v1) ok = false;
      }
      if (!ok) continue;
      const t = rand();
      fields.push({ u: fu, v: fv, w: w, d: d, kind: t < 0.5 ? 0 : t < 0.72 ? 1 : t < 0.9 ? 2 : 3, tone: rand(), dist: Math.hypot(fu, fv), open: inOpen(plan, fu, fv, 0) }); // 0 ploughed, 1 pasture, 2 orchard, 3 meadow
    }
    plan.fields = fields;

    // The bumpy outline of the ground around the town.
    const bumps = [];
    for (let i = 0; i < 24; i++) bumps.push(0.9 + rand() * 0.12);
    plan.groundBumps = bumps;
    return plan;
  }

  // ---- 4. What exists at a given population -------------------------------------------------------------
  // buildings (optional) forces things to exist whatever the population: { church: 2, wharves: 3, market: true, ships: 4 }.
  Town.slice = function (plan, pop, buildings) {
    buildings = buildings || {};
    const n = Math.min(plan.houses.length, Town.houseCount(pop));
    const key = n + "|" + Math.floor(pop / 50) + "|" + JSON.stringify(buildings);
    if (plan._sliceKey === key) return plan._slice;
    const activeR = plan.prefMax[n - 1] || 40;

    const need = { church: buildings.church | 0, wharf: (buildings.wharves != null ? buildings.wharves : buildings.wharf) | 0, market: buildings.market ? 1 : 0,
      mill: buildings.mill ? 1 : 0, school: buildings.school ? 1 : 0, tavern: buildings.tavern ? 1 : 0, meeting: buildings.meeting ? 1 : 0, courthouse: buildings.courthouse ? 1 : 0 };
    const have = {};
    const specials = plan.specials.filter(function (sp) {
      const on = sp.unlock <= pop || (have[sp.kind] || 0) < (need[sp.kind] || 0);
      if (on) have[sp.kind] = (have[sp.kind] || 0) + 1;
      return on;
    });
    // Things the player built (buildings.built = { shipyards: 1, ... }): the spots were reserved when the plan was made.
    const built = buildings.built || {};
    Object.keys(built).forEach(function (sector) {
      const slots = plan.builtSlots && plan.builtSlots[sector];
      if (!slots || !(built[sector] > 0)) return;
      // one building per sector, drawn bigger and richer for each tier the count has reached
      const sl0 = slots[0], ti = tierInfo(sector, built[sector]);
      specials.push({ kind: sl0.kind, sector: sector, u: sl0.u, v: sl0.v, w: sl0.w, d: sl0.d, a: 0, unlock: 0, wheel: sl0.wheel, built: true, tier: ti.tier, tierName: ti.name, count: built[sector], order: BUILT_ORDER_BASE + specials.length });
    });
    const shipsForced = buildings.ships | 0;
    const ships = plan.ships.filter(function (sh, i) { return sh.unlock <= pop || i < shipsForced; });

    // Where the houses are (so fields and trees can stay out of the way).
    const hh = makeHash(24);
    for (let i = 0; i < n; i++) hh.add(plan.houses[i], plan.houses[i].u, plan.houses[i].v);
    const trees = plan.trees.filter(function (t) {
      if (t.green || t.wood) return true;
      if (t.dist < activeR * 0.35 && t.c !== 0) return false; // the crowded middle keeps only a few trees
      return !hh.near(t.u, t.v, 16, function (h) { return Math.hypot(h.u - t.u, h.v - t.v) < h.rr + t.r + 1.5; });
    });
    const fields = plan.fields.filter(function (f) {
      if (f.dist < activeR * 0.9 && !f.open) return false;
      return !hh.near(f.u, f.v, Math.max(f.w, f.d) * 0.6 + 12, function (h) { return Math.abs(h.u - f.u) < f.w / 2 + 7 && Math.abs(h.v - f.v) < f.d / 2 + 7; });
    });
    const result = { n: n, pop: pop, activeR: activeR, houses: plan.houses.slice(0, n), specials: specials, ships: ships, trees: trees, fields: fields };
    plan._sliceKey = key; plan._slice = result;
    return result;
  };

  // The real surroundings of a town on the map: which way is the sea, which way does the river run.
  Town.envFor = function (town, colony) {
    const GEO = T13.GEO, region = colony ? colony.region : "";
    const env = { pop: town.pop, notable: (T13.NOTABLE || {})[town.id] || null, coastal: !!town.coastal, river: !!town.river, style: region === "New England" ? "common" : region === "Middle" ? "grid" : "square" };
    if (!GEO) return env;
    if (town.coastal) {
      // nearest real shoreline (Natural Earth land outlines when loaded), then which side of it is open water
      const rings = GEO.land || [GEO.continent].concat(GEO.islands.map(function (i) { return i.ring; }));
      const q = GEO.nearestOnLines(town.lon, town.lat, rings.map(function (r) { return r.concat([r[0]]); }));
      if (q && q.dist < 0.3) {
        const len = Math.hypot(q.tx, q.ty) || 1, tx = q.tx / len, ty = q.ty / len;
        const options = [[-ty, tx], [ty, -tx]];
        // try a few distances: exactly one side of the shore should be open water
        search: for (let d = 0.01; d <= 0.1; d *= 2) {
          for (let i = 0; i < 2; i++) {
            const wl = T13.proj.inv(q.x + options[i][0] * d, q.y + options[i][1] * d), other = T13.proj.inv(q.x - options[i][0] * d, q.y - options[i][1] * d);
            if (!GEO.isLand(wl[0], wl[1]) && GEO.isLand(other[0], other[1])) { env.shoreAngle = Math.atan2(options[i][1], options[i][0]); break search; }
          }
        }
        if (env.shoreAngle == null) { // narrow inlets: look in 16 directions for the nearest open water
          fallback: for (let d = 0.02; d <= 0.2; d += 0.02) {
            for (let i = 0; i < 16; i++) {
              const ang = i * Math.PI / 8, wl = T13.proj.inv(q.x + Math.cos(ang) * d, q.y + Math.sin(ang) * d);
              if (!GEO.isLand(wl[0], wl[1])) { env.shoreAngle = ang; break fallback; }
            }
          }
        }
        // how far the real water is from the town centre, so the inset's shore sits where the map's shore is (kept in a sensible range)
        env.shoreDist = Math.round(Math.max(50, Math.min(200, q.dist * T13.proj.metersPerUnit)));
      }
    } else if (town.river) {
      const q = GEO.nearestOnLines(town.lon, town.lat, GEO.rivers.map(function (r) { return r.pts; }));
      if (q && q.dist < 0.2) env.riverAngle = Math.atan2(q.ty, q.tx);
    }
    return env;
  };
  const envCache = {};
  Town.planFor = function (town, colony, peekOnly) {
    const env = envCache[town.id] || (envCache[town.id] = Town.envFor(town, colony));
    return Town.plan(town.id, env, peekOnly);
  };

  // ---- 5. Painting a town at street level --------------------------------------------------------------------------
  // view: { x, y (screen position of the town centre, pixels), s (pixels per metre), W, H (canvas size), alpha (0 to 1) }
  // Empty lots in a slice: for each kind of building the town has room for, the next spot that has nothing built on it
  // (built things take the spots in order, see slice). Capped so a town shows "a few", not a field of plus signs.
  const MAX_LOTS = 9;   // one for each kind in BUILT
  // allow (optional): { sector: true } of what may be built here; other sectors get no lot (the map passes it for your own towns).
  Town.lots = function (plan, sl, allow) {
    const key = allow ? Object.keys(allow).sort().join() : "*";
    if (sl._lots && sl._lotsKey === key) return sl._lots;
    const taken = {};
    sl.specials.forEach(function (sp) { if (sp.built && sp.sector) taken[sp.sector] = (taken[sp.sector] || 0) + 1; });
    const out = [];
    Object.keys(BUILT).forEach(function (sector) {
      const slots = plan.builtSlots && plan.builtSlots[sector], n = taken[sector] || 0;
      if (!slots || n >= 1 || out.length >= MAX_LOTS || (allow && !allow[sector])) return;
      const sl0 = slots[n];
      out.push({ sector: sector, kind: sl0.kind, u: sl0.u, v: sl0.v, w: sl0.w, d: sl0.d, name: BUILT[sector].name });
    });
    sl._lots = out; sl._lotsKey = key;
    return out;
  };

  // Drawn on top of the finished map picture each time the pointer moves: the hovered building lifts a little and gets a
  // soft gold glow. Cheap (one building), so the whole map is not repainted for a hover. view: { x, y, s, hoverOrder }.
  Town.drawOverlay = function (ctx, plan, sl, view) {
    if (view.hoverOrder == null && !view.hoverLot) return;
    const s = view.s, th = plan.theta, ct = Math.cos(th), st = Math.sin(th);
    const upU = -st, upV = -ct, sunU = 0.55 * ct + 0.8 * st, sunV = -0.55 * st + 0.8 * ct;
    const lightSide = function (nu, nv) { return nu * -sunU + nv * -sunV; };
    const px = 1 / s;
    (view.hoverLot ? sl._lots || [] : []).forEach(function (lot) {   // an empty lot under the pointer: warmer fill, solid gold edge
      if (lot.sector !== view.hoverLot) return;
      ctx.save();
      ctx.translate(view.x, view.y); ctx.rotate(th); ctx.scale(s, s);
      const x = lot.u - lot.w / 2, y = lot.v - lot.d / 2 + upV * 1.5;
      ctx.fillStyle = "rgba(255,226,120,0.42)"; ctx.fillRect(x, y, lot.w, lot.d);
      ctx.shadowColor = "rgba(255,214,90,0.95)"; ctx.shadowBlur = 9;
      ctx.strokeStyle = "#e0a820"; ctx.lineWidth = Math.max(2 * px, 0.8); ctx.strokeRect(x, y, lot.w, lot.d);
      ctx.restore();
    });
    sl.specials.forEach(function (sp) {
      if (sp.order !== view.hoverOrder) return;
      ctx.save();
      ctx.translate(view.x, view.y); ctx.rotate(th); ctx.scale(s, s);
      ctx.lineJoin = "round"; ctx.lineCap = "round";
      const wharf = sp.kind === "wharf", top = wharf ? sp.shoreV - 6 : sp.v - sp.d / 2, len = wharf ? sp.len + 6 : sp.d;
      if (!wharf) { ctx.translate(upU * 2.2, upV * 2.2); drawSpecial(ctx, sp, upU, upV, sunU, sunV, lightSide, s * 8, px); }   // the lift
      ctx.shadowColor = "rgba(255,214,90,0.95)"; ctx.shadowBlur = 9;
      ctx.strokeStyle = "rgba(255,226,120,0.95)"; ctx.lineWidth = Math.max(1.6 * px, 0.6);
      ctx.strokeRect(sp.u - sp.w / 2 - 1.5, top - 1.5 + upV * 3.5, sp.w + 3, len + 3);
      ctx.restore();
    });
  };

  Town.draw = function (ctx, plan, sl, view) {
    const s = view.s, alpha = view.alpha == null ? 1 : view.alpha;
    if (alpha <= 0.01) return;
    const th = plan.theta, ct = Math.cos(th), st = Math.sin(th);
    // The visible box in the town's own (u,v) frame.
    let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9;
    [[0, 0], [view.W, 0], [view.W, view.H], [0, view.H]].forEach(function (c) {
      const dx = (c[0] - view.x) / s, dy = (c[1] - view.y) / s;
      const u = dx * ct + dy * st, v = -dx * st + dy * ct;
      u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v);
    });
    const pad = 30; u0 -= pad; u1 += pad; v0 -= pad; v1 += pad;
    // Which way is "up the screen" and "towards the sun" in the town's frame.
    const upU = -st, upV = -ct; // "up the screen" (0,-1) turned into the town's (u,v) frame
    const sunU = 0.55 * ct + 0.8 * st, sunV = -0.55 * st + 0.8 * ct; // shadows fall down and right on screen
    const lightSide = function (nu, nv) { return nu * -sunU + nv * -sunV; }; // positive when a surface faces the light

    ctx.save();
    ctx.translate(view.x, view.y);
    ctx.rotate(th);
    ctx.scale(s, s);
    const px = 1 / s; // one screen pixel, in metres
    ctx.lineJoin = "round"; ctx.lineCap = "round";
    ctx.globalAlpha = alpha;

    // -- ground
    ctx.fillStyle = COLORS.ground;
    ctx.beginPath();
    const bumps = plan.groundBumps, nb = bumps.length;
    for (let i = 0; i <= nb; i++) {
      const ang = (i % nb) / nb * 6.2832, r = R_MAX * bumps[i % nb];
      if (i === 0) ctx.moveTo(Math.cos(ang) * r, Math.sin(ang) * r); else ctx.lineTo(Math.cos(ang) * r, Math.sin(ang) * r);
    }
    ctx.closePath();
    ctx.fill();
    ctx.lineWidth = 3 * px; ctx.strokeStyle = "rgba(120,95,55,0.55)"; ctx.stroke();
    ctx.clip(); // everything else stays inside the ground

    // soft patches of grass and bare earth
    const rr = rng(hashStr("patch" + plan.seed));
    for (let i = 0; i < 70; i++) {
      const ang = rr() * 6.28, rad = Math.sqrt(rr()) * R_MAX * 0.95, pu = Math.cos(ang) * rad, pv = Math.sin(ang) * rad, pr = 40 + rr() * 90, tone = rr();
      if (pu + pr < u0 || pu - pr > u1 || pv + pr < v0 || pv - pr > v1) continue;
      ctx.fillStyle = tone < 0.6 ? "rgba(150,175,95,0.22)" : "rgba(200,170,110,0.2)";
      ctx.beginPath(); ctx.ellipse(pu, pv, pr, pr * 0.7, tone * 3, 0, 6.2832); ctx.fill();
    }

    // -- water
    const sea = plan.coastal, riv = plan.river;
    if (sea) {
      const ua = Math.max(u0 - 40, -R_MAX * 1.3), ub = Math.min(u1 + 40, R_MAX * 1.3), step = Math.max(10, 6 * px);
      const line = function (off) { ctx.beginPath(); for (let u = ua; u <= ub + step; u += step) { const v = plan.shoreV(u) + off; if (u === ua) ctx.moveTo(u, v); else ctx.lineTo(u, v); } };
      ctx.fillStyle = COLORS.sea;
      line(0); ctx.lineTo(ub + step, v1 + 80); ctx.lineTo(ua, v1 + 80); ctx.closePath(); ctx.fill();
      // shallows, then foam, then a few engraved wave lines
      ctx.strokeStyle = COLORS.seaShallow;
      [26, 17, 9].forEach(function (w, i) { ctx.lineWidth = w; ctx.globalAlpha = alpha * (0.35 + i * 0.2); line(w / 2 - 2); ctx.stroke(); });
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = COLORS.foam; ctx.lineWidth = Math.max(1.6, 2.2 * px); line(0); ctx.stroke();
      ctx.strokeStyle = "rgba(235,245,235,0.35)"; ctx.lineWidth = Math.max(0.8, 1.2 * px); ctx.setLineDash([9, 7]);
      [36, 52, 74, 100].forEach(function (off) { line(off); ctx.stroke(); });
      ctx.setLineDash([]);
    } else if (riv) {
      const ua = Math.max(u0 - 40, -R_MAX * 1.3), ub = Math.min(u1 + 40, R_MAX * 1.3), step = Math.max(10, 6 * px), hw = plan.riverHalf;
      const bank = function (sg) { for (let u = ua; u <= ub + step; u += step) { const v = plan.riverC(u) + sg * hw; if (u === ua) ctx.moveTo(u, v); else ctx.lineTo(u, v); } };
      ctx.beginPath(); bank(-1);
      for (let u = ub + step; u >= ua; u -= step) ctx.lineTo(u, plan.riverC(u) + hw);
      ctx.closePath();
      ctx.fillStyle = COLORS.river; ctx.fill();
      ctx.strokeStyle = COLORS.riverEdge; ctx.lineWidth = Math.max(1.4, 2 * px);
      ctx.beginPath(); bank(-1); ctx.stroke(); ctx.beginPath(); bank(1); ctx.stroke();
      ctx.strokeStyle = "rgba(235,245,235,0.4)"; ctx.lineWidth = Math.max(0.8, 1.2 * px); ctx.setLineDash([10, 8]);
      ctx.beginPath(); for (let u = ua; u <= ub + step; u += step) { const v = plan.riverC(u); if (u === ua) ctx.moveTo(u, v); else ctx.lineTo(u, v); } ctx.stroke();
      ctx.setLineDash([]);
    }

    // -- fields, orchards and fences
    const detail = s * 8; // how many pixels an 8 metre feature takes up
    sl.fields.forEach(function (f) {
      if (f.u + f.w / 2 < u0 || f.u - f.w / 2 > u1 || f.v + f.d / 2 < v0 || f.v - f.d / 2 > v1) return;
      const x0 = f.u - f.w / 2, y0 = f.v - f.d / 2;
      ctx.fillStyle = f.kind === 0 ? (f.tone < 0.5 ? "#d4c08a" : "#c8b57e") : f.kind === 1 ? "#b4c37c" : f.kind === 2 ? "#bcc986" : "#c1cb86";
      ctx.fillRect(x0, y0, f.w, f.d);
      if (f.kind === 0 && detail > 6) { // furrows
        ctx.strokeStyle = "rgba(120,92,50,0.38)"; ctx.lineWidth = Math.max(0.5, 0.9 * px); ctx.beginPath();
        for (let y = y0 + 3; y < y0 + f.d; y += 3.2) { ctx.moveTo(x0, y); ctx.lineTo(x0 + f.w, y); }
        ctx.stroke();
      } else if (f.kind === 2 && detail > 3) { // orchard trees in rows
        ctx.fillStyle = "rgba(60,90,40,0.28)";
        ctx.beginPath();
        for (let y = y0 + 6; y < y0 + f.d - 3; y += 9) for (let x = x0 + 6; x < x0 + f.w - 3; x += 9) { ctx.moveTo(x + 3.2 + 1, y + 1.4); ctx.arc(x + 1, y + 1.4, 3.2, 0, 6.2832); }
        ctx.fill();
        ctx.fillStyle = f.tone < 0.5 ? COLORS.treeC : COLORS.treeA;
        ctx.beginPath();
        for (let y = y0 + 6; y < y0 + f.d - 3; y += 9) for (let x = x0 + 6; x < x0 + f.w - 3; x += 9) { ctx.moveTo(x + 3.2, y); ctx.arc(x, y, 3.2, 0, 6.2832); }
        ctx.fill();
      }
      if (f.kind !== 3) { // split-rail fence
        ctx.strokeStyle = "rgba(95,70,40,0.75)"; ctx.lineWidth = Math.max(0.7, 1.1 * px); ctx.setLineDash([2.2, 1.6]);
        ctx.strokeRect(x0, y0, f.w, f.d); ctx.setLineDash([]);
      }
    });

    // -- streets and roads
    const reachR = sl.activeR + 34;
    const roadPath = function (extra) {
      ctx.beginPath();
      plan.streets.forEach(function (stt) {
        let open = false;
        for (let i = 0; i < stt.pts.length; i++) {
          const p = stt.pts[i], on = Math.hypot(p[0], p[1]) <= reachR || (stt.country && extra);
          if (p[0] < u0 - 20 || p[0] > u1 + 20 || p[1] < v0 - 20 || p[1] > v1 + 20) { open = false; continue; }
          if (!on) { open = false; continue; }
          const isStreet = Math.hypot(p[0], p[1]) <= reachR;
          if (extra === "country" && isStreet) { open = false; continue; }
          if (extra === "town" && !isStreet) { open = false; continue; }
          if (!open) { ctx.moveTo(p[0], p[1]); open = true; } else ctx.lineTo(p[0], p[1]);
        }
      });
    };
    // country roads (thin), then town streets (wide) with a darker edge
    ctx.strokeStyle = COLORS.dirtEdge; ctx.lineWidth = 5.2; roadPath("country"); ctx.stroke();
    ctx.strokeStyle = COLORS.dirt; ctx.lineWidth = 3.6; roadPath("country"); ctx.stroke();
    ctx.strokeStyle = COLORS.dirtEdge; ctx.lineWidth = ROAD_HALF * 2 + 1.6; roadPath("town"); ctx.stroke();
    ctx.strokeStyle = COLORS.dirt; ctx.lineWidth = ROAD_HALF * 2; roadPath("town"); ctx.stroke();
    // a bridge where a street crosses the river
    if (riv) {
      plan.streets.forEach(function (stt) {
        if (!stt.bridge) return;
        ctx.strokeStyle = "#7a5a36"; ctx.lineWidth = ROAD_HALF * 2 + 2.4; ctx.beginPath();
        let started = false;
        stt.pts.forEach(function (p) { if (Math.abs(p[1] - plan.riverC(p[0])) < plan.riverHalf + 8 && Math.hypot(p[0], p[1]) < reachR + 60) { if (!started) { ctx.moveTo(p[0], p[1]); started = true; } else ctx.lineTo(p[0], p[1]); } });
        ctx.stroke();
        ctx.strokeStyle = "#c9a56a"; ctx.lineWidth = ROAD_HALF * 2 - 0.6; ctx.stroke();
      });
    }

    // -- the green or square
    const cr = plan.reserved[0];
    ctx.fillStyle = plan.style === "common" ? COLORS.common : "#e3d3a2";
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(cr.u0, cr.v0, cr.u1 - cr.u0, cr.v1 - cr.v0, 6); else ctx.rect(cr.u0, cr.v0, cr.u1 - cr.u0, cr.v1 - cr.v0);
    ctx.fill();
    ctx.strokeStyle = "rgba(90,110,60,0.55)"; ctx.lineWidth = 1.5; ctx.stroke();
    if (detail > 5 && plan.style === "common") { // footpaths across the green
      ctx.strokeStyle = "rgba(235,222,175,0.9)"; ctx.lineWidth = 2; ctx.beginPath();
      ctx.moveTo(cr.u0 + 2, cr.v0 + 2); ctx.lineTo(cr.u1 - 2, cr.v1 - 2); ctx.moveTo(cr.u0 + 2, cr.v1 - 2); ctx.lineTo(cr.u1 - 2, cr.v0 + 2); ctx.stroke();
    }

    // -- wharves go on before houses so the buildings can sit on them
    sl.specials.forEach(function (sp) {
      if (sp.kind !== "wharf") return;
      if (sp.u + 8 < u0 || sp.u - 8 > u1) return;
      const top = sp.shoreV - 6, len = sp.len + 6;
      ctx.fillStyle = "#a88a58"; ctx.fillRect(sp.u - 3.6, top, 7.2, len);
      ctx.strokeStyle = "rgba(70,50,28,0.6)"; ctx.lineWidth = Math.max(0.5, 0.8 * px); ctx.strokeRect(sp.u - 3.6, top, 7.2, len);
      if (detail > 6) { ctx.beginPath(); for (let y = top + 2.2; y < top + len; y += 2.2) { ctx.moveTo(sp.u - 3.6, y); ctx.lineTo(sp.u + 3.6, y); } ctx.stroke(); }
      ctx.fillStyle = "#5a4326"; ctx.beginPath();
      for (let y = top + 3; y < top + len; y += 6) { ctx.moveTo(sp.u - 3.6 + 0.7, y); ctx.arc(sp.u - 3.6, y, 0.7, 0, 6.2832); ctx.moveTo(sp.u + 3.6 + 0.7, y); ctx.arc(sp.u + 3.6, y, 0.7, 0, 6.2832); }
      ctx.fill();
    });

    // -- house shadows, walls and roofs (batched by colour so thousands of houses stay quick)
    const hs = sl.houses.filter(function (h) { return h.u > u0 - 15 && h.u < u1 + 15 && h.v > v0 - 15 && h.v < v1 + 15; });
    const tiny = s * 10 < 4;
    const corner = function (h, ex, ey, ox, oy) { // one corner of a house footprint, moved by (ox, oy)
      return [h.u + ex * h.ca - ey * h.sa + ox, h.v + ex * h.sa + ey * h.ca + oy];
    };
    const rectPath = function (h, ox, oy, e0, e1) { // part of the footprint from d*e0 to d*e1 (across the ridge)
      const hw = h.w / 2, y0 = h.d * (e0 - 0.5), y1 = h.d * (e1 - 0.5);
      const p0 = corner(h, -hw, y0, ox, oy), p1 = corner(h, hw, y0, ox, oy), p2 = corner(h, hw, y1, ox, oy), p3 = corner(h, -hw, y1, ox, oy);
      ctx.moveTo(p0[0], p0[1]); ctx.lineTo(p1[0], p1[1]); ctx.lineTo(p2[0], p2[1]); ctx.lineTo(p3[0], p3[1]); ctx.closePath();
    };
    if (tiny) {
      for (let r = 0; r < COLORS.roof.length; r++) {
        ctx.fillStyle = COLORS.roof[r]; ctx.beginPath();
        hs.forEach(function (h) { if (h.roof === r) rectPath(h, 0, 0, 0, 1); });
        ctx.fill();
      }
    } else {
      // soft shadows
      ctx.fillStyle = "rgba(55,40,20,0.24)"; ctx.beginPath();
      hs.forEach(function (h) { rectPath(h, sunU * 3.6, sunV * 3.6, 0, 1); });
      ctx.fill();
      // walls (the house footprint stacked up the screen a little gives the 3D look)
      for (let w = 0; w < COLORS.wall.length; w++) {
        ctx.fillStyle = shade(COLORS.wall[w], 0.86); ctx.beginPath();
        hs.forEach(function (h) { if (h.wall === w) { rectPath(h, upU * 0.7, upV * 0.7, 0, 1); rectPath(h, upU * 1.4, upV * 1.4, 0, 1); } });
        ctx.fill();
      }
      // roofs: each side of the ridge is shaded by whether it faces the sun
      for (let r = 0; r < COLORS.roof.length; r++) {
        for (let side = 0; side < 2; side++) {
          [true, false].forEach(function (lit) {
            ctx.fillStyle = shade(COLORS.roof[r], lit ? 1.12 : 0.82); ctx.beginPath();
            let any = false;
            hs.forEach(function (h) {
              if (h.roof !== r) return;
              // the two roof halves face +/- across the house (its normal is (-sa, ca))
              const faceSign = side === 0 ? -1 : 1, isLit = lightSide(-h.sa * faceSign, h.ca * faceSign) > 0;
              if (isLit !== lit) return;
              rectPath(h, upU * 2, upV * 2, side === 0 ? 0 : 0.5, side === 0 ? 0.5 : 1); any = true;
            });
            if (any) ctx.fill();
          });
        }
      }
      if (detail > 7) { // ridge lines and chimneys
        ctx.strokeStyle = "rgba(50,30,18,0.5)"; ctx.lineWidth = Math.max(0.5, 0.7 * px); ctx.beginPath();
        hs.forEach(function (h) {
          const a = corner(h, -h.w / 2, 0, upU * 2, upV * 2), b = corner(h, h.w / 2, 0, upU * 2, upV * 2);
          ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]);
        });
        ctx.stroke();
        ctx.fillStyle = "#7d5b45"; ctx.beginPath();
        hs.forEach(function (h) {
          if (!h.chimney) return;
          const c = corner(h, h.chimney * h.w * 0.3, 0, upU * 2.6, upV * 2.6);
          ctx.moveTo(c[0] + 0.9, c[1]); ctx.rect(c[0] - 0.9, c[1] - 0.9, 1.8, 1.8);
        });
        ctx.fill();
      }
    }

    // -- the big buildings
    sl.specials.forEach(function (sp) {
      if (sp.kind === "wharf") return;
      if (sp.u + 30 < u0 || sp.u - 30 > u1 || sp.v + 30 < v0 || sp.v - 30 > v1) return;
      drawSpecial(ctx, sp, upU, upV, sunU, sunV, lightSide, detail, px);
    });

    // -- the building under the pointer gets a gold outline
    if (view.highlight != null) {
      sl.specials.forEach(function (sp) {
        if (sp.order !== view.highlight) return;
        const top = sp.kind === "wharf" ? sp.shoreV - 6 : sp.v - sp.d / 2, len = sp.kind === "wharf" ? sp.len + 6 : sp.d;
        ctx.save();
        ctx.fillStyle = "rgba(255,222,110,0.28)"; ctx.fillRect(sp.u - sp.w / 2 - 2, top - 2 + upV * 1.5, sp.w + 4, len + 4);
        ctx.strokeStyle = "#f2c230"; ctx.lineWidth = Math.max(2 * px, 0.8); ctx.strokeRect(sp.u - sp.w / 2 - 2, top - 2 + upV * 1.5, sp.w + 4, len + 4);
        ctx.restore();
      });
    }

    // -- empty lots: reserved building spots with nothing on them yet. A faint dashed outline and a small "+" say "you can build here".
    if (view.lots) {
      ctx.save();
      view.lots.forEach(function (lot) {
        if (lot.u + 60 < u0 || lot.u - 60 > u1 || lot.v + 60 < v0 || lot.v - 60 > v1) return;
        const hot = false, x = lot.u - lot.w / 2, y = lot.v - lot.d / 2 + upV * 1.5;
        ctx.globalAlpha = alpha * (hot ? 0.95 : 0.9);
        ctx.fillStyle = hot ? "rgba(255,238,170,0.38)" : "rgba(255,248,220,0.3)"; ctx.fillRect(x, y, lot.w, lot.d);
        ctx.strokeStyle = hot ? "#c8921c" : "rgba(92,66,30,0.75)"; ctx.lineWidth = Math.max(hot ? 2 : 1.2, 1.4 * px);
        ctx.setLineDash([5 * Math.max(px, 0.5) * 2, 4 * Math.max(px, 0.5) * 2]); ctx.strokeRect(x, y, lot.w, lot.d); ctx.setLineDash([]);
        const arm = clamp(Math.min(lot.w, lot.d) * 0.16, 3, 9);
        ctx.lineWidth = Math.max(1.4, 2 * px); ctx.beginPath();
        // the "+" is drawn along the screen's up and right (not the town's rotated frame), so it always reads as a plus
        const cx = lot.u, cy = lot.v + upV * 1.5, rU = -upV, rV = upU;
        ctx.moveTo(cx - rU * arm, cy - rV * arm); ctx.lineTo(cx + rU * arm, cy + rV * arm); ctx.moveTo(cx - upU * arm, cy - upV * arm); ctx.lineTo(cx + upU * arm, cy + upV * arm); ctx.stroke();
      });
      ctx.restore();
    }

    // -- ships
    sl.ships.forEach(function (sh) {
      if (sh.u + 40 < u0 || sh.u - 40 > u1 || sh.v + 40 < v0 || sh.v - 40 > v1) return;
      drawShip(ctx, sh, detail, px, sunU, sunV);
    });

    // -- trees (with a shadow each)
    const vis = sl.trees.filter(function (t) { return t.u > u0 - 8 && t.u < u1 + 8 && t.v > v0 - 8 && t.v < v1 + 8; });
    ctx.fillStyle = "rgba(45,60,30,0.28)"; ctx.beginPath();
    vis.forEach(function (t) { ctx.moveTo(t.u + sunU * 2.4 + t.r, t.v + sunV * 2.4); ctx.arc(t.u + sunU * 2.4, t.v + sunV * 2.4, t.r, 0, 6.2832); });
    ctx.fill();
    [COLORS.treeA, COLORS.treeB, COLORS.treeC].forEach(function (col, ci) {
      ctx.fillStyle = col; ctx.beginPath();
      vis.forEach(function (t) { if (t.c === ci) { ctx.moveTo(t.u + t.r, t.v - upV * 0); ctx.arc(t.u + upU * 1.2, t.v + upV * 1.2, t.r, 0, 6.2832); } });
      ctx.fill();
      if (detail > 6) { // a lighter highlight on each canopy
        ctx.fillStyle = "rgba(220,235,150,0.28)"; ctx.beginPath();
        vis.forEach(function (t) { if (t.c === ci) { ctx.moveTo(t.u - sunU * 0.4 + t.r * 0.55, t.v); ctx.arc(t.u + upU * 1.2 - sunU * 0.9, t.v + upV * 1.2 - sunV * 0.9, t.r * 0.55, 0, 6.2832); } });
        ctx.fill();
      }
    });
    ctx.restore();
  };

  // One of the larger buildings (meeting house, church, market, courthouse, warehouse, school, tavern, mill).
  function drawSpecial(ctx, sp, upU, upV, sunU, sunV, lightSide, detail, px) {
    if (sp.built) { drawBuilt(ctx, sp, upU, upV, sunU, sunV, detail, px); return; }
    ctx.save();
    ctx.translate(sp.u, sp.v);
    ctx.rotate(sp.a);
    const w = sp.w, d = sp.d, hw = w / 2, hd = d / 2;
    const wall = { meeting: "#f0e8d2", church: "#f0e8d2", courthouse: "#b9553b", notable: "#b9553b", school: "#d8c9a4", tavern: "#d3bf93", warehouse: "#9b7b52", mill: "#c9b48a", market: "#a98a5a" }[sp.kind] || "#e0d3b0";
    const roof = { meeting: "#7b5738", church: "#626d78", courthouse: "#626d78", notable: "#5f6a74", school: "#8d3c2d", tavern: "#7b5738", warehouse: "#6c553b", mill: "#7b5738", market: "#a9482f" }[sp.kind] || "#7b5738";
    // shadow
    ctx.fillStyle = "rgba(55,40,20,0.26)";
    ctx.beginPath(); ctx.rect(-hw + sunU * 5, -hd + sunV * 5, w, d); ctx.fill();
    if (sp.tower) { // a long tower shadow
      ctx.beginPath(); ctx.moveTo(hw - 5, -hd); ctx.lineTo(hw + sunU * 14, -hd + sunV * 14); ctx.lineTo(hw + sunU * 14, -hd + 5 + sunV * 14); ctx.lineTo(hw - 5, -hd + 5); ctx.closePath(); ctx.fill();
    }
    // walls
    ctx.fillStyle = shade(wall, 0.85);
    for (let k = 0.5; k <= 3.01; k += 0.5) ctx.fillRect(-hw + upU * k, -hd + upV * k, w, d);
    ctx.strokeStyle = "rgba(60,40,25,0.55)"; ctx.lineWidth = Math.max(0.5, 0.8 * px);
    // roof halves
    const t = 3.4;
    if (sp.kind === "market") { // open shed with striped awnings
      ctx.fillStyle = "#d9c9a0"; ctx.fillRect(-hw, -hd, w, d);
      const stripes = Math.max(4, Math.round(w / 3));
      for (let i = 0; i < stripes; i++) { ctx.fillStyle = i % 2 ? "#b94a3a" : "#efe3c4"; ctx.fillRect(-hw + i * (w / stripes) + upU * t, -hd + upV * t, w / stripes + 0.05, d); }
      ctx.strokeRect(-hw + upU * t, -hd + upV * t, w, d);
    } else {
      const lightTop = lightSide(0, -1) > 0;
      ctx.fillStyle = shade(roof, lightTop ? 1.12 : 0.82); ctx.fillRect(-hw + upU * t, -hd + upV * t, w, hd);
      ctx.fillStyle = shade(roof, lightTop ? 0.82 : 1.12); ctx.fillRect(-hw + upU * t, upV * t, w, hd);
      ctx.beginPath(); ctx.moveTo(-hw + upU * t, upV * t); ctx.lineTo(hw + upU * t, upV * t); ctx.stroke();
      ctx.strokeRect(-hw + upU * t, -hd + upV * t, w, d);
    }
    if (sp.kind === "meeting" || sp.kind === "courthouse" || sp.kind === "notable") { // a small cupola
      const cx = upU * (t + 2.2), cy = upV * (t + 2.2);
      ctx.fillStyle = "#f3ecd8"; ctx.fillRect(cx - 1.8, cy - 1.8, 3.6, 3.6);
      ctx.fillStyle = "#6a7580"; ctx.beginPath(); ctx.moveTo(cx - 2.3, cy - 2.3); ctx.lineTo(cx + 2.3, cy - 2.3); ctx.lineTo(cx + upU * 3, cy + upV * 3 + 2.3); ctx.lineTo(cx - 2.3, cy + 2.3); ctx.closePath(); ctx.fill();
      // A small flag on top says "this is the town hall": it is where local choices are made, and clicking it opens the town card.
      const fu = upU * (t + 2.2 + 9), fv = upV * (t + 2.2 + 9), ru = -upV, rv = upU;   // pole top, and "screen right" in this frame
      ctx.strokeStyle = "#4a3523"; ctx.lineWidth = Math.max(0.5, 0.7 * px);
      ctx.beginPath(); ctx.moveTo(cx + upU * 3, cy + upV * 3); ctx.lineTo(fu, fv); ctx.stroke();
      ctx.fillStyle = "#b8372b"; ctx.beginPath(); ctx.moveTo(fu, fv); ctx.lineTo(fu + ru * 6 - upU * 1.6, fv + rv * 6 - upV * 1.6); ctx.lineTo(fu - upU * 3.4, fv - upV * 3.4); ctx.closePath(); ctx.fill();
    }
    if (sp.tower) { // the steeple: a square tower topped by a four-sided spire
      const bx = hw - 3, by = 0, tw = 5.2;
      ctx.fillStyle = shade("#f0e8d2", 0.85);
      for (let k = 1; k <= 8; k += 1) ctx.fillRect(bx - tw / 2 + upU * k, by - tw / 2 + upV * k, tw, tw);
      ctx.fillStyle = "#f0e8d2"; ctx.fillRect(bx - tw / 2 + upU * 8.4, by - tw / 2 + upV * 8.4, tw, tw);
      const ax = bx + upU * 15, ay = by + upV * 15, tx = bx + upU * 8.4, ty = by + upV * 8.4;
      const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
      for (let i = 0; i < 4; i++) {
        const c1 = corners[i], c2 = corners[(i + 1) % 4];
        const nx = (c1[0] + c2[0]) / 2, ny = (c1[1] + c2[1]) / 2;
        ctx.fillStyle = shade("#6a7580", lightSide(nx, ny) > 0 ? 1.2 : 0.8);
        ctx.beginPath(); ctx.moveTo(tx + c1[0] * tw / 2, ty + c1[1] * tw / 2); ctx.lineTo(tx + c2[0] * tw / 2, ty + c2[1] * tw / 2); ctx.lineTo(ax, ay); ctx.closePath(); ctx.fill();
      }
      ctx.strokeStyle = "#d6b24a"; ctx.lineWidth = Math.max(0.5, 0.8 * px); ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(ax + upU * 2.4, ay + upV * 2.4); ctx.stroke();
    }
    if (sp.kind === "mill") { // water wheel
      ctx.fillStyle = "#5c3f26"; const wy = sp.wheelSide * (hd + 1.6);
      ctx.fillRect(-2.6, wy - 1.6, 5.2, 3.2);
    }
    if (sp.kind === "tavern" && detail > 7) { ctx.fillStyle = "#d6b24a"; ctx.fillRect(hw + 1, -0.8, 1.6, 1.6); } // hanging sign
    ctx.restore();
  }


  // ---- Buildings the player has built (shipyard, fishery, trading house, mill, school, drill green, farm, plantation, lumber yard) ----
  // Drawn from above like the rest of the town, with the walls "lifted" toward the top of the screen (upU, upV) so they
  // look like they stand up. No people are drawn. Each is a small, readable picture rather than a copy of a real place.
  // A little box with a gabled roof: shadow, walls, then two roof halves (lit and shaded).
  function box(ctx, g, x, y, w, d, h, wall, roof) {
    ctx.fillStyle = "rgba(55,40,20,0.26)"; ctx.fillRect(x + g.sunU * h * 1.2, y + g.sunV * h * 1.2, w, d);
    ctx.fillStyle = shade(wall, 0.85);
    for (let k = 0.5; k <= h + 0.01; k += 0.5) ctx.fillRect(x + g.upU * k, y + g.upV * k, w, d);
    const t = h;
    ctx.fillStyle = shade(roof, 1.12); ctx.fillRect(x + g.upU * t, y + g.upV * t, w, d / 2);
    ctx.fillStyle = shade(roof, 0.82); ctx.fillRect(x + g.upU * t, y + d / 2 + g.upV * t, w, d / 2);
    ctx.strokeStyle = "rgba(60,40,25,0.55)"; ctx.lineWidth = Math.max(0.5, 0.8 * g.px);
    ctx.strokeRect(x + g.upU * t, y + g.upV * t, w, d);
    ctx.beginPath(); ctx.moveTo(x + g.upU * t, y + d / 2 + g.upV * t); ctx.lineTo(x + w + g.upU * t, y + d / 2 + g.upV * t); ctx.stroke();
  }
  function crate(ctx, g, x, y, sz) {
    ctx.fillStyle = "rgba(55,40,20,0.25)"; ctx.fillRect(x + g.sunU * 1.2, y + g.sunV * 1.2, sz, sz);
    ctx.fillStyle = "#b58b50"; ctx.fillRect(x + g.upU * 1.4, y + g.upV * 1.4, sz, sz);
    ctx.strokeStyle = "rgba(70,45,20,0.8)"; ctx.lineWidth = Math.max(0.4, 0.6 * g.px);
    ctx.strokeRect(x + g.upU * 1.4, y + g.upV * 1.4, sz, sz);
    ctx.beginPath(); ctx.moveTo(x + g.upU * 1.4, y + g.upV * 1.4); ctx.lineTo(x + sz + g.upU * 1.4, y + sz + g.upV * 1.4); ctx.stroke();
  }
  function barrel(ctx, g, x, y, r) {
    ctx.fillStyle = "rgba(55,40,20,0.25)"; ctx.beginPath(); ctx.arc(x + g.sunU * 1.2, y + g.sunV * 1.2, r, 0, 6.2832); ctx.fill();
    ctx.fillStyle = "#8a6238"; ctx.beginPath(); ctx.arc(x + g.upU * 1.2, y + g.upV * 1.2, r, 0, 6.2832); ctx.fill();
    ctx.strokeStyle = "#4a3320"; ctx.lineWidth = Math.max(0.4, 0.6 * g.px); ctx.stroke();
  }
  function rows(ctx, x0, y0, w, d, step, col, lw, horizontal) { // parallel rows of crops or furrows
    ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.beginPath();
    if (horizontal) for (let y = y0 + step / 2; y < y0 + d; y += step) { ctx.moveTo(x0 + 1, y); ctx.lineTo(x0 + w - 1, y); }
    else for (let x = x0 + step / 2; x < x0 + w; x += step) { ctx.moveTo(x, y0 + 1); ctx.lineTo(x, y0 + d - 1); }
    ctx.stroke();
  }
  function fence(ctx, x, y, w, d, px) { ctx.strokeStyle = "rgba(95,70,40,0.8)"; ctx.lineWidth = Math.max(0.7, 1.1 * px); ctx.setLineDash([2.2, 1.6]); ctx.strokeRect(x, y, w, d); ctx.setLineDash([]); }

  // A small boat seen from above, pointing along angle a.
  function boat(ctx, g, x, y, len, a, sail) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(a);
    ctx.fillStyle = "rgba(40,50,50,0.25)"; ctx.beginPath(); ctx.ellipse(g.sunU * 1.2, g.sunV * 1.2, len / 2, len * 0.22, 0, 0, 6.2832); ctx.fill();
    ctx.fillStyle = "#5b3f27"; ctx.beginPath(); ctx.ellipse(0, 0, len / 2, len * 0.22, 0, 0, 6.2832); ctx.fill();
    ctx.fillStyle = "#a98657"; ctx.beginPath(); ctx.ellipse(0, 0, len * 0.4, len * 0.14, 0, 0, 6.2832); ctx.fill();
    if (sail) { ctx.fillStyle = "#f1ead6"; ctx.beginPath(); ctx.moveTo(-len * 0.1, 0); ctx.lineTo(len * 0.3, 0); ctx.lineTo(-len * 0.1, len * 0.3); ctx.closePath(); ctx.fill(); }
    ctx.restore();
  }
  // A hull on the stocks (bow toward +y, the water), ribs showing; len and wid in metres.
  function hull(ctx, g, x, y, L, W, planked) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(Math.PI / 2);
    ctx.fillStyle = "rgba(55,40,20,0.28)"; ctx.beginPath(); ctx.ellipse(g.sunU * 2, g.sunV * 2, L / 2, W / 2, 0, 0, 6.2832); ctx.fill();
    ctx.beginPath(); ctx.moveTo(L / 2, 0); ctx.quadraticCurveTo(L * 0.18, W / 2, -L * 0.42, W * 0.42); ctx.lineTo(-L / 2, W * 0.28); ctx.lineTo(-L / 2, -W * 0.28); ctx.lineTo(-L * 0.42, -W * 0.42); ctx.quadraticCurveTo(L * 0.18, -W / 2, L / 2, 0); ctx.closePath();
    ctx.fillStyle = planked ? "#b8946a" : "#a98657"; ctx.fill(); ctx.strokeStyle = "#5b3f27"; ctx.lineWidth = Math.max(0.7, 1 * g.px); ctx.stroke();
    ctx.strokeStyle = "rgba(70,45,25,0.8)"; ctx.lineWidth = Math.max(0.4, 0.6 * g.px); ctx.beginPath();
    for (let x2 = -L * 0.4; x2 < L * 0.42; x2 += 3.2) { const hh = W * 0.45 * Math.sqrt(Math.max(0, 1 - Math.pow(x2 / (L * 0.5), 2))); ctx.moveTo(x2, -hh); ctx.lineTo(x2, hh); }
    ctx.stroke(); ctx.restore();
  }
  function slipway(ctx, x, y0, len, px) {   // a wooden ramp of cross-timbers running from y0 down to y0+len
    ctx.fillStyle = "#b79f6a"; ctx.fillRect(x - 6, y0, 12, len);
    ctx.strokeStyle = "rgba(70,50,28,0.55)"; ctx.lineWidth = Math.max(0.5, 0.7 * px); ctx.beginPath();
    for (let y = y0 + 2; y < y0 + len; y += 2.4) { ctx.moveTo(x - 6, y); ctx.lineTo(x + 6, y); }
    ctx.stroke(); ctx.strokeRect(x - 6, y0, 12, len);
  }
  function dryingRack(ctx, g, x0, x1, y) {   // a pole with a row of silvery fish
    ctx.strokeStyle = "#5a4326"; ctx.lineWidth = Math.max(0.6, 0.9 * g.px); ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x1, y); ctx.stroke();
    ctx.fillStyle = "#cfd8d4"; ctx.beginPath();
    for (let x = x0 + 1; x < x1 - 1; x += 2.2) { ctx.moveTo(x + 1, y + 1); ctx.ellipse(x, y + 1.1 + g.upV * 0.2, 0.9, 1.7, 0, 0, 6.2832); }
    ctx.fill();
  }
  function wheelAt(ctx, g, x, y, r) {   // a mill wheel seen from above: a short dark block with a pale hub
    ctx.fillStyle = "#5c3f26"; ctx.fillRect(x - 1.6, y - r, 3.2, 2 * r);
    ctx.fillStyle = "#8a6238"; ctx.fillRect(x - 0.7, y - r, 1.4, 2 * r);
  }
  function pennant(ctx, g, fx, fy, h, col) {
    ctx.strokeStyle = "#5a4326"; ctx.lineWidth = Math.max(0.7, 1 * g.px); ctx.beginPath(); ctx.moveTo(fx, fy); ctx.lineTo(fx + g.upU * h, fy + g.upV * h); ctx.stroke();
    ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(fx + g.upU * h, fy + g.upV * h); ctx.lineTo(fx + g.upU * h * 0.8 + 3.6, fy + g.upV * h * 0.8); ctx.lineTo(fx + g.upU * h * 0.6, fy + g.upV * h * 0.6); ctx.closePath(); ctx.fill();
  }
  function tent(ctx, g, x, y) {
    ctx.fillStyle = "rgba(55,40,20,0.25)"; ctx.fillRect(x + g.sunU * 1.5, y + g.sunV * 1.5, 5, 4);
    ctx.fillStyle = "#efe6cc"; ctx.fillRect(x, y, 5, 2); ctx.fillStyle = "#cdbf9c"; ctx.fillRect(x, y + 2, 5, 2);
    ctx.strokeStyle = "rgba(70,50,28,0.6)"; ctx.lineWidth = Math.max(0.4, 0.6 * g.px); ctx.strokeRect(x, y, 5, 4);
  }
  function starFort(ctx, g, cx, cy, R) {   // a five-point star fort: earth walls, ditch line, a flag in the middle
    const pts = [];
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? R * 0.55 : R; pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.9]); }
    const path = function (ox, oy) { ctx.beginPath(); pts.forEach(function (p, i) { if (i) ctx.lineTo(p[0] + ox, p[1] + oy); else ctx.moveTo(p[0] + ox, p[1] + oy); }); ctx.closePath(); };
    ctx.fillStyle = "rgba(55,40,20,0.26)"; path(g.sunU * 2.5, g.sunV * 2.5); ctx.fill();
    ctx.fillStyle = "#8a7248"; path(0, 0); ctx.fill();
    ctx.fillStyle = "#b39a68"; path(g.upU * 1.8, g.upV * 1.8); ctx.fill(); ctx.strokeStyle = "#4a3523"; ctx.lineWidth = Math.max(0.7, 1 * g.px); ctx.stroke();
    ctx.fillStyle = "#a6bf6c"; ctx.beginPath(); pts.forEach(function (p, i) { const x = cx + (p[0] - cx) * 0.55, y = cy + (p[1] - cy) * 0.55; if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); }); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#3a3a3a"; [[0, -1], [0.95, -0.3], [-0.95, -0.3]].forEach(function (c) { ctx.beginPath(); ctx.arc(cx + c[0] * R * 0.85, cy + c[1] * R * 0.78, 1, 0, 6.2832); ctx.fill(); });
    pennant(ctx, g, cx, cy, 12, "#b94a3a");
  }
  function fieldPatch(ctx, x, y, w, d, col, rowCol, px, horizontal) {
    ctx.fillStyle = col; ctx.fillRect(x, y, w, d); rows(ctx, x, y, w, d, 3, rowCol, Math.max(0.8, 1.2 * px), horizontal);
    ctx.strokeStyle = "rgba(95,70,40,0.5)"; ctx.lineWidth = Math.max(0.4, 0.6 * px); ctx.strokeRect(x, y, w, d);
  }
  function millAt(ctx, g, x, y, w, d, wheelSide) {   // stone mill with its wheel on the side facing the water
    ctx.fillStyle = COLORS.river; ctx.fillRect(x + w / 2 - 2, wheelSide > 0 ? y + d - 1 : y - 7, 4, 8);
    box(ctx, g, x, y, w, d, 5, "#c9b48a", "#7b5738");
    wheelAt(ctx, g, x + w / 2, wheelSide > 0 ? y + d + 1 : y - 1, 2.4);
  }

  // Which tier (0 to 3) a count of raised levels has reached, using R.TIERS bands; and its name.
  function tierInfo(sector, count) {
    const T = typeof DolRules !== "undefined" && DolRules.TIERS && DolRules.TIERS[sector];
    let i = 0;
    if (T && T.length) {
      for (let k = 0; k < T.length; k++) if (count >= T[k].levels[0]) i = k;
      return { tier: i, name: T[i].name };
    }
    i = count <= 2 ? 0 : count <= 4 ? 1 : count === 5 ? 2 : 3;
    return { tier: i, name: BUILT[sector].name };
  }
  Town.tierInfo = tierInfo;

  function drawBuilt(ctx, sp, upU, upV, sunU, sunV, detail, px) {
    const g = { upU: upU, upV: upV, sunU: sunU, sunV: sunV, px: px };
    const W = sp.w / BUILT_SCALE, D = sp.d / BUILT_SCALE, hw = W / 2, hd = D / 2, t = sp.tier | 0;
    ctx.save();
    ctx.translate(sp.u, sp.v);
    ctx.scale(BUILT_SCALE, BUILT_SCALE);
    ctx.lineJoin = "round"; ctx.lineCap = "round";
    const k = sp.kind, wheel = sp.wheel || 1;
    if (k === "shipyard") {
      // Water is toward +y. Tier 0: boatyard shed and a small hull. 1: slipway with a big hull. 2: two slipways and a long ropewalk.
      ctx.fillStyle = "#cdb98a"; ctx.fillRect(-hw, -hd, W, D);
      if (t === 0) {
        box(ctx, g, -hw + 2, -hd + 2, 14, 9, 4, "#a8895a", "#7b5738");
        hull(ctx, g, 4, hd - 14, 14, 5.5, false);
        crate(ctx, g, hw - 9, -hd + 3, 4); barrel(ctx, g, hw - 7, -hd + 12, 1.7);
      } else if (t === 1) {
        slipway(ctx, 3, -hd + 8, D - 8 + 22, px);
        box(ctx, g, -hw + 1, -hd + 1, 15, 9, 4, "#a8895a", "#7b5738");
        hull(ctx, g, 3, hd - 8, 25, 8, false);
        ctx.strokeStyle = "#5a4326"; ctx.lineWidth = Math.max(0.8, 1.2 * px); ctx.beginPath(); ctx.moveTo(-9, hd - 12); ctx.lineTo(-9 + upU * 9, hd - 12 + upV * 9); ctx.stroke();
        crate(ctx, g, hw - 8, -hd + 3, 4);
      } else {
        const xs = [-hw * 0.38, hw * 0.12];
        xs.forEach(function (x, i) { slipway(ctx, x, -hd + 14, D - 14 + 22, px); hull(ctx, g, x, hd - 8, i ? 25 : 22, 8, i === 0); });
        box(ctx, g, -hw + 1, -hd + 1, 17, 9, 4, "#a8895a", "#7b5738");
        ctx.fillStyle = "#c9b48a"; ctx.fillRect(hw * 0.35 - 3, -hd + 4, 6, D - 10);          // the ropewalk: a long thin shed
        box(ctx, g, hw * 0.45, -hd + 2, 7, D - 16, 3, "#b49a6a", "#6c553b");
        ctx.strokeStyle = "#7a6238"; ctx.lineWidth = Math.max(0.5, 0.8 * px); ctx.beginPath(); ctx.moveTo(hw * 0.45 + 3.5, -hd + 2); ctx.lineTo(hw * 0.45 + 3.5, hd - 12); ctx.stroke();
        pennant(ctx, g, hw - 5, -hd + 4, 10, "#b94a3a");
      }
    } else if (k === "fishery") {
      // Water toward +y. Boats and racks; tier 2 adds salt pans and a market hall.
      ctx.fillStyle = "#d8cc9c"; ctx.fillRect(-hw, -hd, W, D);
      if (t === 0) {
        box(ctx, g, -hw + 1, -hd + 1, 9, 6, 3, "#c9b48a", "#6c553b");
        dryingRack(ctx, g, -hw + 12, hw - 2, -hd + 4);
        boat(ctx, g, -hw + 7, hd - 4, 9, Math.PI / 2 + 0.05, false); boat(ctx, g, 2, hd - 4, 9, Math.PI / 2 - 0.1, false); boat(ctx, g, hw - 8, hd - 5, 8, Math.PI / 2 + 0.1, false);
      } else {
        const hallW = t >= 2 ? 15 : 0;
        box(ctx, g, -hw + 1, -hd + 1, 10, 7, 3, "#c9b48a", "#6c553b");
        for (let r = 0; r < 4; r++) dryingRack(ctx, g, -hw + 12, hw - 1 - hallW, -hd + 3 + r * 3.6);
        for (let i = 0; i < 5; i++) boat(ctx, g, -hw + 6 + i * ((W - 12) / 4), hd - 4 - (i % 2) * 1.5, 9, Math.PI / 2 + (i % 3 - 1) * 0.08, i % 2 === 0);
        if (t >= 2) {
          for (let i = 0; i < 4; i++) {   // salt pans: shallow white-crusted squares
            const px0 = -hw + 3 + i * 6.2;
            ctx.fillStyle = "#9fc1c4"; ctx.fillRect(px0, -hd + 18, 5, 6); ctx.fillStyle = "#f4f2ea"; ctx.fillRect(px0 + 0.8, -hd + 18.8, 3.4, 4.4);
          }
          box(ctx, g, hw - 15, -hd + 2, 14, 10, 5, "#d8c8a0", "#8d3c2d");        // the fish market hall
          ctx.fillStyle = "#4a3523"; ctx.fillRect(hw - 11, -hd + 12, 6, 1.5);
          barrel(ctx, g, hw - 14, -hd + 16, 1.5); barrel(ctx, g, hw - 10, -hd + 16.5, 1.5);
        }
      }
    } else if (k === "tradinghouse") {
      // Water toward +y. Tier 0: a store. 1: warehouse with crates. 2: merchant house and a ship at the wharf.
      ctx.fillStyle = "#d3c08f"; ctx.fillRect(-hw, -hd, W, D);
      if (t === 0) {
        box(ctx, g, -hw + 3, -hd + 3, 14, 9, 4, "#b9553b", "#626d78");
        ctx.fillStyle = "#4a3523"; ctx.fillRect(-hw + 8, -hd + 12, 4, 1.4);
        crate(ctx, g, hw - 10, -hd + 4, 3.6); barrel(ctx, g, hw - 8, -hd + 12, 1.6);
      } else if (t === 1) {
        box(ctx, g, -hw + 1, -hd + 1, 20, 11, 5, "#b9553b", "#626d78");
        ctx.fillStyle = "#4a3523"; ctx.fillRect(-hw + 7, -hd + 12, 5, 1.6);
        crate(ctx, g, hw - 9, -hd + 2, 4); crate(ctx, g, hw - 9, -hd + 7.5, 4); crate(ctx, g, hw - 4.5, -hd + 5, 4);
        barrel(ctx, g, hw - 12, hd - 3, 1.7); barrel(ctx, g, hw - 8, hd - 3.5, 1.7); barrel(ctx, g, hw - 4, hd - 3, 1.7);
        crate(ctx, g, -hw + 1, hd - 6, 4); crate(ctx, g, -hw + 6, hd - 5, 3.4);
        pennant(ctx, g, -hw + 18, -hd + 2, 9, "#b94a3a");
      } else {
        box(ctx, g, -hw + 1, -hd + 1, 22, 12, 6, "#b9553b", "#626d78");               // the merchant house
        box(ctx, g, -hw + 25, -hd + 3, 11, 9, 4, "#a8895a", "#7b5738");               // a warehouse beside it
        ctx.fillStyle = "#4a3523"; ctx.fillRect(-hw + 8, -hd + 13, 5, 1.6);
        ctx.fillStyle = "#b79f6a"; ctx.fillRect(hw - 14, hd - 12, 6, 14);              // the wharf
        crate(ctx, g, hw - 13, hd - 10, 3.4); barrel(ctx, g, hw - 11, hd - 4, 1.5);
        ctx.save(); ctx.translate(hw - 5, hd - 2); ctx.rotate(Math.PI / 2);          // the ship alongside
        ctx.fillStyle = "rgba(40,50,50,0.25)"; ctx.beginPath(); ctx.ellipse(g.sunU * 1.5, g.sunV * 1.5, 11, 3.6, 0, 0, 6.2832); ctx.fill();
        ctx.beginPath(); ctx.moveTo(11, 0); ctx.quadraticCurveTo(4, 4, -9, 3.4); ctx.lineTo(-11, 2); ctx.lineTo(-11, -2); ctx.lineTo(-9, -3.4); ctx.quadraticCurveTo(4, -4, 11, 0); ctx.closePath();
        ctx.fillStyle = "#6a4a2c"; ctx.fill(); ctx.strokeStyle = "#3d2a18"; ctx.lineWidth = Math.max(0.6, 0.9 * px); ctx.stroke();
        ctx.fillStyle = "#f1ead6"; [-5, 1, 6].forEach(function (mx) { ctx.fillRect(mx - 0.8, -2.8, 1.6, 5.6); });
        ctx.restore();
        pennant(ctx, g, -hw + 20, -hd + 2, 10, "#b94a3a");
      }
    } else if (k === "gristmill") {
      ctx.fillStyle = "#cdbf94"; ctx.fillRect(-hw, -hd, W, D);
      if (t === 0) {
        millAt(ctx, g, -hw + 3, -hd + 3, W - 6, D - 8, wheel);
        crate(ctx, g, hw - 5, -hd + 3, 3);
      } else {
        const w2 = (W - 8) / 2;
        millAt(ctx, g, -hw + 2, -hd + 3, w2, D - 8, wheel);
        millAt(ctx, g, hw - 2 - w2, -hd + 3, w2, D - 8, wheel);
        barrel(ctx, g, 0, hd - 2, 1.5); crate(ctx, g, -3, -hd + 1, 3);
      }
    } else if (k === "schoolhouse") {
      ctx.fillStyle = "#c4cf8a"; ctx.fillRect(-hw, -hd, W, D);
      const bell = function (bx, by, h) {
        ctx.fillStyle = "#f3ecd8"; ctx.fillRect(bx - 1.3 + upU * h, by - 1.3 + upV * h, 2.6, 2.6);
        ctx.fillStyle = "#6a7580"; ctx.fillRect(bx - 1.8 + upU * (h + 1.6), by - 1.8 + upV * (h + 1.6), 3.6, 1.8);
      };
      if (t === 0) {
        fence(ctx, -hw, -hd, W, D, px);
        box(ctx, g, -hw + 3, -hd + 3, 10, 7, 3, "#f0e8d2", "#8d3c2d");
      } else if (t === 1) {
        fence(ctx, -hw, -hd, W, D, px);
        box(ctx, g, -hw + 3, -hd + 2, 14, 8, 4, "#f0e8d2", "#8d3c2d");
        bell(-hw + 10, -hd + 6, 6);
        ctx.fillStyle = "#d6b24a"; ctx.fillRect(hw - 4, hd - 4, 1.6, 1.6);
      } else if (t === 2) {
        box(ctx, g, -hw + 2, -hd + 2, 22, 10, 5, "#d8b090", "#626d78");
        box(ctx, g, -hw + 25, -hd + 3, 5, 8, 4, "#d8b090", "#626d78");
        bell(-hw + 13, -hd + 7, 7);
        fence(ctx, -hw, -hd, W, D, px);
      } else {
        box(ctx, g, -hw + 2, -hd + 2, 26, 11, 6, "#b9553b", "#626d78");               // a brick college hall
        box(ctx, g, -hw + 4, -hd + 14, 11, 6, 4, "#b9553b", "#626d78");
        box(ctx, g, hw - 15, -hd + 14, 11, 6, 4, "#b9553b", "#626d78");
        const cx = -hw + 15, cy = -hd + 7.5;                                         // cupola with a dome
        ctx.fillStyle = "#f3ecd8"; ctx.fillRect(cx - 2.2 + upU * 7, cy - 2.2 + upV * 7, 4.4, 4.4);
        ctx.fillStyle = "#e9e1c8"; ctx.beginPath(); ctx.arc(cx + upU * 11, cy + upV * 11, 3.2, 0, 6.2832); ctx.fill(); ctx.strokeStyle = "#6a7580"; ctx.lineWidth = Math.max(0.5, 0.8 * px); ctx.stroke();
        ctx.fillStyle = "#d6b24a"; ctx.beginPath(); ctx.arc(cx + upU * 14, cy + upV * 14, 0.9, 0, 6.2832); ctx.fill();
      }
    } else if (k === "drillgreen") {
      ctx.fillStyle = "#a6bf6c"; ctx.fillRect(-hw, -hd, W, D);
      if (t <= 1) {
        ctx.strokeStyle = "rgba(235,230,190,0.9)"; ctx.lineWidth = Math.max(0.8, 1.2 * px); ctx.strokeRect(-hw + 1, -hd + 1, W - 2, D - 2);
        if (t === 0) {
          ctx.fillStyle = "#6a4b2c"; ctx.beginPath();
          for (let r = 0; r < 2; r++) for (let i = 0; i < 6; i++) { const x = -hw + 14 + i * 4.4, y = hd - 8 + r * 4.5; ctx.moveTo(x + 0.7, y); ctx.arc(x, y, 0.7, 0, 6.2832); }
          ctx.fill();
          pennant(ctx, g, -hw + 7, -hd + 6, 15, "#b94a3a");
        } else {
          box(ctx, g, -hw + 3, -hd + 3, 18, 9, 4, "#d3bf93", "#7b5738");                // the drill hall
          box(ctx, g, hw - 11, -hd + 4, 7, 7, 3, "#8a8f94", "#5e656c");                // powder magazine: stone, small
          ctx.fillStyle = "#6a4b2c"; ctx.beginPath();
          for (let i = 0; i < 6; i++) { const x = -hw + 8 + i * 4.4, y = hd - 6; ctx.moveTo(x + 0.7, y); ctx.arc(x, y, 0.7, 0, 6.2832); }
          ctx.fill();
          pennant(ctx, g, hw - 20, -hd + 14, 13, "#b94a3a");
        }
      } else {
        ctx.fillStyle = "#b4c880"; ctx.fillRect(-hw, -hd, W, D);
        starFort(ctx, g, t === 3 ? -hw * 0.3 : 0, 0, Math.min(hd, hw) * (t === 3 ? 0.75 : 0.85));
        if (t === 3) for (let r = 0; r < 3; r++) for (let i = 0; i < 2; i++) tent(ctx, g, hw - 14 + i * 7, -hd + 5 + r * 8);   // minutemen tents
      }
    } else if (k === "farm") {
      ctx.fillStyle = "#cdb785"; ctx.fillRect(-hw, -hd, W, D);
      if (t === 0) {
        fieldPatch(ctx, -hw + 2, -hd + 2, W * 0.44, D - 4, "#c6b27c", "rgba(86,128,60,0.85)", px, true);
        fieldPatch(ctx, -hw + W * 0.5, -hd + 2, W * 0.46, D * 0.5, "#d2bd86", "rgba(120,92,50,0.55)", px, false);
        box(ctx, g, hw - 14, hd - 12, 11, 8, 3, "#e0d2ae", "#7b5738");
      } else if (t === 1) {
        rows(ctx, -hw + 2, -hd + 2, W - 4, D - 14, 3.2, "rgba(86,128,60,0.85)", Math.max(0.9, 1.4 * px), true);
        rows(ctx, -hw + 2, hd - 11, W - 22, 9, 3.0, "rgba(120,92,50,0.5)", Math.max(0.6, 0.9 * px), true);
        fence(ctx, -hw, -hd, W, D, px);
        box(ctx, g, hw - 17, hd - 12, 14, 9, 4, "#b9553b", "#6c553b");
      } else {
        fieldPatch(ctx, -hw + 2, -hd + 2, W * 0.55, D * 0.55, "#e3cf8a", "rgba(214,176,70,0.9)", px, false);   // golden wheat
        fieldPatch(ctx, -hw + 2, -hd + D * 0.55 + 3, W * 0.55, D * 0.45 - 5, "#e3cf8a", "rgba(214,176,70,0.9)", px, true);
        fieldPatch(ctx, -hw + W * 0.6, -hd + 2, W * 0.38, D * 0.4, "#d8c27c", "rgba(214,176,70,0.85)", px, true);
        fence(ctx, -hw, -hd, W, D, px);
        box(ctx, g, hw - 14, hd - 22, 12, 8, 4, "#b9553b", "#6c553b");                  // barn
        millAt(ctx, g, hw - 16, hd - 11, 12, 8, 1);                                      // the farm's grist mill
      }
    } else if (k === "plantation") {
      ctx.fillStyle = "#c9b27c"; ctx.fillRect(-hw, -hd, W, D);
      const fieldD = t === 0 ? D - 4 : D - 20;
      rows(ctx, -hw + 2, -hd + 2, W - 4, fieldD, 3.4, "rgba(70,120,52,0.9)", Math.max(1, 1.6 * px), false);
      ctx.fillStyle = "rgba(70,120,52,0.55)"; ctx.beginPath();
      for (let x = -hw + 4; x < hw - 3; x += 3.4) for (let y = -hd + 4; y < -hd + fieldD; y += 5.5) { ctx.moveTo(x + 1.1, y); ctx.arc(x, y, 1.1, 0, 6.2832); }
      ctx.fill();
      fence(ctx, -hw, -hd, W, D, px);
      if (t >= 1) {
        ctx.fillStyle = "#e6d9b4"; ctx.fillRect(-hw + 6, hd - 15, 26, 3);
        box(ctx, g, -hw + 8, hd - 15, 22, 11, 5, "#f0e8d2", "#7b5738");
        box(ctx, g, hw - 30, hd - 14, 12, 9, 4, "#9b7b52", "#6c553b");                  // drying barns
        box(ctx, g, hw - 16, hd - 14, 12, 9, 4, "#9b7b52", "#6c553b");
      }
    } else if (k === "logyard") {
      ctx.fillStyle = "#cdbd8a"; ctx.fillRect(-hw, -hd, W, D);
      if (t === 0) {
        for (let r = 0; r < 2; r++) for (let i = 0; i < 3; i++) {
          const x = -hw + 5 + i * 3.6, y = -hd + 5 + r * 6.5;
          for (let n = 0; n < 3; n++) { ctx.fillStyle = "#8a6238"; ctx.beginPath(); ctx.arc(x + upU * n * 1.5, y + upV * n * 1.5, 1.7, 0, 6.2832); ctx.fill(); ctx.strokeStyle = "#4a3320"; ctx.lineWidth = Math.max(0.3, 0.5 * px); ctx.stroke(); ctx.fillStyle = "#d9b27a"; ctx.beginPath(); ctx.arc(x + upU * n * 1.5, y + upV * n * 1.5, 0.8, 0, 6.2832); ctx.fill(); }
        }
        box(ctx, g, hw - 13, -hd + 3, 10, 7, 3, "#a8895a", "#7b5738");                   // the camp hut
        ctx.fillStyle = "#c79a5e"; ctx.beginPath(); [[-hw + 6, hd - 4], [-hw + 12, hd - 5], [-hw + 19, hd - 3.5]].forEach(function (p) { ctx.moveTo(p[0] + 1.5, p[1]); ctx.arc(p[0], p[1], 1.5, 0, 6.2832); }); ctx.fill();
      } else {
        const sg = wheel;
        ctx.fillStyle = COLORS.river; ctx.fillRect(hw - 16, sg > 0 ? hd - 6 : -hd - 2, 5, 9);   // the mill leat
        box(ctx, g, -hw + 2, -hd + 3, W * 0.55, 10, 5, "#a8895a", "#7b5738");                    // the sawmill shed
        wheelAt(ctx, g, -hw + 2 + W * 0.55, -hd + 8, 4);                                          // its water wheel
        for (let r = 0; r < 2; r++) for (let i = 0; i < 4; i++) {                                // log stacks and sawn boards
          const x = -hw + 5 + i * 3.6, y = hd - 6 - r * 5;
          ctx.fillStyle = "#8a6238"; ctx.beginPath(); ctx.arc(x + upU * 1.5, y + upV * 1.5, 1.7, 0, 6.2832); ctx.fill(); ctx.fillStyle = "#d9b27a"; ctx.beginPath(); ctx.arc(x + upU * 1.5, y + upV * 1.5, 0.8, 0, 6.2832); ctx.fill();
        }
        ctx.fillStyle = "#d9c08c"; ctx.fillRect(hw - 14, hd - 12, 10, 4); ctx.fillStyle = "#c2a56e"; ctx.fillRect(hw - 14, hd - 7, 10, 4);
      }
    }
    ctx.restore();
  }

  // A sailing ship seen from above: a pointed hull, a deck and two or three masts with furled sails.
  function drawShip(ctx, sh, detail, px, sunU, sunV) {
    ctx.save();
    ctx.translate(sh.u, sh.v);
    ctx.rotate(sh.a);
    const L = sh.len, W = L * 0.3;
    ctx.fillStyle = "rgba(20,50,60,0.3)";
    ctx.beginPath(); ctx.ellipse(sunU * 2.2, sunV * 2.2, L / 2, W / 2, 0, 0, 6.2832); ctx.fill();
    const hull = function (k) {
      ctx.beginPath();
      ctx.moveTo(L / 2 * k, 0);
      ctx.quadraticCurveTo(L * 0.18 * k, W / 2 * k, -L * 0.42 * k, W * 0.42 * k);
      ctx.lineTo(-L / 2 * k, W * 0.28 * k); ctx.lineTo(-L / 2 * k, -W * 0.28 * k); ctx.lineTo(-L * 0.42 * k, -W * 0.42 * k);
      ctx.quadraticCurveTo(L * 0.18 * k, -W / 2 * k, L / 2 * k, 0);
      ctx.closePath();
    };
    hull(1); ctx.fillStyle = "#5b3f27"; ctx.fill();
    hull(0.86); ctx.fillStyle = "#a98657"; ctx.fill();
    ctx.strokeStyle = "rgba(40,25,12,0.7)"; ctx.lineWidth = Math.max(0.5, 0.8 * px); hull(1); ctx.stroke();
    // masts, with furled sails shown as pale bars across the ship
    const masts = L > 20 ? 3 : 2;
    for (let i = 0; i < masts; i++) {
      const mx = L * (0.22 - i * 0.24);
      ctx.fillStyle = "#efe6cf"; ctx.fillRect(mx - 0.9, -W * 0.62, 1.8, W * 1.24);
      ctx.strokeStyle = "rgba(60,45,25,0.6)"; ctx.lineWidth = Math.max(0.4, 0.6 * px); ctx.strokeRect(mx - 0.9, -W * 0.62, 1.8, W * 1.24);
      ctx.fillStyle = "#3d2a18"; ctx.beginPath(); ctx.arc(mx, 0, 0.8, 0, 6.2832); ctx.fill();
    }
    ctx.restore();
  }

  // ---- 6. The small town symbol used on the colony map -----------------------------------------------------------------
  // size: roughly the symbol's diameter in pixels. pop decides how many buildings and steeples it shows.
  Town.drawGlyph = function (ctx, x, y, size, town, pop, opts) {
    opts = opts || {};
    const r = size * 0.56;
    const rnd = rng(hashStr("glyph:" + town.id));
    ctx.save();
    ctx.translate(x, y);
    // a pale halo and a dark outline make the symbol stand out from any colour of land
    ctx.fillStyle = opts.hover ? "rgba(255,236,160,0.95)" : "rgba(255,250,236,0.88)";
    ctx.beginPath(); ctx.ellipse(0, 0, r + 3.2, r * 0.82 + 3.2, 0, 0, 6.2832); ctx.fill();
    ctx.fillStyle = "rgba(40,25,10,0.3)";
    ctx.beginPath(); ctx.ellipse(r * 0.16, r * 0.26, r + 1, r * 0.82 + 1, 0, 0, 6.2832); ctx.fill();
    ctx.fillStyle = opts.selected ? "#fff1c4" : "#f1e2b6";
    ctx.beginPath(); ctx.ellipse(0, 0, r, r * 0.82, 0, 0, 6.2832); ctx.fill();
    ctx.strokeStyle = opts.selected || opts.hover ? "#b07a10" : "#2d2418"; ctx.lineWidth = opts.selected || opts.hover ? 2.6 : 1.8; ctx.stroke();
    // little houses, tidy rows
    const count = clamp(Math.round(2 + size / 3.3), 3, 14);
    const cols = Math.ceil(Math.sqrt(count * 1.4));
    const hw = Math.max(2.2, size * 0.17), hh = hw * 0.78;
    for (let i = 0; i < count; i++) {
      const col = i % cols, row = Math.floor(i / cols);
      const gx = (col - (cols - 1) / 2) * hw * 1.35 + (rnd() - 0.5) * hw * 0.5, gy = (row - (Math.ceil(count / cols) - 1) / 2) * hh * 1.45 + hh * 0.3 + (rnd() - 0.5) * hh * 0.4;
      if (gx * gx / (r * r * 0.7) + gy * gy / (r * r * 0.5) > 1) continue;
      ctx.fillStyle = COLORS.wall[i % 4]; ctx.fillRect(gx - hw / 2, gy - hh / 2 + hh * 0.2, hw, hh * 0.8);
      ctx.fillStyle = COLORS.roof[Math.floor(rnd() * 5)];
      ctx.beginPath(); ctx.moveTo(gx - hw / 2 - 0.4, gy - hh / 2 + hh * 0.25); ctx.lineTo(gx, gy - hh / 2 - hh * 0.5); ctx.lineTo(gx + hw / 2 + 0.4, gy - hh / 2 + hh * 0.25); ctx.closePath(); ctx.fill();
    }
    // steeples: one for a town, two for a city
    const steeples = pop >= 6000 ? 2 : pop >= 400 ? 1 : 0;
    for (let i = 0; i < steeples; i++) {
      const sx = (i === 0 ? -0.18 : 0.3) * r, sh = size * 0.5;
      ctx.fillStyle = "#f4ecd5"; ctx.fillRect(sx - 1.2, -sh * 0.3 - 1, 2.4, sh * 0.5);
      ctx.fillStyle = "#5f6a74"; ctx.beginPath(); ctx.moveTo(sx - 1.8, -sh * 0.3 - 1); ctx.lineTo(sx, -sh - 1); ctx.lineTo(sx + 1.8, -sh * 0.3 - 1); ctx.closePath(); ctx.fill();
    }
    // harbour towns get a little wharf and sail
    if (town.coastal && size >= 12) {
      ctx.strokeStyle = "#6a4b2c"; ctx.lineWidth = Math.max(1, size * 0.07);
      ctx.beginPath(); ctx.moveTo(r * 0.3, r * 0.5); ctx.lineTo(r * 0.75, r * 1.0); ctx.stroke();
      ctx.fillStyle = "#fbf6e6"; ctx.beginPath(); ctx.moveTo(r * 0.92, r * 0.62); ctx.lineTo(r * 0.92, r * 1.15); ctx.lineTo(r * 1.3, r * 1.1); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = "rgba(70,45,25,0.8)"; ctx.lineWidth = 0.8; ctx.stroke();
    }
    ctx.restore();
  };
})();

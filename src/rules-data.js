// DAWN OF LIBERTY: RULES DATA. Every number the rules use lives in this one file, so tuning the game after a robot run or a
// playtest is a one-number change. sim.js reads this table and never invents a number of its own.
//
// Plain script (no modules): it makes one global, `DolRules`, which works in a browser page and in the
// terminal test (macOS jsc).
//
// HISTORY NOTE: every historical figure, date and number below is "approximate, verify". They are first guesses to make
// the game feel right, and have not been checked against sources yet (see design doc, section 23).
//
// How to read the numbers:
//   Coin is money. Goodwill is trust earned by helping and keeping deals. Goods come in six kinds.
//   Population is in thousands of people. Meters (Patriot sentiment, Contentment, Defense, Crown Suspicion,
//   Crown Favor) run roughly 0 to 100.
var DolRules = (function () {
  "use strict";
  var R = {};

  // ---------------------------------------------------------------------------------------------------------
  // 1. THE CALENDAR
  // ---------------------------------------------------------------------------------------------------------
  R.YEAR_START = 1763;      // the first year anyone plays
  R.YEAR_END = 1775;        // the last year that is played out; the vote is held in 1776
  R.VOTE_YEAR = 1776;

  // ---------------------------------------------------------------------------------------------------------
  // 2. GOODS, PRICE TRACKS AND THE WEST INDIES
  // ---------------------------------------------------------------------------------------------------------
  // Six kinds of goods, always in this order. basePrice is the middle price in Coin per unit.
  // "enumerated" goods must be shipped through Britain (the Navigation Acts, approximate, verify):
  // that is where the Crown takes its cut unless the goods are smuggled.
  R.GOODS = [
    { id: "provisions", name: "Provisions", basePrice: 2.0, enumerated: 0, keep: 0, cap: 40 },
    { id: "cash",       name: "Cash Crops", basePrice: 5.0, enumerated: 1, keep: 0, cap: 40 },
    { id: "timber",     name: "Timber and Naval Stores", basePrice: 3.0, enumerated: 1, keep: 6, cap: 40 },
    { id: "furs",       name: "Furs", basePrice: 6.0, enumerated: 1, keep: 0, cap: 30 },
    { id: "rum",        name: "Rum and Molasses", basePrice: 4.0, enumerated: 0, keep: 4, cap: 30 },
    { id: "imports",    name: "Imported Goods", basePrice: 5.0, enumerated: 0, keep: 4, cap: 30 }
  ];
  // Power-Grid-style fixed price ladder shared by all thirteen colonies: eight steps, each a share of basePrice.
  // Buying moves a good's price UP the ladder, selling moves it DOWN; every year it drifts back toward the start.
  R.PRICE_STEPS = [0.45, 0.6, 0.75, 0.9, 1.05, 1.25, 1.5, 1.8];
  R.PRICE_START_STEP = 3;          // every good starts at this rung
  R.UNITS_PER_STEP = 40;           // units bought or sold (by everyone) to move one rung
  R.PRICE_REFILL = 1.5;            // rungs the price drifts back toward its start each year
  // PRICES MOVE (docs/decisions/2026-12-29-powers-mission-and-trade.md). Each year every good has its own usual rung: the start rung plus a swing.
  // The swings come only from the game's seed and the year, so the same game always has the same prices (no dice in play).
  // Each year after the first, ONE good has a big swing, and everyone hears of it a year ahead ("word from the ships"); the others may move one rung,
  // which only a colony with Price Letters knows in advance. up / down are in rungs; upMax / downMax keep Food and Imported Goods, which colonies
  // must buy, from swinging as far as the goods they sell.
  R.PRICE_NEWS = { up: 3, down: -2, small: [-1, 0, 0, 1], upMax: [2, 4, 3, 4, 3, 2], downMax: [-2, -2, -2, -2, -2, -1],
    holdGain: 1.25, foodGain: 1.4 };   // the market says "hold" only when next year's known price is at least this many times today's (Food spoils, so more)
  R.BUY_MARKUP = 1.1;              // buying costs 10% more than the posted price (the merchant's cut)
  // The West Indies always buy or sell anything at a fixed, worse price, so nobody can corner a good.
  R.WEST_INDIES_SELL = 0.4;        // you sell there for 40% of basePrice
  R.WEST_INDIES_BUY = 1.7;         // you buy there for 170% of basePrice
  R.STORAGE_PER_LABOUR = 1.5;      // storage cap = good's cap x (0.5 + this x sqrt(pop)/20), stops hoarding

  // ---------------------------------------------------------------------------------------------------------
  // 3. SECTORS (the nine things a colony can build up)
  // ---------------------------------------------------------------------------------------------------------
  // out: units of each good per level [provisions, cash, timber, furs, rum, imports]; coin: Coin per level.
  // upkeep: Coin per level each year. cost: Coin for the next level = coin x (1 + COST_GROWTH x level).
  // goods: goods needed for the next level (also scaled up with level). Missing goods are bought at market price.
  // needs: goods used up each year to keep the sector running (a shipyard burns Timber).
  R.SECTOR_MAX_LEVEL = 6;          // the highest any sector can go (schools and militia have four tiers); each sector's own top is in R.TIERS
  R.DIMINISHING = 0.8;             // each extra level adds 80% of the one before (diminishing returns)
  R.COST_SCALE = 1.8;              // one knob that makes every investment dearer or cheaper
  R.COST_GROWTH = 0.35;            // each level costs this much more than the one before (was 0.55: later levels were never worth it)
  R.BUILDING_VALUE = 1.0;          // buildings count at this share of what they cost in the Wealth score (was 0.7, typed inside sim.js, so spending Coin lost points)
  R.SECTORS = [
    { id: "farms",       name: "Farms",                 out: [3.0, 0, 0, 0, 0, 0], coin: 0.0, upkeep: 0.4, cost: 7,  goods: [0, 0, 2, 0, 0, 0], needs: [0, 0, 0, 0, 0, 0] },
    { id: "plantations", name: "Plantations",           out: [0, 3.0, 0, 0, 0, 0], coin: 0.0, upkeep: 0.5, cost: 12, goods: [0, 0, 2, 0, 0, 0], needs: [0, 0, 0, 0, 0, 0] },
    { id: "fisheries",   name: "Fisheries",             out: [1.5, 0, 0, 0, 0, 0], coin: 1.2, upkeep: 0.4, cost: 8,  goods: [0, 0, 1, 0, 0, 0], needs: [0, 0, 0, 0, 0, 0] },
    { id: "lumber",      name: "Lumber",                out: [0, 0, 3.0, 0, 0, 0], coin: 0.0, upkeep: 0.3, cost: 7,  goods: [0, 0, 0, 0, 0, 0], needs: [0, 0, 0, 0, 0, 0] },
    { id: "shipyards",   name: "Shipyards",             out: [0, 0, 0, 0, 0, 0],   coin: 3.4, upkeep: 0.7, cost: 11, goods: [0, 0, 4, 0, 0, 0], needs: [0, 0, 1.5, 0, 0, 0] },
    { id: "mills",       name: "Mills and Distilleries", out: [0, 0, 0, 0, 2.5, 0], coin: 0.6, upkeep: 0.5, cost: 9,  goods: [0, 0, 3, 0, 2, 0], needs: [0, 0, 0, 0, 0, 0] },
    { id: "trading",     name: "Trading Houses",        out: [0, 0, 0, 0, 0, 1.0], coin: 2.6, upkeep: 0.4, cost: 10, goods: [0, 0, 3, 0, 0, 2], needs: [0, 0, 0, 0, 0, 0] },
    { id: "schools",     name: "Schools and Press",     out: [0, 0, 0, 0, 0, 0],   coin: 0.0, upkeep: 0.4, cost: 8,  goods: [0, 0, 2, 0, 0, 3], needs: [0, 0, 0, 0, 0, 0] },
    { id: "militia",     name: "Militia",               out: [0, 0, 0, 0, 0, 0],   coin: 0.0, upkeep: 0.8, cost: 8,  goods: [0, 0, 2, 0, 0, 1], needs: [0, 0, 0, 0, 0, 0] }
  ];

  // TIMBER BUILDS EVERYTHING (chunk 4): every building but the lumber camp takes Timber (bigger ones more, scaled like every goods cost). Mills take 2 Rum
  // (was 4): with the buying limit a big colony could not have bought 4 x its size in a year.

  // THE BUYING LIMIT (chunk 4). Goods BOUGHT for orders (buildings, joint ventures), per good per year: (base + perTrading x trading house level) x the colony's
  // size, rounded up. Never applies to what people eat or use, or to swaps. It is gentle: it bites only when a colony builds several things at once.
  R.BUY_LIMIT = { base: 4, perTrading: 2 };
  R.GOOD_SHORT = ["Food", "cash crops", "Timber", "Furs", "Rum", "Imported Goods"];   // the names in refusal reasons and in goodUses
  // RUM BRINGS PEOPLE TOGETHER (chunk 4). Each use takes `units` x the colony's size (to the nearest unit, at least 1) if the storehouse has them, and works clearly better; without
  // Rum everything works as before (never a block). Buildings take their Rum first. The bonuses are flat points, so a use is worth about the same to every size
  // of colony compared with selling the Rum (measured: docs/decisions/2026-12-29-chunk-4-home-goods.md).
  R.RUM_USE = {
    market:  { units: 1.2, con: 1.6, inf: 0.25 },    // fair market days: every year they are in place, extra Contentment and Influence
    muster:  { units: 1.5, def: 3, svc: 0.85 },      // a muster: extra Defense and Service
    recruit: { units: 1.5, inf: 0.7 },              // inviting a leader: extra Influence
    host:    { units: 2.5, inf: 1.5 }               // hosting a Congress: extra Influence
  };
  // TOBACCO BUYS FROM LONDON (chunk 5): the `london` order. Once a year, the Ships tab's pick, outside the buying limit. A keep-back of the cash crop holds
  // about one shipment: `years` of the people's Imported Goods and `spare` more (times the colony's size).
  R.LONDON = { years: 1.5, spare: 2, stockYears: 3 };   // stockYears: what a computer lays in before a boycott it expects to join
  // ENVOYS' GIFTS (chunk 5): envoys carry 1 to 2 Imported Goods (by the colony's size) if the storehouse has them after buildings, and work better.
  R.GIFTS = { units: 1, max: 2, fp: 4, nt: 5, inf: 0.4 };
  R.BOYCOTT_STORED_CUT = 0.5;      // chunk 5: a joiner's income loss shrinks by up to this share as its people's Imported Goods come from the storehouse
  // FURS WIN THE CROWN (chunk 5): Furs sold at market (the smuggled ones never count) raise Crown Favor, per unit divided by the colony's size, capped a year.
  R.FURS_FAVOR = { perUnit: 0.6, cap: 2.5 };
  // Games that start now keep these in the storehouse (Tobacco and Furs sell). Older saves keep the laws they have.
  R.NEW_KEEP = ["provisions", "timber", "rum", "imports"];

  // TIERS (owner's ruling 2026-12-27): building the same thing again makes it bigger and better, in steps with names.
  // Each sector has its own list, and the NUMBER of tiers varies (Lumber 2 ... School 4). A tier covers levels [from, to]; the
  // sector's top level is the last tier's "to". Tiers keep the old top level of 5 where they can (2 tiers: 1-2 and 3-5;
  // 3 tiers: 1-2, 3-4, 5; 4 tiers: 1-2, 3-4, 5, 6) so the balance the robots found stays close; diminishing returns (0.8 each level)
  // keep level 6 sane.
  // build: the words after "Build" on a button ("Build a fishing fleet in Norfolk"). what: one plain line for the building card.
  // needs: what must be true BEFORE the first level of that tier can be raised (once you are in a tier, more levels need nothing new):
  //   { sector: id, level: n }  you already have that sector at level n or more (one level of the other building is enough to start;
  //                              level 3 means its tier 2)
  //   { townMin: people }       the TOWN you build in has at least this many people (checked by play.js, the engine has no towns yet)
  //   { harbour: true }         the town has a harbour (checked by play.js)
  //   { year: 1774 }            history must have reached this year
  // The grammar school needs a public printer (an act the colony appoints).
  R.SECTOR_NOUN = { farms: "a farm", plantations: "a plantation", fisheries: "a fishery", lumber: "a lumber camp", shipyards: "a shipyard",
                    mills: "a mill", trading: "a trading house", schools: "a school", militia: "a militia green" };
  R.TIERS = {
    farms: [
      { name: "Family farms", build: "family farms", what: "Small fields that feed your own town.", levels: [1, 2], needs: [] },
      { name: "Grain farms and barns", build: "grain farms and barns", what: "Bigger fields and barns: more Food, and some to spare.", levels: [3, 4], needs: [{ sector: "lumber", level: 1 }] },
      { name: "Wheat estates with a grist mill", build: "wheat estates with a grist mill", what: "Great wheat estates ground at their own mill: the most Food.", levels: [5, 5], needs: [{ sector: "mills", level: 1 }] }
    ],
    plantations: [
      { name: "Small plantation", build: "a small plantation", what: "A few big fields of the colony's cash crop to sell overseas.", levels: [1, 2], needs: [] },
      { name: "Large plantation", build: "a large plantation", what: "Many more fields and a bigger harvest to ship.", levels: [3, 5], needs: [{ sector: "lumber", level: 1 }] },
      { name: "Royal grant estate", build: "an estate on the royal grant", what: "Fields on land the Crown granted you: the biggest harvest (needs a royal land grant).", levels: [6, 6], needs: [{ sector: "plantations", level: 5 }, { act: "grant" }] }
    ],
    fisheries: [
      { name: "Fishing boats", build: "fishing boats", what: "Small boats working near the harbour: some Food and a little Coin.", levels: [1, 2], needs: [{ harbour: true }] },
      { name: "Fishing fleet and drying racks", build: "a fishing fleet with drying racks", what: "More boats and racks to dry the catch: much more Food and Coin.", levels: [3, 4], needs: [{ sector: "lumber", level: 1 }, { townMin: 1500 }] },
      { name: "Fleet with salt works and a fish market", build: "a fleet with salt works and a fish market", what: "Salted fish sold far away: the biggest catch and the most Coin.", levels: [5, 5], needs: [{ sector: "trading", level: 1 }] }
    ],
    lumber: [
      { name: "Woodcutters' camp", build: "a woodcutters' camp", what: "Axe-men cutting Timber by hand.", levels: [1, 2], needs: [] },
      { name: "Sawmill", build: "a sawmill", what: "A water-powered saw: far more Timber, and boards to sell.", levels: [3, 5], needs: [{ sector: "mills", level: 1 }] },
      { name: "Crown timber reserve", build: "a Crown timber reserve", what: "Tall pines marked for the Navy's masts, cut under a royal grant: the most Timber (needs a royal land grant).", levels: [6, 6], needs: [{ sector: "lumber", level: 5 }, { act: "grant" }] }
    ],
    shipyards: [
      { name: "Boatyard", build: "a boatyard", what: "Builds small boats and repairs ships; a little Coin.", levels: [1, 2], needs: [{ sector: "lumber", level: 1 }, { harbour: true }] },
      { name: "Shipyard with a slipway", build: "a shipyard with a slipway", what: "Builds big ships on a slipway: much more Coin, and more Timber burned.", levels: [3, 4], needs: [{ sector: "lumber", level: 3 }] },
      { name: "Great shipyard with a ropewalk", build: "a great shipyard with a ropewalk", what: "Ropes and rigging made on the spot: the most Coin from ships.", levels: [5, 5], needs: [{ sector: "trading", level: 1 }] }
    ],
    mills: [
      { name: "Grist mill", build: "a grist mill", what: "Grinds grain and makes a little Rum.", levels: [1, 2], needs: [] },
      { name: "Mill and distillery", build: "a mill and distillery", what: "A bigger mill that also distils Rum for sale.", levels: [3, 5], needs: [{ sector: "farms", level: 1 }] }
    ],
    trading: [
      { name: "Store", build: "a store", what: "A shop that sells goods from far away.", levels: [1, 2], needs: [{ harbour: true }] },
      { name: "Trading house and warehouse", build: "a trading house and warehouse", what: "A warehouse for ships' cargoes: more Coin and Imported Goods.", levels: [3, 4], needs: [{ sector: "shipyards", level: 1 }] },
      { name: "Merchant house with ships at sea", build: "a merchant house with ships at sea", what: "Your own ships carry cargo overseas: the most Coin and Influence.", levels: [5, 5], needs: [{ sector: "shipyards", level: 3 }, { townMin: 6000 }] }
    ],
    schools: [
      { name: "Dame school", build: "a dame school", what: "Children learn their letters at a neighbour's kitchen table.", levels: [1, 2], needs: [] },
      { name: "Grammar school", build: "a grammar school", what: "A real schoolroom and books: people grow faster and Patriot feeling spreads.", levels: [3, 4], needs: [{ act: "printer" }, { townMin: 1500 }] },
      { name: "Academy", build: "an academy", what: "Advanced lessons in law, maps and sums: more growth and Influence.", levels: [5, 5], needs: [{ sector: "trading", level: 3 }, { townMin: 6000 }] },
      { name: "College charter", build: "a college", what: "A college of your own: the greatest gain in learning and Influence.", levels: [6, 6], needs: [{ sector: "schools", level: 5 }, { year: 1764 }] }
    ],
    militia: [
      { name: "Militia green", build: "a militia green", what: "Neighbours drill on the village green.", levels: [1, 2], needs: [] },
      { name: "Drill hall and powder magazine", build: "a drill hall and powder magazine", what: "A hall to drill in and a store of powder: Defense rises faster.", levels: [3, 4], needs: [{ sector: "lumber", level: 1 }] },
      { name: "Fort", build: "a fort", what: "Walls and cannon: a strong Defense.", levels: [5, 5], needs: [{ sector: "militia", level: 4 }] },
      { name: "Minutemen companies", build: "minutemen companies", what: "Men ready to march at a minute's notice: the best Defense.", levels: [6, 6], needs: [{ sector: "militia", level: 5 }, { year: 1774 }] }
    ]
  };
  R.LAND_YIELD = 0.12;             // units a colony's land makes = strength x sqrt(pop) x this
  R.LABOUR_MIN = 0.3;              // sector output scales with sqrt(pop)/10, kept between these two numbers
  R.LABOUR_MAX = 2.2;
  R.SCHOOL_GROWTH = 0.0025;        // extra yearly population growth per curve-level of Schools and Press
  R.SCHOOL_PATRIOT = 0.3;         // Patriot sentiment each curve-level of Schools adds per year (printed pamphlets)
  R.MILITIA_DEFENSE = 2.0;         // Defense a curve-level of Militia adds per year
  R.DEFENSE_KEEP = 0.9;            // Defense fades to 90% each year without drill

  // ---------------------------------------------------------------------------------------------------------
  // 4. POLICIES (free to set, last all year)
  // ---------------------------------------------------------------------------------------------------------
  // The six "hold_<good>" laws (chunk I, Sell or hold) come last so older saves and orders keep their places.
  R.POLICY_KEYS = ["tax", "land", "tol", "stance", "west", "trade", "boycott", "hold_provisions", "hold_cash", "hold_timber", "hold_furs", "hold_rum", "hold_imports", "focus"];
  R.POLICY_NAMES = {
    tax: ["low", "normal", "high"],
    land: ["cheap", "normal", "strict"],
    tol: ["open", "main"],                       // tolerance: open to other faiths, or only the main faith
    stance: ["comply", "petition", "defy"],      // how the colony answers Britain
    west: ["honour", "push"],                    // honour the Proclamation Line, or push west
    trade: ["legal", "smuggleLittle", "smuggleLot"],
    boycott: ["no", "join"]
  };
  // Sell or hold, one law per good: "sell" sells everything above the small keep (today's rule, and the default so old saves play the same),
  // "keep" holds back a reserve (R.RESERVE_*), "hold" sells nothing until the storehouse is full.
  ["provisions", "cash", "timber", "furs", "rum", "imports"].forEach(function (gid) { R.POLICY_NAMES["hold_" + gid] = ["sell", "keep", "hold"]; });
  // SET YOUR FOCUS (chunk K2, the player mat): one plan a player may lean on. Optional, free, changeable any year; computers never set it (they stay on
  // "none", so nothing about the computer colonies changes). Each has ONE small bonus and ONE drawback in units the game already has. Yearly unless said:
  // sales = share added to Coin from goods sold; growth = share added to yearly people growth; conTarget = the Contentment the colony drifts toward;
  // fav/pat/svc/inf/def/sus/nt = that meter per year; west = share added to Coin from land sold west of the Line; coin = Coin per year, times colony size. Kept small on purpose: a lean, not a new way to win.
  R.FOCUS = [
    { id: "none", name: "No focus", bonus: "", drawback: "", fx: {} },
    { id: "merchant", name: "Merchant", bonus: "Goods sell for 4% more Coin", drawback: "Contentment settles 3 lower: merchants come first", fx: { sales: 0.04, conTarget: -3 } },
    { id: "grower", name: "Grower", bonus: "People grow 0.7% faster a year", drawback: "Goods sell for 3% less Coin: your own people eat first", fx: { growth: 0.007, sales: -0.03 } },
    { id: "courtier", name: "Courtier", bonus: "Crown Favor gains a little every year", drawback: "Patriot feeling falls, and gifts to the governor cost a few Coin", fx: { fav: 0.5, pat: -1.5, coin: -2 } },
    { id: "patriot", name: "Patriot", bonus: "Patriot feeling and a little Service every year", drawback: "Crown Suspicion rises 2 a year", fx: { pat: 1, svc: 0.08, sus: 2 } },
    { id: "statesman", name: "Statesman", bonus: "A little Influence every year", drawback: "Entertaining visitors costs a few Coin a year", fx: { inf: 0.4, coin: -3 } },
    { id: "frontiersman", name: "Frontiersman", bonus: "Native trust and a little Defense rise every year, and land sold west of the Line pays more", drawback: "Crown Favor slips a little every year", fx: { nt: 2, def: 0.5, west: 0.25, fav: -0.25 } }
  ];
  R.POLICY_NAMES.focus = R.FOCUS.map(function (f) { return f.id; });

  // THE PLAYER MAT (chunk K2): the six ways to play as six tracks of five steps. Every step is something the rules already do, so a marker moves only
  // by real play; src/plans.js reads them (they change no number in the game). Each step: name, `kind` = what is measured, `at` = the mark to reach,
  // `gives` = what the game already pays for it, `desk` = where to do it, `from` = first year it can be done. `roads` names the power roads (see the
  // Powers design) whose medals will sit on that track later.
  R.PLAN_TRACKS = [
    { id: "merchant", name: "Merchant", idea: "Get rich by trade", pays: "Wealth", roads: ["treasury", "trade"], steps: [
      { name: "Raise a trading house a level", kind: "newLevel", sector: "trading", at: 1, gives: "Coin every year and better prices for your goods", desk: "trade" },
      { name: "4 new levels of fisheries, shipyards, mills or trading", kind: "tradeLevels", at: 4, gives: "More goods and Coin every year", desk: "trade" },
      { name: "Triple your Wealth", kind: "wealth", at: 3, gives: "Wealth points in your score", desk: "trade" },
      { name: "A great merchant house (trading level 3)", kind: "level", sector: "trading", at: 3, gives: "The biggest trading Coin and Influence", desk: "trade" },
      { name: "Six times your starting Wealth", kind: "wealth", at: 6, gives: "A rich colony: many Wealth points", desk: "treasury" }] },
    { id: "grower", name: "Grower", idea: "Fill the land with happy people", pays: "People", roads: ["people"], steps: [
      { name: "Raise your farms a level", kind: "newLevel", sector: "farms", at: 1, gives: "More Food, and plenty of Food adds growth", desk: "trade" },
      { name: "Poor relief or fair market days", kind: "care", at: 1, gives: "Contentment and faster growth every year", desk: "people" },
      { name: "Contentment 58", kind: "content", at: 58, gives: "Happy towns grow faster", desk: "people" },
      { name: "Grow your people by 25%", kind: "grown", at: 0.25, gives: "A bigger colony: People points", desk: "people" },
      { name: "Grow your people by 55%", kind: "grown", at: 0.55, gives: "A crowded, lively colony: many People points", desk: "people" }] },
    { id: "courtier", name: "Courtier", idea: "Work with the Crown", pays: "Crown Favor", roads: ["crown"], steps: [
      { name: "Crown Favor 12", kind: "favor", at: 12, gives: "The Crown pays a bounty on your Timber", desk: "letters" },
      { name: "Crown Favor 16", kind: "favor", at: 16, gives: "Part of Britain's duty is forgiven", desk: "letters" },
      { name: "Crown Favor 20", kind: "favor", at: 20, gives: "A bigger duty cut", desk: "letters" },
      { name: "Crown Favor 25", kind: "favor", at: 25, gives: "British troops guard your frontier", desk: "letters" },
      { name: "A royal grant of western land", kind: "act", act: "grant", gives: "Rents every year, and royal estates open", desk: "letters" }] },
    { id: "patriot", name: "Patriot", idea: "Lead the cause", pays: "Service and Influence", roads: ["liberty", "militia"], steps: [
      { name: "Pass resolves against the Acts", kind: "resolves", at: 1, gives: "Patriot feeling, Unity and Influence", desk: "assembly" },
      { name: "Join a boycott", kind: "boycotts", at: 1, from: 1765, gives: "Service points and Goodwill", desk: "assembly" },
      { name: "Name a public printer", kind: "act", act: "printer", gives: "Patriot feeling and Influence every year", desk: "assembly" },
      { name: "Join two boycotts", kind: "boycotts", at: 2, from: 1767, gives: "More Service points", desk: "assembly" },
      { name: "Form a Committee of Correspondence", kind: "act", act: "committee", from: 1772, gives: "Influence every year, and Unity", desk: "assembly" }] },
    { id: "statesman", name: "Statesman", idea: "Make friends among the colonies", pays: "Influence", roads: ["allies"], steps: [
      { name: "Invite a leader to your Council", kind: "leaders", at: 1, gives: "Influence every year", desk: "assembly" },
      { name: "Send 10 Coin to the common cause", kind: "aid", at: 10, gives: "Service, Influence and Unity", desk: "letters" },
      { name: "A joint venture with a neighbour", kind: "ventures", at: 1, gives: "Coin and Influence every year", desk: "letters" },
      { name: "Attend a Congress", kind: "congress", at: 1, from: 1765, gives: "Service and Influence (answer Britain with Ask politely or Defy)", desk: "assembly" },
      { name: "Influence 20", kind: "influence", at: 20, gives: "A loud voice in the colonies: many Influence points", desk: "letters" }] },
    { id: "frontiersman", name: "Frontiersman", idea: "Expand west", pays: "People and western Coin", roads: ["frontier", "militia"], steps: [
      { name: "Send envoys to the Native nations", kind: "trust", at: 8, gives: "Frontier Peace, and the way to a treaty", desk: "frontier" },
      { name: "Survey the west", kind: "act", act: "survey", gives: "Western land sells for more Coin", desk: "frontier" },
      { name: "Make a treaty", kind: "act", act: "treaty", gives: "Furs every year and calmer frontier", desk: "frontier" },
      { name: "Build a fort (needs militia)", kind: "act", act: "fort", gives: "Defense and Frontier Peace every year", desk: "frontier" },
      { name: "Settle west of the Line", kind: "west", at: 1, gives: "Land Coin and new families", desk: "frontier" }] }
  ];
  // THIS YEAR'S GOALS (chunk K2): three small goals, offered only when the rules say they can all be met this year, worth a star each and no points. (src/plans.js picks them.)
  R.GOALS = {
    count: 3,
    // Goals are picked by what gains the most points: each idea is played on a copy, then this many quiet years more.
    horizon: 4
  };
  // "BY 1776" on a choice is a forecast, so it shows one to three arrows, not a number: a change in a pile of at least this many points.
  R.ARROWS = [0.25, 1.5, 4];
  R.NOW_MIN = 0.05;                // a change in a pile smaller than this is not worth a picture
  R.POLICY_DEFAULT = { tax: 1, land: 1, tol: 1, stance: 1, west: 0, trade: 0, boycott: 0, hold_provisions: 0, hold_cash: 0, hold_timber: 0, hold_furs: 0, hold_rum: 0, hold_imports: 0, focus: 0 };
  // Holding goods has a price (so it is a choice, not free): Food spoils, anything held is a target when the frontier is unquiet,
  // and held goods count in Wealth at the market price less a storage discount.
  R.SPOIL_FOOD = 0.12;             // share of HELD Food (above the usual keep) that rots each year
  R.RAID_LOSS = 0.10;              // share of HELD goods (above the usual keep) lost to raids each year Frontier Peace is under R.FRONTIER.raidsBelow
  R.STORAGE_DISCOUNT = 0.12;       // held goods count in Wealth at their market price less this share
  R.RESERVE_YEARS = 2;             // "keep a reserve" holds this many years of what the buildings burn each year
  R.RESERVE_FLOOR = [0, 6, 6, 4, 6, 6];    // and never less than this many units (a handful to swap), in the order of R.GOODS
  R.MARKET_CHEAP = 2; R.MARKET_DEAR = 4;   // price rung (0 to 7) at or below which a good reads "cheap" / at or above which it reads "dear"
  R.HOLD_MIN_COIN = 25;            // computers only keep or hold goods while they have at least this much Coin in the chest
  R.SELLERS_FLAG = 4;              // this many colonies sold the same good last year: the market strip says so
  // Effects, in the same order as the names above.
  R.TAX_RATE = [0.1, 0.6, 1.05];                  // Coin per "labour unit" (square root of the population in thousands)
  R.TAX_CONTENT = [4, 0, -9];                      // Contentment target change
  R.TAX_APPEAL = [7, 0, -7];
  R.LAND_INCOME = [0.0, 0.4, 0.7];                // Coin per labour unit from selling land
  R.LAND_APPEAL = [8, 0, -5];
  R.TOL_APPEAL = [5, 0];
  R.TOL_FRICTION = 1.6;                            // open tolerance costs Contentment x the colony's faith tightness
  R.STANCE_SUSPICION = [-2, 0.5, 4.5];             // Crown Suspicion added each year
  R.STANCE_FAVOR = [3, 0.5, -1];                   // Crown Favor added each year
  R.STANCE_PATRIOT = [-1.2, 0, 1];               // Patriot sentiment added each year
  R.STANCE_CONTENT_MATCH = 4;                      // Contentment +/-: policy matches (or fights) what the people feel
  R.WEST_APPEAL = 9;                               // newcomers like open land (was 6; with WEST_COIN this makes pushing west a real choice, not a trap)
  R.WEST_SUSPICION = 3;
  R.WEST_DEFENSE = 3;                              // frontier raids: Defense lost each year pushing west
  R.WEST_COIN = 0.35;                               // Coin per labour unit from frontier land sold
  R.SMUGGLE_FRACTION = [0, 0.25, 0.6];             // share of enumerated goods a colony tries to smuggle
  R.APPEAL_BASE = 50;

  // ---------------------------------------------------------------------------------------------------------
  // 5. ORDERS
  // ---------------------------------------------------------------------------------------------------------
  // THE LIMITS on a year's orders are the pot (Coin and goods) and one pick per tab (R.PLACES, R.PICK), the same for people and computers.
  R.ORDERS_HARD_LIMIT = 40;        // a safety net against absurd lists (a bug or a hostile save), far above anything a player does
  R.MISSION_SLOT = 1;              // a Mission step is one a year (a once-a-year limit that stays)
  // EXTRA HANDS (docs/decisions/2026-12-30-cohesion-and-feel-plan.md, 2.1). A colony makes ONE pick a year in each tab (see R.PLACES), paid from the one pot.
  // Each Extra hand gives one more pick anywhere; a Council member's job uses one too. They are the three rungs of the Secret Mission road (what were the
  // order slots, with the same deeds and prices): do the deed, then pay. coin is times the colony's size. steps = Mission steps done; goal = all steps done
  // and the Mission's goal met. c.sl counts the hands opened; a slot open in an old save stays as a hand.
  R.SLOTS = { start: 0, computerSpare: 3,   // a computer opens a hand only when its spare Coin is this many times the price (buying early starves its building)
    steps: [{ name: "First extra hand", steps: 2, coin: 30 }, { name: "Second extra hand", steps: 4, coin: 30 }, { name: "Third extra hand", goal: true, coin: 55 }] };
  // POWERS (docs/decisions/2026-12-28-powers-design.md): permanent abilities earned along roads. Do the deed, then pay the price (Coin, times the
  // colony's size). Rungs are taken in order, there is no limit, and a Power is its part's Powers-tab pick. Coin spent on one does not count as Wealth.
  // The Secret Mission road is the Extra hands (R.SLOTS above). The other six roads are added here later.
  //   deed parts: kind "swaps" (swaps made so far, a joint venture counting as two: a tiny colony has little to swap), "level" (a building at that level or more), "routeYears" (years your Named route has shipped).
  //   load: shiploads each route carries from that rung on (1 if not said). routes: how many routes that rung gives; mult: what one shipload on the 1st, 2nd... route sells at, once you hold that rung.
  R.ROADS = [
    { id: "mission", name: "Secret Mission", desk: "assembly", slots: true },
    { id: "trade", name: "Trade and Works", desk: "trade", rungs: [
      { name: "Price Letters", price: 25, sight: true, sellFirst: true,
        what: "See next year's price of every good, and sell before the other colonies do.",
        deed: [{ kind: "swaps", at: 2, word: "swaps (a venture counts as two)" }, { kind: "level", sector: "trading", at: 1, word: "trading house" }] },
      { name: "Named route", price: 40, routes: 1, mult: [2],
        what: "Pick one good and its route. One shipload a year of it sells for double.",
        deed: [{ kind: "level", sector: "trading", at: 3, word: "trading house" }] },
      { name: "Great route", price: 70, routes: 1, mult: [3, 2], load: 1.5,
        what: "Bigger ships off your slipway carry half as much again. Your Named route sells at triple, and you open a second route at double.",
        deed: [{ kind: "routeYears", at: 3, word: "years of your route" }, { kind: "level", sector: "shipyards", at: 3, word: "shipyard with a slipway" }] }] },
    // CHUNKS 12 to 14. Each rung gives something every year. coin and furs are per unit of the colony's size; growth is a share of the people.
    { id: "treasury", name: "Treasury", desk: "treasury", rungs: [
      { name: "Great Storehouse", price: 12, store: 1, noRot: true, what: "Your storehouse holds twice as much, and Food no longer spoils.",
        deed: [{ kind: "coin", at: 150, word: "Coin in the chest" }] },
      { name: "Loan shares", price: 20, coin: 9, what: "Your shares in the loan office pay Coin every year.",
        deed: [{ kind: "act", id: "loan", word: "a loan office" }] },
      { name: "Good Credit", price: 30, discount: 0.1, what: "Merchants trust you: orders with a set price, and powers, cost a tenth less (buildings do not).",
        deed: [{ kind: "act", id: "loan", word: "a loan office" }, { kind: "level", sector: "trading", at: 2, word: "trading house" }] }] },
    { id: "people", name: "The People", desk: "people", rungs: [
      { name: "Settler ships", price: 12, growth: 0.004, what: "Ships bring new families every year.",
        deed: [{ kind: "stat", key: "con", at: 58, word: "Contentment" }] },
      { name: "Town charters", price: 20, growth: 0.004, inf: 0.3, what: "New charters draw families and make your colony heard.",
        deed: [{ kind: "level", sector: "schools", at: 3, word: "school" }] },
      { name: "A haven for families", price: 30, growth: 0.005, svc: 0.3, what: "Families move to you from less happy places.",
        deed: [{ kind: "stat", key: "con", at: 68, word: "Contentment" }] }] },
    { id: "crown", name: "The Crown", desk: "assembly", rungs: [
      { name: "The King's good graces", price: 12, noTroops: true, inf: 0.6, what: "No troops are quartered on your colony, and your voice carries: Influence every year.",
        deed: [{ kind: "stat", key: "fav", at: 20, word: "Crown Favor" }] },
      { name: "Royal pardon", price: 20, calm: 3, inf: 0.7, what: "Crown Suspicion falls 3 more every year, and Influence rises.",
        deed: [{ kind: "stat", key: "fav", at: 30, word: "Crown Favor" }] },
      { name: "Royal offices", price: 30, inf: 0.9, coin: 5, what: "Offices under the Crown bring Influence and Coin every year.",
        deed: [{ kind: "stat", key: "fav", at: 40, word: "Crown Favor" }] }] },
    { id: "liberty", name: "Liberty", desk: "assembly", rungs: [
      { name: "Sons of Liberty", price: 12, defyHalf: true, svc: 0.5, what: "Defying Britain raises only half the Suspicion, and Service rises every year.",
        deed: [{ kind: "stat", key: "pat", at: 50, word: "Patriot feeling" }] },
      { name: "A loud voice", price: 20, twoVotes: true, inf: 0.8, what: "Your colony counts as two when a boycott is counted, and Influence rises every year.",
        deed: [{ kind: "stat", key: "ys", at: 2, word: "boycotts joined" }] },
      { name: "Secret network", price: 30, svc: 0.5, what: "Riders and committees add Service every year.",
        deed: [{ kind: "act", id: "committee", word: "a Committee of Correspondence" }] }] },
    { id: "allies", name: "Allies", desk: "letters", rungs: [
      { name: "Post riders", price: 12, gw: 1, what: "Your letters travel fast: Goodwill rises every year.",
        deed: [{ kind: "stat", key: "sw", at: 3, word: "swaps (a venture counts as two)" }] },
      { name: "Sworn allies", price: 20, loyal: true, inf: 0.4, what: "Your friendships no longer fade, and you gain Influence every year.",
        deed: [{ kind: "ventures", at: 1, word: "joint venture" }] },
      { name: "Voice of the colonies", price: 30, inf: 0.8, what: "The others listen to you: more Influence every year.",
        deed: [{ kind: "ventures", at: 1, word: "joint venture" }, { kind: "stat", key: "gw", at: 10, word: "Goodwill" }] }] },
    { id: "militia", name: "Militia", desk: "militia", rungs: [
      { name: "Veteran drill", price: 12, def: 2, svc: 0.5, what: "Old soldiers train your men: Defense and Service rise every year.",
        deed: [{ kind: "stat", key: "def", at: 25, word: "Defense" }] },
      { name: "March to help", price: 20, gw: 0.8, svc: 0.7, what: "Your companies march to help others: Goodwill and Service every year.",
        deed: [{ kind: "level", sector: "militia", at: 2, word: "militia" }] },
      { name: "A command in the army", price: 30, svc: 0.6, inf: 0.4, what: "Your officers lead: Service and Influence every year.",
        deed: [{ kind: "stat", key: "def", at: 45, word: "Defense" }, { kind: "level", sector: "militia", at: 3, word: "militia" }] }] },
    { id: "frontier", name: "Frontier", desk: "frontier", rungs: [
      { name: "Wagon road", price: 12, furs: 0.6, coin: 4, what: "A road west brings carriers' tolls every year, and more Furs where you have western land.",
        deed: [{ kind: "act", id: "survey", word: "a western survey" }] },
      { name: "Gateway town", price: 20, growth: 0.005, what: "A town at the mountain gap draws families west.",
        deed: [{ kind: "act", id: "treaty", word: "a treaty" }] },
      { name: "Western county", price: 30, farms: 0.1, inf: 0.3, what: "A new county in the west: a tenth more Food from your farms.",
        deed: [{ kind: "act", id: "fort", word: "a frontier fort" }] }] }
  ];
  R.SHIPLOAD = 4;                   // units in one shipload, times the colony's size: the cap that keeps double and triple from running away
  // Where each good's route goes. A route to Britain is closed in a year you join a boycott, and once the fighting starts in 1775.
  R.ROUTES = { provisions: { to: "the West Indies" }, cash: { to: "Britain", britain: true }, timber: { to: "the West Indies" },
    furs: { to: "Britain", britain: true }, rum: { to: "the coast" }, imports: { to: "the coast" } };

  // ---------------------------------------------------------------------------------------------------------
  // ONE PICK PER TAB. The eight parts in bar order and their tabs. kind: "pick" = one choice a year, paid for; "setting" = a rule that stays until changed
  // (free); "look" = information only (always last). The part "letters" is shown as Diplomacy.
  // ---------------------------------------------------------------------------------------------------------
  function tab(id, name, kind) { return { id: id, name: name, kind: kind }; }
  R.PLACES = [
    { id: "treasury", name: "Treasury", tabs: [tab("store", "Storehouse", "setting"), tab("taxes", "Taxes", "setting"), tab("money", "Money", "pick"), tab("powers", "Powers", "pick"), tab("books", "The books", "look")] },
    { id: "trade", name: "Trade and Works", tabs: [tab("build", "Build", "pick"), tab("market", "Market", "setting"), tab("swaps", "Swaps", "pick"), tab("ships", "Ships", "pick"), tab("powers", "Powers", "pick")] },
    { id: "people", name: "The People", tabs: [tab("laws", "Laws", "setting"), tab("acts", "Acts", "pick"), tab("build", "Build", "pick"), tab("powers", "Powers", "pick"), tab("growth", "Growth", "look")] },
    { id: "assembly", name: "The Assembly", tabs: [tab("answer", "Answer", "setting"), tab("acts", "Acts", "pick"), tab("council", "Council", "pick"), tab("powers", "Powers", "pick"), tab("crown", "Crown", "look")] },
    { id: "letters", name: "Diplomacy", tabs: [tab("send", "Send", "pick"), tab("britain", "Britain", "pick"), tab("ventures", "Ventures", "pick"), tab("powers", "Powers", "pick"), tab("friends", "Friends", "look")] },
    { id: "militia", name: "Militia", tabs: [tab("defense", "Defense", "pick"), tab("build", "Build", "pick"), tab("powers", "Powers", "pick")] },
    { id: "frontier", name: "Frontier", tabs: [tab("west", "The Line", "setting"), tab("acts", "Acts", "pick"), tab("trust", "Trust", "pick"), tab("powers", "Powers", "pick")] },
    { id: "mission", name: "Secret Mission", tabs: [tab("mission", "The mission", "pick"), tab("slots", "Extra hands", "pick")] }
  ];
  // Which tab each order is the pick of, and the goods it takes from the pot, in units BEFORE the colony's size (rounded to the nearest half, at least
  // a half). Keys: an act's id, or the order's type. Buildings go by sector and Powers by road (below). Not listed = never a pick (the four trouble
  // responses; a Council job uses an Extra hand). once = a one-time buy in a settings tab, no pick. Any act answering a trouble that is on is free too.
  function pick(place, t, goods, once) { return { place: place, tab: t, goods: goods || {}, once: !!once }; }
  R.PICK = {
    paper: pick("treasury", "money", { imports: 0.5 }), loan: pick("treasury", "money", { imports: 0.5 }),
    deal: pick("trade", "swaps"), london: pick("trade", "ships"), granary: pick("trade", "market", {}, true),
    relief: pick("people", "acts", { provisions: 2 }), inoculate: pick("people", "acts", { imports: 0.5 }), printer: pick("people", "acts", { imports: 1 }), market: pick("people", "acts", { rum: 0.5 }),
    host: pick("assembly", "acts", { rum: 0.5 }), resolves: pick("assembly", "acts", { rum: 0.5 }), committee: pick("assembly", "acts", { rum: 0.5 }), recruit: pick("assembly", "council", { rum: 0.5 }),
    aid: pick("letters", "send", { provisions: 1 }), petition: pick("letters", "britain", { imports: 1 }), grant: pick("letters", "britain"), venture: pick("letters", "ventures"),
    muster: pick("militia", "defense", { provisions: 2 }),
    rangers: pick("frontier", "acts", { provisions: 2 }), survey: pick("frontier", "acts", { imports: 0.5 }), fort: pick("frontier", "acts"),      // the fort's Timber is on the act itself
    envoys: pick("frontier", "trust", { imports: 0.5 }), treaty: pick("frontier", "trust", { imports: 0.5 }),
    mission: pick("mission", "mission", { timber: 1.5 }), slot: pick("mission", "slots")
  };
  R.PICK_BUILD = { schools: "people", militia: "militia" };      // the Build tab a building belongs to (all others: trade)
  R.PICK_POWER = { treasury: "treasury", trade: "trade", people: "people", crown: "assembly", liberty: "assembly", allies: "letters", militia: "militia", frontier: "frontier" };
  R.PICKS_PER_TAB = 1;
  R.HOMEMADE = 2;                  // in a boycott you join, Imported Goods cannot be bought: homemade ones cost this many times the buying price

  // ---------------------------------------------------------------------------------------------------------
  // UNLOCKS (chunk 3 of the cohesion plan): a few choices open in 1763, more every year. One table, one rule: a choice is open, or it is a
  // locked card that says how to open it, or it is not shown at all. Keys are judged on the colony as it stands (so a deed done this year opens
  // its card next year) and, once met, are written in c.op and never lock again. Anything not in this table is open from the start.
  //   place, tab: where its card belongs. deed: the parts of the key (kinds as in R.ROADS, plus played, hosted, aided, friend, smuggled, mission);
  //   any: true = one part is enough. gives: what you would get. go: [part, tab] the button on the locked card takes you to, with goWord on it.
  //   hint: one more plain line. from: the first year it exists (never shown, counted or hinted before). once: ys = only shown after that.
  //   cash: only for colonies that have a cash crop. closed: the key of a whole part.
  // ---------------------------------------------------------------------------------------------------------
  function key(id, place, t, name, gives, deed, go, goWord, more) {
    var u = { id: id, place: place, tab: t, name: name, gives: gives, deed: deed, go: go, goWord: goWord };
    Object.keys(more || {}).forEach(function (k) { u[k] = more[k]; });
    return u;
  }
  function lvl(sector, at, word) { return { kind: "level", sector: sector, at: at, word: word }; }
  R.UNLOCKS = [
    // the three parts that start closed
    key("part:militia", "militia", "defense", "Militia", "Musters and drill: Defense and Service.", [lvl("militia", 1, "militia green")], ["militia", "build"], "Build a militia green", { closed: true }),
    key("part:frontier", "frontier", "acts", "Frontier", "Furs, western land, envoys, rangers and forts.", [{ kind: "act", id: "survey", word: "a western survey" }], ["frontier", "acts"], "Survey the western lands", { closed: true }),
    key("part:mission", "mission", "mission", "Secret Mission", "A secret goal of your own, and Extra hands.", [{ kind: "played", at: 1, word: "years finished" }], null, "", { closed: true, hint: "Finish your first year." }),
    // Treasury
    key("act:loan", "treasury", "money", "A loan office", "Coin and Food every year.", [{ kind: "coin", at: 40, word: "Coin in the chest" }], ["treasury", "books"], "See your Coin"),
    // Trade and Works
    key("sector:mills", "trade", "build", "Mills", "Rum of your own.", [lvl("farms", 2, "farms level")], ["trade", "build"], "Build farms"),
    key("sector:trading", "trade", "build", "Trading house", "Imported Goods and Coin.", [{ kind: "swaps", at: 1, word: "swaps made" }], ["trade", "swaps"], "Make a swap"),
    key("sector:fisheries", "trade", "build", "Fishery", "Food and Coin from the sea.", [lvl("lumber", 1, "lumber camp")], ["trade", "build"], "Build a lumber camp"),
    key("sector:shipyards", "trade", "build", "Shipyard", "Ships and Coin.", [lvl("lumber", 1, "lumber camp")], ["trade", "build"], "Build a lumber camp"),
    key("act:granary", "trade", "market", "A public granary", "A poor harvest hurts half as much.", [lvl("farms", 2, "farms level")], ["trade", "build"], "Build farms"),
    key("london", "trade", "ships", "London shipments", "Your cash crop becomes Imported Goods.", [lvl("trading", 1, "trading house")], ["trade", "build"], "Build a trading house", { cash: true }),
    key("law:trade:smuggleLittle", "trade", "market", "Smuggle a little", "Untaxed Coin, and more suspicion.", [lvl("trading", 1, "trading house"), lvl("shipyards", 1, "shipyard")], ["trade", "build"], "Build a trading house", { any: true }),
    key("law:trade:smuggleLot", "trade", "market", "Smuggle a lot", "Much more untaxed Coin, and much more suspicion.", [{ kind: "smuggled", at: 1, word: "years of smuggling a little" }], ["trade", "market"], "See the trade rules"),
    // The People
    key("act:inoculate", "people", "acts", "Smallpox inoculation", "More people, and protection from smallpox.", [{ kind: "act", id: "relief", word: "poor relief" }], ["people", "acts"], "Fund poor relief"),
    key("act:printer", "people", "acts", "A public printer", "Influence, Patriot feeling, and the grammar school.", [lvl("schools", 1, "dame school")], ["people", "build"], "Build a dame school"),
    key("act:market", "people", "acts", "Fair market days", "Happier towns and stall fees.", [lvl("farms", 2, "farms level")], ["trade", "build"], "Build farms"),
    // The Assembly
    key("law:stance:defy", "assembly", "answer", "Defy Britain", "Service and Patriot feeling, and more suspicion.", [{ kind: "hosted", at: 1, word: "Assemblies hosted" }], ["assembly", "acts"], "Host the Assembly"),
    key("act:resolves", "assembly", "acts", "Resolves against the Acts", "Patriot feeling and Influence.", [], ["assembly", "acts"], "", { from: 1764 }),
    key("act:committee", "assembly", "acts", "A Committee of Correspondence", "Unity and Influence every year.", [], ["assembly", "acts"], "", { from: 1772 }),
    // Diplomacy
    key("aid:10", "letters", "send", "Bigger aid: 10 Coin", "More Service and thanks.", [{ kind: "aided", at: 1, word: "gifts sent" }], ["letters", "send"], "Send aid"),
    key("aid:15", "letters", "send", "Bigger aid: 15 and 20 Coin", "Much more Service and thanks.", [{ kind: "friend", at: 1, word: "friends" }], ["trade", "swaps"], "Make a swap", { hint: "Swaps make friends." }),
    key("venture", "letters", "ventures", "A joint venture", "Coin and Influence every year.", [{ kind: "swaps", at: 2, word: "swaps made" }], ["trade", "swaps"], "Make a swap"),
    key("act:grant", "letters", "britain", "A royal land grant", "Coin now, rents, and royal estates.", [{ kind: "stat", key: "fav", at: 20, word: "Crown Favor" }], ["assembly", "answer"], "Choose your answer", { hint: "Obeying Britain wins Crown Favor." }),
    // Frontier (all of it behind the survey)
    key("act:rangers", "frontier", "acts", "Frontier rangers", "Defense every year and a calmer frontier.", [lvl("militia", 2, "militia level")], ["militia", "build"], "Build the militia"),
    key("act:treaty", "frontier", "trust", "A treaty", "Furs every year and a calmer frontier.", [{ kind: "stat", key: "nt", at: 20, word: "Native trust" }], ["frontier", "trust"], "Send envoys"),
    key("act:fort", "frontier", "acts", "A frontier fort", "Defense and Frontier Peace.", [lvl("militia", 2, "militia level")], ["militia", "build"], "Build the militia", { hint: "It takes Timber to raise." }),
    // Secret Mission
    key("slot", "mission", "slots", "Extra hands", "One more pick a year, anywhere.", [{ kind: "mission", at: 2, word: "Mission steps" }], ["mission", "mission"], "Take a Mission step")
  ];
  // Every Power is a key too: its own deed (R.ROADS). Only the next rung of a road is ever shown.
  var POWER_PART = { treasury: "treasury", trade: "trade", people: "people", crown: "assembly", liberty: "assembly", allies: "letters", militia: "militia", frontier: "frontier" };
  R.ROADS.forEach(function (road) {
    if (road.slots) return;
    road.rungs.forEach(function (rg, n) {
      var place = POWER_PART[road.id];
      var u = key("pw:" + road.id + ":" + (n + 1), place, "powers", rg.name, rg.what, rg.deed, [place, "powers"], "", { road: road.id, rung: n + 1 });
      if (road.id === "liberty" && n === 1) u.once = "ys";            // shown once you have joined a boycott
      if (road.id === "liberty" && n === 2) u.from = 1772;            // its deed exists from 1772
      R.UNLOCKS.push(u);
    });
  });
  R.LOCKED_SHOWN = 2;              // locked cards a part shows at once: the two closest to opening

  R.AID_AMOUNTS = [5, 10, 15, 20]; // Coin sizes allowed for aid
  R.AID_MAX_PER_YEAR = 2;
  // FRIENDS AND RIVALS (chunk 6): each colony's standing with each other colony, -max to +max, both sides the same. Trading, ventures and aid raise it;
  // standing apart from a boycott that works lowers it; it fades toward 0. A friend swaps on kinder terms, gives more Goodwill and leans toward your
  // boycott; a rival refuses to swap. lack: extra for giving a good the partner cannot make itself.
  R.REL = { max: 5, friend: 2, rival: -2, fade: 0.2, deal: 1, lack: 1, venture: 2, aid: 1.5, together: 0.4, freeRide: -1.5, ratio: 0.95, friendRatio: 0.85, friendGw: 0.25, boycottFriends: 2 };
  R.DEAL_MAX_UNITS = 10;
  R.DEAL_MAX_PER_YEAR = 2;
  R.DEAL_SURPLUS_SHARE = 0.7;      // a deal may promise this share of a colony's expected surplus (the rest is a cushion for bad luck)
  R.DEAL_ENUM_HOLDBACK = 0.2;      // ...and of enumerated goods a further share is set aside for the Crown's duties and customs
  R.AID_SERVICE = 0.085;            // Service per Coin sent to the common cause, divided by the colony's labour (chunk J raised it from 0.07; a little more after the Fun Tester. It is a gift for Service: it does not promise to pay back its Wealth)
  R.AID_UNITY = 0.05;              // Unity per Coin sent
  R.AID_INFLUENCE = 0.0022;          // Influence per Coin sent, divided by labour (chunk J: the common cause remembers who paid)
  R.SYMPATHY_SERVICE = 0.1;       // Service per Coin of Sympathy Aid (better than common aid)
  R.SYMPATHY_CAP = 20;             // a suspended colony can use at most this much Sympathy Aid a year (no windfalls)
  R.SYMPATHY_EFFECT = 0.8;         // the suspended colony gets 80% of the Coin
  R.RECRUIT_COIN = 8;
  R.RECRUIT_GOODWILL = 1;
  R.LEADER_MAX = 4;
  R.LEADER_INFLUENCE = 0.8;        // Influence earned per leader
  R.LEADER_PATRIOT = 1.2;          // Patriot sentiment per leader each year
  // COUNCIL JOBS (chunk P). Each Council member can do one job a year. A job uses one Extra hand (until Council members get their own cards).
  // kind "petition", "muster", "aid" and "act" run that order's usual rules with the member's small bonus, and count as that order for the
  // year (no second petition, muster or set of resolves). kind "gift" is a small one-time effect. Only Virginia has people so far, and only the
  // screens know who is on the Council (play.js checks it). Computers do not use jobs.
  // gain, food are times the colony's size (like every order); pat, con, sus, inf, gw, un (Unity), fp (Frontier Peace), svc are points.
  R.JOBS = [
    { id: "draft-petition", person: "peyton-randolph",   colony: "virginia", kind: "petition", sus: -2 },          // Suspicion falls 6, not 4
    { id: "drill",          person: "george-washington", colony: "virginia", kind: "muster", coinShare: 0.5 },    // muster at half the Coin
    { id: "scout",          person: "george-washington", colony: "virginia", kind: "gift", fx: { fp: 6 } },
    { id: "mason-resolves", person: "george-mason",      colony: "virginia", kind: "act", act: "resolves", susShare: 0.5 },
    { id: "speak",          person: "patrick-henry",     colony: "virginia", kind: "act", act: "resolves", patShare: 1.5 },
    { id: "rally",          person: "patrick-henry",     colony: "virginia", kind: "gift", boycott: true, fx: { pat: 2, svc: 0.5 } },   // only in a boycott year you join
    { id: "raise-aid",      person: "richard-henry-lee", colony: "virginia", kind: "aid", amount: 10, svcShare: 1.5 },
    { id: "write",          person: "richard-henry-lee", colony: "virginia", kind: "gift", fx: { gw: 1, un: 0.5 } },
    { id: "pamphlet",       person: "thomas-jefferson",  colony: "virginia", kind: "gift", fx: { pat: 2, inf: 0.5, sus: 1 } },
    { id: "cargo",          person: "archibald-sprowle", colony: "virginia", kind: "gift", fx: { gain: 3, sus: 1 } },
    { id: "haul",           person: "jacob-ammon",       colony: "virginia", kind: "gift", fx: { gain: 1.5, con: 1 } },
    { id: "flour",          person: "thomas-dunlap",     colony: "virginia", kind: "gift", fx: { food: 3 } },
    { id: "news",           person: "hannah-brooke",     colony: "virginia", kind: "gift", fx: { con: 2.5 } },
    { id: "handbill",       person: "mercy-hollins",     colony: "virginia", kind: "gift", fx: { pat: 1.5, inf: 0.3 } },
    { id: "chain-land",     person: "ezekiel-crane",     colony: "virginia", kind: "gift", fx: { fp: 4, gain: 2 } }
  ];
  R.MUSTER_COIN = 6;
  R.MUSTER_DEFENSE = 7;
  R.MUSTER_SUSPICION = 1;
  R.MUSTER_SERVICE = 0.3;
  R.MUSTER_FAVOR = 2;              // Crown Favor lost each muster: a colony cannot both drill against Britain and stay its favourite
  // PATRIOT FEELING PAYS AT BOTH ENDS (chunk 8). Loyal (under low): obeying pleases people more.
  // Bold (high and up): a boycott costs less, joining one earns more Service, and leaders come for less Coin.
  R.PATRIOT_ENDS = { low: 45, high: 65, lowContent: 2, boycottCut: 0.25, service: 1.25, recruit: 0.75 };
  // A PETITION CARRIES A GIFT (chunk 9): with Imported Goods in the storehouse it wins more Favor and some Influence.
  R.PETITION_GIFT = { units: 1, favor: 0.33, inf: 0.2 };
  // A PEACEFUL FRONTIER PAYS (chunk 10): at this Frontier Peace, colonies with western land grow more Food and cash crops and take more Furs.
  R.WEST_PAYS = { at: 65, food: 1.08, cash: 1.08, furs: 0.6 };
  R.PETITION_SUSPICION = -4;
  R.PETITION_FAVOR = 0.66;              // chunk Q balance: was 1. A yearly petition was worth +15 points to a builder, twice any other one-off order; now about +5.5
  R.PETITION_UNITY = 0.3;
  R.DEAL_GOODWILL = 0.5;
  R.DEAL_UNITY = 0.35;
  R.DEAL_INFLUENCE = 0.2;
  R.MISSION_COIN = 5;
  R.MISSION_STEPS = 4;             // steps to finish a Mission
  R.MISSION_POINTS = 8;            // Legacy for a finished Mission
  R.MISSION_STEP_POINTS = 0.5;     // Legacy for each step even if the final check fails

  // ---------------------------------------------------------------------------------------------------------
  // 6. THE COLONY ECONOMY EACH YEAR
  // ---------------------------------------------------------------------------------------------------------
  R.FOOD_NEED = 0.02;              // Provisions per thousand people
  R.IMPORT_NEED = 0.012;           // Imported Goods per thousand people
  R.DEBT_INTEREST = 0.10;          // negative Coin grows 10% a year
  R.HUNGER_DEBT_START = -20;       // deeper debt than this means people go hungry
  R.HUNGER_DEBT_SPAN = 60;         // ...fully hungry this much deeper
  R.DEBT_FLOOR = -80;              // Coin never falls below this (everyone keeps playing)
  R.GROWTH_BASE = 0.019;           // natural yearly population growth
  R.GROWTH_CONTENT = 0.00025;      // growth change per Contentment point above 50
  R.GROWTH_HUNGER = 0.06;          // growth lost at full hunger
  R.IMMIGRANTS = 6;                // thousands of newcomers a year from Europe, shared out by Appeal
  R.IMMIGRANT_POWER = 1.5;           // bigger = Appeal matters more for newcomers
  R.MIGRATION_RATE = 0.003;       // share of people willing to move between colonies, per Appeal point difference / 10
  R.RELIEF_POP_LINE = 1.0;        // underdog help: below this share of starting population...
  R.RELIEF_DEBT_LINE = -20;        // ...or deeper in debt than this, a colony is "rebuilding"
  R.RELIEF_COST = 0.3;            // rebuilding colonies pay this share of the normal investment cost
  R.RELIEF_IMMIGRANTS = 2.5;       // and newcomers choose them this many times more often
  R.RELIEF_GRANT = 32;             // a yearly relief grant (scaled by colony size like other fixed costs; chunk J: 25 to 32 so a ruined colony still climbs back with the new score weights)
  R.RELIEF_GROWTH = 0.09;          // and their people grow this much faster each year (settlers return)
  R.POP_FLOOR = 0.4;               // population never falls below 40% of its start (Assembly in the Field, simplified)
  R.TOWN_BASE = 3;                 // towns = this + population / TOWN_PER_POP, at most TOWN_MAX
  R.TOWN_PER_POP = 70;
  R.TOWN_MAX = 8;
  R.CONTENT_TARGET = 56;
  R.CONTENT_SPEED = 0.4;
  R.CONTENT_HUNGER = 30;
  R.CONTENT_IMPORT_SHORT = 6;
  R.CONTENT_FAVOR = 0.04;          // each Crown Favor point costs a little Contentment (siding with Britain is unpopular)
  R.CONTENT_TROOPS = 4;            // troops quartered on a colony
  R.SUSPICION_KEEP = 0.8;
  R.FAVOR_KEEP = 0.85;
  R.SUSPICION_BOYCOTT = 1.5;
  R.SUSPICION_SMUGGLE_SEIZED = 0.8;  // per seized unit (shared out by colony size)
  R.SUSPICION_SMUGGLE_PASSED = 0.2;  // per smuggled unit that got through (rumours travel)
  R.SUSPICION_ACT_DEFY = 1;
  R.PATRIOT_DRIFT = 0.1;           // colonies pull toward the national average sentiment
  R.START_MOOD_NATIONAL = 10;      // setup only: the whole land starts this much more or less restless (seeded)
  R.START_MOOD_SPREAD = 7;         // setup only: each colony's own swing
  R.PATRIOT_DECAY = 0.05;          // feeling cools toward a resting level when nothing is happening
  R.PATRIOT_REST = 30;
  R.PATRIOT_FAVOR = 0.06;          // Crown Favor cools Patriot feeling
  R.PATRIOT_BOYCOTT = 0.5;

  // ---------------------------------------------------------------------------------------------------------
  // 7. BRITAIN: NAVIGATION ACTS, CUSTOMS AND THE TIMELINE (approximate, verify all)
  // ---------------------------------------------------------------------------------------------------------
  R.DUTY_BASE = 0.07;              // share of enumerated goods the Crown takes
  R.DUTY_SUGAR = 0.03;
  R.DUTY_TOWNSHEND = 0.05;
  R.DUTY_TOWNSHEND_LEFT = 0.015;   // what is left after the 1770 partial repeal (the tea duty)
  R.DUTY_RICHEST = 1.5;            // the richest colony pays 150% of the rate
  R.CUSTOMS_BASE = 0.10;           // share of a colony's enumerated goods customs can stop
  R.CUSTOMS_SUSPICION = 0.0030;    // more per point of Crown Suspicion
  R.CUSTOMS_TOWNSHEND = 0.10;
  R.CUSTOMS_SMUGGLED = 0.2;       // follow the money: plus a share of last year's smuggling
  R.CUSTOMS_MAX = 0.6;
  R.SMUGGLE_PRICE = 1.35;          // smuggled goods sell for much more than the posted price (no duty, foreign buyers): the reward for the gamble
  R.SMUGGLE_SEIZE_ODDS = 1.5;      // share of smuggled goods customs seize = their watchfulness (CUSTOMS_*) x this, so it pays when Suspicion is low and loses when it is high
  R.STAMP_RATE = 0.8;              // Stamp Act: Coin per labour unit each year it is in force
  R.TEA_COMPLY_COIN = 0.25;        // Tea Act: cheap legal tea pays those who comply
  R.TEA_COMPLY_FAVOR = 3;
  R.TEA_DEFY_PATRIOT = 4;
  R.TEA_DEFY_SUSPICION = 6;
  R.COERCIVE_BACKLASH = 5;         // every colony's Patriot sentiment rises (times Act strength)
  R.COERCIVE_TROOPS = 6;
  R.RESTRAIN_LINE = 90;            // Crown Suspicion that earns a first suspension in 1767 (rare)
  R.PROCLAMATION_PUSH_SUSPICION = 1;
  R.ACT_PATRIOT = { sugar: 0.5, stamp: 1.2, townshend: 0.9, tea: 0.6, war: 1.2 };   // backlash per year in force, times strength
  R.ACT_CONTENT = { sugar: 0.5, stamp: 2.0, townshend: 1.0, tea: 0.5, war: 0 };   // Contentment lost, times strength
  // The strength multiplier: bigger when the colonies are defiant, smaller when they comply.
  R.STRENGTH_MIN = 0.6;
  R.STRENGTH_MAX = 1.6;
  R.STRENGTH_SCALE = 90;           // (average Suspicion - average Favor) / this is added to 1
  R.TROOPS_START = 8;
  R.TROOPS_PER_YEAR = 0.8;
  R.TROOPS_LINE = 55;              // a colony above this Crown Suspicion draws troops
  R.TROOPS_STEP = 0.6;
  R.BOYCOTT_YEARS = [1765, 1767, 1768, 1769, 1774, 1775];  // years a Non-Importation boycott is called
  R.BOYCOTT_NEEDED = 7;            // colonies that must join for it to work (draft 7 of 13)
  R.BOYCOTT_TRADE_LOSS = 0.6;      // joiners lose this share of trade income (a colony with trading houses and shipyards feels this most)
  R.BOYCOTT_INCOME_LOSS = 0.2;    // joiners also lose this share of all their income
  R.BOYCOTT_GOODWILL = 1;
  R.BOYCOTT_SERVICE = 0.45;        // Service for each year joined
  R.BOYCOTT_REPEAL_SERVICE = 1.5;
  R.BOYCOTT_REPEAL_INFLUENCE = 1.0;
  R.FREE_RIDER_GOODWILL = -2;
  R.FREE_RIDER_UNITY = 1.2;        // Unity lost per free-rider when the boycott worked
  // Defiance has a price (chunk J): above this Crown Suspicion the Crown's agents hound a colony's friends, so every point cuts the Service and Influence it
  // gains by this share (down to a floor). The Patriot plan lives above the line; the Courtier and Merchant never see it.
  R.SUSPICION_DRAG_LINE = 30; R.SUSPICION_DRAG = 0.01; R.SUSPICION_DRAG_MIN = 0.5;
  R.STAMP_LAST_YEAR_IF_FAILED = 1768;
  R.REPEAL_RESOLVE = 7;            // Parliament's resolve drops by this when it backs down
  R.RESOLVE_START = 4; 
  R.RESOLVE_PER_YEAR = 2.0;        // resolve grows each year Britain gets its way
  R.RESOLVE_FAILED_BOYCOTT = 2.5;
  R.BRITAIN_FAVOR_WEIGHT = 0.5;
  R.BRITAIN_TROOP_WEIGHT = 0.5;
  R.BRITAIN_CUSTOMS_WEIGHT = 25;   // x average customs share
  R.WAR_DEFENSE_LINE = 32;         // 1775: fighting; colonies below this Defense suffer
  R.WAR_POP_LOSS = 0.03;
  R.WAR_CONTENT_LOSS = 6;

  // Congresses (attend if your stance is not "comply", or you are in a Shadow Assembly).
  R.CONGRESS_YEARS = [1765, 1774, 1775];
  R.CONGRESS_SERVICE = 1.0;
  R.CONGRESS_INFLUENCE = 0.8;
  R.CONGRESS_HOST_INFLUENCE = 2.5;
  R.CONGRESS_UNITY = 5;            // Unity if everybody attends (scaled by turnout)

  // ---------------------------------------------------------------------------------------------------------
  // 8. UNITY AND THE ENDING (draft formula, design doc 10.2)
  // ---------------------------------------------------------------------------------------------------------
  R.UNITY_START = 24;
  R.UNITY_KEEP = 0.86;             // Unity fades 14% a year unless refreshed
  R.UNITY_BOYCOTT = 9;            // x share of colonies that joined, in a boycott year
  R.UNITY_COERCIVE = 7;
  R.UNITY_PEER = 0.05;             // Unity grows with the average Patriot sentiment above 30
  R.DEFENSE_START_MIN = 6;
  R.VOTE_YES_LINE = 9;             // yes votes needed
  R.DECLARATION_UNITY = 60;
  R.DECLARATION_DEFENSE = 45;       // was 46: with order slots colonies muster less (robot endings kept mostly Declaration Day)
  R.DECLARATION_MARGIN = 0;        // S must beat B by this (was 8, before order slots cut the orders that build Unity and Defense)
  R.PEACE_MARGIN = 12;             // B must beat S by this for the King's Peace
  R.VOTE_LINE = 43;                // sentiment (after Favor) that makes a colony vote yes
  R.VOTE_ABSTAIN_BAND = 10;        // within this below the line, a colony abstains
  R.VOTE_FAVOR_WEIGHT = 0.35;

  // Legacy: five categories and how each ending changes them (design doc 10.1).
  R.LEGACY = { wealthPts: 11.2, peoplePts: 16, wealthRef: 90, absoluteWealth: 0, popExponent: 1.3, wealthExponent: 1.0,
               schoolPts: 1.5, goodwillInfluence: 0.25, schoolInfluence: 0.8, favorPts: 0.1, defensePts: 0.15, defenseBonusPts: 0.25,
               favorAlways: 0.42, defenseAlways: 0.1 };       // defenseAlways: points per point of Defense in every ending (about 6 points of 200; more made focused plans weaker); favorAlways: points for each point of Crown Favor in EVERY ending (chunk 5 raised it from 0.04, so the Crown's road can win; favorPts is the extra the King's Peace adds, x2)
  // A FAIR SCORE (chunk 11): the piles are weighed so Wealth is not most of it, and Coin beyond a year's income counts `hoard`.
  // coinFloor is the least that counts in full (x the colony's size).
  R.SCORE = { hoard: 0.5, coinFloor: 100, weight: { wealth: 1, people: 1.7, service: 1.0, influence: 0.9, mission: 1.6 } };
  R.ENDINGS = {
    declaration: { name: "Declaration Day",   mult: { wealth: 1, people: 1, service: 1.5, influence: 1.5, mission: 1 }, favor: 0, defenseBonus: 0 },
    divided:     { name: "A House Divided",   mult: { wealth: 1, people: 1, service: 2,   influence: 1,   mission: 1 }, favor: 0, defenseBonus: 1 },
    olive:       { name: "The Olive Branch",  mult: { wealth: 1.5, people: 1.5, service: 0.5, influence: 1, mission: 1 }, favor: 0, defenseBonus: 0 },
    peace:       { name: "The King's Peace",  mult: { wealth: 1, people: 1, service: 1,   influence: 1,   mission: 1 }, favor: 2, defenseBonus: 0 }
  };
  R.LOYALIST_FAVOR_MULT = 1;       // Loyalist Turn colonies score Crown Favor at this weight in every ending (then capped)

  // ---------------------------------------------------------------------------------------------------------
  // 9. CHARTER SUSPENDED AND THE COMEBACK PATHS
  // ---------------------------------------------------------------------------------------------------------
  R.SUSPENDED_TAX = 0.2;          // share of income Britain takes from a suspended colony
  R.COMEBACK_PLAIN = 0.6;          // Service and Influence gains while suspended, no path chosen
  R.COMEBACK_SHADOW_RAW = 1.5;     // what Shadow Assembly tries to give...
  R.COMEBACK_CAP = 0.8;            // ...but never more than 80% of a healthy colony's gain (safeguard)
  R.LOYALIST_FAVOR = 5;            // Crown Favor per year on the Loyalist Turn
  R.LOYALIST_PATRIOT = -5;
  R.LOYALIST_SUSPICION = -6;
  R.SHADOW_PATRIOT = 2;

  // ---------------------------------------------------------------------------------------------------------
  // 10. THE THIRTEEN COLONIES, north to south (approximate 1763 values, verify)
  // ---------------------------------------------------------------------------------------------------------
  // pop: thousands. land: strength 0-9 for [provisions, cash crops, timber, furs, rum and molasses, imports].
  // sectors: starting levels in the order of R.SECTORS. pat: Patriot sentiment. con: Contentment.
  // yardstick: balance number found by robot runs; Legacy Wealth is judged against start x this, so each colony's richer or
  //   poorer land is fair (1 = average; a colony with easy money has a higher number). Change it when land numbers change.
  // crownWatch: extra Crown Suspicion each year from how closely Britain watches this colony (Boston was the famous trouble spot).
  // faithTight: how much open tolerance rubs (0 easy, 2 tight). personality: how the computer plays.
  // missions: two draft secret Missions (the seed picks one). check = what must be true at the end:
  //   ["sector", id, level] | ["leaders", n] | ["service", points] | ["popGrowth", ratio] | ["defense", n] | ["boycott", years]
  R.COLONIES = [
    { id: "newhampshire", name: "New Hampshire", pop: 55, coin: 22, goodwill: 3, yardstick: 0.946, crownWatch: 0, land: [4, 0, 5, 2, 0, 0],
      sectors: [1, 0, 1, 2, 1, 0, 0, 0, 1], pat: 32, con: 58, sus: 8, faith: "Congregational", faithTight: 2, personality: "Moderate",
      missions: [{ text: "Supply the masts and spars of the fleet", check: ["sector", "lumber", 3] },
                 { text: "Found a school the whole colony can use", check: ["sector", "schools", 2] }] },
    { id: "massachusetts", name: "Massachusetts", pop: 215, coin: 44, goodwill: 3, yardstick: 1.874, crownWatch: 3.5, land: [3, 0, 3, 0, 4, 1],
      sectors: [1, 0, 2, 1, 2, 2, 2, 1, 1], pat: 42, con: 54, sus: 14, faith: "Congregational", faithTight: 2, personality: "Radical",
      missions: [{ text: "Be the voice of the town meetings: gather three leaders", check: ["leaders", 3] },
                 { text: "Lead the Congress with the most Service", check: ["service", 9] }] },
    { id: "rhodeisland", name: "Rhode Island", pop: 50, coin: 21, goodwill: 3, yardstick: 0.971, crownWatch: 1.5, land: [3, 0, 1, 0, 5, 1],
      sectors: [1, 0, 2, 0, 2, 2, 2, 0, 0], pat: 42, con: 56, sus: 14, faith: "Baptist and many faiths", faithTight: 0, personality: "Radical",
      missions: [{ text: "Make Newport the busiest port", check: ["sector", "trading", 4] },
                 { text: "Distill the best rum on the coast", check: ["sector", "mills", 3] }] },
    { id: "connecticut", name: "Connecticut", pop: 142, coin: 36, goodwill: 3, yardstick: 1.036, crownWatch: 0, land: [8, 0, 3, 0, 2, 0],
      sectors: [3, 0, 1, 1, 1, 1, 1, 1, 1], pat: 34, con: 60, sus: 6, faith: "Congregational", faithTight: 2, personality: "Moderate",
      missions: [{ text: "Fill the valley with farms", check: ["sector", "farms", 4] },
                 { text: "Raise the colony's people by a third", check: ["popGrowth", 1.35] }] },
    { id: "newyork", name: "New York", pop: 110, coin: 32, goodwill: 3, yardstick: 1.312, crownWatch: 0.5, land: [5, 0, 2, 2, 0, 2],
      sectors: [2, 0, 0, 1, 1, 0, 3, 1, 0], pat: 24, con: 56, sus: 6, faith: "Dutch Reformed and Anglican", faithTight: 1, personality: "Merchant",
      missions: [{ text: "Make New York the hub of the colonies", check: ["sector", "trading", 4] },
                 { text: "Grow the colony by a third", check: ["popGrowth", 1.35] }] },
    { id: "newjersey", name: "New Jersey", pop: 95, coin: 29, goodwill: 3, yardstick: 1.004, crownWatch: 0, land: [8, 0, 3, 1, 0, 1],
      sectors: [3, 0, 0, 1, 0, 0, 1, 1, 1], pat: 26, con: 60, sus: 4, faith: "Mixed faiths", faithTight: 0, personality: "Cautious",
      missions: [{ text: "Bridge the two big cities: grow trade and farms", check: ["sector", "trading", 3] },
                 { text: "Keep the militia ready", check: ["defense", 55] }] },
    { id: "pennsylvania", name: "Pennsylvania", pop: 200, coin: 42, goodwill: 3, yardstick: 1.098, crownWatch: 0, land: [6, 0, 2, 1, 0, 2],
      sectors: [3, 0, 0, 1, 1, 0, 2, 2, 0], pat: 20, con: 62, sus: 4, faith: "Quaker and many faiths", faithTight: 0, personality: "Cautious",
      missions: [{ text: "Print the news for all colonies", check: ["sector", "schools", 3] },
                 { text: "Welcome the most newcomers", check: ["popGrowth", 1.35] }] },
    { id: "delaware", name: "Delaware", pop: 35, coin: 18, goodwill: 3, yardstick: 0.868, crownWatch: 0, land: [9, 0, 2, 0, 1, 1],
      sectors: [2, 0, 0, 0, 0, 1, 1, 0, 1], pat: 22, con: 60, sus: 3, faith: "Mixed faiths", faithTight: 0, personality: "Cautious",
      missions: [{ text: "Be the steady friend of every colony", check: ["service", 18] },
                 { text: "Build a school and a press", check: ["sector", "schools", 2] }] },
    { id: "maryland", name: "Maryland", pop: 162, coin: 38, goodwill: 3, yardstick: 1.101, crownWatch: 0, land: [4, 4, 1, 0, 0, 1],
      sectors: [1, 2, 0, 1, 1, 0, 1, 0, 1], pat: 28, con: 58, sus: 6, faith: "Anglican and Catholic", faithTight: 1, personality: "Moderate",
      missions: [{ text: "Keep the tobacco fields growing", check: ["sector", "plantations", 3] },
                 { text: "Gather three leaders", check: ["leaders", 3] }] },
    { id: "virginia", name: "Virginia", pop: 370, coin: 58, goodwill: 3, yardstick: 1.189, crownWatch: 0.8, land: [3, 5, 2, 0, 0, 0],
      sectors: [1, 3, 0, 1, 1, 0, 1, 1, 1], pat: 40, con: 56, sus: 14, faith: "Anglican", faithTight: 2, personality: "Radical",
      missions: [{ text: "Invite three leaders to your Council", check: ["leaders", 3] },
                 { text: "Give the most Service to the common cause", check: ["service", 8] }] },
    { id: "northcarolina", name: "North Carolina", pop: 115, coin: 32, goodwill: 3, yardstick: 0.981, crownWatch: 0, land: [3, 2, 5, 1, 0, 0],
      sectors: [2, 1, 0, 2, 0, 0, 0, 0, 1], pat: 32, con: 56, sus: 8, faith: "Mixed faiths", faithTight: 0, personality: "Moderate",
      missions: [{ text: "Ship pitch, tar and turpentine", check: ["sector", "lumber", 4] },
                 { text: "Settle the backcountry", check: ["popGrowth", 1.35] }] },
    { id: "southcarolina", name: "South Carolina", pop: 95, coin: 29, goodwill: 3, yardstick: 1.347, crownWatch: 0, land: [2, 4, 3, 1, 0, 0],
      sectors: [1, 2, 0, 1, 0, 0, 1, 1, 0], pat: 30, con: 58, sus: 6, faith: "Anglican", faithTight: 1, personality: "Merchant",
      missions: [{ text: "Make Charles Town a rich port", check: ["sector", "trading", 3] },
                 { text: "Gather three leaders", check: ["leaders", 3] }] },
    { id: "georgia", name: "Georgia", pop: 10, coin: 12, goodwill: 3, yardstick: 1.021, crownWatch: 0, land: [3, 2, 3, 2, 0, 0],
      sectors: [1, 1, 0, 1, 0, 0, 0, 0, 1], pat: 12, con: 56, sus: 2, faith: "Anglican", faithTight: 1, personality: "Loyal-leaning",
      missions: [{ text: "Grow the youngest colony", check: ["popGrowth", 1.5] },
                 { text: "Build up the militia on the frontier", check: ["defense", 50] }] }
  ];

  // ---------------------------------------------------------------------------------------------------------
  // 11. COMPUTER PERSONALITIES (plain written rules; no AI)
  // ---------------------------------------------------------------------------------------------------------
  // stance: [until 1772, from 1773]. boycott: "always" | "follow" (join if enough joined last time, or Patriot feeling
  // high) | "never". smuggle 0-2. Other numbers are how much the computer likes each kind of order.
  // invest: how much it likes each sector (same order as R.SECTORS).
  // voteBias: added to its Patriot sentiment on the final vote.
  // hold: Sell or hold (0 sell everything, 1 keep a reserve of what buildings burn, 2 also hold cash crops and furs while cheap).
  // extraBuilds: no longer read (one pick per tab limits building); kept so test robots' preference tables need no change.
  R.PERSONALITIES = {
    "Radical": { stance: ["defy", "defy"], boycott: "always", smuggle: 0, tax: "normal", land: "normal", tol: "main", west: "honour",
      aid: 1.0, aidAmount: 10, muster: 1.0, petition: 0.2, leader: 1.0, hold: 1, extraBuilds: 1, mission: 1, deals: 0.6, sympathy: 1.0, reserve: 6, path: "shadow", ventures: 0, committee: 1.0,
      invest: [1.2, 1.2, 1.0, 0.8, 1.0, 1.0, 1.1, 0.9, 0.8], voteBias: 14, followN: 0, joinPat: 0 },
    "Moderate": { stance: ["petition", "defy"], boycott: "follow", smuggle: 0, tax: "normal", land: "normal", tol: "main", west: "honour",
      aid: 0.8, aidAmount: 10, muster: 0.8, petition: 1.0, leader: 0.9, hold: 1, extraBuilds: 1, mission: 1, deals: 0.8, sympathy: 0.8, reserve: 8, path: "shadow", ventures: 0, committee: 0.5,
      invest: [1.1, 1.0, 0.9, 0.8, 0.9, 0.9, 1.0, 1.0, 0.9], voteBias: 4, followN: 4, joinPat: 38 },
    "Cautious": { stance: ["petition", "petition"], boycott: "follow", smuggle: 0, tax: "normal", land: "normal", tol: "open", west: "honour",
      aid: 0.5, aidAmount: 5, muster: 0.5, petition: 1.3, leader: 0.6, hold: 1, extraBuilds: 0, mission: 1, deals: 1.0, sympathy: 0.6, reserve: 10, path: "shadow", ventures: 0, committee: 0,
      invest: [1.2, 1.0, 0.9, 0.8, 0.9, 1.0, 1.1, 1.0, 0.6], voteBias: -6, followN: 6, joinPat: 55 },
    "Merchant": { stance: ["petition", "petition"], boycott: "follow", smuggle: 0, tax: "normal", land: "normal", tol: "open", west: "honour",
      aid: 0.6, aidAmount: 5, muster: 0.4, petition: 0.8, leader: 1.0, hold: 2, extraBuilds: 1, mission: 1, deals: 1.4, sympathy: 0.4, reserve: 8, path: "loyalist", ventures: 0, committee: 0,
      invest: [0.8, 0.9, 0.9, 0.7, 1.4, 1.2, 1.5, 0.9, 0.5], voteBias: -4, followN: 4, joinPat: 48 },
    "Loyal-leaning": { stance: ["comply", "comply"], boycott: "never", smuggle: 0, tax: "normal", land: "strict", tol: "main", west: "honour",
      aid: 0.7, aidAmount: 5, muster: 0.5, petition: 0.9, leader: 1.0, hold: 1, extraBuilds: 1, mission: 1, deals: 1.2, sympathy: 0.2, reserve: 10, path: "loyalist", ventures: 0, committee: 0,
      invest: [1.0, 1.0, 0.8, 0.9, 0.9, 0.8, 0.9, 0.7, 0.4], voteBias: -14, followN: 99, joinPat: 99 }
  };

  // ---------------------------------------------------------------------------------------------------------
  // 12. SMALL NEWS CARDS (a seeded shuffle at setup picks the order; one card per year)
  // ---------------------------------------------------------------------------------------------------------
  // region: "north" (New Hampshire to Connecticut), "middle" (New York to Delaware), "south" (Maryland to Georgia), "all".
  // Effects: goodMult [good id, factor] changes that year's output; coin and con are added; popPct is a percent change.
  R.NEWS_REGIONS = { north: [0, 4], middle: [4, 8], south: [8, 12] };   // index ranges (first to last)
  // ==========================================================================================================
  // EVENTS AND ACTS (chunks C and D). Events are trouble that comes to a colony by VISIBLE rules (no dice): a stage from 1 to 3.
  // An answered event shrinks or ends; an ignored one grows a stage each year and burns out after EVENT_AGE_MAX years.
  // ACTS are the extra things a colony can do. kind "once" = can be done each year; "standing" = done once, then lasts
  // (with a yearly cost or gain); "response" = only when its event is active. `ev: [event, stages removed]` makes an act answer an event.
  // Amounts named coin/gain/yearly are multiplied by the colony's labour (a big colony pays and earns more), like other orders.
  // ==========================================================================================================
  R.EVENTS = [
    { id: "smallpox", name: "Smallpox",       where: "people",   why: ["Smallpox spreads from the busiest port.", "People and Contentment fall and trade slows."] },
    { id: "harvest",  name: "A poor harvest", where: "trade",    why: ["The crops failed this year.", "Food is short and people go hungry."] },
    { id: "raids",    name: "Frontier raids", where: "frontier", why: ["Frontier Peace is low.", "Defense and people are lost on the frontier."] }
  ];
  R.EVENT_AGE_MAX = 4;            // an ignored event burns out after this many years
  R.EVENT_COOLDOWN = 4;           // years before the same trouble can start again
  R.EVENT_FX = {
    smallpox: { pop: 1.4, con: 1.5, trade: 0.1, inoc: 0.4 },     // per stage: % of people lost, Contentment lost, share of trade income lost; inoculation cuts it to 40%
    harvest:  { food: 0.12, con: 1.0, granary: 0.5 },             // per stage: share of Food not grown, Contentment lost; a granary halves it
    raids:    { def: 2.5, pop: 0.4, coin: 0.6, con: 0.8 }         // per stage: Defense lost, % people lost, Coin lost (x labour), Contentment lost
  };
  R.SMALLPOX_SPREAD_AT = 3;       // an ignored smallpox at this stage reaches the neighbouring colonies
  R.SMALLPOX_PORTS = 2;           // the smallpox news card strikes this many of the busiest ports
  R.SMALLPOX_BUSY_TRADE = 3;      // a colony with a trading house this big and many newcomers can catch it without a news card
  R.SMALLPOX_BUSY_GROWTH = 1.5;   // ... when its people are this many times its starting number
  // Frontier Peace (0 to 100): each year it moves 35% of the way toward a target. The target is high at rest, lower for colonies with a
  // long frontier, much lower if you settle west of the Line, and higher with Defense and rangers. Below RAIDS_BELOW the raids begin.
  R.FRONTIER = { rest: 78, exposure: 36, push: 26, defense: 0.15, rangers: 7, speed: 0.35, raidsBelow: 40 };
  R.FRONTIER_EXPOSURE = { newhampshire: 0.5, massachusetts: 0.3, rhodeisland: 0, connecticut: 0.1, newyork: 0.7, newjersey: 0.4, pennsylvania: 0.9,
    delaware: 0, maryland: 0.6, virginia: 0.8, northcarolina: 0.8, southcarolina: 0.6, georgia: 1 };
  // Prices (the price level, 100 = normal): paper money pushes it up; it falls back 3 a year. Above 100, upkeep and imports cost more.
  R.PRICE_LEVEL_REST = 100; R.PRICE_LEVEL_DRIFT = 3;
  R.VETO_GOODWILL = 1.5;          // a struck-down law costs this much Goodwill (and the order: a year with nothing to show)
  R.ACT_NOUN = { printer: "a public printer", grant: "a royal land grant" };   // how a need reads: "Needs a public printer"
  R.ACTS = [
    { id: "paper", name: "Issue paper money", kind: "once", desk: "treasury", coin: 0, gain: 11, now: { pl: 14, sus: 1.5 }, crown: { from: 1764, sus: 30 } },
    { id: "loan", name: "Open a loan office", kind: "standing", desk: "treasury", coin: 9, yearly: { coin: 0.8, food: 0.4 }, now: { sus: 0.5 }, crown: { from: 1767, sus: 40 } },
    { id: "relief", name: "Fund poor relief", kind: "standing", desk: "people", coin: 4, yearly: { coin: -0.7, con: 1.2, popPct: 0.2 } },
    { id: "inoculate", name: "Allow smallpox inoculation", kind: "standing", desk: "people", coin: 6, now: { con: -1.5 }, yearly: { popPct: 0.15 }, ev: [0, 2] },
    { id: "quarantine", name: "Quarantine the port", kind: "response", desk: "people", coin: 3, now: { qt: 0.3 }, ev: [0, 1] },
    { id: "resolves", name: "Pass resolves against the Acts", kind: "once", desk: "assembly", coin: 3, from: 1764, now: { pat: 3.5, un: 0.8, sus: 3, fav: -1, inf: 0.6 } },
    { id: "printer", name: "Appoint a public printer", kind: "standing", desk: "people", coin: 7, yearly: { coin: -0.3, pat: 0.6, inf: 0.25 }, now: { sus: 2, fav: -1 } },
    { id: "rangers", name: "Raise frontier rangers", kind: "standing", desk: "frontier", coin: 9, yearly: { coin: -0.6, def: 1.2 }, ev: [2, 2] },
    { id: "envoys", name: "Send envoys to the Native nations", kind: "once", desk: "frontier", coin: 6, now: { fp: 8, gw: 0.5, inf: 0.3, un: 0.3, nt: 8 }, ev: [2, 2] },
    { id: "pullback", name: "Pull settlers back from the frontier", kind: "response", desk: "frontier", coin: 0, now: { fp: 6, popPct: -0.5, sus: -1, con: -1 }, ev: [2, 1] },
    { id: "buygrain", name: "Buy grain from other colonies", kind: "response", desk: "trade", coin: 9, now: { food: 7 }, ev: [1, 1] },
    { id: "granary", name: "Open a public granary", kind: "standing", desk: "trade", coin: 11, needs: { sector: "farms", level: 2 }, yearly: { coin: -0.3 }, ev: [1, 2] },
    { id: "ration", name: "Ration the Food", kind: "response", desk: "trade", coin: 0, now: { con: -3, rn: 1 }, ev: [1, 1] },
    // Chunk J. grant: a royal land grant, once, for a colony the Crown likes (Favor at least `favor`): it costs Goodwill and some Favor (the Crown's patience),
    //   pays Coin now and rents each year, and opens the top tier of plantations and lumber. committee: from 1772 (the Boston committee was formed in November 1772 [verify]);
    //   each colony that joins makes every committee worth more (`net`: Influence per OTHER committee each year) and lifts Unity (R.COMMITTEE_UNITY).
    { id: "grant", name: "Ask for a royal land grant", kind: "standing", desk: "letters", coin: 0, gain: 16, favor: 20, now: { gw: -3, fav: -8 }, yearly: { coin: 0.6 }, crown: { from: 1763, sus: 40 } },
    { id: "committee", name: "Form a Committee of Correspondence", kind: "standing", desk: "assembly", coin: 4, from: 1772, now: { sus: 2.5, un: 0.5 }, yearly: { coin: -0.3, pat: 0.5, inf: 0.15 }, net: { inf: 0.04 } },
    // Chunk K (the Grower): fair market days. Stall fees bring in Coin and a fair day out lifts spirits; the upkeep of the ground and the watch costs Coin every year.
    //   yearly.coin is the NET (stall fees R.MARKET_DAYS.fees less upkeep R.MARKET_DAYS.upkeep, both per labour unit); popPct is extra growth, as with relief.
    { id: "market", name: "Hold fair market days", kind: "standing", desk: "people", coin: 5, yearly: { coin: 0.2, con: 1.0, popPct: 0.1 } },
    // Chunk K (the Frontiersman): a chain of western acts. Survey -> (envoys give trust) -> treaty -> fort -> settle west (the existing law).
    //   needsAct / needsTrust: what must already be true; timber: units of Timber (per labour unit) the fort uses up; nt: Native trust gained now.
    { id: "survey", name: "Survey the western lands", kind: "standing", desk: "frontier", coin: 6, now: { inf: 0.2, gw: 0.3 } },
    { id: "treaty", name: "Make a treaty with the Native nations", kind: "standing", desk: "frontier", coin: 10, needsAct: "survey", needsTrust: 20, now: { nt: 20, fp: 6, gw: 0.5, un: 0.3 }, yearly: { coin: -0.35 } },
    { id: "fort", name: "Build a frontier fort", kind: "standing", desk: "frontier", coin: 12, needs: { sector: "militia", level: 2 }, timber: 5, yearly: { coin: -0.5, def: 1.2 } },
    // One pick per tab: a small thing the Assembly can do in any year, so its Acts tab is never empty (it opens "defy" later). Added at the end so saves keep their places.
    { id: "host", name: "Host the Assembly", kind: "once", desk: "assembly", coin: 3, now: { pat: 1, inf: 0.2, gw: 0.2 } }
  ];
  // Chunk K: GROWTH. A colony's people grow by the sum of these parts each year (shown in the People desk as "Growth").
  R.GROWTH_STORE = 0.006;                     // FULL STOREHOUSE (chunk 4): a year of eating still in store after the autumn: this much extra growth that year
  R.GROWTH_HAPPY = { at: 62, per: 0.0006 };   // extra yearly growth for each Contentment point above this line (happy towns attract and keep people)
  R.GROWTH_FOOD = 0.008;                      // extra yearly growth when the farms make more than the colony eats (full effect at double the need)
  R.TAX_GROWTH = [0.004, 0, -0.003];          // light taxes let families keep more and settle; heavy taxes send them away: extra yearly growth ("low", "normal", "high")
  R.TOL_GROWTH = [0.002, 0];                  // open tolerance brings settlers of other faiths: extra yearly growth ("open", "main")
  R.WEST_GROWTH = 0.002;                      // settling west of the Line brings families: extra yearly growth
  R.MARKET_DAYS = { fees: 0.55, upkeep: 0.35 };   // for the card: stall fees earn this per labour unit a year, the upkeep costs this (the act's net is the difference)
  // TOWN MILESTONES: a town that passes a size opens the next tier of building. The sizes match the `townMin` needs in R.TIERS; what each opens is read from there.
  R.TOWN_MILESTONES = [{ at: 1500, name: "A busy town" }, { at: 6000, name: "A great port" }];
  // NATIVE TRUST (0 to 100, kept for each colony as c.nt): earned by envoys and treaties, worn down by settling west. It lowers the raid risk (Frontier Peace)
  // and, where the colony has a frontier, brings a yearly furs trade. Neutral economics words only; any story text belongs behind HELD_TEXT, which stays empty.
  R.NATIVE = { start: 0, keep: 0.93, treaty: 5, push: 3, fp: 14, furs: 1.0, envoys: 8, wait: 0 };
  R.FORT = { fp: 8, westDefenseKept: 0.5 };   // a fort adds to the Frontier Peace target and halves the Defense that settling west costs
  R.SURVEY = { westCoin: 1.6 };               // a survey makes land sold west of the Line fetch this many times the Coin
  R.TREATY_WEST_COIN = 1.5;                   // and a treaty again this much: without the two, settling west pays only a little
  R.HELD_TEXT = {};                           // story text for the western chain, held until the owner has reviewed the words (empty on purpose)
  R.COMMITTEE_UNITY = 0.08;        // Unity each year for every colony that has a Committee of Correspondence (so a tally of 6 adds 1.8 a year)
  R.RESOLVE_FADE = 0.7;           // each time a colony has passed resolves, the next ones land this much softer on Patriot feeling, Unity and Influence (the Crown remembers, the crowds tire)

  // ==========================================================================================================
  // CROWN FAVOR PAYS (chunk J, the Courtier plan). Favor (0 to 100) is what the Crown thinks of a colony that obeys. Each step is a visible
  // threshold (the same table fills the card on the Assembly desk), so a player can see what the next point of Favor buys.
  //   bounty  : the Crown pays Coin for each unit of Timber (naval stores: masts, pitch, tar) a colony makes. [verify: Parliament's naval stores
  //             bounties ran from 1705 to 1774; indigo got its own bounty in 1748, paid to South Carolina and Georgia and later North Carolina [verify]]
  //   duty    : Britain takes a smaller share of enumerated goods (a colony in good standing is trusted not to cheat the customs men)
  //   cash    : the same bounty on the cash crop, only where it was historically paid (R.CROWN.cashColonies)
  //   grant   : may ask for a royal land grant (the act above)
  //   troops  : British regulars on the frontier (Fort Pitt, Fort Stanwix and others after 1763 [verify]): Frontier Peace and Defense rise, but the
  //             redcoats are a sore sight, so Patriot feeling drags.
  // ==========================================================================================================
  R.CROWN = {
    bountyAt: 12, bountyTimber: 0.15,                      // Coin per unit of Timber made, from Favor 12
    cashAt: 20, bountyCash: 0.3, cashColonies: ["northcarolina", "southcarolina", "georgia"],
    dutyCut: [[16, 0.15], [25, 0.3]],                      // [Favor, share of the enumerated-goods duty forgiven]
    grantAt: 20,
    troopsAt: 25, troopsFp: 6, troopsDef: 1, troopsPat: -0.6
  };
  R.FAVOR_TIERS = [
    { at: 12, id: "bounty", text: "Crown bounty on Timber and naval stores" },
    { at: 16, id: "duty", text: "Britain takes 15% less duty on your enumerated goods" },
    { at: 20, id: "cash", text: "Bounty on {cash} (paid only in the Carolinas and Georgia)" },
    { at: 20, id: "grant", text: "You may ask the Crown for a royal land grant" },
    { at: 25, id: "troops", text: "British troops guard your frontier: Frontier Peace and Defense up, Patriot feeling down; Britain takes 30% less duty" }
  ];

  // JOINT VENTURES (chunk J, the Statesman plan): two colonies that share a border pay for a road or a bridge together, each putting in Coin and Timber.
  // Both then gain Goodwill, Influence and Unity once, and Coin and a little Influence every year. A computer neighbour accepts by a published rule
  // (see DolSim.ventureAnswer): it must have fewer than `max` ventures and be able to pay its share and still keep `spare` Coin.
  R.NEIGHBOURS = { newhampshire: ["massachusetts"], massachusetts: ["newhampshire", "rhodeisland", "connecticut", "newyork"], rhodeisland: ["massachusetts", "connecticut"],
    connecticut: ["massachusetts", "rhodeisland", "newyork"], newyork: ["massachusetts", "connecticut", "newjersey", "pennsylvania"], newjersey: ["newyork", "pennsylvania", "delaware"],
    pennsylvania: ["newyork", "newjersey", "delaware", "maryland"], delaware: ["pennsylvania", "newjersey", "maryland"], maryland: ["pennsylvania", "delaware", "virginia"],
    virginia: ["maryland", "northcarolina"], northcarolina: ["virginia", "southcarolina"], southcarolina: ["northcarolina", "georgia"], georgia: ["southcarolina"] };
  R.VENTURE = { coin: 6, good: "timber", units: 2, max: 2, spare: 10, gw: 0.5, inf: 0.1, un: 0.25, yearlyCoin: 1.35, yearlyInf: 0.02, yearlyUn: 0.04 };
  // coin and units are per labour unit like other orders (a big colony pays and gains more); the good is what each side puts in.

  // MERCHANTS (chunk J): trading houses get better prices. Each step of Trading Houses adds this share to what a colony's goods sell for at market, up to the cap.
  R.TRADE_MARGIN = 0.02; R.TRADE_MARGIN_MAX = 0.045;      // chunk K: cap 0.08 to 0.045 (the Merchant was still two points ahead of everyone)
  R.TRADE_INFLUENCE = 0.01;       // and Influence each year per step of Trading Houses (the great ports speak loudest among the colonies)

  R.NEWS_CARDS = [
    { id: "bumper", name: "A bumper harvest", region: "middle", goodMult: ["provisions", 1.3] },
    { id: "hardwinter", name: "A hard winter", region: "north", con: -3, goodMult: ["provisions", 0.85] },
    { id: "fever", name: "Fever along the coast", region: "south", popPct: -0.8 },
    { id: "shipping", name: "A busy year for shipping", region: "north", coin: 6 },
    { id: "indigo", name: "High prices for rice and indigo", region: "south", coin: 7 },
    { id: "furs", name: "A good year for furs", region: "all", goodMult: ["furs", 1.3] },
    { id: "smallpox", name: "A smallpox scare", region: "all", popPct: -0.4 },
    { id: "blight", name: "Blight in the wheat", region: "middle", goodMult: ["provisions", 0.75] },
    { id: "settlers", name: "New settlers arrive from Europe", region: "middle", popPct: 0.8 },
    { id: "quiet", name: "A quiet year", region: "all" },
    { id: "fire", name: "Fire in the port towns", region: "north", coin: -5 },
    { id: "drought", name: "A dry summer", region: "south", goodMult: ["cash", 0.8] },
    { id: "fair", name: "Fair weather and good roads", region: "all", con: 2 },
    // Political cards: these are why two games with the same colonies still play out differently.
    // pw: Parliament's resolve; un: Unity; pat: Patriot sentiment in the region.
    { id: "friendlyminister", name: "A friendly minister takes office in London", region: "all", pw: -4 },
    { id: "hardliner", name: "A hard-line minister takes office in London", region: "all", pw: 4 },
    { id: "merchants", name: "London merchants complain about lost trade", region: "all", pw: -3 },
    { id: "pamphlets", name: "Pamphlets about liberty spread through the towns", region: "all", pat: 2.5 },
    { id: "loyalpress", name: "Loyal newspapers win new readers", region: "all", pat: -2.5 },
    { id: "sermon", name: "A famous sermon stirs the northern colonies", region: "north", pat: 4 },
    { id: "borderquarrel", name: "A quarrel over borders divides neighbours", region: "all", un: -6 },
    { id: "festival", name: "Colonies share a harvest feast", region: "all", un: 4 }
  ];

  return R;
})();

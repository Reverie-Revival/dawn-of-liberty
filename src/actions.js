// DAWN OF LIBERTY: THE ACTION CATALOGUE (everything a player can do in a year, in one list).
//
// Why this file exists: the town card, the Council card, the Assembly and (later) "Let the Council plan it" and the
// talking advisor all need the same answer to "what can I do, what does it cost, is it a good idea, and can I do it now?".
// So there is ONE catalogue. A screen asks DolActions.list(...) and gets plain entries; it never invents its own text.
//
// What an entry looks like (all plain data, safe to copy):
//   { id, level: "colony"|"town"|"person", kind, label, what, cost: { coin, goods: { timber: 1 }, total }, upkeep: { coin, goods },
//     pros: [text], cons: [text], touches: { coin: 1, mood: -1, ... } (what it moves: +1 better, -1 worse), legal: true|false, why: "Not now: ..." or "", order: {...} OR policy: { key, value }, current? }
//   - To DO an entry: DolPlay.addOrder(entry.order) or DolPlay.setPolicy(entry.policy.key, entry.policy.value).
//   - DolActions.preview(entry) = what changes next year if you do it (with minus without), from the rules engine.
//
// Pros and cons come in two parts. The written REASONS (the table just below) are the "why" in kid-friendly words,
// and every entry has at least one pro and one con (the design rule: if a choice has no downside it is not a choice).
// The numbers (+3 Food a year, costs 28 Coin) are worked out from the rules tables, so a balance change updates every
// card by itself. Hard history (what plantations were built on, Native nations) is NOT written here: the owner reviews
// that wording first, so those cards stay with plain economics for now.
//
// This file adds no rules. It reads DolPlay (and through it the engine) and never changes the game.
var DolActions = (function () {
  "use strict";

  // ---------------------------------------------------------------------------------------------------------
  // THE REASONS TABLE (the part written by hand). {cash} becomes the colony's cash-crop name (Tobacco in Virginia).
  // Wording follows the guide in docs/decisions/2026-12-27-core-game-v2.md section 9: a year, orders, Food, Coin.
  // ---------------------------------------------------------------------------------------------------------
  var LAWS = {
    tax: {
      title: "Taxes",
      low:    { what: "Charge your people little.", pros: ["People are happier.", "More newcomers move in."], cons: ["Less Coin comes in each year."] },
      normal: { what: "Charge a fair, middle amount.", pros: ["Steady Coin and calm people."], cons: ["No extra Coin and no extra cheer."] },
      high:   { what: "Charge your people a lot.", pros: ["The most Coin each year."], cons: ["People grow unhappy.", "Fewer newcomers come."] }
    },
    land: {
      title: "Land sales",
      cheap:  { what: "Sell land cheaply to settlers.", pros: ["Settlers flock in.", "People are pleased."], cons: ["Almost no Coin from land."] },
      normal: { what: "Sell land at the usual price.", pros: ["Some steady Coin from land."], cons: ["No extra settlers."] },
      strict: { what: "Sell land dear and only to those who can pay.", pros: ["More Coin from land sales."], cons: ["Fewer settlers come.", "Some people grumble.", "With Push west: no extra newcomers come from the frontier."] }
    },
    tol: {
      title: "Tolerance",
      open: { what: "Welcome people of other faiths.", pros: ["More newcomers come."], cons: ["Strict towns grumble, so people may be less content."] },
      main: { what: "Keep to the main faith of the colony.", pros: ["Calm in towns that share one faith."], cons: ["Fewer newcomers come."] }
    },
    stance: {
      title: "Your answer to Britain",
      comply:   { what: "Obey Britain's Acts quietly.", pros: ["Britain trusts you more (Crown Favor rises).", "Crown Suspicion falls."], cons: ["Patriot feeling fades.", "You stay away from the Congress.", "Does not calm Britain or raise Favor if you push west."] },
      petition: { what: "Protest politely and keep talking.", pros: ["Britain stays fairly calm.", "You can still go to the Congress."], cons: ["Neither side is fully pleased."] },
      defy:     { what: "Refuse Britain's Acts out loud.", pros: ["Patriot feeling grows.", "You go to the Congress."], cons: ["Crown Suspicion rises fast.", "Britain may send troops."] }
    },
    west: {
      title: "The western frontier",
      honour: { what: "Keep to the Line along the mountains.", pros: ["Britain stays calm.", "The frontier stays safer."], cons: ["No new land to sell."] },
      push:   { what: "Settle west of the Line anyway.", pros: ["Coin from selling frontier land and more newcomers settle here."], cons: ["Crown Favor cannot rise while you do this.", "Obeying Britain no longer lowers Crown Suspicion.", "With strict land sales, no extra newcomers come.", "Crown Suspicion rises.", "Frontier raids wear down Defense and people."] }
    },
    trade: {
      title: "Trade rules",
      legal:         { what: "Ship your goods only the legal way.", pros: ["Britain stays happy.", "No goods are seized."], cons: ["Britain takes its full share of {cash}, Timber and Furs."] },
      smuggleLittle: { what: "Slip a little cargo past the customs men.", pros: ["Goods that slip through pay no duty and sell for a better price."], cons: ["Customs seize a share, and more when Britain already suspects you.", "Crown Suspicion rises."] },
      smuggleLot:    { what: "Smuggle as much as you can.", pros: ["More goods slip through, at a better price and with no duty."], cons: ["Usually loses points over the game.", "Customs seize a share of the larger load, more when Britain suspects you.", "Crown Suspicion rises quickly."] }
    },
    boycott: {
      title: "The boycott",
      no:   { what: "Stay out of the boycott.", pros: ["Your merchants keep all their trade income."], cons: ["If it works without you, you lose Goodwill.", "You earn no Service for it."] },
      join: { what: "Stop buying British goods with the other colonies.", pros: ["You earn Service and Goodwill.", "It only works if enough colonies join."], cons: ["You lose trade income.", "Crown Suspicion rises."] }
    }
  };

  // The words on the law buttons (the same as the desk's), so a card never says "comply" where the button says "Obey".
  var OPTION_WORDS = { low: "Low", normal: "Normal", high: "High", cheap: "Cheap", strict: "Strict", open: "Open to other faiths", main: "Main faith only",
    comply: "Obey", petition: "Ask politely", defy: "Defy", honour: "Keep to the Proclamation Line", push: "Push west", legal: "Follow the rules",
    smuggleLittle: "Smuggle a little", smuggleLot: "Smuggle a lot", sell: "Ship all", keep: "Store what you need", hold: "Store all", no: "Stay out", join: "Join" };

  // SELL OR HOLD (chunk I): one law per good, with the same three choices. Written once and filled in for each good.
  var HOLD_GOODS = [["provisions", "Food", "Food"], ["cash", "{cash}", "{cash}"], ["timber", "Timber", "Timber"], ["furs", "Furs", "Furs"], ["rum", "Rum", "Rum"], ["imports", "Imported Goods", "Imported Goods"]];
  HOLD_GOODS.forEach(function (h) {
    var n = h[1], food = h[0] === "provisions";
    LAWS["hold_" + h[0]] = {
      title: "Store or ship " + n,
      sell: { what: "Sell all your " + n + " at the autumn market, keeping only a small amount.", pros: ["Coin right away.", "Nothing to spoil or to steal."], cons: ["Nothing left to swap with other colonies.", "You may have to buy it back dearer when a building needs it."] },
      keep: { what: "Keep a reserve of " + n + ": a few years of what your buildings use, and the next building's need.", pros: ["Buildings and swaps never run short.", "No buying back at a worse price."], cons: ["The kept " + n + " earns no Coin this year.", food ? "Some of the kept Food spoils each year." : "Raiders take some when Frontier Peace is low."] },
      hold: { what: "Hold all your " + n + " until the storehouse is full, then sell the rest.", pros: ["Wait for a better price.", "A big stock to swap with other colonies."], cons: ["No Coin from it while you hold.", food ? "Held Food spoils a little every year." : "Raiders take some when Frontier Peace is low.", "Held goods count a little less in your Wealth."] }
    };
  });

  var SECTOR_TEXT = {
    farms:       { what: "Fields that feed your people.", pros: ["Well-fed people stay content and the colony grows."], cons: ["Farms earn little Coin."] },
    plantations: { what: "Big fields of {cash} to sell overseas.", pros: ["{cash} sells for good Coin."], cons: ["Britain takes a share of {cash} shipped overseas.", "It does not feed anyone."] },
    fisheries:   { what: "Fishing boats that bring in Food and some Coin.", pros: ["Both Food and Coin every year."], cons: ["Needs a harbour."] },
    lumber:      { what: "A lumber camp cutting Timber.", pros: ["Timber is needed to build ships and fisheries."], cons: ["Britain takes a share of Timber shipped overseas."] },
    shipyards:   { what: "A shipyard that builds ships for sale.", pros: ["Earns some Coin from ships, slowly."], cons: ["Burns Timber every year, so you need a lumber camp."] },
    mills:       { what: "A mill and distillery making Rum.", pros: ["Rum sells well, plus a little Coin."], cons: ["Needs a river."] },
    trading:     { what: "A trading house that handles ships and cargo.", pros: ["Good Coin every year.", "More Influence among the colonies."], cons: ["Needs a harbour.", "A boycott cuts its income."] },
    schools:     { what: "A school and a printing press.", pros: ["People grow faster.", "More Patriot feeling spreads."], cons: ["Earns no Coin."] },
    militia:     { what: "A militia company that drills.", pros: ["Defense rises every year.", "Counts for the war to come."], cons: ["Earns no Coin.", "Expensive to run."] }
  };

  var OTHER = {
    aidCommon:   { what: "Send Coin to the common cause of all the colonies.", pros: ["Earns about {svc10} Service for every 10 Coin, plus Unity, a little Influence and Goodwill."], cons: ["The Coin is gone for good: it lowers your Wealth and earns no Coin back.", "It may cost more points in Wealth than it earns: give it for the cause."] },
    aidSympathy: { what: "Send Coin to a colony whose charter Britain took away.", pros: ["Helps a colony in trouble.", "Earns more Service than common aid (about 1 for every 10 Coin) and Goodwill."], cons: ["The Coin leaves your Treasury.", "It uses one of your orders."] },
    muster:      { what: "Call out the militia to drill.", pros: ["Defense rises.", "Earns Service."], cons: ["Crown Favor falls: the Crown dislikes armed colonists.", "Costs Coin.", "Crown Suspicion rises a little."] },
    petition:    { what: "Send a respectful petition to the Crown.", pros: ["Crown Suspicion falls.", "Free: no Coin."], cons: ["Britain may still not listen."] },
    mission:     { what: "Take a step toward your secret Mission.", pros: ["Each step is worth half a Mission point, and finishing all four steps while your goal is met is worth 8 more."], cons: ["Costs Coin.", "The steps alone do not meet your goal: the goal line shows that part."] },
    invite:      { what: "Invite this person to your Council.", pros: ["A new leader raises your Influence.", "They can advise you."], cons: ["Costs Coin and 1 Goodwill.", "Only one leader can join each year."] },
    leader:      { what: "Gather a new leader for the colony.", pros: ["A new leader raises your Influence."], cons: ["Costs Coin and 1 Goodwill.", "Only one leader can join each year."] },
    deal:        { what: "Swap goods with another colony.", pros: ["Turns a surplus into something you need.", "Both colonies gain Goodwill."], cons: ["The other colony must agree."] }
  };

  // THE EXTRA ACTS (chunk D) and the responses to trouble (chunk C). {gain} and {yearly} are filled from the rules table.
  var ACT_TEXT = {
    paper:     { what: "Print paper money to pay what the colony owes.", pros: ["About {gain} Coin right now."], cons: ["Prices rise for a few years, and Coin in your chest counts for less in your Wealth while they are high.", "After 1764 the Currency Act says London must agree."], touches: { coin: 1, mood: -1, britain: -1 } },
    loan:      { what: "Lend Coin to farmers and take a fair interest.", pros: ["About {yearly} Coin of interest every year.", "Farms grow a little more Food."], cons: ["Costs Coin to open.", "In a hard year the loans go unpaid and nothing comes in."], touches: { coin: 1, goods: 1, britain: -1 } },
    relief:    { what: "Give bread and firewood to families in need.", pros: ["Happier people, and fewer leave.", "People grow a little faster."], cons: ["Costs about {yearly} Coin every year."], touches: { mood: 1, people: 1, coin: -1 } },
    inoculate: { what: "Allow doctors to protect people against smallpox.", pros: ["Smallpox would hurt much less, now and later.", "People grow a little faster."], cons: ["Some people are afraid: Contentment dips this year.", "Costs Coin."], touches: { people: 1, mood: -1, coin: -1 } },
    quarantine:{ what: "Keep ships and travellers out of the port until the sickness passes.", pros: ["Smallpox eases by one stage."], cons: ["Trade income falls this year.", "Costs Coin."], touches: { people: 1, coin: -1 } },
    resolves:  { what: "Have the Assembly pass bold resolves against the Acts of Parliament.", pros: ["Patriot feeling grows.", "Unity and a little Influence rise. {fade}"], cons: ["Crown Suspicion rises.", "Costs a little Coin.", "Each time you pass them they land softer: the crowds tire."], touches: { unity: 1, britain: -1, coin: -1 } },
    printer:   { what: "Name a public printer to print the laws and the news.", pros: ["Your news spreads: Patriot feeling and Influence rise every year.", "Opens grammar schools."], cons: ["The governor is annoyed: Crown Suspicion rises.", "Costs about {yearly} Coin every year."], touches: { unity: 1, britain: -1, coin: -1 } },
    rangers:   { what: "Hire a company of rangers to watch the frontier.", pros: ["Frontier Peace and Defense rise every year.", "Eases frontier raids."], cons: ["Costs about {yearly} Coin every year."], touches: { frontier: 1, people: 1, coin: -1 } },
    envoys:    { what: "Send envoys with gifts to the Native nations.", pros: ["Frontier Peace rises.", "Native trust rises, which opens the way to a treaty and the furs trade.", "A little Goodwill, Unity and Influence.", "Eases frontier raids."], cons: ["Costs Coin.", "Peace and trust fade again unless you keep at it."], touches: { frontier: 1, unity: 1, coin: -1 } },
    pullback:  { what: "Call settlers back from the most exposed farms.", pros: ["Raids ease.", "Crown Suspicion falls."], cons: ["Some settlers leave the colony.", "People are unhappy."], touches: { frontier: 1, britain: 1, people: -1, mood: -1 } },
    buygrain:  { what: "Buy grain from the other colonies.", pros: ["Food arrives now.", "A poor harvest eases by one stage."], cons: ["Costs Coin."], touches: { goods: 1, mood: 1, coin: -1 } },
    granary:   { what: "Store grain in a public granary.", pros: ["A poor harvest hurts half as much, every year.", "Eases a poor harvest now."], cons: ["Costs Coin to build and about {yearly} a year to keep.", "Needs bigger farms."], touches: { goods: 1, mood: 1, coin: -1 } },
    grant:     { what: "Write to the Crown for a grant of western land, in return for your loyal service.", pros: ["Rents of about {yearly} Coin a year, for the rest of the game.", "Opens the top buildings: royal estates on plantations and a Crown timber reserve."], cons: ["Spends the Crown's patience: your Crown Favor drops.", "Needs Crown Favor {favneed} first, and Britain may strike it down if you are under suspicion."], touches: { coin: 1, britain: -1, goods: 1 } },
    committee: { what: "Form a Committee of Correspondence to swap news and plans with the other colonies.", pros: ["Influence and Patriot feeling every year, and more Influence for each other colony that joins.", "Every committee adds a little Unity. {tally}"], cons: ["Crown Suspicion rises.", "Costs about {yearly} Coin a year."], touches: { unity: 1, britain: -1, coin: -1 } },
    market:    { what: "Open the town greens for fair market days each season.", pros: ["Contentment rises every year.", "People grow a little faster.", "Stall fees bring in a little Coin."], cons: ["The upkeep of the ground and the watch costs Coin every year, which the fees only just cover."], touches: { mood: 1, people: 1, coin: -1 } },
    survey:    { what: "Send surveyors to map the land beyond the Line.", pros: ["Land you sell west of the Line fetches more Coin.", "Opens the way to a treaty.", "A little Influence and Goodwill."], cons: ["Costs Coin.", "It does nothing for you until you settle west or make a treaty."], touches: { coin: -1, people: 1, unity: 1 } },
    treaty:    { what: "Agree a treaty with the Native nations on trade and boundaries.", pros: ["Native trust rises now and every year.", "Frontier Peace rises, so raids are less likely.", "The furs trade grows with trust, so Furs come in each year.", "A little Goodwill and Unity."], cons: ["Needs a survey and trust {trustneed} first (send envoys).", "Costs about {yearly} Coin every year to keep.", "Settling west of the Line wears the trust down again."], touches: { frontier: 1, unity: 1, coin: -1 } },
    host:      { what: "Open your hall and host the Assembly to talk the year over.", pros: ["Patriot feeling grows a little.", "A little Influence and Goodwill."], cons: ["Costs a little Coin and Rum."], touches: { unity: 1, coin: -1 } },
    fort:      { what: "Raise a frontier fort of logs with a garrison.", pros: ["Defense and Frontier Peace rise every year.", "Settling west costs half the Defense.", "Eases frontier raids."], cons: ["Uses {timber} Timber from the storehouse.", "Needs Militia at level 2.", "Costs about {yearly} Coin every year."], touches: { frontier: 1, goods: -1, coin: -1 } },
    ration:    { what: "Share out the Food in small portions.", pros: ["Costs no Coin.", "The poor harvest eases by one stage.", "Your people eat 10% less this year."], cons: ["People are unhappy: Contentment falls."], touches: { goods: 1, mood: -1 } }
  };

  // WHAT EACH CHOICE TOUCHES (the "touches" icons on every card; a choice that moves only one thing is not a real choice, so each has two or more).
  // +1 = better, -1 = worse, for: coin, goods, people, mood (Contentment), britain (Suspicion/Favor), unity (Goodwill, Service), frontier (Frontier Peace and Defense).
  // These are the plain direction only. When a card's fold-out is open, the icons are coloured from the real numbers instead (cards.js).
  var TOUCHES = {
    "tax:low": { coin: -1, mood: 1, people: 1 }, "tax:normal": { coin: 1, mood: 1 }, "tax:high": { coin: 1, mood: -1, people: -1 },
    "land:cheap": { people: 1, mood: 1, coin: -1 }, "land:normal": { coin: 1, people: 1 }, "land:strict": { coin: 1, people: -1, mood: -1 },
    "tol:open": { people: 1, mood: -1 }, "tol:main": { people: -1, mood: 1 },
    "stance:comply": { britain: 1, unity: -1 }, "stance:petition": { britain: 1, unity: 1 }, "stance:defy": { unity: 1, britain: -1 },
    "west:honour": { britain: 1, frontier: 1, coin: -1 }, "west:push": { coin: 1, people: 1, britain: -1, frontier: -1 },
    "trade:legal": { britain: 1, goods: -1 }, "trade:smuggleLittle": { goods: 1, britain: -1 }, "trade:smuggleLot": { goods: 1, britain: -1, coin: 1 },
    "boycott:no": { coin: 1, unity: -1 }, "boycott:join": { unity: 1, coin: -1, britain: -1 },
    farms: { goods: 1, mood: 1, coin: -1 }, plantations: { coin: 1, goods: 1, mood: -1 }, fisheries: { goods: 1, coin: 1 }, lumber: { goods: 1, coin: -1 },
    shipyards: { coin: 1, goods: -1 }, mills: { goods: 1, coin: 1 }, trading: { coin: 1, unity: 1 }, schools: { people: 1, unity: 1, coin: -1 }, militia: { frontier: 1, coin: -1 },
    aidCommon: { unity: 1, coin: -1 }, aidSympathy: { unity: 1, coin: -1 }, muster: { frontier: 1, coin: -1, britain: -1 }, petition: { britain: 1, unity: -1 },
    london: { goods: 1, coin: -1 }, mission: { unity: 1, coin: -1 }, invite: { unity: 1, coin: -1 }, leader: { unity: 1, coin: -1 }, deal: { goods: 1, unity: 1 }, venture: { unity: 1, coin: -1, goods: -1 }
  };

  // GOOD FOR (chunk H): which of the six ways to play (plan section 2) each choice serves. Plain keys, no pictures here: cards.js draws the icons.
  //   merchant, grower, courtier, patriot, statesman, frontiersman. Every entry has at least one, so no card is left without a "Good for".
  var PLANS = { merchant: "The Merchant", grower: "The Grower", courtier: "The Courtier", patriot: "The Patriot", statesman: "The Statesman", frontiersman: "The Frontiersman" };
  var GOOD_FOR = {
    farms: ["grower"], plantations: ["merchant"], fisheries: ["grower", "merchant"], lumber: ["merchant", "frontiersman"], shipyards: ["merchant"],
    mills: ["merchant", "statesman"], trading: ["merchant", "statesman"], schools: ["grower", "patriot"], militia: ["frontiersman", "patriot"],
    "tax:low": ["grower"], "tax:normal": ["courtier"], "tax:high": ["merchant"],
    "land:cheap": ["grower", "frontiersman"], "land:normal": ["merchant"], "land:strict": ["merchant"],
    "tol:open": ["grower"], "tol:main": ["courtier"],
    "stance:comply": ["courtier"], "stance:petition": ["courtier", "statesman"], "stance:defy": ["patriot"],
    "west:honour": ["courtier"], "west:push": ["frontiersman"],
    "trade:legal": ["courtier"], "trade:smuggleLittle": ["merchant", "patriot"], "trade:smuggleLot": ["merchant", "patriot"],
    "boycott:no": ["merchant", "courtier"], "boycott:join": ["patriot", "statesman"],
    london: ["merchant", "patriot"], aidCommon: ["statesman", "patriot"], aidSympathy: ["statesman"], muster: ["frontiersman", "patriot"], petition: ["courtier"], mission: ["statesman"],
    invite: ["statesman"], leader: ["statesman"], deal: ["merchant", "statesman"],
    paper: ["merchant"], loan: ["merchant", "grower"], relief: ["grower"], inoculate: ["grower"], quarantine: ["grower"], resolves: ["patriot"], printer: ["patriot", "statesman"],
    rangers: ["frontiersman"], envoys: ["frontiersman", "statesman"], pullback: ["courtier"], buygrain: ["grower"], granary: ["grower"], ration: ["grower"], market: ["grower", "merchant"], survey: ["frontiersman"], treaty: ["frontiersman", "statesman"], fort: ["frontiersman"],
    host: ["statesman"], grant: ["courtier"], committee: ["patriot", "statesman"], venture: ["statesman"]
  };
  HOLD_GOODS.forEach(function (h) {
    TOUCHES["hold_" + h[0] + ":sell"] = { coin: 1, goods: -1 }; TOUCHES["hold_" + h[0] + ":keep"] = { goods: 1, coin: -1 }; TOUCHES["hold_" + h[0] + ":hold"] = { goods: 1, coin: -1, frontier: -1 };
    GOOD_FOR["hold_" + h[0] + ":sell"] = ["merchant"]; GOOD_FOR["hold_" + h[0] + ":keep"] = ["grower", "statesman"]; GOOD_FOR["hold_" + h[0] + ":hold"] = ["merchant", "statesman"];
  });
  // What each "touch" means in words, for the "Not for Coin: ..." line.
  // Cards whose effect the general words get wrong say it in their own words (what the engine really changes).
  var OWN_TOUCH_WORDS = { resolves: "Patriot feeling, Unity and Influence", envoys: "Frontier Peace and Native trust, with a little Goodwill and Influence", treaty: "Native trust, Frontier Peace and the furs trade", survey: "land sales and the way to a treaty", market: "Contentment and growth",
    london: "Imported Goods, ready for schools, militia, envoys and a boycott", mission: "Mission points at the end", aidCommon: "Service, Unity and a little Goodwill (the Coin itself is gone)",
    grant: "Coin now, yearly rents and the top buildings", committee: "Influence and Unity (more as other colonies join)", venture: "Goodwill, Influence and Unity, with a little Coin each year", aidSympathy: "Service and Goodwill (the Coin helps another colony)" };
  var TOUCH_WORDS = { goods: "your goods", people: "your people", mood: "Contentment", britain: "the Crown's goodwill", unity: "Goodwill and Service", frontier: "Frontier Peace and Defense" };

  // ---------------------------------------------------------------------------------------------------------
  // SMALL HELPERS
  // ---------------------------------------------------------------------------------------------------------
  var GOOD_ORDER = ["food", "cash", "timber", "furs", "rum", "imports"];   // the six plain keys, in the engine's order
  // The meters a card can move besides Coin, goods, People, Contentment and the Crown: shown in "next year if you do this" (chunk H).
  var METER_ROWS = [{ key: "defense", label: "Defense" }, { key: "patriot", label: "Patriot feeling" }, { key: "influence", label: "Influence" }, { key: "service", label: "Service" },
    { key: "goodwill", label: "Goodwill" }, { key: "frontier", label: "Frontier Peace" }];
  var CHANGE_SHOWN = 0.05;      // a change smaller than this is not worth a line in "next year if you do this"
  function rules() { return DolSim.rules; }
  function safe(fn, d) { try { var v = fn(); return v === undefined || v === null ? d : v; } catch (e) { return d; } }
  function copy(x) { return JSON.parse(JSON.stringify(x)); }
  function goodNameOf(key) { return DolPlay.goodName(key); }
  function fill(text) { return text.replace(/\{cash\}/g, goodNameOf("cash")).replace(/\{svc10\}/g, function () { return num(10 * rules().AID_SERVICE / labourNow()); }); }
  function fillAll(list) { return list.map(fill); }
  // Whole numbers when big, one decimal when small ("about 5", "about 1.5").
  function num(x) { var a = Math.abs(x); return a >= 10 ? String(Math.round(x)) : String(Math.round(x * 10) / 10); }
  // ONE price everywhere: a whole number of Coin (28, not 27.7), so the card, the button and the grey reason always agree.
  function price(x) { return Math.abs(x) >= 1 ? String(Math.round(x)) : num(x); }
  function ordinal(n) { var s = ["th", "st", "nd", "rd"], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); }
  function goodsObj(arr) {            // engine goods array -> { timber: 1 } (only the non-zero ones, plain keys)
    var o = {};
    rules().GOODS.forEach(function (gd, g) { if (arr[g] > 0) o[{ provisions: "food", cash: "cash", timber: "timber", furs: "furs", rum: "rum", imports: "imports" }[gd.id]] = arr[g]; });
    return o;
  }
  function goodsText(o, stock) {
    return Object.keys(o).map(function (k) { return num(o[k]) + " " + goodNameOf(k) + (stock ? " (you have " + num(stock[k] || 0) + ")" : ""); }).join(" and ");
  }
  function stockNow() { var s = {}; DolPlay.goods().forEach(function (g) { s[g.key] = g.stock; }); return s; }

  // The words "Not now: ..." come from DolPlay.canAdd, so every screen says the same thing.
  function withLegal(entry) {
    if (entry.policy) { entry.legal = true; entry.why = ""; return entry; }
    var c = DolPlay.canAdd(entry.order);
    entry.legal = c.ok; entry.why = c.why; delete entry.swaps;
    if (!c.ok) { var out = safe(function () { return DolPlay.swapFor(entry.order); }, null); if (out) { entry.legal = true; entry.why = ""; entry.swaps = out; } }
    return entry;
  }


  // ---------------------------------------------------------------------------------------------------------
  // THE FOUR SLOTS (chunk H): every entry says  You get / It costs / It makes worse / Good for,  plus one "payback" line.
  //   gets, costs, worse: arrays of plain lines (a card with no real text still gets one honest line).
  //   chips: { gets, costs, worse } = the same things as [{ icon, text }] for the small game-like chips (icon = a DolMarkers kind or "").
  //   goodFor: plan keys (see PLANS).   payback: one line, "Pays for itself in about 7 years" or "Not for Coin: ...".
  // ---------------------------------------------------------------------------------------------------------
  function join(list) { return list.length < 2 ? list.join("") : list.slice(0, -1).join(", ") + " and " + list[list.length - 1]; }
  function iconOfGood(key) { return key === "cash" ? "tobacco" : key; }
  function slotKey(e) {
    if (e.policy) return e.policy.key + ":" + e.policy.value;
    if (e.kind === "build") return e.order.sector;
    if (e.kind === "act") return e.id.replace("act:", "");
    if (e.kind === "aid") return e.id.indexOf("aid:common") === 0 ? "aidCommon" : "aidSympathy";
    if (e.kind === "invite") return e.id.indexOf("recruit") === 0 ? "leader" : "invite";
    return e.kind;
  }
  function costChips(e) {
    var chips = [], c = e.cost || {};
    if (c.total > 0 || c.coin > 0) chips.push({ icon: "coin", text: price(c.total > 0 ? c.total : c.coin) + " Coin" });
    var stock = stockNow(), short = false;
    Object.keys(c.goods || {}).forEach(function (k) { if (c.goods[k] > 0) { var lack = stock[k] !== undefined && stock[k] < c.goods[k] - 0.05; if (lack) short = true; chips.push({ icon: iconOfGood(k), text: num(c.goods[k]) + " " + goodNameOf(k) }); } });
    // The goods are listed on their own, so the Coin chip is the Coin part only; a short good is priced once, in the "in all" figure (never counted twice).
    if (c.coin > 0 && c.total > c.coin + 0.5) {
      if (chips.length && chips[0].icon === "coin") chips[0].text = price(c.coin) + " Coin";
      if (short) chips.push({ icon: "coin", text: price(c.total) + " Coin in all, buying what you lack" });
    }
    if (c.goodwill) chips.push({ icon: "unity", text: num(c.goodwill) + " Goodwill" });
    if (c.favor) chips.push({ icon: "", text: num(c.favor) + " Crown Favor" });
    if (!chips.length) chips.push({ icon: "", text: "Free" });
    return chips;
  }
  function chipLine(chips) { return join(chips.map(function (c) { return c.text; })); }
  function plainChips(list) { return list.map(function (t) { return { icon: "", text: t }; }); }
  function notForCoin(e) {
    var own = OWN_TOUCH_WORDS[slotKey(e)];
    if (own) return "Not for Coin: it works for " + own + ".";
    var t = e.touches || {}, words = Object.keys(TOUCH_WORDS).filter(function (k) { return t[k] > 0; }).map(function (k) { return TOUCH_WORDS[k]; });
    return "Not for Coin: " + (words.length ? "it works for " + join(words) + "." : "it is a choice about the road your colony takes.");
  }
  // Which plan the colony's own Mission serves, from what its goal asks for (so the tag matches the goal line).
  function missionPlan() {
    var txt = (DolPlay.mission() || {}).text || "", ch = null;
    rules().COLONIES.forEach(function (c) { c.missions.forEach(function (m) { if (m.text === txt) ch = m.check; }); });
    if (!ch) return ["statesman"];
    if (ch[0] === "leaders" || ch[0] === "service" || ch[0] === "boycott") return ["statesman"];
    if (ch[0] === "popGrowth") return ["grower"];
    if (ch[0] === "defense") return ["frontiersman"];
    if (ch[0] === "sector") return [{ farms: "grower", schools: "patriot", militia: "frontiersman" }[ch[1]] || "merchant"];
    return ["statesman"];
  }
  function slotsFor(e, y) {
    var gets, getChips = [], worse, worseChips = [], costs = costChips(e), pay;
    if (e.kind === "build" && y) {
      var bits = [];
      Object.keys(y.made).forEach(function (k) { bits.push("+" + num(y.made[k]) + " " + goodNameOf(k)); getChips.push({ icon: iconOfGood(k), text: "+" + num(y.made[k]) + " " + goodNameOf(k) }); });
      if (y.coin > 0.04) { bits.push("+" + num(y.coin) + " Coin"); getChips.push({ icon: "coin", text: "+" + num(y.coin) + " Coin" }); }
      gets = [];
      if (bits.length) gets.push("About " + join(bits) + " a year");
      var fx = y.effects;
      if (fx.defense > 0) { gets.push("Defense +" + num(fx.defense) + " a year"); getChips.push({ icon: "frontier", text: "Defense +" + num(fx.defense) }); }
      if (fx.patriot > 0) { gets.push("Patriot feeling +" + num(fx.patriot) + " a year"); getChips.push({ icon: "unity", text: "Patriot feeling +" + num(fx.patriot) }); }
      if (fx.growthPct > 0) { gets.push("People grow " + num(fx.growthPct) + "% faster"); getChips.push({ icon: "people", text: "People +" + num(fx.growthPct) + "% a year" }); }
      if (fx.influence > 0) { gets.push("Influence +" + num(fx.influence) + " in your score"); getChips.push({ icon: "unity", text: "Influence +" + num(fx.influence) }); }
      worse = []; worseChips = [];
      worseChips.push({ icon: "coin", text: "Upkeep " + num(y.upkeep) + " Coin a year" }); worse.push("Upkeep: " + num(y.upkeep) + " Coin a year");
      Object.keys(y.used).forEach(function (k) { worse.push("Burns " + num(y.used[k]) + " " + goodNameOf(k) + " a year"); worseChips.push({ icon: iconOfGood(k), text: "Burns " + num(y.used[k]) + " " + goodNameOf(k) + " a year" }); });
      return { gets: gets, costs: [chipLine(costs) + " to build"], worse: worse, chips: { gets: getChips, costs: costs, worse: worseChips } };
    }
    return null;
  }
  // The payback line of a building: from the engine's sectorYield (same formula as the real year, today's prices).
  function buildPayback(e, y) {
    var yearly = y.perYear, cost = e.cost.total, fx = y.effects;
    if (yearly > 0.05 && cost > 0) {
      var years = cost / yearly, left = DolPlay.yearsLeft();
      var worth = " (worth about +" + num(yearly) + " Coin a year in all)";
      if (years <= left) return "Pays for itself in about " + num(Math.max(1, Math.round(years))) + " year" + (Math.round(years) <= 1 ? "" : "s") + worth;
      return "Slow: pays for itself in about " + num(Math.round(years)) + " years, after the game ends" + worth;
    }
    var words = [];
    if (fx.growthPct > 0) words.push("grows your people"); if (fx.patriot > 0) words.push("spreads Patriot feeling"); if (fx.defense > 0) words.push("raises Defense");
    if (words.length) return "Not for Coin: " + join(words) + ".";
    return "Not for Coin: it earns about " + num(yearly) + " Coin a year after upkeep.";
  }
  // SLOW CARDS (Fun Tester, chunks I to K): their good side arrives over years, so "next year's points" would teach a player to skip them.
  var SLOW = { relief: "Pays off over the years.", market: "Pays off over the years.", envoys: "Pays off over the years.", survey: "Pays off over the years.", treaty: "Pays off over the years.",
    "trade:smuggleLot": "Usually loses points over the game." };
  // Fill every slot on an entry. Buildings use their sector's real yield; everything else is built from the written pros and cons.
  function decorate(e, y) {
    var key = slotKey(e), sl = y ? slotsFor(e, y) : null;
    if (sl) {
      var tx = SECTOR_TEXT[e.order.sector];
      fillAll(tx.cons).slice(0, 2).forEach(function (t) { sl.worse.push(t.replace(/\.$/, "")); sl.chips.worse.push({ icon: "", text: t.replace(/\.$/, "") }); });
      if (e.welcome === false) { sl.worse.push("Many people here dislike new plantations: mood falls"); sl.chips.worse.push({ icon: "mood", text: "Mood falls here" }); }
      e.gets = sl.gets.length ? sl.gets : e.pros.slice(0, 2); e.costs = sl.costs; e.worse = sl.worse; e.chips = sl.chips;
      if (!sl.chips.gets.length) e.chips.gets = plainChips(e.gets);
      e.payback = buildPayback(e, y);
      e.yieldNow = { perYear: y.perYear, coin: y.coin, made: y.made, used: y.used, upkeep: y.upkeep, payback: y.payback };
    } else {
      var costs = costChips(e), gainWord = e.gainNow > 0 ? ["About +" + e.gainNow + " Coin right now"] : [];
      e.gets = gainWord.concat(e.pros); e.worse = e.cons.slice();
      e.costs = [e.cost && e.cost.total > 0 ? "Costs " + chipLine(costs) : (e.cost && e.cost.goods && Object.keys(e.cost.goods).length ? "Costs " + chipLine(costs) : "Free: costs no Coin")];
      e.chips = { gets: plainChips(e.gets), costs: costs, worse: plainChips(e.worse) };
      if (e.gainNow > 0) e.payback = "Pays at once: about +" + e.gainNow + " Coin now.";
      else if (e.touches && e.touches.coin > 0 && !(e.cost && e.cost.total > 0)) e.payback = "Pays in Coin: more every year, but see what it makes worse.";
      else e.payback = notForCoin(e);
    }
    if (!e.gets.length) e.gets = ["A step along your own road."];
    if (!e.worse.length) e.worse = ["Nothing is lost, but it uses an order."];
    e.goodFor = (GOOD_FOR[key] || ["statesman"]).slice();
    if (SLOW[key]) { e.slow = SLOW[key]; e.payback = SLOW[key] + (e.payback && e.payback.indexOf("Not for Coin") === 0 ? " " + e.payback : ""); }
    if (e.kind === "mission") e.goodFor = missionPlan();
    return e;
  }

  // ---------------------------------------------------------------------------------------------------------
  // BUILDING THE ENTRIES
  // ---------------------------------------------------------------------------------------------------------
  function lawEntries() {
    var L = DolPlay.legal(), out = [];
    Object.keys(LAWS).forEach(function (key) {
      var cur = L.policies[key].current;
      L.policies[key].options.forEach(function (opt) {
        var t = LAWS[key][opt];
        out.push({ id: "law:" + key + ":" + opt, level: "colony", kind: "law", label: fill(LAWS[key].title) + ": " + (OPTION_WORDS[opt] || opt),
          what: fill(t.what), cost: { coin: 0, goods: {}, total: 0 }, upkeep: { coin: 0, goods: {} }, pros: fillAll(t.pros), cons: fillAll(t.cons),
          policy: { key: key, value: opt }, current: opt === cur, legal: true, why: "", touches: copy(TOUCHES[key + ":" + opt] || {}) });
        if (L.policies[key].locked.indexOf(opt) >= 0) { out[out.length - 1].legal = false; out[out.length - 1].why = "Not now: it is still locked."; }
        if (key === "stance" && opt !== "comply") withRum(out[out.length - 1], L, "host");
        if (key === "boycott" && opt === "join") out[out.length - 1].pros.push(storeLine(L));
      });
    });
    return out;
  }

  // RUM (chunk 4): the line a card shows for a use of Rum, with the engine's own units and bonus. Without Rum the order works as before.
  function rumLine(L, use) {
    var r = L.rum && L.rum[use]; if (!r) return "";
    var b = r.bonus, have = " (you have " + num(Math.floor(L.rum.have)) + ")";
    if (use === "muster") return "Takes " + r.units + " Rum if you have it" + have + ": then " + num(b.def) + " more Defense and " + num(b.svc) + " more Service.";
    if (use === "recruit") return "Takes " + r.units + " Rum if you have it" + have + ": then " + num(b.inf) + " more Influence.";
    if (use === "market") return "Each year the fair takes " + r.units + " Rum if you have it" + have + ": then Contentment +" + num(b.con) + " more and " + num(b.inf) + " Influence.";
    return "If you host the Congress, " + r.units + " Rum" + have + " makes it worth " + num(b.inf) + " more Influence.";
  }
  function withRum(e, L, use) { var line = rumLine(L, use); if (line) e.pros.push(line); return e; }
  // Chunk 5: what the storehouse's Imported Goods do for envoys and for a boycott.
  function giftLine(L) {
    var g = L.gifts, b = g.bonus;
    return "Takes " + g.units + " Imported Goods if you have them" + (g.have ? "" : " (you are short)") + ": then Frontier Peace +" + num(b.fp) + " more, Native trust +" + num(b.nt) + " more and " + num(b.inf) + " Influence.";
  }
  function storeLine(L) {
    var b = L.boycottStore;
    return "Imported Goods in store cover " + Math.round(b.met * 100) + "% of what your people use: a joiner would lose " + Math.round(b.loss * 100) + "% of the year's income, not " + Math.round(b.full * 100) + "%.";
  }

  function orderEntry(id, level, kind, label, what, order, cost, texts) {
    return withLegal({ id: id, level: level, kind: kind, label: label, what: what, cost: cost, upkeep: { coin: 0, goods: {} },
      pros: fillAll(texts.pros), cons: fillAll(texts.cons), order: order, touches: copy(TOUCHES[Object.keys(OTHER).filter(function (k) { return OTHER[k] === texts; })[0]] || {}) });
  }

  function personName(id) { var P = typeof DolPeople !== "undefined" && DolPeople.get ? DolPeople.get(id) : null; return P ? P.name : id; }
  function inviteEntry(personId) {
    var L = DolPlay.legal();
    return withRum(orderEntry("invite:" + personId, "person", "invite", "Invite " + personName(personId) + " to your Council", OTHER.invite.what,
      { type: "recruit", person: personId }, { coin: L.recruit.cost, goods: {}, total: L.recruit.cost, goodwill: L.recruit.goodwill }, OTHER.invite), L, "recruit");
  }

  // Council jobs (chunk P). The numbers come from DolRules.JOBS; only the words are written here. {gain} and {food} are sized for your colony.
  var JOB_TEXT = {
    "draft-petition": ["Draft the petition", "Petition the King, written by a lawyer he knows.", "Crown Suspicion falls 6 (a plain petition: 4).", "Counts as this year's petition.", { britain: 1 }, "courtier"],
    "drill": ["Drill the militia", "Muster under an old colonel.", "Defense rises as in a muster, at half the Coin.", "Counts as this year's muster: Crown Favor falls.", { frontier: 1, coin: -1, britain: -1 }, "patriot frontiersman"],
    "scout": ["Scout the frontier", "Ride the back country and report what is there.", "Frontier Peace +6, no Coin.", "A small gain.", { frontier: 1 }, "frontiersman"],
    "mason-resolves": ["Write the resolves", "Pass resolves against the Acts, in careful words.", "As Pass resolves, with half the Crown Suspicion.", "Counts as this year's resolves.", { unity: 1, coin: -1, britain: -1 }, "patriot"],
    "speak": ["Speak for resolves", "Pass resolves with a speech nobody forgets.", "As Pass resolves, with half as much again Patriot feeling.", "Counts as this year's resolves.", { unity: 1, coin: -1, britain: -1 }, "patriot"],
    "rally": ["Rally the boycott", "Stir the crowds to keep the boycott.", "Patriot feeling +2 and Service +0.5.", "Only in a boycott year you have joined.", { unity: 1 }, "patriot"],
    "raise-aid": ["Raise aid", "Send 10 Coin to the common cause, with a letter that moves people.", "Earns half as much again Service as plain aid, plus Unity's thanks in Influence.", "The 10 Coin is gone for good.", { coin: -1 }, "statesman patriot"],
    "write": ["Write to the colonies", "Letters to friends in the other colonies.", "Goodwill +1 and Unity +0.5, no Coin.", "A small gain.", { unity: 1 }, "statesman"],
    "pamphlet": ["Write a pamphlet", "Put the colony's case into print.", "Patriot feeling +2 and a little Influence.", "Crown Suspicion +1.", { britain: -1 }, "patriot statesman"],
    "cargo": ["Carry a cargo", "A quick voyage to the West Indies and back.", "About +{gain} Coin.", "Crown Suspicion +1.", { coin: 1, britain: -1 }, "merchant"],
    "haul": ["Haul to market", "Wagons carry the farms' goods to town.", "About +{gain} Coin and Contentment +1.", "A small gain.", { coin: 1, mood: 1 }, "merchant grower"],
    "flour": ["Buy in flour", "Trade for flour while it is plentiful.", "About +{food} Food.", "A small gain.", { goods: 1 }, "grower"],
    "news": ["Share the news", "A warm room and honest news at the tavern.", "Contentment +2.5.", "A small gain.", { mood: 1 }, "grower"],
    "handbill": ["Print a handbill", "Set the news in type and pin it up.", "Patriot feeling +1.5 and a little Influence.", "A small gain.", {}, "patriot"],
    "chain-land": ["Measure the land", "Mark out fields in the back country.", "Frontier Peace +4 and about +{gain} Coin.", "A small gain.", { frontier: 1, coin: 1 }, "frontiersman"]
  };
  function jobName(id) { return JOB_TEXT[id] ? JOB_TEXT[id][0] : id; }
  function jobEntry(o) {
    var t = JOB_TEXT[o.job], j = rules().JOBS.filter(function (x) { return x.id === o.job; })[0], fx = j.fx || {}, lab = labourNow();
    var fillJ = function (x) { return x.replace("{gain}", num((fx.gain || 0) * lab)).replace("{food}", num((fx.food || 0) * lab)); };
    return withLegal({ id: "job:" + o.job, level: "person", kind: "job", label: t[0], what: t[1], cost: { coin: o.cost, goods: {}, total: o.cost }, upkeep: { coin: 0, goods: {} },
      pros: [fillJ(t[2])], cons: [t[3], "Uses one Extra hand. One job a year for each member."], touches: copy(t[4]), order: { type: "job", job: o.job, person: o.person } });
  }
  function jobEntries(personId) {
    if (DolPlay.council().indexOf(personId) < 0) return [];
    return DolPlay.legal().jobs.filter(function (o) { return o.person === personId; }).map(function (o) {
      var e = jobEntry(o);
      if (rules().JOBS.some(function (x) { return x.id === o.job && x.kind === "muster"; })) withRum(e, DolPlay.legal(), "muster");
      var mine = DolPlay.draft().list.some(function (d) { return d.type === "job" && d.job === o.job; });
      if (!o.legal) { e.legal = false; e.why = mine ? "Ordered for this year. Take it back in the tray." : "Not now: " + String(o.why).replace(/\.$/, "") + "."; }
      e = decorate(e, null);
      var j = rules().JOBS.filter(function (x) { return x.id === o.job; })[0];
      e.goodFor = JOB_TEXT[o.job][5].split(" ");
      if (j.fx && j.fx.gain) e.payback = "Pays at once: about +" + num(j.fx.gain * labourNow()) + " Coin.";
      return e;
    });
  }

  function labourNow() { var m = DolPlay.meters(), R = rules(); return Math.min(R.LABOUR_MAX, Math.max(R.LABOUR_MIN, Math.sqrt(m.people / 1000) / 10)); }   // same formula as the engine's labour(c); people = engine units x 1000
  function actEntries(L) {
    var R = rules(), lab = labourNow(), out = [];
    L.acts.forEach(function (al, i) {
      var a = R.ACTS[i], t = ACT_TEXT[a.id];
      if (!t) return;
      if (a.from && DolPlay.year() < a.from) return;                                // only a date opens it: no card, no hint, until then
      if (a.kind === "response" && al.why.indexOf("there is no") === 0) return;      // trouble that is not happening gives nothing to answer
      var gain = a.gain ? num(a.gain * lab) : "", yearly = a.yearly && a.yearly.coin ? num(Math.abs(a.yearly.coin) * lab) : "";
      var nowFx = a.now || {}, tallyC = L.committees || { count: 0, of: 13 }, rs = L.resolveStrength === undefined ? 1 : L.resolveStrength;
      var fillN = function (x) {
        return fill(x).replace("{gain}", gain).replace("{yearly}", yearly).replace("{gw}", nowFx.gw < 0 ? String(-nowFx.gw) : "0").replace("{fav}", nowFx.fav < 0 ? String(-nowFx.fav) : "0").replace("{favneed}", String(a.favor || 0)).replace("{trustneed}", String(a.needsTrust || 0)).replace("{timber}", a.timber ? String(Math.max(1, Math.ceil(a.timber * lab - 1e-9))) : "0")
          .replace("{tally}", tallyC.count + " of " + tallyC.of + " colonies have one so far.").replace("{fade}", rs < 0.99 ? "You have passed resolves before: now " + Math.round(rs * 100) + "% strength." : "");
      };
      var cons = t.cons.map(fillN).map(DolPlay.soFar).filter(Boolean);   // a warning that names a later year waits for that year
      if (al.veto) cons.unshift(al.veto);
      var e = withLegal({ id: "act:" + a.id, level: "colony", kind: "act", label: a.name, what: fillN(t.what), cost: { coin: al.cost, goods: {}, total: al.cost }, upkeep: { coin: 0, goods: {} }, gainNow: a.gain ? Math.round(a.gain * lab) : 0,
        pros: t.pros.map(fillN), cons: cons, touches: copy(t.touches), order: { type: "act", act: a.id }, desk: a.desk, event: a.ev ? a.ev[0] : -1, veto: al.veto || "", standing: a.kind === "standing" });
      if (a.timber) e.cost.goods.timber = Math.max(1, Math.ceil(a.timber * lab - 1e-9));
      if (a.id === "market") withRum(e, L, "market");
      if (a.id === "envoys") e.pros.push(giftLine(L));
      if (nowFx.gw < 0) e.cost.goodwill = -nowFx.gw;
      if (nowFx.fav < 0 && a.id === "grant") e.cost.favor = -nowFx.fav;
      if (al.inPlace) { e.legal = false; e.why = "Not now: it is already in place."; e.current = true; }
      out.push(e);
    });
    return out;
  }

  // The troubles now at work in your colony: each with what it does this year and what the answers are.
  var EVENT_DESK = { smallpox: "people", harvest: "trade", raids: "frontier" };
  function eventEffect(id, stage, L) {
    var R = rules(), fx = R.EVENT_FX[id], inoc = false, gran = false;
    L.acts.forEach(function (a) { if (a.act === "inoculate" && a.inPlace) inoc = true; if (a.act === "granary" && a.inPlace) gran = true; });
    if (id === "smallpox") { var k = inoc ? fx.inoc : 1; return "about " + num(fx.pop * stage * k) + "% of your people die, Contentment falls " + num(fx.con * stage * k) + ", and trade income falls " + Math.round(fx.trade * stage * k * 100) + "%"; }
    if (id === "harvest") { var g = gran ? fx.granary : 1; return Math.round(fx.food * stage * g * 100) + "% less Food is grown and Contentment falls " + num(fx.con * stage * g); }
    return "Defense falls " + num(fx.def * stage) + ", about " + num(fx.pop * stage) + "% of your people are lost, Contentment falls " + num(fx.con * stage) + " and about " + num(fx.coin * stage * labourNow()) + " Coin is lost";
  }
  function events() {
    if (DolPlay.isOver()) return [];
    var L = DolPlay.legal(), R = rules(), out = [];
    L.events.forEach(function (ev) {
      if (!ev.stage) return;
      var def = R.EVENTS[ev.index], next = Math.min(3, ev.stage + 1);
      out.push({ id: ev.id, index: ev.index, name: def.name, stage: ev.stage, of: 3, desk: EVENT_DESK[ev.id], why: def.why.join(" "),
        now: "This year: " + eventEffect(ev.id, ev.stage, L) + ".",
        ifIgnored: ev.stage >= 3 ? "If you do nothing it stays this bad until it burns out." : "If you do nothing, next year it grows to stage " + next + ": " + eventEffect(ev.id, next, L) + ".",
        responses: R.ACTS.filter(function (a) { return a.ev && a.ev[0] === ev.index; }).map(function (a) { return "act:" + a.id; }) });
    });
    return out;
  }

  function colonyEntries() {
    var L = DolPlay.legal(), out = lawEntries(), R = rules();
    out = out.concat(actEntries(L));
    R.AID_AMOUNTS.forEach(function (amt) {
      out.push(orderEntry("aid:common:" + amt, "colony", "aid", "Send " + amt + " Coin to the common cause", OTHER.aidCommon.what,
        { type: "aid", to: "common", amount: amt }, { coin: amt, goods: {}, total: amt }, OTHER.aidCommon));
    });
    L.sympathy.forEach(function (o) {
      out.push(orderEntry("aid:" + o.to + ":" + o.amount, "colony", "aid", "Send " + o.amount + " Coin to " + DolPlay.colonyName(o.to), OTHER.aidSympathy.what,
        { type: "aid", to: o.to, amount: o.amount }, { coin: o.amount, goods: {}, total: o.amount }, OTHER.aidSympathy));
    });
    out.push(withRum(orderEntry("muster", "colony", "muster", "Muster the militia", OTHER.muster.what, { type: "muster" }, { coin: L.muster.cost, goods: {}, total: L.muster.cost }, OTHER.muster), L, "muster"));
    // TOBACCO BUYS FROM LONDON (chunk 5): the engine suggests a sensible shipment; the draft's own shipment, if any, is the one shown.
    var ld = L.london, sent = DolPlay.draft().list.filter(function (o) { return o.type === "london"; })[0], amt = sent ? sent.amount : ld.amount, crop = goodNameOf("cash");
    if (ld.max >= 1 || R.COLONIES[DolSim.ids.indexOf(L.colony)].land[1] > 0) {
      var got = num(Math.round(ld.perUnit * amt * 10) / 10);
      out.push(orderEntry("london", "colony", "london", "Send " + amt + " " + crop + " to London for " + got + " Imported Goods",
        "Your " + crop + " goes to London and comes back as Imported Goods at today's prices, after Britain's duty.",
        { type: "london", amount: amt }, { coin: 0, goods: { cash: amt }, total: 0 }, { pros: ["About " + got + " Imported Goods, ready for this year's orders.", "No merchant's markup, and no buying limit."], cons: ["The " + crop + " you send earns no Coin.", "Shut in a boycott you join" + (DolPlay.year() >= 1775 ? ", and now that fighting has started." : ".")] }));
    }
    out.push(orderEntry("petition", "colony", "petition", "Petition the Crown", OTHER.petition.what, { type: "petition" }, { coin: 0, goods: {}, total: 0 }, OTHER.petition));
    out[out.length - 1].pros = out[out.length - 1].pros.concat("With Imported Goods in store, a gift goes too: more Crown Favor and some Influence.");
    out.push(orderEntry("mission", "colony", "mission", "Mission step: " + L.mission.text, OTHER.mission.what, { type: "mission" },
      { coin: L.mission.cost, goods: {}, total: L.mission.cost }, OTHER.mission));
    var people = DolPlay.invitable();
    people.forEach(function (id) { var e = inviteEntry(id); e.level = "colony"; out.push(e); });
    if (!people.length) out.push(withRum(orderEntry("recruit", "colony", "invite", "Gather a new leader", OTHER.leader.what, { type: "recruit" },
      { coin: L.recruit.cost, goods: {}, total: L.recruit.cost, goodwill: L.recruit.goodwill }, OTHER.leader), L, "recruit"));
    L.deals.forEach(function (d) {
      if (!d.legal) return;
      var give = d.give.amount + " " + goodNameOf(keyOf(d.give.good)), get = d.get.amount + " " + goodNameOf(keyOf(d.get.good)), who = DolPlay.colonyName(d.with);
      var e = orderEntry("deal:" + d.with, "colony", "deal", "Swap " + give + " for " + get + " with " + who, d.text || OTHER.deal.what,
        { type: "deal", with: d.with, give: d.give, get: d.get }, { coin: 0, goods: goodsObj(R.GOODS.map(function (gd) { return gd.id === d.give.good ? d.give.amount : 0; })), total: 0 }, OTHER.deal);
      // the other colony's answer, honestly, before the player commits (computers answer by a fixed rule)
      if (d.answer) {
        e.answer = d.answer;
        if (d.answer.accept === true) e.pros = [d.answer.text].concat(e.pros);
        else if (d.answer.accept === false) { e.cons = [d.answer.text].concat(e.cons); if (e.legal !== false) { e.legal = false; e.why = "Not now: " + d.answer.text; } }
        else e.cons = [d.answer.text].concat(e.cons);
      }
      out.push(e);
    });
    // Joint ventures with a neighbour (chunk J, the Statesman): one card per colony that shares a border with you.
    var V = R.VENTURE, labV = labourNow();
    (L.ventures || []).forEach(function (v) {
      var who = DolPlay.colonyName(v.with), goodsO = {}; goodsO[keyOf(v.good)] = v.units;
      var e = withLegal({ id: "venture:" + v.with, level: "colony", kind: "venture", label: "Joint venture with " + who + ": a road and bridge", what: "Build a road and bridge across the border with " + who + ". Each colony puts in " + v.units + " " + goodNameOf(keyOf(v.good)) + " and " + price(v.coin) + " Coin.",
        cost: { coin: v.coin, goods: goodsO, total: v.cost }, upkeep: { coin: 0, goods: {} },
        pros: ["Both colonies gain Goodwill, Influence and Unity now.", "About +" + num(V.yearlyCoin * labV) + " Coin a year for each, and a little Influence and Unity.", "Lasts for the rest of the game."],
        cons: ["Costs " + price(v.coin) + " Coin and " + v.units + " " + goodNameOf(keyOf(v.good)) + " from each side (you buy the Timber if you are short).", "Only " + V.max + " joint ventures at a time.", "The other colony must take part."],
        order: { type: "venture", with: v.with }, touches: copy(TOUCHES.venture) });
      if (v.answer) {
        e.answer = v.answer;
        if (v.answer.accept === true) e.pros = [v.answer.text].concat(e.pros);
        else { e.cons = [v.answer.text].concat(e.cons); if (v.answer.accept === false && e.legal !== false) { e.legal = false; e.why = "Not now: " + v.answer.text; } }
      }
      if (v.why && e.legal !== false) { e.legal = false; e.why = "Not now: " + v.why + "."; }
      out.push(e);
    });
    return out.map(function (e) { return decorate(e, null); });
  }
  function keyOf(engineGoodId) { return { provisions: "food", cash: "cash", timber: "timber", furs: "furs", rum: "rum", imports: "imports" }[engineGoodId]; }

  // A building in a town. Numbers (what it makes, what it costs) come from the engine's tables and your colony's size,
  // the same way the engine works them out: output = per-level amount x 0.8^level (diminishing returns) x labour x Contentment factor.
  function townEntries(townId) {
    var L = DolPlay.legal(), R = rules(), m = DolPlay.meters(), out = [], stock = stockNow();
    var lab = Math.min(R.LABOUR_MAX, Math.max(R.LABOUR_MIN, Math.sqrt(m.people / 1000) / 10)), conF = 0.6 + 0.4 * m.contentment / 100;
    DolPlay.townActions(townId).forEach(function (ta) {
      var k = R.SECTORS.map(function (s) { return s.id; }).indexOf(ta.sector), sec = R.SECTORS[k], inv = { level: ta.level, coin: ta.coin, goods: ta.goods, cost: ta.cost }, step = Math.pow(R.DIMINISHING, inv.level), tx = SECTOR_TEXT[ta.sector];
      var makes = {}, pros = fillAll(tx.pros), cons = fillAll(tx.cons), makeBits = [];
      R.GOODS.forEach(function (gd, g) { if (sec.out[g] > 0) makes[keyOf(gd.id)] = sec.out[g] * step * lab * conF; });
      Object.keys(makes).forEach(function (key) { makeBits.push("about " + num(makes[key]) + " " + goodNameOf(key)); pros.unshift("Makes about " + num(makes[key]) + " " + goodNameOf(key) + " a year."); });
      var coinMakes = sec.coin * step * lab * conF;
      if (coinMakes > 0) { makeBits.push("about " + num(coinMakes) + " Coin"); pros.unshift("Earns about " + num(coinMakes) + " Coin a year."); }
      var tierNow = ta.tier, tierDef = tierNow ? R.TIERS[ta.sector][tierNow.n - 1] : null;
      var needs = goodsObj(sec.needs.map(function (n) { return n * step; })), buildGoods = goodsObj(inv.goods);
      var upkeep = { coin: sec.upkeep, goods: needs };
      cons.unshift("Upkeep: " + num(sec.upkeep) + " Coin a year" + (Object.keys(needs).length ? " and " + goodsText(needs) : "") + ".");
      if (Object.keys(buildGoods).length) cons.unshift("Uses " + goodsText(buildGoods, stock) + " to build; any you lack is bought at the market price, up to " + L.buyLimit + " of each good a year (a bigger trading house raises that).");
      // The next tier up: say what it needs (the design's "Coming soon" idea, in one line on the card).
      if (tierNow && tierNow.nextName && ta.nextNeeds.length) {
        cons.push("The next step up, " + tierNow.nextName + ", " + ta.nextNeeds.map(function (n) { return n.text.charAt(0).toLowerCase() + n.text.slice(1); }).join(" and ") + ".");
      }
      var what = tx.what.replace("{cash}", goodNameOf("cash")) + (makeBits.length ? " Makes " + makeBits.join(" and ") + " a year." : "");
      var e = withLegal({ id: "build:" + townId + ":" + ta.sector, level: "town", kind: "build", label: tierDef ? "Build " + tierDef.build + " in " + ta.townName : ta.label, what: fill(what + (tierDef ? " " + tierDef.what : "")),
        cost: { coin: inv.coin, goods: buildGoods, total: inv.cost }, upkeep: upkeep, pros: pros, cons: cons, touches: copy(TOUCHES[ta.sector] || {}), order: copy(ta.order), fits: ta.fits, tier: ta.tier, needs: copy(ta.needs), welcome: ta.welcome });
      var yl = null; try { yl = DolPlay.sectorYield(ta.sector, ta.level); } catch (x) { yl = null; }
      out.push(decorate(e, yl));
    });
    return out;
  }

  // list({ level: "colony"|"town"|"person", town, person }) -> entries
  function list(opts) {
    opts = opts || {};
    var level = opts.level || "colony";
    if (DolPlay.isOver()) return [];
    if (level === "colony") return colonyEntries();
    if (level === "town") return opts.town ? townEntries(opts.town) : [];
    if (level === "person") {
      if (!opts.person) return [];
      return DolPlay.invitable().indexOf(opts.person) >= 0 ? [decorate(inviteEntry(opts.person), null)] : jobEntries(opts.person);
    }
    return [];
  }

  // ---------------------------------------------------------------------------------------------------------
  // PREVIEW OF ONE ENTRY: next year with it minus next year without it (both from DolPlay's cached year-on-a-copy).
  // ---------------------------------------------------------------------------------------------------------
  function preview(entry) {
    var without = DolPlay.preview();
    if (!without.ok) return { ok: false, errors: without.errors };
    var extra = entry.order || (entry.policy ? { policy: entry.policy } : null);
    if (!extra) return { ok: false, errors: ["nothing to preview"] };
    var withIt = DolPlay.previewWith(extra);
    if (!withIt.ok) return { ok: false, errors: withIt.errors };
    var d = { coinEnd: withIt.coin.end - without.coin.end, people: withIt.people.end - without.people.end, mood: withIt.mood.end - without.mood.end,
      rank: without.rank.end - withIt.rank.end,      // positive = a better place in the table
      points: withIt.points.end - without.points.end,
      suspicion: withIt.britain.suspicion.end - without.britain.suspicion.end, favor: withIt.britain.favor.end - without.britain.favor.end, goods: {}, towns: [] };
    METER_ROWS.forEach(function (m) { d[m.key] = withIt[m.key] && without[m.key] ? withIt[m.key].end - without[m.key].end : 0; });
    var lines = [];
    function line(text, good) { lines.push({ text: text, good: good }); }
    if (Math.abs(d.coinEnd) >= CHANGE_SHOWN) line("Coin at the year's end: " + num(without.coin.end) + " to " + num(withIt.coin.end) + " (" + (d.coinEnd > 0 ? "+" : "") + num(d.coinEnd) + ")", d.coinEnd > 0);
    GOOD_ORDER.forEach(function (key) {
      var a = without.goods[key], b = withIt.goods[key], dm = b.made - a.made, de = b.end - a.end, du = b.used - a.used;
      d.goods[key] = { made: dm, end: de, used: du };
      if (Math.abs(dm) >= CHANGE_SHOWN) line(a.name + " made: " + (dm > 0 ? "+" : "") + num(dm) + " a year", dm > 0);
      if (Math.abs(du) >= CHANGE_SHOWN) line(a.name + " used: " + (du > 0 ? "+" : "") + num(du) + " a year", false);
      if (Math.abs(de) >= CHANGE_SHOWN && Math.abs(dm) < CHANGE_SHOWN) line(a.name + " in the storehouse at the year's end: " + (de > 0 ? "+" : "") + num(de), de > 0);
    });
    if (Math.abs(d.people) >= 0.5) line("People at the year's end: " + (d.people > 0 ? "+" : "") + Math.round(d.people), d.people > 0);
    if (Math.abs(d.mood) >= CHANGE_SHOWN) line("Contentment: " + (d.mood > 0 ? "+" : "") + num(d.mood), d.mood > 0);
    if (Math.abs(d.suspicion) >= CHANGE_SHOWN) line("Crown Suspicion: " + (d.suspicion > 0 ? "+" : "") + num(d.suspicion), d.suspicion < 0);
    if (Math.abs(d.favor) >= CHANGE_SHOWN) line("Crown Favor: " + (d.favor > 0 ? "+" : "") + num(d.favor), d.favor > 0);
    METER_ROWS.forEach(function (m) { if (Math.abs(d[m.key]) >= CHANGE_SHOWN) line(m.label + ": " + (d[m.key] > 0 ? "+" : "") + num(d[m.key]), d[m.key] > 0); });
    if (entry.yieldNow && Math.abs(entry.yieldNow.perYear) >= CHANGE_SHOWN) line("Each year after, about " + (entry.yieldNow.perYear > 0 ? "+" : "") + num(entry.yieldNow.perYear) + " Coin", entry.yieldNow.perYear > 0);
    if (entry.slow) line(entry.slow.replace(/\.$/, ""), entry.slow.indexOf("Pays") === 0);
    else if (Math.abs(d.points) >= 0.05) line("Points: " + (d.points > 0 ? "+" : "") + num(d.points), d.points > 0);
    if (d.rank !== 0 && !entry.slow) line("Your place in the table: " + ordinal(without.rank.end) + " to " + ordinal(withIt.rank.end), d.rank > 0);
    without.towns.forEach(function (t, i) {
      var w = withIt.towns[i];
      if (w.end !== t.end || w.mood.end !== t.mood.end) d.towns.push({ id: t.id, people: w.end - t.end, moodWithout: t.mood.end, moodWith: w.mood.end });
    });
    return { ok: true, without: without, with: withIt, diff: d, lines: lines, slow: entry.slow || "" };
  }

  // THE CROWN FAVOR CARD (chunk J): where Favor stands, what each step of it pays (real numbers from the rules), what it costs you, and the next step.
  function favorCard() {
    if (DolPlay.isOver()) return null;
    var L = DolPlay.legal(), f = L.favorInfo, R = rules(), C = R.CROWN;
    if (!f) return null;
    var rows = f.tiers.map(function (t) {
      var text = fill(t.text);
      if (t.id === "bounty") text += " (" + C.bountyTimber + " Coin for each unit you cut)";
      if (t.id === "cash" && t.applies) text += " (" + C.bountyCash + " Coin a unit)";
      if (t.id === "cash" && !t.applies) text += ": not in your colony";
      return { at: t.at, on: t.on, gap: t.gap, text: text, applies: t.applies };
    });
    var per = Math.round(1 / R.LEGACY.favorAlways);      // whole steps of Favor, because one point's worth is too small to read
    var costs = ["Every " + per + " Favor cools Patriot feeling by " + num(per * R.PATRIOT_FAVOR) + " a year and Contentment by " + num(per * R.CONTENT_FAVOR) + ".",
      "Obeying Britain keeps you out of the Congress.", "A boycott you skip that works costs you Goodwill.", "Each muster costs " + R.MUSTER_FAVOR + " Favor, and while you push west Favor cannot rise."];
    return { favor: f.favor, rows: rows, next: f.next ? "Next: Favor " + f.next.at + " (" + num(f.next.gap) + " more). " + fill(f.next.text) + "." : "You have every step. Keep your standing.", costs: costs,
      how: "Favor rises when you obey (+" + num(R.STANCE_FAVOR[0]) + " a year), petition (+" + num(R.PETITION_FAVOR) + " each), pay your duties and sell Furs honestly (up to +" + num(f.furs.cap) + " a year), and fades by " + Math.round((1 - R.FAVOR_KEEP) * 100) + "% a year.",
      score: "Every 10 Favor is worth " + num(10 * R.LEGACY.favorAlways) + " points in your score, in every ending." };
  }
  function committeeTally() { var L = DolPlay.legal(); return L.committees || null; }

  // How many entries there are of each kind: handy for a test and for a quick look.
  function reasonsTable() { return { laws: LAWS, sectors: SECTOR_TEXT, other: OTHER, touches: TOUCHES }; }

  return { list: list, preview: preview, reasons: reasonsTable, events: events, jobName: jobName, plans: PLANS, meterRows: METER_ROWS, favorCard: favorCard, committeeTally: committeeTally };
})();

// ==== CHUNK 3: THE THREE LINES ON EVERY TILE (contract section 3) ===============================================================
// DolActions.facts(entry) -> { costs: [{ text, lack }], now: [{ text, bad }], toward: "", why: "" } for ANY entry: a law choice, an order,
// a building, an act, a swap, a power, a Council job or a Mission step. Cards, boards and town cards all draw these same three lines.
// Every number comes from the engine: the building yield formula, the rules tables, or a dry run of the year (DolPlay.effects).
(function () {
  "use strict";
  var A = DolActions;
  var KEY = { provisions: "food", cash: "cash", timber: "timber", furs: "furs", rum: "rum", imports: "imports" };
  var GOODS = ["food", "cash", "timber", "furs", "rum", "imports"];
  function rules() { return DolSim.rules; }
  function num(x) { var a = Math.abs(x); return a >= 10 ? String(Math.round(x)) : String(Math.round(x * 10) / 10); }
  function coinWord(x) { return Math.abs(x) >= 1 ? String(Math.round(x)) : num(x); }
  function name(k) { return DolPlay.goodName(k); }
  function cap(t) { return t ? t.charAt(0).toUpperCase() + t.slice(1) : t; }
  function join(list) { return list.length < 2 ? list.join("") : list.slice(0, -1).join(", ") + " and " + list[list.length - 1]; }
  function safe(fn, d) { try { var v = fn(); return v === undefined || v === null ? d : v; } catch (e) { return d; } }
  function labour() { var m = DolPlay.meters(), R = rules(); return Math.min(R.LABOUR_MAX, Math.max(R.LABOUR_MIN, Math.sqrt(m.people / 1000) / 10)); }

  // ---- 1. Deeds as plain sentences ("Make 2 swaps and build a trading house") -------------------------------------------------
  var HOUSE = { trading: "trading house", shipyards: "shipyard", mills: "mill", fisheries: "fishery", lumber: "lumber camp", farms: "farm", plantations: "plantation", schools: "school", militia: "militia green" };
  function deedSentence(parts) {
    return cap(join((parts || []).map(function (p) {
      if (p.kind === "swaps") return "make " + p.need + " swaps";
      if (p.kind === "routeYears") return "ship on your route for " + p.need + " years";
      var h = HOUSE[p.sector] || p.sector;
      return p.need <= 1 ? "build a " + h : "grow your " + h + " to level " + p.need;
    })));
  }
  function deedProgress(parts) {
    return (parts || []).map(function (p) {
      if (p.kind === "swaps") return p.have + " of " + p.need + " swaps";
      if (p.kind === "routeYears") return p.have + " of " + p.need + " years";
      if (p.kind === "stat" || p.kind === "coin" || p.kind === "ventures") return p.have + " of " + p.need + " " + p.word;
      if (p.kind === "act") return p.have >= 1 ? p.word + " in place" : "not yet " + p.word;
      var h = HOUSE[p.sector] || p.sector;
      return p.need <= 1 ? (p.have >= 1 ? h + " built" : "no " + h + " yet") : h + " level " + p.have + " of " + p.need;
    }).join(", ");
  }
  // One rung of a road (DolPlay.road(id).rungs[n]) -> the sentence for its deed. Order slot rungs say "Needs ...": turn it into "Do ...".
  function rungDeed(rg) {
    if (rg.parts && rg.parts.some(function (p) { return ["stat", "coin", "act", "ventures"].indexOf(p.kind) >= 0; })) {
      return "Needs " + rg.parts.map(function (p) {
        if (p.kind === "act") return p.word;
        if (p.kind === "level") return (HOUSE[p.sector] || p.sector) + " level " + p.need;
        return p.kind === "stat" && p.word.indexOf("swaps") < 0 && !/boycotts/.test(p.word) ? p.word + " " + p.need : p.need + " " + p.word;
      }).join(" and ");
    }
    if (rg.parts) return deedSentence(rg.parts);
    var d = String(rg.deed || "").replace(/^Needs /, "");
    return /Mission steps?$/.test(d) ? "Do " + d : /goal met$/.test(d) ? "Meet " + d.replace(/ met$/, "") : cap(d);
  }
  // The engine's "Price Letters (swaps (a venture counts as two) 1 of 2)" -> "Price Letters: 1 of 2 swaps".
  function tidyToward(t) {
    var s = t.replace(" (a venture counts as two)", ""), m = /^(.*?) \((.*?) (\d+) of (\d+)\)$/.exec(s);
    if (!m) return s;
    var word = m[2].replace(" with a slipway", "");
    if (word === "swaps" || word === "Mission steps" || /^years/.test(word)) return m[1] + ": " + m[3] + " of " + m[4] + " " + word;
    return m[1] + ": " + word + (+m[4] > 1 ? " level " + m[3] + " of " + m[4] : "");
  }

  // ---- 2. Is this entry already in the draft (or the law you have chosen)? -----------------------------------------------------
  function sameOrder(a, b) { return !!a && !!b && a.type === b.type && Object.keys(a).every(function (k) { return k === "cost" || k === "why" || k === "legal" || JSON.stringify(a[k]) === JSON.stringify(b[k]); }); }
  function lawNow(key) { var d = DolPlay.draft(), L = DolPlay.legal(); return d.pol && d.pol[key] != null ? d.pol[key] : L.policies[key] ? L.policies[key].current : ""; }
  function inDraft(e) {
    if (e.policy) return lawNow(e.policy.key) === e.policy.value;
    return DolPlay.draft().list.some(function (o) { return sameOrder(e.order, o); });
  }
  function oneOff(e) { var t = e.order && e.order.type; return !!t && t !== "invest" && t !== "power" && t !== "slot" && t !== "london"; }
  function rumUse(e) {
    var o = e.order || {};
    if (o.type === "muster") return "muster";
    if (o.type === "job") return rules().JOBS.some(function (j) { return j.id === o.job && j.kind === "muster"; }) ? "muster" : null;
    if (o.type === "recruit") return "recruit";
    if (o.type === "act" && o.act === "market") return "market";
    return null;
  }

  var PLAIN = { provisions: "food", cash: "cash", timber: "timber", furs: "furs", rum: "rum", imports: "imports" };
  // ---- 3. Costs -----------------------------------------------------------------------------------------------------------------
  function costsOf(e) {
    var out = [], push = function (text, lack, good, short) { out.push(good ? { text: text, lack: !!lack, good: good, short: short } : { text: text, lack: !!lack }); };
    if (e.policy) return [{ text: "Free: it is a law", lack: false }];
    var o = e.order || {}, c = e.cost || {}, m = DolPlay.meters(), chk = DolPlay.check(), mine = inDraft(e);
    // What this pick takes from the pot besides its Coin, and what has to be bought (or made at home in a boycott) because the storehouse lacks it.
    var pk = !mine && (o.type !== "invest") ? safe(function () { return DolPlay.pickCost(o); }, null) : null;
    var total = (c.total > 0 ? c.total : c.coin || 0) + (pk ? pk.buyCoin : 0), have = m.coin - (chk && chk.cost || 0) + (mine ? total : 0);
    var goods = {}; Object.keys(c.goods || {}).forEach(function (k) { if (c.goods[k] > 0) goods[k] = c.goods[k]; });
    if (o.type === "deal") { goods = {}; goods[KEY[o.give.good]] = o.give.amount; }
    var pv = safe(function () { return DolPlay.preview(); }, null), short = false;
    var goodRows = Object.keys(goods).map(function (k) {
      var g = pv && pv.ok ? pv.goods[k] : null, stock = g ? g.now - g.ordered + (mine ? goods[k] : 0) : 0;
      var lack = !!g && stock < goods[k] - 0.05; if (lack) short = true;
      return { text: num(goods[k]) + " " + name(k), lack: lack, good: k, short: num(goods[k]) };
    });
    var coin = c.coin || 0;
    if (coin > 0) push(coinWord(coin) + " Coin", total > have + 0.001 && !short);
    out = out.concat(goodRows);
    var takes = mine ? safe(function () { return DolPlay.pickGoods(o); }, {}) : pk ? pk.goods : {};
    Object.keys(takes).forEach(function (id) { var from = takes[id] - (pk && pk.buy[id] || 0); if (from > 0.01) push(num(from) + " " + name(PLAIN[id]), false, id, num(from)); });
    if (pk) Object.keys(pk.buy).forEach(function (id) { var how = pk.home && id === "imports" ? "homemade " : "buy "; push(how + num(pk.buy[id]) + " " + name(PLAIN[id]), true, id, how + num(pk.buy[id])); });
    if (pk && pk.buyCoin > 0) push("+" + coinWord(pk.buyCoin) + " Coin to buy it", total > have + 0.001);
    if (short && o.type !== "deal" && total > coin + 0.5) push(coinWord(total) + " Coin with buying", total > have + 0.001);
    if (c.goodwill) push(num(c.goodwill) + " Goodwill", m.goodwill < c.goodwill);
    if (c.favor) push(num(c.favor) + " Crown Favor", m.favor < c.favor);
    var use = rumUse(e), L = DolPlay.legal(), r = use && L.rum && L.rum[use];
    if (r) push(r.units + " more Rum" + (use === "market" ? " a year" : "") + " if you have it");
    // yearly upkeep
    var y = e.yieldNow;
    if (e.kind === "build") {
      var up = y ? y.upkeep : e.upkeep && e.upkeep.coin, used = y ? y.used : e.upkeep && e.upkeep.goods;
      if (up > 0) push(num(up) + " Coin a year");
      Object.keys(used || {}).forEach(function (k) { if (used[k] > 0) push(num(used[k]) + " " + name(k) + " a year"); });
    } else if (o.type === "act") {
      var a = rules().ACTS.filter(function (x) { return x.id === o.act; })[0];
      if (a && a.yearly && a.yearly.coin < 0) push(num(-a.yearly.coin * labour()) + " Coin a year");
    }
    if (e.swaps) push("replaces this year's " + e.swaps.map(function (x) { return x.type === "invest" ? (rules().SECTORS.filter(function (s) { return s.id === x.sector; })[0] || {}).name : x.type === "act" ? (rules().ACTS.filter(function (a) { return a.id === x.act; })[0] || {}).name : x.type === "power" ? "power" : x.type === "deal" ? "swap" : x.type === "aid" ? "gift" : x.type; }).join(", "));
    else if (!mine && safe(function () { return DolPlay.needsHand(o); }, false)) push("1 Extra hand");
    if (!out.length) push("Free");
    return out;
  }

  // ---- 4. Now ------------------------------------------------------------------------------------------------------------------
  var METERS = [["mood", "Contentment"], ["people", "people"], ["defense", "Defense"], ["patriot", "Patriot feeling"], ["influence", "Influence"], ["service", "Service"],
    ["goodwill", "Goodwill"], ["favor", "Crown Favor"], ["frontier", "Frontier Peace"], ["trust", "Native trust"], ["suspicion", "Crown Suspicion", true], ["prices", "Prices", true]];
  function sgn(v) { return (v > 0 ? "+" : "\u2212"); }
  // The difference between two snapshots as chips. skip = goods already listed under Costs.
  function diffChips(a, b, spent, skip, chips) {
    var coin = b.coin - a.coin + spent;
    if (Math.abs(coin) >= 1) chips.push({ text: sgn(coin) + coinWord(Math.abs(coin)) + " Coin this year", bad: coin < 0, score: "Wealth" });
    GOODS.forEach(function (k) {
      var made = b.goods[k].made - a.goods[k].made, end = b.goods[k].end - a.goods[k].end;
      if (Math.abs(made) >= 0.1) chips.push({ text: sgn(made) + num(Math.abs(made)) + " " + name(k) + " made", bad: made < 0 });
      else if (Math.abs(end) >= 0.1 && !skip[k]) chips.push({ text: sgn(end) + num(Math.abs(end)) + " " + name(k) + " in store", bad: end < 0 });
    });
    METERS.forEach(function (m) {
      var d = b[m[0]] - a[m[0]], big = m[0] === "people" ? 50 : 0.1;
      if (!(Math.abs(d) >= big) || (m[0] === "goodwill" && d < 0 && skip.goodwill) || (m[0] === "favor" && d < 0 && skip.favor)) return;
      var v = m[0] === "people" ? String(Math.round(Math.abs(d))) : num(Math.abs(d));
      chips.push({ text: m[0] === "people" ? sgn(d) + v + " people" : m[1] + " " + sgn(d) + v, bad: m[2] ? d > 0 : d < 0,
        score: d > 0 && m[0] === "influence" ? "Influence" : d > 0 && m[0] === "service" ? "Service" : d > 0 && m[0] === "people" ? "People" : "" });
    });
  }
  function nowOf(e) {
    var chips = [], add = function (text, bad, score) { chips.push({ text: text, bad: !!bad, score: score || "" }); };
    var o = e.order || {}, y = e.yieldNow;
    if (e.kind === "build" && y) {
      GOODS.forEach(function (k) { if (y.made[k] > 0.04) add("+" + num(y.made[k]) + " " + name(k) + " a year"); });
      if (y.coin > 0.04) add("+" + num(y.coin) + " Coin a year", false, "Wealth");
      var safeFx = safe(function () { return DolPlay.sectorYield(o.sector); }, null), fx = safeFx ? safeFx.effects : {};
      if (fx.defense > 0) add("Defense +" + num(fx.defense) + " a year");
      if (fx.patriot > 0) add("Patriot feeling +" + num(fx.patriot) + " a year");
      if (fx.growthPct > 0) add("People grow " + num(fx.growthPct) + "% faster", false, "People");
      if (fx.influence > 0) add("Influence +" + num(fx.influence), false, "Influence");
      if (e.welcome === false) add("Mood falls in this town", true);
    } else {
      var spent = e.cost && (e.cost.total > 0 ? e.cost.total : e.cost.coin) || 0, skip = { goodwill: e.cost && e.cost.goodwill, favor: e.cost && e.cost.favor };
      Object.keys(e.cost && e.cost.goods || {}).forEach(function (k) { if (e.cost.goods[k] > 0) skip[k] = true; });
      if (rumUse(e)) skip.rum = true;
      if (o.type === "invite" || (o.type === "recruit" && o.person)) add("Joins your Council");
      if (o.type === "recruit" && !o.person) add("A new leader");
      if (o.type === "mission") { var ms = safe(function () { return DolPlay.mission(); }, null); if (ms) add("Mission step " + Math.min(ms.needed, ms.done + 1) + " of " + ms.needed); }
      if (o.type === "deal") { var gk = KEY[o.get.good]; add("+" + num(o.get.amount) + " " + name(gk)); skip[gk] = true; skip[KEY[o.give.good]] = true; }
      if (e.gainNow > 0) add("+" + e.gainNow + " Coin now", false, "Wealth");
      if (e.policy && lawNow(e.policy.key) === e.policy.value && lawCurrent(e.policy.key) === e.policy.value) add("Your law now: no change");
      else if (o.type !== "power") {
        var fxd = safe(function () { return DolPlay.effects(e.policy ? { key: e.policy.key, value: e.policy.value } : o); }, null);
        if (fxd && fxd.ok) {
          var list = [];
          diffChips(fxd.without, fxd.with, o.type === "deal" || e.policy ? 0 : spent, skip, list);
          if (o.type === "deal") list = list.filter(function (c) { return !/ in store$| made$/.test(c.text); });
          if (e.gainNow > 0) list = list.filter(function (c) { return !/Coin this year$/.test(c.text); });
          chips = chips.concat(list);
        } else staticChips(e, add);
      }
    }
    if (!chips.length) add(e.policy ? "Nothing changes this year" : String((e.pros && e.pros[0]) || e.what || "A step along your own road").replace(/\.$/, ""));
    var good = chips.filter(function (c) { return !c.bad; }), bad = chips.filter(function (c) { return c.bad; });
    return good.slice(0, 4).concat(bad.slice(0, 3));
  }
  function lawCurrent(key) { var L = DolPlay.legal(); return L.policies[key] ? L.policies[key].current : ""; }
  // The engine would not take the order (so there is no dry run): the rules tables' own numbers for it.
  var FX_NAMES = { pat: "Patriot feeling", sus: "Crown Suspicion", fav: "Crown Favor", inf: "Influence", un: "Unity", con: "Contentment", def: "Defense", fp: "Frontier Peace", gw: "Goodwill", nt: "Native trust", pl: "Prices" };
  function staticChips(e, add) {
    var o = e.order || {}, src = o.type === "act" ? rules().ACTS.filter(function (x) { return x.id === o.act; })[0] : o.type === "job" ? rules().JOBS.filter(function (x) { return x.id === o.job; })[0] : null;
    if (!src) return;
    [[src.now || src.fx, ""], [src.yearly, " a year"]].forEach(function (pair) {
      var f = pair[0] || {};
      Object.keys(FX_NAMES).forEach(function (k) {
        if (!f[k] || (k === "gw" && f[k] < 0 && e.cost.goodwill) || (k === "fav" && f[k] < 0 && e.cost.favor)) return;
        add(FX_NAMES[k] + " " + sgn(f[k]) + num(Math.abs(f[k])) + pair[1], k === "sus" || k === "pl" ? f[k] > 0 : f[k] < 0);
      });
      if (f.popPct) add(sgn(f.popPct) + num(Math.abs(f.popPct)) + "% people" + pair[1], f.popPct < 0, f.popPct > 0 ? "People" : "");
      if (pair[1] && f.coin > 0) add("+" + num(f.coin * labour()) + " Coin a year", false, "Wealth");
    });
  }

  // ---- 5. Toward: one true thing, or nothing ---------------------------------------------------------------------------------
  var planMemo = { key: "", plans: [] };
  function plansNow() {
    var key = DolPlay.player() + "|" + DolPlay.year() + "|" + JSON.stringify(DolPlay.draft());
    if (planMemo.key !== key) planMemo = { key: key, plans: safe(function () { return DolPlay.plans(); }, []) };
    return planMemo.plans;
  }
  function stepFits(st, e) {
    var o = e.order || {}, p = e.policy || {};
    if (st.kind === "act") return o.type === "act" && o.act === st.act;
    if (st.kind === "care") return o.type === "act" && (o.act === "relief" || o.act === "market");
    if (st.kind === "resolves") return o.act === "resolves" || o.job === "mason-resolves" || o.job === "speak";
    if (st.kind === "boycotts") return p.key === "boycott" && p.value === "join";
    if (st.kind === "leaders") return o.type === "recruit";
    if (st.kind === "aid") return o.type === "aid" && o.to === "common";
    if (st.kind === "ventures") return o.type === "venture";
    if (st.kind === "trust") return o.act === "envoys";
    if (st.kind === "west") return p.key === "west" && p.value === "push";
    if (st.kind === "level" || st.kind === "newLevel") return o.type === "invest" && o.sector === st.sector;
    if (st.kind === "tradeLevels") return o.type === "invest" && ["fisheries", "shipyards", "mills", "trading"].indexOf(o.sector) >= 0;
    return false;
  }
  function planStep(e) {
    var tracks = rules().PLAN_TRACKS, now = plansNow(), hit = null;
    now.forEach(function (t, k) {
      t.steps.forEach(function (s, j) {
        var def = tracks[k].steps[j];
        if (!s.done && def && stepFits(def, e) && (!hit || (t.focus && !hit.focus))) hit = { focus: t.focus, text: t.name + " plan: " + s.name };
      });
    });
    return hit ? hit.text : "";
  }
  function nextBuilding(e) {
    var t = e.tier, o = e.order || {};
    if (!t || !t.nextName || o.type !== "invest") return "";
    var tier = rules().TIERS[o.sector][t.n];
    return tier ? t.nextName + " (level " + tier.levels[0] + ")" : "";
  }
  // THE "OPENS" LINE: which locked cards choosing this takes a step toward (DolPlay.opens), else the building's next stage.
  function opensWords(e) {
    var list = safe(function () { return DolPlay.opens(e); }, []);
    if (!list.length) return "";
    list = list.slice().sort(function (a, b) { return (b.done ? 1 : 0) - (a.done ? 1 : 0); });
    var k = list[0], words = k.done ? k.name + " (this opens it)" : "a step toward " + k.name + ", " + Math.floor(k.have) + " of " + k.need;
    return words + (list.length > 1 ? ", and " + (list.length - 1) + " more" : "");
  }
  function towardOf(e) {
    var o = e.order || {};
    var opens = opensWords(e); if (opens) return opens;
    var next = nextBuilding(e); if (next) return "toward " + next;
    return "nothing new";
  }

  // ---- 6. A power on the road, as an entry ------------------------------------------------------------------------------------
  function powerEntry(roadId, n) {
    var r = safe(function () { return DolPlay.road(roadId); }, null), rg = r && r.rungs[n];
    if (!rg) return null;
    var why = "";
    if (rg.owned) why = "Yours for good.";
    else if (rg.ordered) why = "";
    else if (!rg.next) why = "Buy " + r.rungs[n - 1].name + " first.";
    else if (!rg.met) why = "First: " + rungDeed(rg).toLowerCase() + ".";
    else if (!rg.legal) why = "Not now: " + (rg.why || "you cannot buy it") + ".";
    else { var can = safe(function () { return DolPlay.canAdd(roadId === "mission" ? { type: "slot" } : { type: "power", road: roadId }); }, { ok: true }); if (!can.ok && !rg.route) why = can.why; }
    return { id: "power:" + roadId + ":" + (n + 1), kind: "power", label: rg.name, what: rg.what, cost: { coin: rg.cost, goods: {}, total: rg.cost }, upkeep: { coin: 0, goods: {} },
      pros: [rg.what], cons: ["Costs " + coinWord(rg.cost) + " Coin, and Coin spent on a power does not count as Wealth."], touches: {}, goodFor: [], rung: rg, road: r, n: n,
      order: roadId === "mission" ? { type: "slot" } : { type: "power", road: roadId }, legal: !why, why: why };
  }
  function powerFacts(e) {
    var rg = e.rung, m = DolPlay.meters(), chk = DolPlay.check(), now = [];
    var costs = rg.owned ? [{ text: "Paid", lack: false }] : [{ text: coinWord(rg.cost) + " Coin", lack: !rg.ordered && rg.cost > m.coin - (chk && chk.cost || 0) + 0.001 }];
    if (!rg.owned && rg.today && rg.today.kind === "route" && rg.today.coin >= 1) now.push({ text: "About +" + Math.round(rg.today.coin) + " Coin a year", bad: false });
    if (!rg.owned && rg.today && rg.today.kind === "sight" && rg.today.coin >= 1) now.push({ text: "Waiting to sell is worth +" + Math.round(rg.today.coin) + " Coin", bad: false });
    now.push({ text: e.what.replace(/\.$/, ""), bad: false });
    var nx = e.road.rungs[e.n + 1];
    return { costs: costs, now: now, toward: nx ? nx.name + ", the next power" : "", why: e.why };
  }

  function facts(e) {
    if (e.kind === "power") return powerFacts(e);
    var mine = inDraft(e), why = "";
    if (e.legal === false && !mine) why = /^(Not now|Opens|First)/.test(e.why || "") ? e.why : "Not now: " + (e.why || "not allowed");
    var now = nowOf(e);
    return { costs: costsOf(e), now: now.map(function (c) { return { text: c.text, bad: c.bad }; }), toward: why ? "" : towardOf(e), why: why };
  }

  A.facts = facts; A.inDraft = inDraft; A.powerEntry = powerEntry; A.deedSentence = deedSentence; A.deedProgress = deedProgress; A.rungDeed = rungDeed; A.tidyToward = tidyToward;
})();
// ==== end of chunk 3 ==============================================================================================================

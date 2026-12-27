// DAWN OF LIBERTY: the advisor's script for Virginia. This file is DATA only (words and what to point at); the step
// engine that plays it lives in advisor.js. The order of this table IS the teaching order (see
// docs/decisions/2026-12-27-advisor-and-living-map.md, "What a year looks like").
//
// Each step:
//   id      a short name (used by ?tut=<id> for testing, and saved so the advisor remembers where you were)
//   year    the game year this step belongs to. A step waits until that year has begun.
//   say     the words: a plain string, or a function that gets { name, mr } (the advisor's full name, and "Mr. Surname")
//   target  what to spotlight: { tut: "tray" } (an element marked data-tut="tray"), { town: "norfolk" } (a town on the
//           map), { card: "town" } (whatever card is open), or null (no spotlight, bubble sits bottom-left)
//   wait    "next" (player presses Next) or a bus event name (the step finishes when that happens)
//   match   optional: the event data must contain these values (e.g. { id: "norfolk" })
//   canSkip optional: also show a Next button, so a "please do this" step can be skipped
//   showMe  optional: what the Show me button does for the player { goTown, openTown, openScreen, goLevel }
//   skipIf  optional: function returning true when the step has already happened (so it never hangs)
//
// Voice: a 1763 gentleman of Virginia talking to a new young leader. Short sentences, a little fun, never a lecture.
// Nothing about slavery or Native nations in this slice: the owner reviews that wording first.
var DolAdvisorScript = (function () {
  "use strict";

  // Pages that are already closed need no waiting: if the news card isn't on screen, skip that step.
  // "On screen" means really visible: the news card shares one hidden card layer that keeps existing after it closes, so
  // finding the element is not enough. A hidden element has no width.
  function onScreen(sel) {
    var n = document.querySelector(sel);
    return !!n && !n.hidden && n.offsetWidth > 0 && n.offsetHeight > 0;
  }
  function noGoalCard() { return typeof document !== "undefined" && !onScreen('.dolcard[data-kind="objectives"]'); }
  function noNewsCard() { return typeof document !== "undefined" && !onScreen('[data-tut="news-card"]'); }
  // Steps that point at something only on screen after the player does a thing: if it is not there, skip the step.
  function noTreasuryCard() { return typeof document !== "undefined" && !onScreen('[data-tut="treasury"]'); }
  function noProconToggle() { return typeof document !== "undefined" && !onScreen('[data-tut="procon"]'); }
  function noResourceBar() { return typeof document !== "undefined" && !onScreen('[data-tut="resources"]'); }
  function noChangedCard() { return typeof document !== "undefined" && !onScreen('[data-tut="changed-card"]'); }

  var steps = [
    // ---------------------------------------------------------------- 1763: the first year, thing by thing
    { id: "welcome", year: 1763, target: null, wait: "next",
      say: function (a) { return "Welcome, young leader! I am " + a.name + ". Your goal: make Virginia the colony history remembers best. In 1776 all thirteen colonies are ranked 1 to 13. You also help decide whether America declares independence, and that changes what counts most."; } },

    { id: "goal", year: 1763, target: { tut: "card" }, wait: "goal:close", skipIf: noGoalCard,
      say: "Read your Objectives: it is what you are playing for, and it has your colony, your rank, and how to play. Close it when you are ready. You can open it again any time from the badge on the left." },

    { id: "news", year: 1763, target: { tut: "news-card" }, wait: "news:close", skipIf: noNewsCard,
      say: "Each year starts with the news. Read it: it tells you what Britain wants this year. Close the card when you are ready." },

    { id: "coin", year: 1763, target: { tut: "coin" }, wait: "next",
      say: "This is your Coin, the money of your colony. Orders cost Coin, so spend it wisely. Next to it you can see the year. We start in 1763, and the road to independence is long." },

    { id: "resources", year: 1763, target: { tut: "resources" }, wait: "next", skipIf: noResourceBar,
      say: "Along the top are your goods: Food to feed your people, Timber to build, and more. The little arrows show whether each one rose or fell last year. Hover over one, or tap it, and it tells you where it comes from and where it goes." },

    { id: "treasury-open", year: 1763, target: { tut: "coin" }, wait: "card:open", match: { kind: "treasury" }, canSkip: true,
      say: "Money first. Click your Coin, here or on the top bar, to open the Treasury." },

    { id: "treasury", year: 1763, target: { tut: "treasury" }, wait: "card:close", match: { kind: "treasury" }, canSkip: true, skipIf: noTreasuryCard,
      say: "The Treasury shows this year line by line: taxes in, upkeep and orders out, and the Coin you will have left at the end. Change the tax law here and watch the numbers move. Close the card when you have looked." },

    { id: "standings", year: 1763, target: { tut: "standings" }, wait: "next",
      say: "This badge shows your place among the thirteen colonies if the game ended today. Click it any time to open your Objectives and see everyone's score." },

    { id: "colony", year: 1763, target: null, wait: "next",
      say: "And here is Virginia, all of it! Look at the little badges on the towns. Each badge shows something that town can do for you this year: a ship, a sheaf of wheat, a book. Not every town can do everything." },

    { id: "click-norfolk", year: 1763, target: { town: "norfolk" }, wait: "town:select", match: { id: "norfolk" },
      showMe: { goTown: "norfolk", openTown: "norfolk" },
      say: "Norfolk is our busiest port. Click it and let us see what it can do." },

    { id: "procon", year: 1763, target: { tut: "procon" }, wait: "procon:open", canSkip: true, skipIf: noProconToggle,
      say: "Before you choose, press Pros, Cons, Next year under a button. It tells you what you gain, what it costs you, and what changes next year. Every choice has a price somewhere." },

    { id: "first-order", year: 1763, target: { card: "town" }, wait: "order:add",
      showMe: { openTown: "norfolk" },
      say: "This is the town card. Under its story are the things you can do here this year. Pick something you can afford: Fisheries is a good start in a harbour town. Press its button to give the order." },

    { id: "tray", year: 1763, target: { tut: "tray" }, wait: "next",
      say: "See? Your order dropped into the Orders tray, like a card into your hand. You get 4 orders a year, so choose with care." },

    { id: "second-order", year: 1763, target: { tut: "tray" }, wait: "order:add", canSkip: true,
      say: "You have room for more. Try a different kind of order in another town, such as cutting lumber or building a mill in Fredericksburg, if you can afford it. You can only give each kind of order once a year. Or press Next to move on." },

    { id: "council", year: 1763, target: { tut: "council" }, wait: "person:select",
      say: "These faces are your Council, the people who help you. I am one of them. Click a portrait to meet someone." },

    { id: "council-help", year: 1763, target: { card: "person" }, wait: "next",
      say: "Every person is good at something: the frontier, trade, schools. Inviting a new person to your Council costs one of your orders, so invite someone whose help you really need." },

    { id: "assembly", year: 1763, target: { tut: "assembly-btn" }, wait: "screen:open", match: { id: "assembly" },
      showMe: { openScreen: "assembly" },
      say: "Now the Assembly. This is where you make your laws for the year. Press the button to look." },

    { id: "pick-law", year: 1763, target: null, wait: "policy:set", canSkip: true,
      showMe: { openScreen: "assembly" },
      say: "Pick a law. Laws cost no Coin, but I will tell you a secret: every choice has a price somewhere else." },

    { id: "letters", year: 1763, target: { tut: "letters-btn" }, wait: "screen:open", match: { id: "letters" },
      showMe: { openScreen: "letters" },
      say: "Letters from London! They tell you how Britain feels and what Parliament is planning. The Forecast shows whether the colonies are heading toward independence. Watch it. Open it now." },

    { id: "zoom", year: 1763, target: { tut: "zoom-3" }, wait: "level:change", match: { level: 3 }, canSkip: true,
      showMe: { goTown: "norfolk", goLevel: 3 },
      say: "One more trick. Zoom all the way in on Norfolk and you can walk its streets. What you build shows up there. Or press Next to skip." },

    { id: "end-year", year: 1763, target: { tut: "end-year" }, wait: "year:done",
      say: "Ready? Then end the year. Every colony has chosen, and now all thirteen play out together. Press the button and watch." },

    { id: "changed", year: 1763, target: { tut: "changed-card" }, wait: "changed:close", skipIf: noChangedCard,
      say: "And here is what happened! Your town grew where you built. Where you build is where you grow. Close the card to start the next year." },

    // ---------------------------------------------------------------- 1764: the Sugar Act, the Mission, Letters
    { id: "y64-news", year: 1764, target: { tut: "news-card" }, wait: "news:close", skipIf: noNewsCard,
      say: "1764, and Parliament wants money. This is the Sugar Act, a tax on goods our merchants bring in. Read the card, then close it." },

    { id: "y64-mission", year: 1764, target: { tut: "mission-slot" }, wait: "next",
      say: "See this special slot beside your orders? It is the Mission slot, for one bigger errand each year. Think of it as your one great project." },

    { id: "y64-letters", year: 1764, target: { tut: "letters-btn" }, wait: "screen:open", match: { id: "letters" },
      showMe: { openScreen: "letters" },
      say: "With taxes in the air, check your Letters from London again. See how Britain's mood has changed?" },

    { id: "y64-end", year: 1764, target: { tut: "end-year" }, wait: "year:done",
      say: "Make your orders, set your laws, and end the year when you are ready." },

    { id: "y64-changed", year: 1764, target: { tut: "changed-card" }, wait: "changed:close", skipIf: noChangedCard,
      say: "Here is how the year went. Read it, then close the card." },

    // ---------------------------------------------------------------- 1765: the Stamp Act, the big dilemma
    { id: "y65-news", year: 1765, target: { tut: "news-card" }, wait: "news:close", skipIf: noNewsCard,
      say: "1765. The Stamp Act. This is a big one, so read the card slowly." },

    { id: "y65-boycott", year: 1765, target: { tut: "assembly-btn" }, wait: "policy:set", canSkip: true,
      showMe: { openScreen: "assembly" },
      say: "Now the real puzzle. The Assembly can choose to boycott British goods. A boycott only works if everybody does it, and it costs the colonies that join. So every colony is tempted to stay out and let the others pay. What will you do? Open the Assembly and choose." },

    { id: "y65-henry", year: 1765, target: { tut: "council" }, wait: "next",
      // verify: Patrick Henry becomes available to invite in 1765 (the plan says so; people.js and the history check decide)
      say: "One more thing. Someone new can join your Council this year: Patrick Henry. Hard times bring out fiery speakers. Click his portrait or invite him if you like." },

    { id: "y65-end", year: 1765, target: { tut: "end-year" }, wait: "year:done",
      say: "When you have chosen, end the year." },

    { id: "y65-changed", year: 1765, target: { tut: "changed-card" }, wait: "changed:close", skipIf: noChangedCard,
      say: "Let us see how your choices played out. Close the card when you are done." }
  ];

  // ------------------------------------------------------------------ 1766 to 1775: one short tip a year
  // Each is a nudge for the year's big event or a plain strategy hint. Dates marked "verify" are from memory and wait for the
  // history check before the owner relies on them.
  var tips = {
    1766: "A new year. Tempers are still warm after the Stamp Act. Look at the Forecast in your Letters, and check your standing badge to see how Virginia ranks.", // verify: Stamp Act repealed in 1766
    1767: "More taxes may be coming from London. Keep some Coin in your chest, because surprises cost money.", // verify: Townshend duties 1767
    1768: "Remember your Council. A person you invited last year is working for you now. Have you invited anyone new?",
    1769: "Hint: a few good orders beat many scattered ones. Build where a town is strong already. Then click your standing badge to see if it helped.",
    1770: "Trouble is stirring in the cities. A calm colony grows faster, so watch your laws.", // verify: Boston Massacre 1770
    1771: "A quiet year can be a good year to build. Try a school or a mill.",
    1772: "Check your Letters. Britain's mood tells you how far you can push.",
    1773: "Tea is the talk of the ports. Look at the news card carefully this year.", // verify: Tea Act 1773
    1774: "The colonies are drawing together. Look at the Forecast, because friends matter now.", // verify: First Continental Congress 1774
    1775: "This is the last year before the great choice. Check your standing, then spend your Coin and your orders on what matters most."
  };
  var tipYears = Object.keys(tips).map(Number).sort();
  tipYears.forEach(function (y) {
    steps.push({ id: "tip-" + y, year: y, target: null, wait: "next", tip: true, say: tips[y] });
  });

  // A friendly line for the "tip" button when there is no step waiting (before the year has begun, or after the last).
  var generalTip = "Ask me any time. Press Show me when I point at something, and I will do it for you. Press Turn me off if you would rather play alone.";

  return { steps: steps, tips: tips, generalTip: generalTip };
})();

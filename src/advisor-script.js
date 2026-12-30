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
  // Steps that point at something only on screen after the player does a thing: if it is not there, skip the step.
  function noTreasuryCard() { return typeof document !== "undefined" && !onScreen('[data-tut="treasury"]'); }
  function noProconToggle() { return typeof document !== "undefined" && !onScreen('[data-tut="procon"]'); }
  // True when the town card is already open (so "click Norfolk" has already happened).
  function townCardOpen() { return typeof document !== "undefined" && onScreen('.dolcard[data-kind="town"]'); }
  function draftHasOrder() { try { return DolPlay.draft().list.length > 0; } catch (e) { return false; } }
  function noResourceBar() { return typeof document !== "undefined" && !onScreen('[data-tut="resources"]'); }
  function noComingSoon() { return typeof document !== "undefined" && !onScreen('[data-tut="coming-soon"]'); }
  function noChangedCard() { return typeof document !== "undefined" && !onScreen('[data-tut="changed-card"]'); }

  // The opening note and each year's news are letters (letters.js); these steps wait until they are read. In order: an offer of a tour, the tour (one short step per part of the desk), then the
  // first year played by hand. Tour steps carry tour:true: the engine ignores what the player does while one is showing
  // (Show me opens things itself), closes whatever Show me opened before the next step, and lets a replay start any year.
  // `or` on a target is the fallback to ring while the thing Show me opens is not on screen yet.
  // The first three are the introduction every new game starts with. any: told to every colony (a colony without a named
  // advisor hears it from its Clerk). plain: only for those colonies. All other steps need the named advisor (Virginia's).
  function noSealedLetter() { return typeof DolLetters !== "undefined" && DolLetters.unread() === 0; }
  var steps = [
    { id: "intro-win", year: 1763, any: true, target: null, wait: "next",
      say: function (p) { return "Good day! I am " + (p.name === "Your Clerk" ? "the Clerk of your Assembly" : p.name) + ". You lead " + p.colony + ". In 1776 the colonies vote and all thirteen are ranked: finish first!"; } },

    { id: "intro-letter", year: 1763, any: true, target: { sel: "#mailbox .envelope.unread", or: { sel: "#mailbox .envelope" } }, wait: "news:close", canSkip: true,
      skipIf: noSealedLetter, showMe: { openLetter: "news:1763" },
      say: "Each year you read the news, give your orders and press End the year. Then all thirteen colonies play that year together. Start here: open the sealed letter on the right." },

    { id: "intro-go", year: 1763, any: true, plain: true, target: { sel: ".tdesks" }, wait: "next",
      say: "Then click a town on the map to build there, or open a desk below to set your laws. When you are ready, End the year." },

    { id: "tour-offer", year: 1763, target: null, wait: "next",
      say: "Shall I show you around your desk? It takes about two minutes, and I will point at everything.",
      choices: [{ label: "Show me around", go: "next" }, { label: "Skip the tour", go: "first-year" }] },

    // ---------------------------------------------------------------- the tour
    { id: "resources", year: 1763, tour: true, target: { tut: "resources" }, wait: "next", showMe: { openCard: "storehouse" },
      say: "These are your goods. Food feeds your people. Timber builds things. Tobacco sells for Coin. Imported Goods are needed for schools and for comfort. Tap one to see where it comes from, or press Show me to open the Treasury, where your Storehouse is." },

    { id: "treasury", year: 1763, tour: true, target: { tut: "treasury", or: { tut: "coin" } }, wait: "next", showMe: { openCard: "treasury" },
      say: "This is your Treasury. Coin comes in from taxes and sales, and goes out for upkeep and orders. Press Show me to see this year line by line." },

    { id: "standings", year: 1763, tour: true, target: { tut: "standings" }, wait: "next", showMe: { openCard: "overview" },
      say: "This badge opens your Overview: your rank once the first year is played, your secret Mission, and how to play. Press it any time." },

    { id: "mat", year: 1763, tour: true, target: { tut: "mat", or: { tut: "mat-button" } }, wait: "next", showMe: { openMat: true },
      say: "This is your Player mat. It holds three small goals for the year, each worth a star, and six ways to play, each a track you fill by what you do. When you wonder what to do next, open it: it tells you." },

    { id: "council", year: 1763, tour: true, target: { tut: "council" }, wait: "next",
      say: "These faces are your Council: the people who help you. I am one of them. Each can do things for you. Tap a face to meet them." },

    { id: "zoom", year: 1763, tour: true, target: { sel: ".zoomgroup" }, wait: "next", showMe: { goLevel: 1 }, after: { goLevel: 2 },
      say: "Three zoom levels: all the colonies, your own colony, and one town up close. Press Show me to see all thirteen. I will take you back." },

    { id: "tour-badges", year: 1763, tour: true, target: { town: "norfolk" }, wait: "next",
      say: "Each of our towns wears a face showing its mood. Hover over a face, or tap it, to see what can be built there. Click the town to fly in." },

    { id: "tour-mood", year: 1763, tour: true, target: { tut: "town-mood" }, wait: "next", showMe: { openTown: "norfolk" },
      say: "A town's face shows its mood. Green means happy, yellow means uneasy, red means angry. The card tells you why, so you can fix it." },

    { id: "tour-tray", year: 1763, tour: true, target: { tut: "tray" }, wait: "next",
      say: "This is your Orders tray: your plans for the year. Every order you add costs Coin, and you will see your Coin count down." },

    { id: "desks", year: 1763, tour: true, target: { sel: ".tdesks" }, wait: "next",
      say: "These eight buttons are the places you can go: Treasury, Trade and Works, The People, The Assembly, Letters, Militia, Frontier and your Secret Mission. Every choice you can make lives in one of them, and I will tell you my pick." },

    { id: "desk-treasury", year: 1763, tour: true, target: { tut: "desk-treasury" }, wait: "next", showMe: { openScreen: "desk-treasury" },
      say: "The Treasury holds your Storehouse, your taxes and your money. Low taxes keep people happy; high taxes fill the chest. Press Show me." },

    { id: "desk-trade", year: 1763, tour: true, target: { tut: "desk-trade" }, wait: "next", showMe: { openScreen: "ledger" },
      say: "Trade and Works is where you build: farms, fisheries, mills and ships, town by town, plus the rules for shipping your goods." },

    { id: "assembly", year: 1763, tour: true, target: { tut: "desk-assembly" }, wait: "next", showMe: { openScreen: "assembly" },
      say: "The Assembly decides how we answer Britain, and whether to boycott. Laws are free to set, but every law has a price somewhere else." },

    { id: "letters", year: 1763, tour: true, target: { tut: "desk-letters" }, wait: "next", showMe: { openScreen: "letters" },
      say: "Letters tell you how Britain feels and where the colonies are heading, and it is where you write back: petitions and aid to other colonies. Read before you push your luck." },

    { id: "desk-others", year: 1763, tour: true, target: { sel: ".tdesks" }, wait: "next",
      say: "The People, Militia, Frontier and Secret Mission places work the same way." },

    { id: "tour-procon", year: 1763, tour: true, target: { tut: "procon", or: { tut: "tray" } }, wait: "next", showMe: { openTown: "norfolk" },
      say: "Under every button there is a fold-out called Pros, Cons, Next year. Open it before you choose: it shows what you gain, what it costs, and what changes next year. The little icons on a button show what it touches: Coin, goods, People, Mood, Britain, Unity and the Frontier. Green means better, red means worse." },

    { id: "tour-end", year: 1763, tour: true, target: { tut: "end-year" }, wait: "next",
      say: "When you are ready, End the year. All thirteen colonies play out their year together. That is the whole desk! Now let us play your first year." },

    // ---------------------------------------------------------------- the first year, by hand
    { id: "first-year", year: 1763, target: null, wait: "next",
      say: "Here is how a year goes: pick a town, build something, choose a law, then end the year. I will be right beside you." },

    { id: "click-norfolk", year: 1763, target: { town: "norfolk" }, wait: "town:select", match: { id: "norfolk" }, skipIf: townCardOpen,
      showMe: { goTown: "norfolk", openTown: "norfolk" },
      say: "Norfolk is our busiest port. Click it to fly in and see what it can do." },

    { id: "procon", year: 1763, target: { tut: "procon" }, wait: "procon:open", canSkip: true, skipIf: function () { return noProconToggle() || draftHasOrder(); },
      say: "Press Pros, Cons, Next year under a button before you choose. Look before you leap!" },

    { id: "first-order", year: 1763, target: { card: "town" }, wait: "order:add", skipIf: draftHasOrder,
      showMe: { openTown: "norfolk" },
      say: "Now build something you can afford. In a harbour town like Norfolk, fishing boats add Food and a little Coin. Press a building's button to give the order, and read the Pros and Cons first." },

    { id: "tray", year: 1763, target: { tut: "tray" }, wait: "next",
      say: "See? Your order dropped into the Orders tray, and your Coin went down. Build as much as you can pay for; other orders need a slot, and Secret Mission steps earn you the right to buy more slots." },

    { id: "grow", year: 1763, target: { tut: "coming-soon" }, wait: "next", skipIf: noComingSoon,
      say: "Build the same thing again and it grows into something bigger. Some things unlock only after others: look at the pips under a button, or the Coming soon list, to see what to build next." },

    { id: "second-order", year: 1763, target: { tut: "tray" }, wait: "order:add", canSkip: true,
      say: "You may give another order, in another town if you like. Or press Next to move on." },

    { id: "pick-law", year: 1763, target: { tut: "desk-assembly" }, wait: "policy:set", canSkip: true,
      showMe: { openScreen: "assembly" },
      say: "Now pick a law in the Assembly. Laws cost no Coin, but every one has a price somewhere else." },

    { id: "end-year", year: 1763, target: { tut: "end-year" }, wait: "year:done",
      say: "Ready? End the year. Every colony has chosen, and now all thirteen play out together." },

    { id: "changed", year: 1763, target: { tut: "changed-card" }, wait: "changed:close", skipIf: noChangedCard,
      say: "Here is what happened! Look at your rank: did it go up or down? Close the card to start 1764. From now on I will give you my advice each year." },

    // ---------------------------------------------------------------- 1764: the Sugar Act, the Mission, Letters
    { id: "y64-mission", year: 1764, target: { tut: "tray-slot" }, wait: "next",
      say: "You have a secret Mission: one step a year, and each step uses one of your order slots. Think of it as your one great project." },

    { id: "y64-letters", year: 1764, target: { tut: "desk-letters" }, wait: "screen:open", match: { id: "letters" },
      showMe: { openScreen: "letters" },
      say: "With taxes in the air, check your Letters desk again. See how Britain's mood has changed?" },

    { id: "y64-end", year: 1764, target: { tut: "end-year" }, wait: "year:done",
      say: "Make your orders, set your laws, and end the year when you are ready." },

    { id: "y64-changed", year: 1764, target: { tut: "changed-card" }, wait: "changed:close", skipIf: noChangedCard,
      say: "Here is how the year went. Read it, then close the card." },

    // ---------------------------------------------------------------- 1765: the Stamp Act, the big dilemma
    { id: "y65-boycott", year: 1765, target: { tut: "desk-assembly" }, wait: "policy:set", canSkip: true,
      showMe: { openScreen: "assembly" },
      say: "Now the real puzzle. The Assembly can choose to boycott British goods. A boycott only works if everybody does it, and it costs the colonies that join. So every colony is tempted to stay out and let the others pay. What will you do? Open the Assembly desk and choose." },

    { id: "y65-henry", year: 1765, target: { tut: "council" }, wait: "next",
      // verify: Patrick Henry becomes available to invite in 1765 (the plan says so; people.js and the history check decide)
      say: "One more thing. Someone new can join your Council this year: Patrick Henry. Hard times bring out fiery speakers. Click his portrait or invite him if you like." },

    { id: "y65-end", year: 1765, target: { tut: "end-year" }, wait: "year:done",
      say: "When you have chosen, end the year." },

    { id: "y65-changed", year: 1765, target: { tut: "changed-card" }, wait: "changed:close", skipIf: noChangedCard,
      say: "Let us see how your choices played out. Close the card when you are done." }
  ];

  // What the advisor says at the foot of a year's news letter (instead of a bubble over it).
  var letterLines = {
    1763: "Each year begins with the news. It tells you what Britain wants this year.",
    1764: "Parliament wants money. This is the Sugar Act, a tax on goods our merchants bring in.",
    1765: "The Stamp Act. This is a big one, so read it slowly."
  };

  // ------------------------------------------------------------------ 1766 to 1775: one short tip a year
  // Each is a nudge for the year's big event or a plain strategy hint. Dates marked "verify" are from memory and wait for the
  // history check before the owner relies on them.
  var tips = {
    1766: "A new year. Tempers are still warm after the Stamp Act. Look at the Forecast in your Letters, and check your standing badge to see how Virginia ranks.", // verify: Stamp Act repealed in 1766
    1767: "More taxes may be coming from London. Keep some Coin in your chest, because surprises cost money.", // verify: Townshend duties 1767
    1768: "Remember your Council. Every leader you invite adds to your Influence and your Patriot feeling. Have you invited anyone new?",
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

  // Steps that were removed or renamed in earlier versions: a saved game pointing at one resumes at its replacement.
  var aliases = { welcome: "tour-offer", goal: "tour-offer", news: "tour-offer", "y64-news": "y64-mission", "y65-news": "y65-boycott", storehouse: "resources", "tour-ledger": "desk-trade", coin: "resources", "treasury-open": "treasury", colony: "tour-badges", "council-help": "council" };

  return { steps: steps, tips: tips, generalTip: generalTip, letterLines: letterLines, aliases: aliases };
})();

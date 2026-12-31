// DAWN OF LIBERTY: the words of each year's letter from London. DATA only; cards.js draws it as a scroll.
// Every year has: title, news (the news in short), means (what it means for the colony), actions (one to three buttons,
// each opening a desk and, where it is a law, lighting up that choice) and story ("The true story", folded away).
// The news and the meaning must match what the rules really do that year (sim.js resolveYear, rules-data.js);
// tools/tests/letter-words.js checks the parts and the targets. A field is words, or a function of what is true now (ctx):
//   c (colony name), cash (its cash crop), west (has a western frontier), def (Defense now),
//   worked (an earlier boycott worked: 1766 and 1770), stampOn (the Stamp Act still stands), law { west, stance, ... }
// HISTORY: the "story" lines are from general knowledge and are marked [verify] until the source check.
var DolLetterWords = (function () {
  "use strict";
  function act(label, why, desk, law, option) { return { label: label, why: why, desk: desk, law: law ? [law, option] : null }; }

  var join = function (why) { return act("Join the boycott", why, "assembly", "boycott", "join"); };
  var obey = function (why) { return act("Obey", why, "assembly", "stance", "comply"); };
  var ask = function (why) { return act("Ask politely", why, "assembly", "stance", "petition"); };
  var defy = function (why) { return act("Defy", why, "assembly", "stance", "defy"); };
  var build = function (why) { return act("Build in your towns", why, "trade"); };
  var store = function (why) { return act("Store your Imported Goods", why, "treasury", "hold_imports", "keep"); };

  var YEARS = {
    1763: {
      title: "The King draws a line in the west",
      news: "The King's government has drawn a line along the western mountains. Settling west of it angers Britain.",
      means: function (x) {
        if (!x.west) return x.c + " has no western frontier to speak of, so this changes little for you. Your law keeps to the Line.";
        if (x.law.west === "push") return "You have chosen to settle past the Line: land Coin and families come in, London grows suspicious, the west is less safe and Defense slips.";
        return x.c + " keeps to the Line unless you say otherwise. Settling past it brings land Coin and new families every year, but London grows suspicious, the west gets less safe and Defense slips.";
      },
      actions: [
        act("Keep to the Line", "No new trouble with London and a safer west. It is your law unless you change it.", "frontier", "west", "honour"),
        act("Settle past it", "More land Coin and families. More Suspicion, and the King's Favor cannot rise.", "frontier", "west", "push")
      ],
      story: "In 1763 a long war with France ended and Britain gained much land. That October King George III told colonists not to settle west of the Appalachian Mountains, hoping to avoid new and costly fighting. Many colonists, and people who hoped to sell western land, disliked it." // [verify]
    },
    1764: {
      title: "The Sugar Act: London wants money",
      news: "Parliament has passed new duties. Britain now takes a bigger share of what the colonies ship, rum included.",
      means: function (x) { return "From this year Britain takes a little more of your " + x.cash + ", Timber, Furs and Rum. Your people are a bit less content and a bit more restless."; },
      actions: [
        ask("A middle road. Obey wins the King's Favor; Defy stirs Patriot feeling and Suspicion."),
        act("Smuggle a little", "Goods that slip past pay no duty and sell for more. Customs may seize some, and London notices.", "trade", "trade", "smuggleLittle")
      ],
      story: "The Sugar Act of 1764 cut the tax on molasses from foreign islands but set out to really collect it, and added duties on other goods. Britain had large debts from the war." // [verify]
    },
    1765: {
      title: "The Stamp Act: a tax on paper",
      news: "Printed paper must now carry a tax stamp. A boycott of British goods is called, and a Stamp Act Congress meets.",
      means: function (x) { return x.c + " pays Coin every year the Act stands, and your people grow less content. The boycott works only if 7 of the 13 colonies join; then the Act is repealed next year."; },
      actions: [
        join("Service, Goodwill and a chance to end the tax. You lose trade Coin and cannot buy Imported Goods."),
        ask("Or Defy. Either one sends you to the Congress, for Service and Influence.")
      ],
      story: "The Stamp Act taxed newspapers, legal papers and even playing cards. Nine colonies sent delegates to the Stamp Act Congress in New York, and many merchants agreed not to import British goods." // [verify]
    },
    1766: {
      title: "Parliament decides about the stamps",
      news: function (x) { return x.worked ? "The boycott worked. Parliament is taking the Stamp Act back." : "Too few colonies joined the boycott, so Parliament is holding firm."; },
      means: function (x) { return x.worked ? "No more stamp tax, starting this year. The Sugar Act stays, and no boycott is called." : x.c + " pays the stamp tax this year and next; it fades away in 1768. No boycott is called this year."; },
      actions: [
        build("A year without a boycott is a good year to build."),
        ask("Set how you answer the King this year.")
      ],
      story: "Parliament repealed the Stamp Act in March 1766. On the same day it passed the Declaratory Act, saying it could still make laws for the colonies in all cases." // [verify]
    },
    1767: {
      title: "The Townshend duties",
      news: function (x) { return "Parliament taxes goods the colonies bring in and sends more customs officers. A boycott is called." + (x.stampOn ? " The Stamp Act still stands too." : ""); },
      means: "Imported Goods you buy cost a quarter more, Britain takes a bigger share of what you ship, and customs catch more smugglers. A colony whose Suspicion is very high can have its Assembly shut.",
      actions: [
        join("One boycott that works in 1767, 1768 or 1769 gets most of these duties repealed."),
        build("Trading houses bring in Imported Goods, so you have to buy less."),
        obey("Cools London's Suspicion. Defy heats it.")
      ],
      story: "The Townshend Acts of 1767 taxed glass, lead, paint, paper and tea coming into the colonies, and set up a Board of Customs in Boston." // [verify]
    },
    1768: {
      title: "A second call to boycott",
      news: function (x) { return "The Townshend duties stand, and a boycott is called again." + (x.stampOn ? " The Stamp Act quietly fades away this year." : ""); },
      means: "A boycott that 7 colonies join, in 1767, 1768 or 1769, gets most of the duties repealed in 1770. Joining costs trade Coin, and you cannot buy Imported Goods.",
      actions: [
        join("Service, Goodwill and pressure on Parliament."),
        store("A boycott is called again next year: what you keep carries you through.")
      ],
      story: "In 1768 Boston merchants agreed to stop importing many British goods, and other ports followed. British soldiers landed in Boston that autumn." // [verify]
    },
    1769: {
      title: "The last boycott before the decision",
      news: "The boycott is called a third time. Parliament will judge the duties next year.",
      means: "If any boycott of 1767, 1768 or 1769 reached 7 colonies, most of the duties end in 1770. If not, they stay.",
      actions: [
        join("This is the last chance to count."),
        ask("A calm answer keeps your Suspicion low.")
      ],
      story: "In 1769 Virginia's governor sent the House of Burgesses home. Members met at a tavern anyway and agreed not to import taxed goods." // [verify]
    },
    1770: {
      title: "Parliament decides about the duties",
      news: function (x) { return x.worked ? "The boycott worked: most of the Townshend duties are repealed. The tax on tea stays." : "No boycott reached 7 colonies, so the Townshend duties stay."; },
      means: function (x) { return x.worked ? "Britain takes less of your goods, and Imported Goods cost the usual price again. No boycott is called." : "Imported Goods still cost more and customs stay watchful. No boycott is called this year."; },
      actions: [
        build("A year without a boycott: a good time to grow."),
        ask("Set how you answer the King this year.")
      ],
      story: "In March 1770 British soldiers fired into a crowd in Boston. In April Parliament repealed most of the Townshend duties but kept the tax on tea." // [verify]
    },
    1771: {
      title: "A quiet year",
      news: "No new Act from Parliament this year.",
      means: "The old Acts stay in force, and no boycott is called. It is a year to build and to fill your storehouse.",
      actions: [
        build("Bigger towns and more goods count at the end."),
        store("Trouble may come again."),
        act("Look to your Militia", "A colony that is weak when fighting comes suffers.", "militia")
      ],
      story: "1771 was calmer than the years before it, and trade with Britain picked up again." // [verify]
    },
    1772: {
      title: "The colonies start writing to each other",
      news: "A quiet year in Parliament. The colonies can now form Committees of Correspondence to share news.",
      means: "A Committee costs a little Coin to start and to keep. It adds Influence and Unity, and draws some Suspicion.",
      actions: [
        act("Form a Committee", "Find it on the Assembly desk.", "assembly"),
        build("No boycott this year: keep growing.")
      ],
      story: "In November 1772 Boston formed a Committee of Correspondence to write to other towns. In 1773 Virginia's assembly formed one to write to other colonies." // [verify]
    },
    1773: {
      title: "The Tea Act",
      news: "Britain offers cheap tea with the tax still on it. Each colony must choose.",
      means: function (x) { return "Obey, and the cheap tea pays " + x.c + " Coin and wins the King's Favor. Defy, and Patriot feeling jumps, but so does London's Suspicion."; },
      actions: [
        obey("Coin from the tea and more Favor."),
        ask("Neither the reward nor the risk."),
        defy("A big rise in Patriot feeling and in Suspicion.")
      ],
      story: "The Tea Act let the East India Company sell tea cheaply, tax included. In December 1773 colonists in Boston dumped chests of tea into the harbour." // [verify]
    },
    1774: {
      title: "Britain strikes back",
      news: "The Coercive (Intolerable) Acts punish the most defiant colony and send more troops. A boycott is called and the First Continental Congress meets.",
      means: function (x) { return "If " + x.c + " ends this year with the highest Suspicion of all, London shuts your government. Everywhere, Patriot feeling and Unity rise."; },
      actions: [
        join("Stand with the others: Service and Goodwill."),
        ask("Go to the Congress without raising much Suspicion."),
        obey("Lowers your Suspicion, but you miss the Congress.")
      ],
      story: "After the tea was dumped, Parliament closed the port of Boston and cut back Massachusetts' self-government. Twelve colonies sent delegates to the First Continental Congress in Philadelphia." // [verify]
    },
    1775: {
      title: "Fighting begins",
      news: "Shots have been fired. A boycott is called and the Second Continental Congress meets.",
      means: function (x) { return "If " + x.c + "'s Defense is under 32 (yours is " + Math.round(x.def) + "), you lose people and Contentment. Any trade route to Britain closes. This is the last year before the vote."; },
      actions: [
        act("Raise your Militia", "A muster helps at once. New militia buildings help from next year.", "militia"),
        join("Service and Goodwill, one last time."),
        ask("Or Defy: either one sends you to the Congress.")
      ],
      story: "Fighting broke out at Lexington and Concord in April 1775. The Second Continental Congress met in Philadelphia and chose George Washington to lead the army." // [verify]
    }
  };

  // One year's letter with every field turned into words. Returns null for a year with no letter.
  function get(year, ctx) {
    var y = YEARS[year];
    if (!y) return null;
    var say = function (v) { return typeof v === "function" ? v(ctx) : v; };
    return { title: say(y.title), news: say(y.news), means: say(y.means), actions: y.actions, story: y.story };
  }
  return { YEARS: YEARS, get: get };
})();

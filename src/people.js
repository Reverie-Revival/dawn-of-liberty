// DAWN OF LIBERTY: the people. Data only (no drawing, no page elements): who they are, when they were active, which
// town they belong to, and the portrait spec the painter (src/portraits.js) uses to draw their face.
//
// Facts come from docs/history/virginia-1763.md (sourced; the bracket numbers in comments are its Sources list).
// checked:true means the file confirms the facts in that person's text with a source.
// Fictional people are invented (they make no historical claims), so they carry checked:true and a "Fictional" ribbon
// on their card. Nothing about slavery or Native nations is written here: the owner reviews that wording first, so
// those people's cards stay with their public roles.
//
// start:true marks the figures who begin on the Council beside the advisor (the fairness rule: advisor plus two real
// figures active in 1763). Fields (see the slice 3a contract, section 4): id, name, colony, kind ("real" | "fictional"), role, from, to (the
// years the person is around), town (a map town id), help (what kind of order they are good at), bio (two sentences),
// dyk ("did you know"), portrait (spec for DolPortraits), checked. Extra: crown:true marks a person who works for
// the King, not for your colony: they get a card but can never be invited to your Council.
var DolPeople = (function () {
  "use strict";

  // ---- 1. The table ----------------------------------------------------------------------------------------------
  const PEOPLE = [
    // Source numbers [n] below point to the Sources list in docs/history/virginia-1763.md.
    // Randolph: Burgess 1748-1775, King's Attorney General until he became Speaker (Nov 1766) [3][4][5]. In 1763 the Speaker was
    // John Robinson, so the card says "Attorney General and Burgess". The file says sources differ on when he became Attorney General,
    // so no start date is written in the text.
    { id: "peyton-randolph", name: "Peyton Randolph", colony: "virginia", kind: "real", role: "Attorney General and Burgess",
      from: 1763, to: 1775, town: "williamsburg", help: "advice",
      bio: "Peyton Randolph was a Williamsburg-born lawyer whom almost everyone trusted. He worked for the King as Attorney General and for Virginia as a burgess, so he can explain both sides.",
      dyk: "In 1765, when Patrick Henry's bold idea passed by just one vote, Randolph stormed out saying he would have given 500 guineas for a single vote the other way. Young Thomas Jefferson heard him from the doorway.",
      portrait: { skin: "light", age: "middle", sex: "m", hair: "wig", hairColor: "white", coat: "#2f4a78", vest: "#e8dcb4", neck: "jabot", bg: "#9fb8a8" },
      checked: true },
    // Pendleton takes over as advisor after Randolph dies in October 1775 [7][8]. Only the advisor() call uses him in this slice.
    { id: "edmund-pendleton", name: "Edmund Pendleton", colony: "virginia", kind: "real", role: "Lawyer and burgess for Caroline County",
      from: 1776, to: 1776, town: "williamsburg", help: "advice",
      bio: "Edmund Pendleton was a careful lawyer who settled other people's tangled affairs. In 1776 he led the Virginia Convention.",
      dyk: "On 15 May 1776 the Convention he led told Virginia's delegates to propose independence.",
      portrait: { skin: "fair", age: "old", sex: "m", hair: "wig", hairColor: "white", coat: "#4a3a2a", vest: "#d8c898", neck: "cravat", specs: true, bg: "#a8b0c0" },
      checked: true },
    // Washington: planter at Mount Vernon, colonel of the Virginia Regiment to 1758, burgess [11]; 1763 land petition [12];
    // August 1763 frontier plan with 500 militiamen [13].
    { id: "george-washington", name: "George Washington", colony: "virginia", kind: "real", role: "Planter, burgess and former colonel", start: true,
      from: 1763, to: 1775, town: "alexandria", help: "west",
      bio: "George Washington was a tall frontier soldier turned tobacco planter at Mount Vernon. In 1763 he joined other Virginians in asking the King for 2.5 million acres in the west.",
      dyk: "In August 1763 he wrote a plan to guard the frontier with 500 militiamen.",
      portrait: { skin: "fair", age: "middle", sex: "m", hair: "tied", hairColor: "chestnut", coat: "#2f4a78", vest: "#efe3c0", neck: "cravat", bg: "#c8b58a" },
      checked: true },
    // Henry: burgess for Louisa County from 20 May 1765; famous from the 1763 Parsons' Cause [15][16][17]. Active from 1765 here.
    { id: "patrick-henry", name: "Patrick Henry", colony: "virginia", kind: "real", role: "Lawyer and fiery speaker",
      from: 1765, to: 1775, town: "williamsburg", help: "petition",
      bio: "Patrick Henry was a shopkeeper who failed and then became a lawyer who thrilled a crowd. Nine days into his first term in the Assembly, he pushed the Stamp Act Resolves through.",
      dyk: "In his big 1763 case the judge was his own father, and the jury gave the parson just one penny.",
      portrait: { skin: "fair", age: "young", sex: "m", hair: "tied", hairColor: "red", coat: "#4a3a2a", vest: "#d8c898", neck: "cravat", bg: "#b9a98a" },
      checked: true },
    // Lee: burgess for Westmoreland County 1758-1775 [19]; asked to be stamp distributor in 1764 [19].
    { id: "richard-henry-lee", name: "Richard Henry Lee", colony: "virginia", kind: "real", role: "Burgess from the Northern Neck",
      from: 1763, to: 1775, town: "fredericksburg", help: "mission",
      bio: "Richard Henry Lee was a sharp speaker and letter-writer from Westmoreland County. In 1766 he led his neighbours in a pledge to resist the Stamp Act.",
      dyk: "In 1764 he had asked to be Virginia's stamp distributor himself, before he turned against the Act.",
      portrait: { skin: "light", age: "middle", sex: "m", hair: "tied", hairColor: "brown", coat: "#3d6a4a", vest: "#e8dcae", neck: "cravat", bg: "#a8bea0" },
      checked: true },
    // Jefferson: law student under George Wythe in Williamsburg 1762-67; burgess from 1769 [20]; violin and the Stamp Act debate [6][18].
    { id: "thomas-jefferson", name: "Thomas Jefferson", colony: "virginia", kind: "real", role: "Young lawyer and burgess",
      from: 1769, to: 1775, town: "williamsburg", help: "school",
      bio: "Thomas Jefferson studied law in Williamsburg, played the violin and read everything he could find. He joined the House of Burgesses in 1769, and later he wrote the Declaration of Independence.",
      dyk: "As a student he played chamber music with the King's governor at the Governor's Palace.",
      portrait: { skin: "fair", age: "young", sex: "m", hair: "tied", hairColor: "red", coat: "#6b4a3a", vest: "#e6dcb0", neck: "cravat", bg: "#9fb0c8" },
      checked: true },
    // Mason: planter at Gunston Hall, Ohio Company treasurer, wrote as "A Virginia Planter" in June 1766 [22][23].
    { id: "george-mason", name: "George Mason", colony: "virginia", kind: "real", role: "Planter and thinker", start: true,
      from: 1763, to: 1775, town: "alexandria", help: "advice",
      bio: "George Mason was a neighbour and friend of Washington who liked home better than politics. He wrote some of Virginia's strongest arguments.",
      dyk: "As treasurer of the Ohio Company he kept its accounts while the war and then the Royal Proclamation froze its western land grant.",
      portrait: { skin: "light", age: "middle", sex: "m", hair: "tied", hairColor: "grey", coat: "#4f4a6a", vest: "#dcd0a8", neck: "cravat", specs: true, bg: "#b4a8c0" },
      checked: true },
    // Fauquier: the King's Lieutenant Governor 1758 to his death in March 1768 [1]. Crown person: never on your Council.
    { id: "francis-fauquier", name: "Francis Fauquier", colony: "virginia", kind: "real", role: "The King's Lieutenant Governor", crown: true,
      from: 1763, to: 1767, town: "williamsburg", help: "advice",
      bio: "Francis Fauquier was a London-born gentleman scientist who ran Virginia for the King for ten years. He liked the Virginians and often tried to calm both sides.",
      dyk: "Young Thomas Jefferson played chamber music with him at the Palace.",
      portrait: { skin: "fair", age: "old", sex: "m", hair: "wig", hairColor: "white", coat: "#7a2f3a", vest: "#e8d9a8", neck: "jabot", bg: "#c0a8a0" },
      checked: true },

    // ---- Fictional townspeople (the file's section 6): invented for the game, so they make no historical claims and
    // have nothing to check. Their "did you know" lines are general facts about the trade. ----
    { id: "mercy-hollins", name: "Mercy Hollins", colony: "virginia", kind: "fictional", role: "Printer's apprentice in Williamsburg",
      from: 1763, to: 1775, town: "williamsburg", help: "school",
      bio: "Mercy is fourteen and runs errands for a Williamsburg print shop. She dreams of setting her own pamphlet in type and spreading the news.",
      dyk: "Printers set each letter backwards in a tray, so that it came out the right way round on the page.",
      portrait: { skin: "fair", age: "young", sex: "f", hair: "long", hairColor: "chestnut", hat: "mobcap", coat: "#4a6a8a", neck: "kerchief", bg: "#b8c9a0" }, checked: true },
    { id: "archibald-sprowle", name: "Captain Archibald Sprowle", colony: "virginia", kind: "fictional", role: "Ship captain of Norfolk",
      from: 1763, to: 1775, town: "norfolk", help: "trade",
      bio: "Captain Sprowle is a Scottish-born merchant skipper who sails from Norfolk to the West Indies. He wants safe trade and no new taxes.",
      dyk: "Sailors told time at sea by ship's bells: eight bells meant the end of a four-hour watch.",
      portrait: { skin: "tan", age: "old", sex: "m", hair: "tied", hairColor: "grey", hat: "tricorn", coat: "#2d3f5a", vest: "#cdbf90", neck: "cravat", bg: "#8fb0c0" }, checked: true },
    { id: "jacob-ammon", name: "Jacob Ammon", colony: "virginia", kind: "fictional", role: "Wagoner at Richmond",
      from: 1763, to: 1775, town: "richmond", help: "trade",
      bio: "Jacob came from Germany and now drives a wagon between the Richmond warehouse and the farms. He wants a better road and a fair price.",
      dyk: "Rivers had rapids called falls where boats could not go on, so towns grew up there to move goods onto wagons.",
      portrait: { skin: "light", age: "middle", sex: "m", hair: "curls", hairColor: "blond", hat: "round", coat: "#6a5a3a", vest: "#cdbf90", neck: "none", bg: "#a8c0b0" }, checked: true },
    { id: "hannah-brooke", name: "Hannah Brooke", colony: "virginia", kind: "fictional", role: "Tavern keeper in Fredericksburg",
      from: 1763, to: 1775, town: "fredericksburg", help: "petition",
      bio: "Hannah is a widow who keeps her tavern full and her son in school. Travellers swap news at her tables, so she hears everything first.",
      dyk: "Taverns were where neighbours read the newspaper aloud and argued about it.",
      portrait: { skin: "light", age: "middle", sex: "f", hair: "long", hairColor: "brown", hat: "mobcap", coat: "#8a5a6a", neck: "kerchief", bg: "#c8c0a0" }, checked: true },
    { id: "thomas-dunlap", name: "Thomas Dunlap", colony: "virginia", kind: "fictional", role: "Flour merchant in Alexandria",
      from: 1763, to: 1775, town: "alexandria", help: "trade",
      bio: "Thomas wants to switch from tobacco to wheat and sell flour to the Caribbean. He counts barrels on the Alexandria wharf all day.",
      dyk: "Flour was packed in barrels so it would stay dry on a long voyage.",
      portrait: { skin: "fair", age: "middle", sex: "m", hair: "tied", hairColor: "blond", coat: "#5a6a4a", vest: "#e6dcb0", neck: "cravat", specs: true, bg: "#b0b8c8" }, checked: true },
    { id: "ezekiel-crane", name: "Ezekiel Crane", colony: "virginia", kind: "fictional", role: "Young surveyor at Winchester",
      from: 1763, to: 1775, town: "winchester", help: "west",
      bio: "Ezekiel is twenty-two, Scots-Irish, and good with a measuring chain. He dreams of owning land of his own beyond the mountains.",
      dyk: "Surveyors measured land with a chain 66 feet long, made of 100 metal links.",
      portrait: { skin: "fair", age: "young", sex: "m", hair: "tied", hairColor: "red", hat: "cap", coat: "#6a5a3a", vest: "#e0d4a8", neck: "cravat", bg: "#c4b898" }, checked: true },
  ];

  // ---- 2. Public functions -----------------------------------------------------------------------------------------
  // Copies are handed out so a screen can never change the table by accident.
  function copy(p) { return JSON.parse(JSON.stringify(p)); }
  function list(colonyId) { return PEOPLE.filter(function (p) { return p.colony === colonyId; }).map(copy); }
  function get(id) { const p = PEOPLE.find(function (q) { return q.id === id; }); return p ? copy(p) : null; }
  // The advisor: only Virginia has one in this slice. Randolph keeps the job while he is alive and active.
  // Randolph until he dies (October 1775), then Pendleton, as the history file recommends.
  const ADVISORS = { virginia: ["peyton-randolph", "edmund-pendleton"] };
  function advisor(colonyId, year) {
    const ids = ADVISORS[colonyId] || [];
    for (let i = 0; i < ids.length; i++) {
      const p = PEOPLE.find(function (q) { return q.id === ids[i]; });
      if (p && (year == null ? i === 0 : year >= p.from && year <= p.to)) return copy(p);
    }
    return null;
  }
  // Who could be invited to the Council in a given year. The King's own people never can.
  function activeIn(colonyId, year) {
    return PEOPLE.filter(function (p) { return p.colony === colonyId && !p.crown && year >= p.from && year <= p.to; }).map(copy);
  }
  return { list: list, get: get, advisor: advisor, activeIn: activeIn };
})();

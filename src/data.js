// DAWN OF LIBERTY: game data (colonies, neighbours, towns).
// Everything in this file is a plain table, so adding or fixing something is a one-line change.
//
// IMPORTANT: the numbers below are APPROXIMATE and still to be verified against sources:
//   - town populations (about 1763), founding years, and colony populations are rounded guesses
//   - town positions are placed by hand, so they can be a few miles off
//   - "did you know" lines are short and kid-friendly; the owner reviews real wording before release
// Population figures count everyone living there, including enslaved people.
(function () {
  "use strict";
  const T13 = (globalThis.T13 = globalThis.T13 || {});

  T13.DATA_NOTE = "approximate, to verify against sources";
  T13.YEAR_START = 1763;

  // ---- 1. The thirteen colonies --------------------------------------------------------------
  // label: where the big name sits on the map (lon, lat, tilt in degrees, size factor).
  //        out:true means the name floats over the sea with a small leader line (small colonies).
  T13.COLONIES = [
    { id: "new-hampshire", name: "New Hampshire", short: "NH", region: "New England", color: "#4f9a98", capital: "portsmouth", founded: 1623, people: 50000,
      didYouKnow: "New Hampshire's tallest white pines were marked with the King's broad arrow and saved to become masts for the Royal Navy.",
      label: { lon: -68.6, lat: 42.95, rot: 0, size: 0.62, out: true } },
    { id: "massachusetts", name: "Massachusetts", short: "MA", region: "New England", color: "#c0504a", capital: "boston", founded: 1620, people: 235000,
      didYouKnow: "Massachusetts started the first college in the colonies, Harvard, in 1636. In 1763 the land of Maine was part of Massachusetts.",
      label: { lon: -69.2, lat: 45.5, rot: -12, size: 0.8 } },
    { id: "rhode-island", name: "Rhode Island", short: "RI", region: "New England", color: "#a3a04a", capital: "newport", founded: 1636, people: 50000,
      didYouKnow: "Rhode Island was begun as a place where people of many faiths were welcome. Newport finished its synagogue in 1763.",
      label: { lon: -69.9, lat: 40.75, rot: 0, size: 0.62, out: true } },
    { id: "connecticut", name: "Connecticut", short: "CT", region: "New England", color: "#9b9bc9", capital: "hartford", founded: 1636, people: 140000,
      didYouKnow: "Connecticut's Fundamental Orders of 1639 are often called one of the first written plans of government in America.",
      label: { lon: -71.5, lat: 39.95, rot: 0, size: 0.62, out: true } },
    { id: "new-york", name: "New York", short: "NY", region: "Middle", color: "#8a5a8c", capital: "new-york", founded: 1624, people: 120000,
      didYouKnow: "New York began as the Dutch town of New Amsterdam. England took it over in 1664 and renamed it for the Duke of York.",
      label: { lon: -74.9, lat: 42.85, rot: 0, size: 1.0 } },
    { id: "new-jersey", name: "New Jersey", short: "NJ", region: "Middle", color: "#d9a441", capital: "perth-amboy", founded: 1664, people: 100000,
      didYouKnow: "New Jersey sat between the two biggest cities, New York and Philadelphia, so roads and ferries crossed it everywhere.",
      label: { lon: -73.4, lat: 39.3, rot: 0, size: 0.62, out: true } },
    { id: "pennsylvania", name: "Pennsylvania", short: "PA", region: "Middle", color: "#8fae7e", capital: "philadelphia", founded: 1682, people: 190000,
      didYouKnow: "Philadelphia was laid out as a neat grid of streets, and in 1763 it was the biggest city in the colonies.",
      label: { lon: -77.2, lat: 40.95, rot: -6, size: 1.0 } },
    { id: "delaware", name: "Delaware", short: "DE", region: "Middle", color: "#e29aa6", capital: "new-castle", founded: 1638, people: 30000,
      didYouKnow: "Delaware was called the Lower Counties. It shared a governor with Pennsylvania but had its own assembly.",
      label: { lon: -73.9, lat: 38.35, rot: 0, size: 0.62, out: true } },
    { id: "maryland", name: "Maryland", short: "MD", region: "Chesapeake", color: "#a47551", capital: "annapolis", founded: 1634, people: 150000,
      didYouKnow: "Maryland was settled in 1634 as a safe home for Catholics, and tobacco was its main crop.",
      label: { lon: -77.3, lat: 39.45, rot: 0, size: 0.8 } },
    { id: "virginia", name: "Virginia", short: "VA", region: "Chesapeake", color: "#6f8fb5", capital: "williamsburg", founded: 1607, people: 340000,
      didYouKnow: "Jamestown, begun in 1607, was the first lasting English town in North America. Williamsburg's college, William and Mary, opened in 1693.",
      label: { lon: -78.9, lat: 37.55, rot: -12, size: 1.1 } },
    { id: "north-carolina", name: "North Carolina", short: "NC", region: "Lower South", color: "#de7f45", capital: "new-bern", founded: 1653, people: 130000,
      didYouKnow: "North Carolina's pine forests made tar, pitch and turpentine, which the Royal Navy used to waterproof its wooden ships.",
      label: { lon: -79.6, lat: 35.55, rot: -6, size: 1.0 } },
    { id: "south-carolina", name: "South Carolina", short: "SC", region: "Lower South", color: "#5f8a62", capital: "charleston", founded: 1670, people: 110000,
      didYouKnow: "Charleston was the richest city in the colonies, built on rice and indigo that enslaved people were forced to grow.",
      label: { lon: -80.9, lat: 33.85, rot: -28, size: 0.85 } },
    { id: "georgia", name: "Georgia", short: "GA", region: "Lower South", color: "#e6d27c", capital: "savannah", founded: 1732, people: 9000,
      didYouKnow: "Georgia was the youngest of the thirteen colonies. It was founded in 1732 and was still very small in 1763.",
      label: { lon: -82.65, lat: 32.4, rot: -62, size: 0.8 } },
  ];

  // ---- 2. Neighbours (not playable) ----------------------------------------------------------
  // They are drawn as areas on the map and can be clicked for a short note.
  T13.NEIGHBOURS = [
    { id: "quebec", name: "Quebec", color: "#cdbfa0", label: { lon: -72.5, lat: 46.7, rot: 0, size: 1.0 },
      note: "Quebec was a French colony until 1763. After the Treaty of Paris, Britain took it over." },
    { id: "nova-scotia", name: "Nova Scotia", color: "#c9c7a0", label: { lon: -63.4, lat: 45.1, rot: 22, size: 0.8 },
      note: "Britain's colony to the northeast. In 1763 it also included what is now New Brunswick." },
    { id: "east-florida", name: "East Florida", color: "#d6c7a0", label: { lon: -81.7, lat: 28.0, rot: -62, size: 0.9 },
      note: "Spain handed Florida to Britain in 1763, and Britain split it into East and West Florida." },
    { id: "west-florida", name: "West Florida", color: "#d6c7a0", label: { lon: -88.0, lat: 31.45, rot: 0, size: 0.8 },
      note: "A new British colony in 1763, along the Gulf of Mexico coast." },
  ];

  // The 1763 Proclamation Line follows roughly the crest of the Appalachian Mountains.
  T13.LINE_NOTE = "The Proclamation Line of 1763: the King asked colonists not to settle west of this line, where Native nations lived and hunted.";
  T13.RESERVE_NOTE = "The Indian Reserve: in 1763 the King set aside the lands west of the Line for the Native nations who lived there. Many colonists wanted that land anyway, which caused deep arguments.";

  // Native nations, placed roughly where they lived in 1763 (labels only; areas are approximate).
  T13.NATIONS = [
    { name: "Haudenosaunee", sub: "(Six Nations)", lon: -76.9, lat: 43.05, rot: 0 },
    { name: "Lenape", sub: "(Delaware)", lon: -81.0, lat: 40.7, rot: 0 },
    { name: "Shawnee", sub: "", lon: -83.4, lat: 38.7, rot: 0 },
    { name: "Cherokee", sub: "", lon: -83.3, lat: 35.1, rot: 0 },
    { name: "Creek", sub: "(Muscogee)", lon: -84.2, lat: 32.6, rot: 0 },
    { name: "Catawba", sub: "", lon: -80.95, lat: 34.95, rot: 0, small: true },
    { name: "Wabanaki", sub: "", lon: -69.2, lat: 46.1, rot: 0 },
    { name: "Choctaw", sub: "", lon: -88.9, lat: 32.6, rot: 0 },
    { name: "Chickasaw", sub: "", lon: -88.6, lat: 34.6, rot: 0 },
  ];

  // Other places worth a small label (all existed in 1763).
  T13.PLACES = [
    { name: "Quebec", lon: -71.21, lat: 46.81 }, { name: "Montreal", lon: -73.56, lat: 45.5 },
    { name: "Halifax", lon: -63.57, lat: 44.65 }, { name: "St. Augustine", lon: -81.31, lat: 29.89 },
    { name: "Pensacola", lon: -87.2, lat: 30.42 }, { name: "Fort Pitt", lon: -80.0, lat: 40.44 },
    { name: "Detroit", lon: -83.05, lat: 42.33 }, { name: "Mobile", lon: -88.04, lat: 30.69 }, { name: "New Orleans", lon: -90.07, lat: 29.95 },
  ];

  // ---- 3. Towns --------------------------------------------------------------------------------
  // [id, name, colony, lat, lon, population (about 1763), coastal, river, founded, did you know]
  const TOWN_ROWS = [
    // New Hampshire
    ["portsmouth", "Portsmouth", "new-hampshire", 43.07, -70.76, 4500, 1, 1, 1623, "Portsmouth was New Hampshire's only real seaport. It shipped out masts, lumber and fish."],
    ["exeter", "Exeter", "new-hampshire", 42.98, -70.95, 1700, 0, 1, 1638, "Exeter was begun by settlers who wanted to worship in their own way, away from Massachusetts."],
    ["dover-nh", "Dover", "new-hampshire", 43.2, -70.87, 1500, 0, 1, 1623, "Dover is one of the oldest settlements in New Hampshire, begun as a fishing and trading post."],
    ["concord-nh", "Rumford (Concord)", "new-hampshire", 43.2, -71.54, 800, 0, 1, 1725, "This town began as the Native village of Penacook. Its English settlers called it Rumford until 1765."],
    ["charlestown-nh", "Charlestown (No. 4)", "new-hampshire", 43.25, -72.4, 450, 0, 1, 1740, "Charlestown was called Number Four, a fort town on the Connecticut River that held out against raids in the 1740s."],
    // Massachusetts (including the Maine district)
    ["boston", "Boston", "massachusetts", 42.36, -71.06, 16000, 1, 0, 1630, "Boston sits on a narrow neck of land. In 1763 it was one of the busiest ports in the colonies."],
    ["salem", "Salem", "massachusetts", 42.52, -70.9, 4400, 1, 0, 1626, "Salem grew rich from fishing and trade. Its witch trials of 1692 are remembered as a sad mistake."],
    ["plymouth", "Plymouth", "massachusetts", 41.96, -70.67, 2800, 1, 0, 1620, "Plymouth was settled in 1620 by the Pilgrims. It is one of the oldest towns in New England."],
    ["springfield", "Springfield", "massachusetts", 42.1, -72.59, 2000, 0, 1, 1636, "Springfield, on the Connecticut River, was a busy trading town in the western part of the colony."],
    ["worcester", "Worcester", "massachusetts", 42.26, -71.8, 1500, 0, 0, 1673, "Worcester was a young inland town on the road between Boston and Springfield."],
    ["falmouth-me", "Falmouth (Portland), Maine", "massachusetts", 43.68, -70.3, 2800, 1, 0, 1632, "Falmouth, in the Maine district of Massachusetts, sent masts and lumber across the sea to Britain."],
    // Rhode Island
    ["newport", "Newport", "rhode-island", 41.49, -71.31, 9000, 1, 0, 1639, "Newport's harbour was full of ships, and its synagogue was finished in 1763."],
    ["providence", "Providence", "rhode-island", 41.82, -71.41, 4300, 1, 1, 1636, "Providence was founded in 1636 as a place where people could follow their own faith."],
    ["bristol-ri", "Bristol", "rhode-island", 41.68, -71.27, 1500, 1, 0, 1680, "Bristol's harbour was busy with trade, including the cruel slave trade that made some families rich."],
    ["east-greenwich", "East Greenwich", "rhode-island", 41.66, -71.47, 1000, 1, 0, 1677, "East Greenwich is a small harbour town on Narragansett Bay."],
    ["westerly", "Westerly", "rhode-island", 41.38, -71.81, 1000, 1, 1, 1661, "Westerly sits by the Pawcatuck River, where Rhode Island meets Connecticut."],
    // Connecticut
    ["hartford", "Hartford", "connecticut", 41.76, -72.67, 5000, 0, 1, 1635, "Hartford, on the Connecticut River, shared the job of capital with New Haven."],
    ["new-haven", "New Haven", "connecticut", 41.31, -72.93, 8000, 1, 0, 1638, "New Haven is the home of Yale College, which moved there in 1716."],
    ["new-london", "New London", "connecticut", 41.36, -72.1, 5000, 1, 1, 1646, "New London had the best harbour in Connecticut. Whaling and trading ships sailed from its docks."],
    ["norwich", "Norwich", "connecticut", 41.52, -72.08, 6000, 0, 1, 1659, "Norwich grew at the head of the Thames River, where goods could travel by boat."],
    ["middletown", "Middletown", "connecticut", 41.56, -72.65, 5000, 0, 1, 1650, "Middletown was Connecticut's busiest river port, trading with the West Indies."],
    // New York
    ["new-york", "New York", "new-york", 40.71, -74.01, 18000, 1, 1, 1624, "New York has one of the best natural harbours in the world."],
    ["albany", "Albany", "new-york", 42.65, -73.75, 3500, 0, 1, 1624, "Albany began as the Dutch trading post of Fort Orange and was the centre of the fur trade."],
    ["schenectady", "Schenectady", "new-york", 42.81, -73.94, 2500, 0, 1, 1661, "Schenectady, on the Mohawk River, was a Dutch-founded town where trade goods headed west."],
    ["kingston-ny", "Kingston", "new-york", 41.93, -73.99, 2000, 0, 1, 1652, "Kingston began as a Dutch farming village called Esopus."],
    ["poughkeepsie", "Poughkeepsie", "new-york", 41.7, -73.93, 1000, 0, 1, 1686, "Poughkeepsie was a small farming and mill town on the Hudson River."],
    // New Jersey
    ["perth-amboy", "Perth Amboy", "new-jersey", 40.51, -74.27, 1500, 1, 1, 1683, "Perth Amboy was the capital of East Jersey and a busy little port."],
    ["burlington", "Burlington", "new-jersey", 40.07, -74.85, 1500, 0, 1, 1677, "Burlington, on the Delaware River, was the capital of West Jersey."],
    ["elizabeth", "Elizabethtown", "new-jersey", 40.66, -74.21, 1500, 1, 1, 1664, "Elizabethtown was one of the first English towns in New Jersey."],
    ["newark", "Newark", "new-jersey", 40.74, -74.17, 2000, 0, 1, 1666, "Newark was founded in 1666 by settlers from Connecticut."],
    ["trenton", "Trenton", "new-jersey", 40.22, -74.75, 1000, 0, 1, 1679, "Trenton sits at the falls of the Delaware River, where boats had to stop."],
    ["new-brunswick", "New Brunswick", "new-jersey", 40.49, -74.45, 1500, 0, 1, 1681, "New Brunswick was a river port where farmers sent grain to New York."],
    // Pennsylvania
    ["philadelphia", "Philadelphia", "pennsylvania", 39.95, -75.17, 23000, 1, 1, 1682, "Philadelphia was the biggest city in the colonies, laid out in a neat grid of streets."],
    ["lancaster", "Lancaster", "pennsylvania", 40.04, -76.31, 3500, 0, 0, 1730, "Lancaster was the biggest inland town in the colonies, a market for farmers and wagon makers."],
    ["reading", "Reading", "pennsylvania", 40.34, -75.93, 2000, 0, 1, 1748, "Reading was laid out in 1748 beside the Schuylkill River."],
    ["york-pa", "York", "pennsylvania", 39.96, -76.73, 1500, 0, 0, 1741, "York was a grain-farming town west of the Susquehanna River."],
    ["bethlehem", "Bethlehem", "pennsylvania", 40.63, -75.37, 1000, 0, 1, 1741, "Bethlehem was founded by Moravian settlers, who built mills, a school and a famous musical tradition."],
    ["carlisle", "Carlisle", "pennsylvania", 40.2, -77.19, 1000, 0, 0, 1751, "Carlisle was a frontier town with a fort, on the road west."],
    // Delaware
    ["new-castle", "New Castle", "delaware", 39.66, -75.6, 1000, 1, 1, 1651, "New Castle was the colony's capital, first built by the Dutch in 1651."],
    ["wilmington-de", "Wilmington", "delaware", 39.74, -75.55, 1200, 1, 1, 1638, "Wilmington grew up around mills on the Brandywine Creek that ground flour."],
    ["dover-de", "Dover", "delaware", 39.16, -75.52, 500, 0, 1, 1683, "Dover was laid out in 1683 around a green and became a county seat."],
    ["lewes", "Lewes", "delaware", 38.78, -75.15, 800, 1, 0, 1631, "Lewes, near Cape Henlopen, was one of the first Dutch settlements in the Delaware area."],
    ["milford-de", "Milford", "delaware", 38.91, -75.43, 400, 0, 1, 1680, "Milford was a small shipbuilding town on the Mispillion River."],
    // Maryland
    ["annapolis", "Annapolis", "maryland", 38.98, -76.5, 3000, 1, 0, 1649, "Annapolis was the capital, famous for its grand brick houses."],
    ["baltimore", "Baltimore", "maryland", 39.29, -76.61, 5000, 1, 0, 1729, "Baltimore was a young, fast-growing port that shipped flour and tobacco."],
    ["frederick", "Frederick", "maryland", 39.41, -77.41, 2500, 0, 0, 1745, "Frederick was a farm town of German settlers on the road west."],
    ["chestertown", "Chestertown", "maryland", 39.21, -76.07, 800, 1, 1, 1706, "Chestertown was a busy port on the Chester River on Maryland's Eastern Shore."],
    ["hagerstown", "Elizabeth Town (Hagerstown)", "maryland", 39.64, -77.72, 1000, 0, 0, 1762, "This new town was laid out in 1762 in the Great Valley, where farmers grew wheat."],
    // Virginia
    ["williamsburg", "Williamsburg", "virginia", 37.27, -76.71, 2000, 0, 0, 1632, "Williamsburg was the capital. Its college, William and Mary, opened in 1693."],
    ["norfolk", "Norfolk", "virginia", 36.85, -76.29, 6000, 1, 1, 1682, "Norfolk was Virginia's biggest port, shipping tobacco, wheat and timber."],
    ["richmond", "Richmond", "virginia", 37.54, -77.44, 600, 0, 1, 1737, "Richmond began as a trading post at the falls of the James River."],
    ["fredericksburg", "Fredericksburg", "virginia", 38.3, -77.46, 1500, 0, 1, 1728, "Fredericksburg grew at the falls of the Rappahannock River, where tobacco was gathered to ship."],
    ["alexandria", "Alexandria", "virginia", 38.8, -77.07, 1500, 0, 1, 1749, "Alexandria was a tobacco port on the Potomac River, founded in 1749."],
    ["winchester", "Winchester", "virginia", 39.19, -78.16, 1500, 0, 0, 1744, "Winchester was the gateway to the Shenandoah Valley and a frontier fort town."],
    // North Carolina
    ["new-bern", "New Bern", "north-carolina", 35.1, -77.04, 2000, 1, 1, 1710, "New Bern was started by Swiss and German settlers in 1710 and became the colony's capital."],
    ["edenton", "Edenton", "north-carolina", 36.06, -76.61, 1500, 1, 0, 1712, "Edenton, on Albemarle Sound, was an early capital and a busy port."],
    ["wilmington-nc", "Wilmington", "north-carolina", 34.23, -77.94, 1500, 1, 1, 1739, "Wilmington, on the Cape Fear River, shipped out tar, pitch and turpentine."],
    ["halifax-nc", "Halifax", "north-carolina", 36.33, -77.59, 600, 0, 1, 1757, "Halifax, on the Roanoke River, was an inland trading town."],
    ["cross-creek", "Cross Creek", "north-carolina", 35.05, -78.88, 700, 0, 1, 1756, "Cross Creek was a settlement of Scottish Highlanders on the Cape Fear River."],
    ["salisbury", "Salisbury", "north-carolina", 35.67, -80.47, 400, 0, 0, 1753, "Salisbury was a backcountry market town on the Great Wagon Road."],
    // South Carolina
    ["charleston", "Charles Town (Charleston)", "south-carolina", 32.77, -79.96, 11000, 1, 1, 1670, "Charles Town was the richest city in the colonies, and a very large share of its people were enslaved."],
    ["georgetown-sc", "Georgetown", "south-carolina", 33.37, -79.29, 800, 1, 1, 1729, "Georgetown sat beside Winyah Bay, in the middle of the rice and indigo country."],
    ["beaufort", "Beaufort", "south-carolina", 32.45, -80.7, 800, 1, 1, 1711, "Beaufort, on Port Royal Island, was a Sea Island town surrounded by plantations."],
    ["camden", "Pine Tree Hill (Camden)", "south-carolina", 34.25, -80.61, 400, 0, 1, 1758, "Pine Tree Hill was a backcountry river-trade town on the Wateree River."],
    ["orangeburg", "Orangeburg", "south-carolina", 33.49, -80.86, 400, 0, 1, 1735, "Orangeburg was settled by German and Swiss families in the 1730s."],
    // Georgia
    ["savannah", "Savannah", "georgia", 32.08, -81.09, 3000, 0, 1, 1733, "Savannah was laid out in 1733 around small public squares, and many of them are still there."],
    ["augusta", "Augusta", "georgia", 33.47, -81.99, 600, 0, 1, 1736, "Augusta, at the head of boat travel on the Savannah River, was a trading post for deerskins."],
    ["ebenezer", "Ebenezer", "georgia", 32.36, -81.33, 500, 0, 1, 1734, "Ebenezer was founded by German-speaking Lutherans who left Salzburg."],
    ["darien", "Darien", "georgia", 31.37, -81.43, 300, 1, 1, 1736, "Darien was founded by Scottish Highlanders at the mouth of the Altamaha River."],
    ["sunbury", "Sunbury", "georgia", 31.76, -81.3, 300, 1, 1, 1758, "Sunbury was a small seaport begun in 1758 by settlers from nearby Midway."],
  ];

  T13.TOWNS = TOWN_ROWS.map(function (r) {
    return { id: r[0], name: r[1], colony: r[2], lat: r[3], lon: r[4], pop: r[5], coastal: !!r[6], river: !!r[7], founded: r[8], didYouKnow: r[9] };
  });

  // Buildings worth a closer look in particular towns (all stood in 1763). The map adds one landmark to the town view.
  T13.NOTABLE = {
    "boston": "Faneuil Hall", "philadelphia": "The State House", "williamsburg": "The Governor's Palace", "new-york": "City Hall",
    "newport": "The Colony House", "annapolis": "The State House", "new-haven": "Yale College", "charleston": "St. Michael's Church",
    "portsmouth": "The Governor's house", "albany": "The Dutch church",
  };
  // What each kind of building was for (shown in a small card; later it will show what it does for your colony).
  T13.BUILDING_INFO = {
    church: ["Church", "A church. It was the centre of community life, and often the tallest building in town."],
    meeting: ["Meeting house", "The meeting house, where New England towns held church services and town meetings."],
    market: ["Market", "The market, where farmers and merchants sold food and goods on market days."],
    wharf: ["Wharf", "A wharf, where ships tied up to load grain, fish, tobacco and timber and to unload goods from Britain and the West Indies."],
    courthouse: ["Courthouse", "The courthouse, where the county court met and public notices were read out."],
    school: ["School", "A school, where children learned reading, writing and sums."],
    tavern: ["Tavern", "A tavern, where travellers stayed and neighbours shared the news."],
    warehouse: ["Warehouse", "A warehouse, holding barrels and crates waiting for a ship or a wagon."],
    mill: ["Mill", "A mill that used the river's power to grind grain into flour."],
    notable: ["Landmark", "An important building in this town."],
  };
  T13.BUILDING_LATER = "Later in the game this building will show what it does for your colony.";

  // ---- 4. Lookups -------------------------------------------------------------------------------

  // ---- 5. Fog of the map: what each visibility level may show -------------------------------------------------------
  // Levels: "known" (outline, name and capital only), "rumoured" (also town names and rough sizes), "seen" (everything).
  // These helpers decide what the panels and name tags may say, so the page never has to remember the rules.
  // (The engine will hide the real numbers too; here it is only the drawing and the cards.)
  T13.VISIBILITY_LEVELS = ["known", "rumoured", "seen"];
  T13.sizeClass = function (pop) { return pop < 1500 ? "small" : pop < 5000 ? "middling" : "large"; };
  T13.FOG_CARD = "Only rumours reach us from here, so we cannot say how this place looks. Pick a colony you have seen to walk its streets.";
  T13.colonyInfo = function (id, level) {
    const c = T13.colonyById[id], info = { id: id, name: c.name, region: c.region, level: level, capital: T13.townById[c.capital].name, isPlayerSeen: level === "seen" };
    if (level === "known") { info.note = "Little is known of this colony's towns."; return info; }
    info.towns = T13.townsOf(id).map(function (t) { return { id: t.id, name: t.name, size: T13.sizeClass(t.pop) }; });
    if (level === "rumoured") { info.note = "Only rumours reach us: we hear the towns' names and roughly how big they are."; return info; }
    info.founded = c.founded; info.people = c.people; info.didYouKnow = c.didYouKnow;
    return info;
  };
  // What may be said about one town at a visibility level (null = nothing at all: the town is hidden).
  T13.townInfo = function (id, level, pop) {
    const t = T13.townById[id], c = T13.colonyById[t.colony], isCapital = c.capital === id;
    if (level === "known") return isCapital ? { id: id, name: t.name, level: level, isCapital: true, colony: t.colony } : null;
    const info = { id: id, name: t.name, level: level, isCapital: isCapital, colony: t.colony, size: T13.sizeClass(pop == null ? t.pop : pop) };
    if (level === "rumoured") { info.note = T13.FOG_CARD; return info; }
    info.founded = t.founded; info.people = pop == null ? t.pop : pop; info.didYouKnow = t.didYouKnow; info.coastal = t.coastal; info.river = t.river;
    return info;
  };
  T13.townTooltip = function (id, level, pop) {
    const i = T13.townInfo(id, level, pop);
    return i ? i.name + (i.isCapital ? " \u2605 capital" : "") : null;
  };
  // The sample rule used by the "Fog (test)" switch: your colony Seen, its bordering colonies Rumoured, everyone else Known.
  T13.sampleFog = function (playerId) {
    const table = {};
    T13.COLONIES.forEach(function (c) { table[c.id] = "known"; });
    if (!playerId) { T13.COLONIES.forEach(function (c) { table[c.id] = "seen"; }); return table; }
    table[playerId] = "seen";
    ((T13.GEO && T13.GEO.neighbourColonies) ? T13.GEO.neighbourColonies(playerId) : []).forEach(function (n) { table[n] = "rumoured"; });
    return table;
  };

  T13.colonyById = {};
  T13.COLONIES.forEach(function (c) { T13.colonyById[c.id] = c; });
  T13.townById = {};
  T13.TOWNS.forEach(function (t) { T13.townById[t.id] = t; });
  T13.neighbourById = {};
  T13.NEIGHBOURS.forEach(function (n) { T13.neighbourById[n.id] = n; });
  T13.townsOf = function (colonyId) { return T13.TOWNS.filter(function (t) { return t.colony === colonyId; }); };
})();

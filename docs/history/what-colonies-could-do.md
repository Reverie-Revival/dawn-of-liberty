# What a colony could actually do, 1763-1776: history research for the action catalogue

Research notes, 27 Dec 2026, for `src/actions.js` (see `docs/decisions/2026-12-27-roadmap.md`). Numbers in square
brackets point to the Sources list. **(debated)** = sources disagree; **[verify]** = from general knowledge, no
source checked yet, add to the design doc's Verify list before it ships. Section 10 is **DRAFT FOR OWNER REVIEW**.

Who's who: the **assembly** (elected lower house: House of Burgesses, House of Representatives) voted taxes and
laws; the **governor and council** (Crown-appointed in most colonies) could veto, dissolve the assembly and grant
land; **county courts** (South) and **town meetings** (New England) ran local roads, licences, the poor and
justice; the **vestry** ran Anglican parishes in the South; after 1772, **committees** began to do all of it.

## 1. Money and taxes

| Power | Who | Real example | Trade-off then |
|---|---|---|---|
| Poll tax on "tithables" plus parish levy | Assembly; vestry | Virginia's levies; the parish levy was often the largest tax a family paid [1][2] | Falls hardest on poor households |
| Quitrents (small yearly rent on land, to the Crown or proprietor) | Receiver-general | Virginia paid quitrents to the Crown [2] | Unpopular and widely dodged on the frontier [verify] |
| Import duties | Assembly, Crown can veto | Virginia's duties on the slave trade, vetoed 1767, 1769, 1772 [3][4] | Revenue and policy, but London strikes down what hurts British merchants |
| Paper money and the Currency Act | Assembly; Parliament | Virginia printed hundreds of thousands of pounds for the 1750s war; Currency Act 1764 barred legal-tender paper south of New England [5][6]; eased for public debts 1773 (some say 1772) **(debated)** | Paper pays bills and eases debt, but British creditors hate it |
| Loan office (land bank): lend paper money on mortgages | Assembly's trustees | Pennsylvania since 1723, 12-year mortgages at about 5% [7] | Interest pays for government without taxes, but loans can go bad |
| Lotteries for public works | Assembly licence; private managers | Mountain Road Lottery, Virginia 1768, tickets signed by Washington; it failed and the Crown curbed colony lotteries in 1769 [8] | Painless money, but too many lotteries and London disapproved |
| Tobacco inspection and tobacco notes | Assembly; inspectors at warehouses | Virginia Inspection Act 1730: only inspected tobacco shipped; the notes circulated as money [9][10] | Better prices and a trusted "money", but costs planters fees and rejected leaf |
| Treasurer and public accounts | Assembly (Speaker-Treasurer in Virginia) | John Robinson's secret loans of public money, discovered 1766 [11] | One trusted man saves time and invites scandal |

## 2. Economy and building

| Power | Who | Real example | Trade-off |
|---|---|---|---|
| Roads, bridges, ferries | County court / town; assembly for big ones | Mountain Road through the Alleghenies (1768 lottery) [8]; ferries licensed by county courts [verify] | Trade moves faster; someone pays, and labour is taken from farms |
| Inspection warehouses as market towns | Assembly | Tobacco warehouse towns grew around the 1730 law [9][12] | A town grows; neighbours who missed out complain |
| Land grants and surveying | Governor and council; land office | Loyal Company and Ohio Company claims; Washington's Mississippi Company (1763), refused 1770 [13][14] | Growth and wealthy backers, but conflict with Native nations and the Crown |
| Boundary surveys | Proprietors, Crown | Mason and Dixon, 1763-67 [15] | Ends border fights, someone loses land |
| Encourage manufactures (homespun) | Associations, families, towns | Spinning bees in about 60 New England towns, 1768-70 [16][17] | Less reliance on Britain, but local cloth is slower and coarser |
| Wharves, markets and fairs | Town / borough | Market houses in Boston, Philadelphia, Williamsburg [verify] | Trade and income for the town; upkeep and crowds |
| Mills, ironworks, shipbuilding | Private owners, encouraged by laws | Colonial ironworks and shipyards; Parliament's Iron Act of 1750 limited finishing mills [verify] | Wealth, but Britain limits what colonies may make |
| West Indies trade and smuggling | Merchants | Rhode Island and Massachusetts molasses trade; Sugar Act 1764 cut the duty to 3d but enforced it [18] | Smuggling pays well; seizures, fines and Crown anger |
| Fisheries | Merchants, towns | New England cod and whaling [verify] | Food and Coin; ships and men away at sea |

## 3. Social and community

| Power | Who | Real example | Trade-off |
|---|---|---|---|
| Poor relief | Vestry (South); overseers of the poor (New England) | Virginia vestries paid for orphans and the needy from the parish levy [2][19] | Kindness costs every taxpayer; "warning out" strangers was common [verify] |
| Hospitals and matching grants | Assembly with private donors | Pennsylvania Hospital 1751: Franklin raised £2,000 privately, the Assembly matched it [20] | Public money stretched by donors |
| Smallpox inoculation | County court; doctors; crowds | Norfolk riots 1768-69; Virginia then let county courts approve or refuse inoculation (1769-70) [21] **(debated: dates)** | Saves lives, but frightened neighbours feared it spread the disease |
| Schools and colleges | Assembly charter; churches | College of Rhode Island (Brown) 1764, Queen's (Rutgers) 1766, Dartmouth 1769 [verify] | Educated leaders later; costs now, and arguments over whose church runs it |
| Printers and newspapers | Private printers; assemblies chose the public printer | Virginia Gazette; Dickinson's "Farmer" letters 1767-68 [verify] | Informs people; a free press angers the governor |
| Libraries, fire companies | Voluntary associations | Library Company 1731, Union Fire Company 1736, Philadelphia [22] | Cheap and popular, needs members and leaders |
| Taverns | County court licence, fixed prices [verify] | Taverns were where news, courts and committees met | Licence fees and meeting places vs. drunkenness |
| Established church vs. dissenters | Assembly, county court, vestry | Virginia jailed about 30+ Baptist preachers for preaching unlicensed, from 1768 [23][24] **(debated: numbers 30-72)** | Order and the old church vs. freedom and new settlers |
| Welcoming immigrants | Assembly, proprietors, land offices | Pennsylvania's open toleration drew Germans and Scots-Irish [verify] | Growth and workers; friction with old settlers and Native nations |

## 4. Political

| Power | Who | Real example | Trade-off |
|---|---|---|---|
| Resolves (formal statements) | Assembly | Virginia Resolves, May 1765, fifth one struck next day [25] **(debated: how many passed)** | Leads the colonies; the governor dissolves you |
| Petitions and remonstrances | Assembly | Virginia's 1764 petition to the King and memorial to the Lords [26] | Safe and loyal, but often ignored |
| Circular letters to other assemblies | Assembly | Massachusetts Circular Letter 1768; refused to rescind 92-17, then shut down by Governor Bernard [27] **(debated: dissolved or prorogued)** | Unity; London punishes the leader |
| Governor's veto, dissolution, prorogation | Governor | Fauquier dissolved the Burgesses 1765 [11]; New York Restraining Act 1767 [28] | Crown control; dissolved assemblies meet anyway, illegally |
| Elections | Freeholders (property-owning men) | 40-shilling or 50-acre freeholds; women, the poor, enslaved people excluded; Catholics and Jews in some colonies [29][30] | Who counts as "the people" |
| Instructions to the London agent | Assembly | Franklin as agent for Pennsylvania, Georgia, New Jersey, Massachusetts [31] | A voice in London costs a salary and can be humiliated (Cockpit, 1774) [32] |
| Committees of correspondence | Town meeting; assembly | Boston, 2 Nov 1772, 21 members [33]; Virginia's intercolonial committee 1773 [34] | Shares news fast; the Crown sees a conspiracy |
| Non-importation associations | Merchants, then counties | New York merchants 1765/1768; Continental Association, Oct 1774, committees in every county and town [35][36] | Pressure on Britain; merchants lose trade, neighbours spy on neighbours |
| Provincial congresses and conventions | Elected delegates, no governor | Massachusetts Provincial Congress, Oct 1774 [37]; Virginia Conventions 1774-76 [11] | Self-government, but it is illegal and risky |
| Continental Congress delegates | Assembly or convention | First Congress, Philadelphia 1774 [36] | Influence and unity; the colony must follow its rules |

## 5. With Britain

| Power | Who | Real example | Trade-off |
|---|---|---|---|
| Comply with an Act | Governor, customs, everyone | Paying Sugar Act duties [18] | Crown calm; people angry, profits fall |
| Riot and intimidation | Crowds, Sons of Liberty | Stamp distributors forced to resign 1765 [verify]; Liberty riot 1768 [38] | Acts stop working; troops are sent (Boston, 1768) [38] |
| Fight in the courts | Merchants, lawyers | Sewall v. Hancock in vice-admiralty court (no jury), 1768-69 [38] | Lawful, slow, expensive |
| Protect neighbours from Crown inquiry | Whole community | Gaspee burned 1772; inquiry found no witnesses [39] | Solidarity; the threat of trials in England |
| Quartering troops | Assembly must pay | New York refused 1766, suspended 1767 [28] | Refuse and lose your assembly |
| Royal patronage | Governor | Posts, land grants, council seats for friends [verify] | Loyal friends; resentment from the left-out |
| Petition the King | Assembly or Congress | Congress's 1774 petition carried by the agents [31] | Peaceful; may be ignored |

## 6. Military and defence

| Power | Who | Real example | Trade-off |
|---|---|---|---|
| Militia laws and musters | Assembly; county lieutenants | Every free man of age enrolled [verify] | Defence; time off farms, Crown suspicion when drilled for politics |
| Frontier troops and rangers | Assembly votes pay | Pontiac's War 1763: Virginia woodsmen with Bouquet at Bushy Run [40][41] | Safety on the frontier, heavy debt |
| Powder magazines | Colony | Williamsburg magazine, emptied by Dunmore April 1775 [42] | Safe store, but whoever holds the key holds power |
| Militia against your own people | Governor | Alamance, NC, May 1771, against the Regulators [43] | Order restored, lasting bitterness |
| Frontier war | Governor and militia | Dunmore's War 1774, Point Pleasant, Treaty of Camp Charlotte [44] | Land and glory; lives, and Shawnee grievances |
| Minutemen and committee of safety | Provincial congress, towns | Massachusetts 1774-75: a quarter of the militia as minutemen, stores at Concord and Worcester [37][45] | Ready to defend; Britain sees rebellion |
| Gather arms and powder | Committees, towns | Concord stores, Feb 1775 [45] | Strength; Britain marches to seize them (19 Apr 1775) |

## 7. Frontier and Native nations

Native nations were sovereign peoples with their own councils and diplomacy, not "obstacles". Treaties were real
negotiations, often under pressure and sometimes signed by one nation for land another nation lived on.

| Power | Who | Real example | Trade-off |
|---|---|---|---|
| Obey or evade the Proclamation Line | Governor, settlers | Proclamation Oct 1763: no settlement or private land purchase west of the mountains; traders need licences [46] | Peace and Crown favour vs. land-hungry voters |
| Treaties and boundary lines | Crown superintendents with colony commissioners | Fort Stanwix 1768 with the Haudenosaunee (Six Nations), the line moved to the Ohio [47][48]; Hard Labor 1768 and Lochaber 1770 with the Cherokee [49] | Legal land; the Shawnee, Lenape and Mingo who lived there were not asked [49] |
| Indian trade regulation | Superintendents (Johnson, Stuart), colony licences | Licences and bonds under the Proclamation [46] | Fair trade and peace vs. traders' profits |
| Land companies | Wealthy investors, petitions to London | Ohio, Loyal, Mississippi companies [13][14] | Wealth for a few, conflict for many |
| Protect peaceful neighbours | Governor, assembly | Pennsylvania sheltered Moravian Lenape and Mohican Christians on Province Island; the Paxton men killed the Conestoga in Dec 1763 and marched on Philadelphia, stopped by talks (Franklin) 1764 [50][51] | Justice and honour vs. angry frontier voters; no one was tried |
| Gifts and diplomacy | Governor, interpreters | Gift-giving at treaty councils [47] | Coin now, peace later |
| Settlers crossing the line | Families, speculators | Kentucky opened after Camp Charlotte 1774 [44] | Growth vs. war |

## 8. Between colonies

| Power | Who | Real example | Trade-off |
|---|---|---|---|
| Settle boundary disputes | Proprietors, Crown, sometimes force | Mason-Dixon (peaceful) [15]; Connecticut vs. Pennsylvania over Wyoming Valley, Pennamite Wars from 1769 (armed) [52] | Peace with a survey vs. land by force |
| Intercolonial congress | Assemblies send delegates | Stamp Act Congress, New York, Oct 1765, nine colonies [53] | Unity; colonies whose governors blocked it stayed away |
| Committees of correspondence | Assemblies | Virginia's 1773 intercolonial committee [34] | Shared news and plans |
| Aid to a colony in trouble | Counties, towns, colonies | Boston Port Act relief 1774: rice from the Carolinas, flour, sheep, money from Virginia counties [54][55] | Generosity costs at home; builds Unity |
| Intercolonial trade | Merchants | Southern grain and rice to New England, fish and rum south [verify] | Trade both ways; rivals in shipping |

## 9. Courts and law

| Power | Who | Real example | Trade-off |
|---|---|---|---|
| County courts | Justices (local gentry) | Roads, tavern licences, orphans, small cases [verify] | Local control by the powerful |
| Juries | Freeholders | Parsons' Cause: Hanover jury gave the parson one penny, Dec 1763, after Patrick Henry's speech [56] | Local justice can defy the Crown |
| Debt and credit relief | Assembly | Two Penny Acts 1755, 1758, vetoed by the Crown [56] | Help for debtors; creditors and clergy angry |
| Vice-admiralty courts (no jury) | Crown judges | Hancock's Liberty case [38] | Effective for the Crown, hated as unfair |
| Fair trials for unpopular people | Lawyers, juries | John Adams defended the British soldiers after the Boston Massacre, 1770 [verify] | Principle vs. popularity |
| Court fees and honest officials | Assembly, governor | Regulators' complaints of excessive fees, North Carolina [43] | Officials' income vs. farmers' anger |

## 10. Hard history: slavery laws and choices (DRAFT FOR OWNER REVIEW)

About one in five people in the thirteen colonies was enslaved; in Virginia it was about two in five [verify].
Colonies made real, recorded choices about slavery, and those choices can be taught as **policy** without ever
letting a player buy or sell a person.

- **Duties on the slave trade, and Crown vetoes.** Virginia's Burgesses voted high duties to slow the trade and in
  April 1772 asked the King to let them stop it; the Crown refused, as it had in 1767 and 1769 [3][4]. Motives were
  mixed (fear of revolt and falling slave prices as well as conscience) **(debated)**.
- **Massachusetts** passed bills to end slave importation in 1771 and 1774; Governors Hutchinson and Gage refused
  to sign on London's instructions [57]. **Rhode Island** banned new importation in 1774 [58]; **Pennsylvania** raised
  its duty to £20 in 1773 [59].
- **Slave codes.** Laws such as Virginia's 1723 act controlled enslaved people's lives and trials [60].
- **Manumission rules.** From 1723 a Virginian could free an enslaved person only with the governor and council's
  approval for "meritorious services"; fewer than 25 were freed this way before the Revolution **(debated)** [61].
- **Quaker anti-slavery.** Philadelphia Quakers moved from 1774 to 1776 to disown members who bought or kept slaves;
  the first anti-slavery society met in Philadelphia, 14 April 1775 [62][63].
- **The Continental Association** (Oct 1774) pledged to stop importing enslaved people [36].
- **Dunmore** threatened in April 1775 to free enslaved people who joined the King [42].

**How the game can show this, never as buying people:** (1) Laws on the colony desk, "Duty on the slave trade" and
"Petition to end the trade", that cost Coin and Crown Favor and can be vetoed by Britain, just as in history; (2) an
event card when the Crown vetoes, explaining why; (3) a "Manumission law" choice and a Quaker character who asks for
it; (4) the plantation building's card says honestly that the work was done by enslaved people, with a story card;
(5) no enslaved people as a resource, a purchase, or a number to raise.

## Suggested action catalogue

Level: C = colony, T = town, P = person. **[exists]** = already a law or order in the game.

**Money**

| Action | Lvl | What it does | Pro | Con |
|---|---|---|---|---|
| Set taxes (low/normal/high) [exists] | C | Yearly income | Coin | Contentment |
| Issue paper money | C | Coin now, prices rise | Big Coin now | Crown Suspicion after 1764; inflation |
| Open a loan office | C | Lend to farmers for interest | Income for years, growth | Bad years cost Coin |
| Hold a lottery for a project | C | Pays for a road or college | No tax | Uncertain; banned after 1769 |
| Inspect tobacco / goods | C | Better prices for exports | +Wealth | Fees anger farmers |
| Audit the treasury | P | Check the treasurer | Prevents scandal | Offends a powerful friend |

**Economy and building**

| Action | Lvl | What it does | Pro | Con |
|---|---|---|---|---|
| Build buildings (farm, fishery, shipyard...) [exists] | T | Make goods | Output | Coin, goods, upkeep |
| Build a road / bridge | C | Link two towns | Trade, Defense | Coin, Timber |
| License a ferry | T | Crossing for trade | Small income, growth | Small cost |
| Hold a market day or fair | T | Sell goods locally | Coin, mood | Coin |
| Set land policy (cheap/strict) [exists] | C | Who settles | Growth vs. Coin | Frontier trouble |
| Grant land to a company | C | Investors settle the west | Coin, Influence | Native nations, Crown |
| Encourage homespun | C | Make own cloth | Less need for Imports, Patriot | Slower, costs Food/workers |
| Trade legally or smuggle [exists] | C | Who sees your cargo | Profit | Seizures, Suspicion |
| Sell or hold goods | C | Market timing | Better price | Spoilage |

**Social**

| Action | Lvl | What it does | Pro | Con |
|---|---|---|---|---|
| Fund poor relief | T | Care for the poor | Contentment, growth | Coin yearly |
| Allow inoculation | T | Fight smallpox | People | Riot risk this year |
| Charter a college | C | Train leaders | Influence later | Big cost, church quarrel |
| Appoint a public printer | C | Your news spreads | Influence, Patriot | Governor annoyed |
| Found a library / fire company | T | Civic club | Mood, fewer fire losses | Small cost |
| License taverns | T | Fees and meeting places | Coin, news | Rowdiness |
| Set tolerance (open/strict) [exists] | C | Dissenters' freedom | Settlers | Old church angry |
| Welcome immigrants | C | Advertise land | People | Friction |

**Political**

| Action | Lvl | What it does | Pro | Con |
|---|---|---|---|---|
| Pass resolves | C | Declare your rights | Patriot, Influence | Suspicion, dissolution risk |
| Petition the King [exists] | C | Loyal protest | Suspicion down | May be ignored |
| Instruct your London agent | P | Lobby Parliament | Softer Acts | Salary; humiliation risk |
| Send a circular letter | C | Invite unity | Unity | London targets you |
| Form a committee of correspondence | C | Share news | Lifts fog, Unity | Suspicion |
| Join a boycott [exists] | C | Stop imports | Unity, Patriot | Imports, merchants angry |
| Call a provincial convention | C | Govern without governor | Keeps going if dissolved | Illegal |
| Send delegates to Congress | C | Join the common cause | Service, Influence | Coin, follow its rules |
| Invite a leader [exists] | P | New Council member | Jobs, Influence | Coin |
| Give a leader a job | P | One task a year | Skill bonus | One job each |

**With Britain**

| Action | Lvl | What it does | Pro | Con |
|---|---|---|---|---|
| Set stance to Britain [exists] | C | Obey / protest / defy | Favor or Patriot | The other |
| Comply with an Act | C | Pay and obey | Crown calm | People angry |
| Fight it in court | P | Lawyers defend merchants | Lawful | Slow, costly |
| Allow protests (Sons of Liberty) | T | Let crowds act | Act weakened | Riot, troops |
| Quarter troops or refuse | C | Pay for soldiers | Favor | Coin, mood; refusal risks suspension |
| Seek the governor's favour | P | Ask for a post or grant | Favor, land | Seen as a placeman |

**Military**

| Action | Lvl | What it does | Pro | Con |
|---|---|---|---|---|
| Muster the militia [exists] | C | Drill | Defense | Coin, Suspicion |
| Raise frontier rangers | C | Guard the west | Defense west | Debt |
| Build a powder magazine | T | Store arms | Defense | Target for seizure |
| Form minutemen / committee of safety | C | Ready force (1774+) | Defense, Service | Big Suspicion |
| Gather powder and arms | C | Stockpile | War ready | Britain may raid |

**Frontier and Native nations**

| Action | Lvl | What it does | Pro | Con |
|---|---|---|---|---|
| Set western lands (respect/push) [exists] | C | Obey or cross the line | Land | War, Suspicion |
| Send gifts and an envoy | P | Diplomacy with a nation | Peace, trade | Coin |
| Sign a boundary treaty | C | Agreed line | Legal land | Other nations aggrieved |
| License Indian traders | C | Fair trade rules | Peace, Furs | Traders angry |
| Protect peaceful neighbours | C | Shelter, punish attackers | Honour, peace | Frontier voters angry |
| Send a scout | P | Explore | Lifts fog | Coin, risk |

**Between colonies**

| Action | Lvl | What it does | Pro | Con |
|---|---|---|---|---|
| Make a deal [exists] | C | Trade goods | What you lack | Goods |
| Send aid [exists] | C | Help the common cause / a colony | Service, Unity | Coin |
| Settle a boundary (survey or force) | C | End a dispute | Land or peace | Coin or Goodwill |
| Host an intercolonial congress | C | Others come to you | Influence | Coin |
| Share news by letter | C | Lift fog both ways | Trust | Secrets out |

**Courts**

| Action | Lvl | What it does | Pro | Con |
|---|---|---|---|---|
| Debtor relief act | C | Help debtors | Contentment | Creditors, Crown veto |
| Reform court fees | C | Honest officials | Backcountry calm | Officials angry |
| Defend the unpopular | P | Fair trial | Integrity, Influence later | Unpopular now |

**Hard history (owner review)**

| Action | Lvl | What it does | Pro | Con |
|---|---|---|---|---|
| Duty on the slave trade | C | Slow the trade | Teaches; Patriot | Crown veto, Favor |
| Petition to end the trade | C | Ask the King | Honour | Likely refused |
| Manumission law | C | Ease freeing | Teaches; Quakers pleased | Planters angry |

Other existing orders kept as they are: **Mission step** [exists].

## Sources

1. Library of Virginia, Colonial tax records guide: https://www.lva.virginia.gov/public/guides/va20_coltax.htm
2. Encyclopedia Virginia, The Parish in Colonial Virginia: https://encyclopediavirginia.org/entries/parish-in-colonial-virginia-the/ ; Virginia Places, Colonial taxes: https://virginiaplaces.org/taxes/taxcolonial.html
3. Address of the House of Burgesses to the King, 1772: https://en.wikisource.org/wiki/Address_of_the_House_of_Burgesses_to_the_King,_1772
4. Library of Virginia, Document Bank of Virginia: https://www.lva.virginia.gov/collections/educator-resources/dbva/items/show/187
5. Currency Act text, Avalon Project: https://avalon.law.yale.edu/18th_century/curency_act_1764.asp
6. Our American Revolution, Virginia and the Currency Act: https://www.ouramericanrevolution.org/index.cfm/page/view/m0070
7. Notre Dame Colonial Currency, Land offices: https://coins.nd.edu/ColCurrency/CurrencyIntros/IntroLandOffice.html ; Founders Online, Report on the State of the Currency 1752: https://founders.archives.gov/documents/Franklin/01-04-02-0128
8. NPS, Mountain Road Lottery ticket: https://npgallery.nps.gov/AssetDetail/6b05720e-dc36-4832-8fb4-e0e685113a3b ; https://en.wikipedia.org/wiki/Mountain_Road_Lottery
9. Encyclopedia Virginia, Tobacco Inspection Act 1730: https://encyclopediavirginia.org/primary-documents/an-act-for-amending-the-staple-of-tobacco-and-for-preventing-frauds-in-his-majestys-customs-1730/
10. Encyclopedia Virginia, Tobacco in Colonial Virginia: https://encyclopediavirginia.org/entries/tobacco-in-colonial-virginia/
11. `docs/history/virginia-1763.md` (this repo) and its sources
12. Virginia Places, Tobacco towns: https://virginiaplaces.org/vacities/24tobacco.html
13. Mount Vernon, Mississippi Land Company: https://www.mountvernon.org/digital-encyclopedia/article/mississippi-land-company
14. Virginia Places, Loyal Land Company: https://virginiaplaces.org/settleland/landloyal.html ; Ohio Company: https://virginiaplaces.org/settleland/ohio.html
15. American Heritage, Mason-Dixon: https://www.americanheritage.com/mason-dixon-their-line-and-its-legend ; ASCE: https://www.asce.org/about-civil-engineering/history-and-heritage/historic-landmarks/mason-dixon-line
16. Massachusetts Historical Society, Women and Nonimportation: https://masshist.org/learn/history-source-sets/women-and-nonimportation
17. Museum of the American Revolution, Age of Homespun: https://amrevmuseum.org/read-the-revolution/history/age-homespun
18. Journal of the American Revolution, The Sugar Act: https://allthingsliberty.com/2018/09/the-sugar-act-a-brief-history/
19. Colonial Williamsburg, poorhouse article: https://research.colonialwilliamsburg.org/foundation/journal/Autumn00/poorhouse.cfm
20. Penn Medicine, creation of Pennsylvania Hospital: https://www.uphs.upenn.edu/paharc/features/creation.html
21. Monticello, Inoculation: https://www.monticello.org/encyclopedia/inoculation/ ; Founders Online: https://founders.archives.gov/documents/Jefferson/01-02-02-0040
22. ushistory.org, Philadelphia firsts: https://ushistory.org/philadelphia/philadelphiafirsts.html
23. Encyclopedia Virginia, Great Awakening in Virginia: https://encyclopediavirginia.org/entries/great-awakening-in-virginia-the/
24. Encyclopedia Virginia, Baptists in Colonial Virginia: https://encyclopediavirginia.org/entries/baptists-in-colonial-virginia/
25. Encyclopedia Virginia, Virginia Resolves: https://encyclopediavirginia.org/primary-documents/virginia-resolves-on-the-stamp-act-1765/
26. Avalon Project, Virginia petition 1764: https://avalon.law.yale.edu/18th_century/petition_va_1764.asp
27. Massachusetts Commonwealth Museum, Road to Revolution: https://www.sec.state.ma.us/divisions/commonwealth-museum/exhibits/online/occupation/road-to-revolution-4.htm ; Colonial Society, Refusal to Rescind: https://www.colonialsociety.org/node/3675
28. Library of Congress timeline 1766-67: https://www.loc.gov/collections/continental-congress-and-constitutional-convention-from-1774-to-1789/articles-and-essays/timeline/1766-to-1767/
29. Colonial Williamsburg, Voting in Early America: https://research.colonialwilliamsburg.org/Foundation/journal/Spring07/elections.cfm
30. Keyssar table, State voting qualifications: https://wisc.pb.unizin.org/ls261/chapter/table-a-1/
31. ushistory.org, Franklin biography ch. 8: https://www.ushistory.org/franklin/biography/chap08.htm
32. Founders Online, Franklin to Cushing, Feb 1774: https://founders.archives.gov/documents/Franklin/01-21-02-0028 ; APS: https://www.amphilsoc.org/blog/how-alexander-wedderburn-cost-england-america
33. Massachusetts Historical Society, Committees: https://masshist.org/revolution/committees.php
34. Colonial Williamsburg, Committees of Correspondence: https://colonialwilliamsburg.org/learn/deep-dives/committees-of-correspondence
35. Colonial Williamsburg, Continental Association: https://colonialwilliamsburg.org/learn/deep-dives/continental-association
36. Avalon Project, Continental Association, 20 Oct 1774: https://avalon.law.yale.edu/18th_century/contcong_10-20-74.asp ; National Archives: https://visit.archives.gov/whats-on/explore-exhibits/first-continental-congress
37. NPS Minute Man NHP, Radicalization: https://www.nps.gov/mima/radicalization.htm
38. Legal Papers of John Adams (MHS), Sewall v. Hancock: https://www.masshist.org/publications/adams-papers/index.php/view/LJA02dg15
39. UK National Archives blog, Burning of HMS Gaspee: https://blog.nationalarchives.gov.uk/the-burning-of-hms-gaspee/
40. Mount Vernon, Pontiac's Rebellion: https://www.mountvernon.org/digital-encyclopedia/article/pontiacs-rebellion
41. U.S. Army, Bushy Run: https://www.army.mil/article/4153/training_ground_the_battle_of_bushy_run_august_5_6_1763
42. Colonial Williamsburg, The Gunpowder Incident: https://www.colonialwilliamsburg.org/discover/historic-area/historic-places/magazine/the-gunpowder-incident/ ; Encyclopedia Virginia: https://encyclopediavirginia.org/entries/the-gunpowder-incident/
43. NCpedia, Regulator Movement: https://www.ncpedia.org/history/colonial/regulator-movement ; NC Historic Sites, Alamance: https://historicsites.nc.gov/all-sites/alamance-battleground/history
44. Encyclopedia Virginia, Lord Dunmore's War: https://encyclopediavirginia.org/entries/lord-dunmores-war/
45. NPS Minute Man NHP, April 19, 1775: https://www.nps.gov/mima/learn/historyculture/april-19-1775.htm
46. Avalon Project, Royal Proclamation 1763: https://avalon.law.yale.edu/18th_century/proc1763.asp
47. NPS, 1768 Boundary Line Treaty of Fort Stanwix: https://www.nps.gov/articles/000/1768-boundary-line-treaty-of-fort-stanwix.htm
48. Encyclopedia Virginia, Treaty of Fort Stanwix: https://encyclopediavirginia.org/entries/the-treaty-of-fort-stanwix-1768/
49. Encyclopedia Virginia, Treaty of Hard Labor: https://encyclopediavirginia.org/entries/the-treaty-of-hard-labor-1768/ ; Treaty of Lochaber: https://encyclopediavirginia.org/primary-documents/the-treaty-of-lochaber-october-18-1770/
50. Encyclopedia of Greater Philadelphia, Pontiac's War and the Paxton Boys: https://philadelphiaencyclopedia.org/?p=11615
51. Founders Online, Franklin, Narrative of the Late Massacres: https://founders.archives.gov/documents/Franklin/01-11-02-0012
52. ConnecticutHistory.org, The Susquehanna Settlers: https://connecticuthistory.org/the-susquehanna-settlers/
53. Encyclopedia Virginia, Declaration of Rights and Grievances: https://encyclopediavirginia.org/primary-documents/the-declaration-of-rights-and-grievances-of-the-stamp-act-congress-october-19-1765/
54. Founders Online, Samuel Cooper to Franklin, 15 Aug 1774: https://founders.archives.gov/documents/Franklin/01-21-02-0145
55. Founders Online, Donation for the Boston Poor from two Virginia counties: https://founders.archives.gov/documents/Adams/06-02-02-0063
56. Encyclopedia Virginia, Two Penny Acts: https://encyclopediavirginia.org/entries/two-penny-acts-1755-1758/ ; Historic St. John's Church, Parsons' Cause: https://www.historicstjohnschurch.org/parsons-cause
57. Massachusetts Commonwealth Museum, Freedom's Agenda: https://www.sec.state.ma.us/divisions/commonwealth-museum/exhibits/online/freedoms-agenda/freedoms-agenda-2.htm
58. Learning for Justice, Rhode Island act of 1774: https://www.learningforjustice.org/classroom-resources/texts/hard-history/an-act-for-prohibiting-the-importation-of-negroes
59. E. R. Turner, Slavery in Pennsylvania (1911): https://gutenberg.org/files/44579/old/44579-h/44579-h.htm
60. Encyclopedia Virginia, Act of 1723 on trials of enslaved people: https://encyclopediavirginia.org/primary-documents/an-act-directing-the-trial-of-slaves-committing-capital-crimes-and-for-the-more-effectual-punishing-conspiracies-and-insurrections-of-them-and-for-the-better-government-of-negros-mulattos-and-in/
61. New-York Historical Society, Conditional manumission laws: https://wams.nyhistory.org/colonies-and-revolution/english-colonies/conditional-manumission-laws/ ; Our American Revolution: https://ouramericanrevolution.org/index.cfm/page/view/m0153
62. Historical Society of Pennsylvania, PAS papers: https://www2.hsp.org/collections/manuscripts/p/PAS0490.html
63. American Battlefield Trust, Quakers Address the Problem of Slavery: https://www.battlefields.org/learn/primary-sources/quakers-address-problem-slavery

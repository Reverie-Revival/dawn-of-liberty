# Dawn of Liberty: The Thirteen Colonies

A free, original, turn-based strategy game about the road to the Declaration of Independence, 1763 to 1776.

You run one of the thirteen colonies on a hand-coloured map of the period. Grow your towns, trade, keep your people
content, and deal with the other colonies and with Britain. Every year everyone decides at once, then the year
resolves together. Real events and real people turn up as cards you can click, history is the default track, and
your choices can bend it. The colonies must unite enough to declare independence, while each one competes to be the
best. There are four endings (Declaration Day, A House Divided, The Olive Branch, The King's Peace), and every colony
is ranked 1 to 13 whichever one happens.

**Play it:** https://reverie-revival.github.io/dawn-of-liberty/ (works on a computer or tablet; on an iPad, use
Share > Add to Home Screen and it updates itself).

## Status: early preview
The map is built: three zoom levels (all colonies, one colony, street level), the real coastline, towns that grow,
clickable towns and buildings, and a fog of war drawn as clouds. The rules engine (economy, Britain's Acts,
boycotts, migration, the 1776 vote, the endings) is built and tested with robot players, but is not joined to the
map yet, so there are no turns to play. Next: make a year playable on the map.

## How it is built
Plain HTML, CSS and JavaScript on a canvas: no build step, no libraries (except a frozen, reviewed copy of PeerJS for
future multiplayer). Run the checks with `tools/check.sh` (macOS built-in `jsc`). Design and plan are in
`docs/decisions/`. Map data: Made with [Natural Earth](https://www.naturalearthdata.com) (public domain).

Made by a family. No ads, no accounts, no tracking.

&copy; 2026 Reverie Revival. All rights reserved: see `LICENSE`.

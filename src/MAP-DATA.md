# Map data for Dawn of Liberty

## Where the coast, lakes and rivers come from

**Natural Earth** (naturalearthdata.com), a free map data set. Repository: `nvkelso/natural-earth-vector`, folder `geojson/`,
VERSION `5.2.0-pre`.

Public domain. Credit is not required, but we give it anyway: "Made with Natural Earth" (shown in the help line on the map page).

Files used, with their git blob SHA-1 (from the repository):

| File | Used for | git blob SHA-1 |
|---|---|---|
| `ne_10m_land.geojson` | land outline, islands | `2d76878175b8054acd9c5a52917ee9ea59a36fc5` |
| `ne_10m_lakes_north_america.geojson` | lakes | `77bcc0e9fbfd65964b38cf9dd2de64cb6bed3ba1` |
| `ne_10m_lakes.geojson` | large lakes (the Great Lakes) | `e48ec603e0943b62f8c81960fb990bb6bab4a4a8` |
| `ne_10m_rivers_north_america.geojson` | rivers | `4e5781aae93165bf0ce59a727fc1de32ad27f1ac` |

## What was kept

`tools/map-data.js` cut out the East Coast box (longitude -90 to -50, latitude 24.3 to 50: from the Mississippi's edge to Newfoundland, and the whole of Florida), simplified the lines, and kept only
coordinates and English names (and a river size rank). Nothing else from the original files is used. The result is
`src/ne-geo.js` (about 510 KB). To rebuild it, see the header of `tools/map-data.js`.

Natural Earth's North America rivers file leaves out the biggest rivers (Hudson, Delaware, Susquehanna, Potomac, James, Connecticut,
Savannah and a few more). Those few are drawn by hand in `src/geo.js` (they also mark where the borders run).

## What is NOT from Natural Earth

* **The 1763 colony borders and the Proclamation Line are hand-drawn and approximate.** They follow rivers and the coast as well as we could
  place them, but no 1763 survey data is used. Border points that end at the coast are snapped onto the Natural Earth shore so the colonies
  fit the real coastline with no gaps.
* The Appalachian hill symbols are drawn along hand-placed lines.
* Native nation labels, Indian Reserve and place names are placed roughly, from general knowledge, and are marked approximate.
* Towns are placed by hand at approximate positions (a few miles off is possible) and their populations and dates are approximate and still
  to be verified against sources.

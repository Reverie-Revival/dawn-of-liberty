#!/bin/bash
# CHECK EVERYTHING before publishing.
#   tools/check.sh
# 1. Syntax-checks every JavaScript file (the frozen PeerJS copy is skipped).
# 2. Confirms the PeerJS copy is unchanged.
# 3. Confirms the manifest parses and the app icons exist.
# 4. Makes sure every page's script and style ?v= tags match the files (tools/stamp-versions.sh fixes them).
# 5. Looks for personal details that must never go in a public repo.
# 6. Plays robot games of the rules engine (tools/tests/sim.js).
# 7. Tests the map data and town generator (tools/tests/map.js).
# 8. Tests the join between map and engine (tools/tests/play.js).
# 9. Tests trouble (events), acts and the Crown's veto (tools/tests/events.js).
# 10. Tests Crown Favor, joint ventures, Committees and the common cause (tools/tests/crown.js).
# 11. Tests the Growth line, town milestones, the western chain and the furs trade (tools/tests/growth.js).
# 12. Tests order slots (tools/tests/slots.js).
# 13. Tests the player mat: six plan tracks, this year's goals and stars, set-your-focus (tools/tests/mat.js).
# 14. Tests the mailbox: letters one at a time, the advisor waits his turn (tools/tests/letters.js).
# 15. Tests the Overview score page (tools/tests/overview.js).
# 16. Tests the desk panel's one-card-per-building grouping (tools/tests/desk.js).
# 17. Tests town lots: flipping between towns and the build-here pins (tools/tests/lots.js).
# 18. Tests Council jobs (tools/tests/jobs.js).
# 19. Tests game feel: the next-step chip, the boycott tally and trouble markers (tools/tests/juice.js).
# 20. Tests moving prices: repeatable, told a year ahead, and true (tools/tests/prices.js).
# 21. Tests Powers: deed then pay, the Trade road, old saves (tools/tests/powers.js).
# 22. Tests home goods: Timber, the buying limit, the full storehouse, Rum (tools/tests/goods.js).
# Uses macOS's built-in JavaScript engine (jsc), so nothing needs installing.
cd "$(dirname "$0")/.." || exit 1
JSC=/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc
problems=0
say_problem() { echo "  PROBLEM: $1"; problems=$((problems + 1)); }

echo "1. Syntax check"
while IFS= read -r f; do
  out=$("$JSC" -e "checkSyntax('$f')" 2>&1)
  [ -n "$out" ] && say_problem "$f: $out"
done < <(find . -name "*.js" -not -path "./shared/vendor/*" -not -path "./.git/*")
echo "   done"

echo "2. PeerJS copy unchanged"
expected="7604d8c31bec4f134b0d15c2d80b1d095ea18af005354f439f14291fcd7b4168"
actual=$(shasum -a 256 shared/vendor/peerjs/peerjs.min.js 2>/dev/null | cut -d' ' -f1)
[ "$actual" = "$expected" ] && echo "   ok" || say_problem "shared/vendor/peerjs/peerjs.min.js is missing or has changed"

echo "3. Manifest parses and the app icons exist"
out=$("$JSC" -e "JSON.parse(readFile('manifest.webmanifest')); print('ok')" 2>&1)
[ "$out" = "ok" ] && echo "   manifest ok" || say_problem "manifest.webmanifest does not parse: $out"
for f in icons/apple-touch-icon.png icons/icon-192.png icons/icon-512.png icons/favicon-32.png manifest.webmanifest; do
  [ -s "$f" ] || say_problem "$f is missing"
done
echo "   done"

echo "4. Every page's file versions are stamped (so iPads get new files right after a publish)"
tools/stamp-versions.sh --check || say_problem "file versions are out of date: run tools/stamp-versions.sh"
echo "   done"

echo "5. No personal details in files that would be published"
# Words that would point to the family. Add to this list if needed.
if git rev-parse --git-dir >/dev/null 2>&1; then
  files=$(git ls-files -co --exclude-standard)
else
  files=$(find . -type f -not -path "./.git/*" | sed 's#^\./##')
fi
hits=$(echo "$files" | grep -v -E '^tools/check.sh$|\.(jpg|jpeg|png|gif|webp|ico)$|^shared/vendor/' \
  | xargs grep -l -I -i -E "Jim's|Belden|beja0502|year-old|my son|our son" 2>/dev/null)
[ -z "$hits" ] && echo "   ok" || say_problem "check these files for personal details: $hits"

echo "6. Rules engine (robot games: same seed gives same game, bad orders rejected, all four endings reachable)"
result=$("$JSC" tools/tests/sim.js -- "$PWD" quick 2>&1)
echo "$result" | sed 's/^/   /'
echo "$result" | grep -q -E "BUG|FAIL|Exception|Error" && say_problem "rules engine test failed"

echo "7. Map (towns on land and in their colony, borders, colours, zoom limits, stable town growth)"
result=$("$JSC" tools/tests/map.js -- "$PWD" 2>&1)
echo "$result" | sed 's/^/   /'
echo "$result" | grep -q -E "FAIL|Exception|Error" && say_problem "map test failed"

echo "8. The join (DolPlay matches the engine exactly, bad orders rejected, saves restore, towns grow sensibly)"
result=$("$JSC" tools/tests/play.js -- "$PWD" quick 2>&1)
echo "$result" | sed 's/^/   /'
echo "$result" | grep -q -E "BUG|FAIL|Exception|Error" && say_problem "play (join) test failed"

echo "9. Trouble and acts (events grow and shrink, the Crown's veto is visible, old saves upgrade)"
result=$("$JSC" tools/tests/events.js -- "$PWD" 2>&1)
echo "$result" | sed 's/^/   /'
echo "$result" | grep -q -E "BUG|FAIL|Exception|Error" && say_problem "events test failed"

echo "10. Crown Favor pays, joint ventures, Committees of Correspondence, resolves that fade, the common cause"
result=$("$JSC" tools/tests/crown.js -- "$PWD" 2>&1)
echo "$result" | sed 's/^/   /'
echo "$result" | grep -q -E "BUG|FAIL|Exception|Error" && say_problem "crown test failed"

echo "11. Growth line, market days, town milestones, the western chain, Native trust and the furs trade (tools/tests/growth.js)"
result=$("$JSC" tools/tests/growth.js -- "$PWD" 2>&1)
echo "$result" | sed 's/^/   /'
echo "$result" | grep -q -E "BUG|FAIL|Exception|Error" && say_problem "growth test failed"

echo "12. Order slots: two to start, five at most, opened by Mission deeds and Coin (tools/tests/slots.js)"
result=$("$JSC" tools/tests/slots.js -- "$PWD" 2>&1)
echo "$result" | sed 's/^/   /'
echo "$result" | grep -q -E "BUG|FAIL|Exception|Error" && say_problem "slots test failed"

echo "13. Player mat: six plan tracks fill, yearly goals can be met and are judged, focus, old saves (tools/tests/mat.js)"
result=$("$JSC" tools/tests/mat.js -- "$PWD" 2>&1)
echo "$result" | sed 's/^/   /'
echo "$result" | grep -q -E "BUG|FAIL|Exception|Error" && say_problem "mat test failed"

echo "14. Mailbox: letters read one at a time, the advisor waits his turn (tools/tests/letters.js)"
result=$("$JSC" tools/tests/letters.js -- "$PWD" 2>&1)
echo "$result" | sed 's/^/   /'
echo "$result" | grep -q -E "BUG|FAIL|Exception|Error" && say_problem "letters test failed"

echo "15. Overview: no place before a year is played, parts add up, unmet colonies unnamed (tools/tests/overview.js)"
result=$("$JSC" tools/tests/overview.js -- "$PWD" 2>&1)
echo "$result" | sed 's/^/   /'
echo "$result" | grep -q -E "BUG|FAIL|Exception|Error" && say_problem "overview test failed"

echo "16. Desk panel: one card per building, town picker default (tools/tests/desk.js)"
result=$("$JSC" tools/tests/desk.js -- "$PWD" 2>&1)
echo "$result" | sed 's/^/   /'
echo "$result" | grep -q -E "BUG|FAIL|Exception|Error" && say_problem "desk test failed"

echo "17. Town lots: arrows between towns, pins never overlap (tools/tests/lots.js)"
result=$("$JSC" tools/tests/lots.js -- "$PWD" 2>&1)
echo "$result" | sed 's/^/   /'
echo "$result" | grep -q -E "BUG|FAIL|Exception|Error" && say_problem "lots test failed"

echo "18. Council jobs: one a year each, they use order slots (tools/tests/jobs.js)"
result=$("$JSC" tools/tests/jobs.js -- "$PWD" 2>&1)
echo "$result" | sed 's/^/   /'
echo "$result" | grep -q -E "BUG|FAIL|Exception|Error" && say_problem "jobs test failed"

echo "19. Game feel: the next-step chip, the boycott tally, trouble markers (tools/tests/juice.js)"
result=$("$JSC" tools/tests/juice.js -- "$PWD" 2>&1)
echo "$result" | sed 's/^/   /'
echo "$result" | grep -q -E "BUG|FAIL|Exception|Error" && say_problem "game feel test failed"

echo "20. Prices move, and the news of them comes true (tools/tests/prices.js)"
result=$("$JSC" tools/tests/prices.js -- "$PWD" 2>&1)
echo "$result" | sed 's/^/   /'
echo "$result" | grep -q -E "BUG|FAIL|Exception|Error" && say_problem "price test failed"

echo "21. Powers: deed, then pay; the Trade road (tools/tests/powers.js)"
result=$("$JSC" tools/tests/powers.js -- "$PWD" 2>&1)
echo "$result" | sed 's/^/   /'
echo "$result" | grep -q -E "BUG|FAIL|Exception|Error" && say_problem "Powers test failed"

echo "22. Home goods: Timber in every building, the buying limit, the full storehouse, Rum (tools/tests/goods.js)"
result=$("$JSC" tools/tests/goods.js -- "$PWD" 2>&1)
echo "$result" | sed 's/^/   /'
echo "$result" | grep -q -E "BUG|FAIL|Exception|Error" && say_problem "goods test failed"

echo
if [ "$problems" -eq 0 ]; then echo "All checks passed."; else echo "$problems problem(s) found."; exit 1; fi

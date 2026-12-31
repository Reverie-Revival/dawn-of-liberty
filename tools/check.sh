#!/bin/bash
# CHECK EVERYTHING before publishing.
#   tools/check.sh
# 1. Syntax-checks every JavaScript file (the frozen PeerJS copy is skipped).
# 2. Confirms the PeerJS copy is unchanged.
# 3. Confirms the manifest parses and the app icons exist.
# 4. Makes sure every page's script and style ?v= tags match the files (tools/stamp-versions.sh fixes them).
# 5. Looks for personal details that must never go in a public repo.
# 6 on. The tests in tools/tests/, three at a time (each file says what it guards).
# Uses macOS's built-in JavaScript engine (jsc), so nothing needs installing.
cd "$(dirname "$0")/.." || exit 1
JSC=/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc
problems=0
say_problem() { echo "  PROBLEM: $1"; problems=$((problems + 1)); }

echo "1. Syntax check"
while IFS= read -r f; do
  out=$("$JSC" -e "checkSyntax('$f')" 2>&1)
  [ -n "$out" ] && say_problem "$f: $out"
done < <(find . -name "*.js" -not -path "./shared/vendor/*" -not -path "./.git/*" -not -path "./.claude/*")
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

# The tests below only read the game files, so they run side by side, three at a time (this is a light laptop),
# and their results are printed in order afterwards.
OUT=$(mktemp -d) || exit 1
trap 'rm -rf "$OUT"' EXIT
AT_ONCE=3
NAMES=(); TITLES=()
test_one() {   # test_one <file in tools/tests> "<title>" [extra argument]
  local n=${#NAMES[@]}
  NAMES+=("$1"); TITLES+=("$2")
  while [ "$(jobs -rp | wc -l)" -ge "$AT_ONCE" ]; do sleep 0.3; done
  ( "$JSC" "tools/tests/$1.js" -- "$PWD" $3 >"$OUT/$n" 2>&1 || echo "Exception: the test did not finish" >>"$OUT/$n" ) &
}
test_one sim      "Rules engine (robot games: same seed gives same game, bad orders rejected, all four endings reachable)" quick
test_one map      "Map (towns on land and in their colony, borders, colours, zoom limits, stable town growth)"
test_one play     "The join (DolPlay matches the engine exactly, bad orders rejected, saves restore, towns grow sensibly)" quick
test_one events   "Trouble and acts (events grow and shrink, the Crown's veto is visible, old saves upgrade)"
test_one crown    "Crown Favor pays, joint ventures, Committees of Correspondence, resolves that fade, the common cause"
test_one growth   "Growth line, market days, town milestones, the western chain, Native trust and the furs trade"
test_one slots    "One pick a year in each tab, one shared pot, Extra hands"
test_one mat      "Player mat: six plan tracks fill, yearly goals can be met and are judged, focus, old saves"
test_one letters  "Mailbox: letters read one at a time, the advisor waits his turn"
test_one letter-words "Letters: every year has the news, what it means, what to do, and buttons that lead somewhere"
test_one advisor  "Advisor: every new game starts the introduction; a carried-on game keeps the choice"
test_one overview "Overview: no place before a year is played, parts add up, unmet colonies unnamed"
test_one desk     "Desk panel: one card per building, town picker default"
test_one lots     "Town lots and faces: arrows between towns, pins never overlap, faces never cover a town name"
test_one town     "Buildings stand in sensible places in every town"
test_one jobs     "Council jobs: one a year each, they use an Extra hand"
test_one juice    "Game feel: the next-step chip, the boycott tally, trouble markers"
test_one prices   "Prices move, and the news of them comes true"
test_one unlocks  "Keys: a calm first year, locked cards, nothing dated shown early, every key in every colony can be opened"
test_one powers   "Powers: deed, then pay; the Trade road"
test_one board    "Boards: eight places, ranks, meters, where each law lives, what each good is for"
test_one goods    "Goods: every good has a job, the buying limit, the full storehouse"
test_one tiles    "Tiles: Costs, Now and Opens on every choice, and ghost numbers that come true"
test_one friends  "Friends and rivals: standing from trade, rivals refuse, old saves"
test_one powerfx  "Powers do what their cards say (storehouse, accepted powers are owned, payments not discounted)"
test_one piles    "Seven piles: Defense counts in every ending, every Score is what the engine does, goals picked by points"
test_one future   "Nothing about the future: no later year or Act is named in 1763, 1766 or 1770"
wait
for n in "${!NAMES[@]}"; do
  echo "$((n + 6)). ${TITLES[$n]} (tools/tests/${NAMES[$n]}.js)"
  result=$(cat "$OUT/$n")
  echo "$result" | sed 's/^/   /'
  echo "$result" | grep -q -E "BUG|FAIL|Exception|Error" && say_problem "${NAMES[$n]} test failed"
done

echo
if [ "$problems" -eq 0 ]; then echo "All checks passed."; else echo "$problems problem(s) found."; exit 1; fi

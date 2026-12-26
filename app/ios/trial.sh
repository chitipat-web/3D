#!/bin/bash
# Runs the debug app on a booted simulator, takes the pictures ../trial.js asks for.
#   app/ios/trial.sh <path to ZX6R.app> <folder for the pictures>
set -u
app=$1; out=$2; here=$(cd "$(dirname "$0")" && pwd); id=io.github.chitipatweb.zx6r
mkdir -p "$out"; log="$out/trial.log"; : > "$log"
xcrun simctl install booted "$app"
# An Intel Mac on GitHub has neither a graphics card nor a sound card. iOS ends
# the drawing of a page that takes longer than about half a minute, and its sound
# system gives up as well: so fewer pixels there, no sound, and the light picture
# that the game takes by itself after losing its drawing twice (src/lost.js).
# The page draws there, too, as it does after the app had trouble with it.
[ "$(uname -m)" = x86_64 ] && export SIMCTL_CHILD_ZX6R_WEB=1 SIMCTL_CHILD_ZX6R_FIRST="Object.defineProperty(window, 'devicePixelRatio', { value: 0.5 }); delete window.AudioContext; delete window.webkitAudioContext; try { localStorage.getItem('zx6r-settings') || localStorage.setItem('zx6r-settings', '{\"look\":\"smooth\",\"fps\":60,\"scene\":\"drawn\"}'); } catch {}"
# as if its screen showed 120: a simulated one never does, but the drawing is the same
[ "$(uname -m)" = arm64 ] && export SIMCTL_CHILD_ZX6R_FAST=${FAST:-120}
# all of the app's shaders at once
[ "${PART:-all}" = far ] && export SIMCTL_CHILD_ZX6R_ALL=1
SIMCTL_CHILD_ZX6R_TRIAL="window.__slow = ${SLOW:-1}; window.__part = '${PART:-all}';
$(cat "$here/../$([ "${PART:-all}" = card ] && echo card || echo trial).js")" xcrun simctl launch --console-pty booted $id > "$log" 2>&1 &
# How much memory the page, its drawing and the app hold, every two seconds: a phone
# ends a page that takes too much, a simulated one does not.
sizes() {
  while sleep 2; do
    ps -axo pid=,comm= | grep -E 'WebKit\.(WebContent|GPU)|/ZX6R$' | awk '{ p = $1; sub(/.*\//, ""); sub(/com.apple.WebKit./, ""); print p, $1 }' > "$out/who.txt"
    top -l 1 -stats pid,mem | awk 'NR == FNR { who[$1] = $2; next } $1 in who { printf "%s %s; ", who[$1], $2 }' "$out/who.txt" -
    grep -a STEP "$log" | tail -1 | sed 's/.*STEP/|/'
    [ -s "$out/who.txt" ] || echo
  done
}
[ "${PART:-all}" = far ] && { sizes > "$out/memory.txt" 2>&1 & trap "kill $!" EXIT; }
few() { # few <seconds> <command>: for so long at most
  local most=$1; shift
  "$@" & local it=$!
  for ((i = 0; i < most * 2; i++)); do kill -0 $it 2> /dev/null || { wait $it; return; }; sleep 0.5; done
  kill -9 $it; echo "took more than $most s"; return 1
}
shoot() { # says why when it cannot
  few 60 xcrun simctl io booted screenshot "$out/$1.png" > "$out/shot.txt" 2>&1 && return
  { echo "no picture of $1:"; cat "$out/shot.txt"; [ -e "$out/screens.txt" ] || few 30 xcrun simctl io booted enumerate > "$out/screens.txt" 2>&1; } >> "$out/pictures.txt"
}
seen=""; end=$((SECONDS + ${PATIENCE:-1200}))
while [ $SECONDS -lt $end ]; do
  for step in $(grep -ao 'STEP [a-z]*' "$log" | cut -d' ' -f2); do
    case " $seen " in *" $step "*) ;; *) shoot "$step"; seen="$seen $step" ;; esac
  done
  grep -aq 'log END' "$log" && break
  grep -aq 'BAD far' "$log" && [ "${PART:-all}" = card ] && break
  # ended by a mistake, not by the page starting again
  grep -a 'trial ended failure' "$log" | grep -aqv 'no longer reachable' && break
  sleep 0.5
done
# what the app drew, as the page got it: a screenshot can come much later than its step
for name in $(grep -ao 'PICTURE [a-z0-9]* ' "$log" | sort -u | cut -d' ' -f2); do
  grep -a "PICTURE $name " "$log" | sed 's/.*PICTURE [a-z0-9]* //' | tr -d '\r' | sort -u | cut -d' ' -f2 | tr -d '\n' | base64 -D > "$out/drawn-$name.jpg"
done
grep -av 'PICTURE ' "$log" > "$out/said.log"; mv "$out/said.log" "$log"
cat "$log"
shoot end; cat "$out/pictures.txt" 2> /dev/null
xcrun simctl spawn booted log show --last 20m --style compact --predicate 'process BEGINSWITH "com.apple.WebKit" OR process == "ZX6R"' > "$out/system.log" 2>&1 &
reader=$!; for i in $(seq 90); do kill -0 $reader 2> /dev/null || break; sleep 1; done; kill $reader 2> /dev/null # it can go on for ever
cp ~/Library/Logs/DiagnosticReports/*{WebKit,ZX6R}* "$out" 2> /dev/null
xcrun simctl terminate booted $id
bad=$(grep -aE 'BAD|ended by the system' "$log")
# what goes wrong while its drawing is taken away does not count if it got over it
bad+=$(awk '/started again by itself/ { e = "" } /error unc|error unh/ { e = e $0 "\n" } END { printf "%s", e }' "$log")
grep -aq 'log END' "$log" && [ -z "$bad" ]

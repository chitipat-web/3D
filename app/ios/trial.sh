#!/bin/bash
# Runs the debug app on a booted simulator, takes the pictures ../trial.js asks for.
#   app/ios/trial.sh <path to ZX6R.app> <folder for the pictures>
set -u
app=$1; out=$2; here=$(cd "$(dirname "$0")" && pwd); id=io.github.chitipatweb.zx6r
mkdir -p "$out"; log="$out/trial.log"; : > "$log"
xcrun simctl install booted "$app"
# An Intel Mac on GitHub has neither a graphics card nor a sound card. iOS ends
# the drawing of a page that takes longer than about half a minute, and its sound
# system gives up as well: so fewer pixels there, and no sound.
[ "$(uname -m)" = x86_64 ] && export SIMCTL_CHILD_ZX6R_FIRST="Object.defineProperty(window, 'devicePixelRatio', { value: 0.5 }); delete window.AudioContext; delete window.webkitAudioContext;"
SIMCTL_CHILD_ZX6R_TRIAL="window.__slow = ${SLOW:-1};
$(cat "$here/../trial.js")" xcrun simctl launch --console-pty booted $id > "$log" 2>&1 &
seen=""; end=$((SECONDS + ${PATIENCE:-900}))
while [ $SECONDS -lt $end ]; do
  for step in $(grep -ao 'STEP [a-z]*' "$log" | cut -d' ' -f2); do
    case " $seen " in *" $step "*) ;; *) xcrun simctl io booted screenshot "$out/$step.png" > /dev/null 2>&1; seen="$seen $step" ;; esac
  done
  grep -aq 'log END' "$log" && break
  sleep 0.5
done
cat "$log"
xcrun simctl io booted screenshot "$out/end.png" > /dev/null 2>&1
xcrun simctl spawn booted log show --last 20m --style compact --predicate 'process BEGINSWITH "com.apple.WebKit" OR process == "ZX6R"' > "$out/system.log" 2>&1 &
reader=$!; for i in $(seq 90); do kill -0 $reader 2> /dev/null || break; sleep 1; done; kill $reader 2> /dev/null # it can go on for ever
cp ~/Library/Logs/DiagnosticReports/*{WebKit,ZX6R}* "$out" 2> /dev/null
xcrun simctl terminate booted $id
bad=$(grep -aE 'BAD|error unc|error unh|ended by the system' "$log")
# what the page says while its drawing is taken away does not count if it got over it
grep -aq 'started again by itself' "$log" && bad=$(echo "$bad" | grep -v 'WebGL2RenderingContext')
grep -aq 'log END' "$log" && [ -z "$bad" ]

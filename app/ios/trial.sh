#!/bin/bash
# Runs the debug app on a booted simulator, takes the pictures ../trial.js asks for.
#   app/ios/trial.sh <path to ZX6R.app> <folder for the pictures>
set -u
app=$1; out=$2; here=$(cd "$(dirname "$0")" && pwd)
mkdir -p "$out"; log="$out/trial.log"; : > "$log"
xcrun simctl install booted "$app"
SIMCTL_CHILD_ZX6R_TRIAL="$(cat "$here/../trial.js")" xcrun simctl launch --console-pty booted io.github.chitipatweb.zx6r > "$log" 2>&1 &
seen=""
for _ in $(seq 1 600); do
  for step in $(grep -ao 'STEP [a-z]*' "$log" | cut -d' ' -f2); do
    case " $seen " in *" $step "*) ;; *) sleep 1; xcrun simctl io booted screenshot "$out/$step.png" > /dev/null 2>&1; seen="$seen $step" ;; esac
  done
  grep -aq 'log END' "$log" && break
  sleep 0.5
done
cat "$log"
xcrun simctl terminate booted io.github.chitipatweb.zx6r
grep -aq 'log END' "$log" && ! grep -aqE 'BAD|error unc|error unh|ended by the system' "$log"

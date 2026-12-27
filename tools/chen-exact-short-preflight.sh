#!/usr/bin/env bash
# Independent exact source preflight; no mandatory proof edits.
set -euo pipefail
test "$(git rev-parse HEAD)" = "a566da41e10ad60bc79214d95f7bac5d953d363f"
test "$(git rev-parse HEAD^{tree})" = "091d385e8ac519a98a0281a40550738ee3f826d2"
git diff --exit-code HEAD
if [ "${1:-host}" = "code" ]; then
  nsh.exe --version | grep -F "nsh 0.9.0 (24aaed6)"
  nsh.exe check
fi
node --experimental-strip-types tools/verify-h4b-chen.mjs --host-only
if [ "${1:-host}" = "host" ] || [ "${1:-host}" = "code" ]; then
  git diff --exit-code HEAD
  exit 0
fi
test "${1:-}" = "wire"
trap 'rm -f formal/ChenWireProbe.lean' EXIT
cat > formal/ChenWireProbe.lean <<'CHEN_PROBE_EXACT'
import OpenSha.State
open Lean OpenSha

def field (j : Json) (key : String) : IO Json := IO.ofExcept (j.getObjVal? key)
def decode (j : Json) : IO OpenSha.Frame := IO.ofExcept (fromJson? j)

def main (args : List String) : IO Unit := do
  let [path] := args | throw (IO.userError "expected fixture path")
  let root ← IO.ofExcept (Json.parse (← IO.FS.readFile path))
  let ordinary ← decode (← field root "ordinary")
  unless ordinary.pilot.chenCards.isEmpty && ordinary.pilot.chenTargets.isEmpty && ordinary.pilot.chenPaid == 0 &&
    ordinary.pilot.chenRetrials.isEmpty && ordinary.pilot.chenPending.isEmpty && ordinary.pilot.chenRewards.isEmpty &&
    ordinary.pilot.chenJournal.isEmpty do throw (IO.userError "ordinary defaults")
  let pay ← decode (← field root "pay")
  unless pay.pilot.tag == "chenPay" && !pay.pilot.chenCards.isEmpty do throw (IO.userError "actual pay")
  let target ← decode (← field root "target")
  unless target.pilot.tag == "chenTarget" && !target.pilot.chenTargets.isEmpty && target.pilot.chenPaid > 0 do
    throw (IO.userError "actual target")
  let retrial ← decode (← field root "retrial")
  unless retrial.pilot.tag == "chenRetrial" && retrial.pilot.chenPending.any (fun p => p.card > 0) &&
    !retrial.pilot.chenRetrials.isEmpty do throw (IO.userError "actual retrial")
  for n in [0,1,2,3] do
    let actual ← decode (← field root ("kind" ++ toString n))
    unless actual.pilot.chenJournal.any (fun j => j.kind == n && j.card > 0 && j.start <= j.«end») do
      throw (IO.userError ("actual journal " ++ toString n))
  let negatives ← IO.ofExcept ((← field root "missing").getArr?)
  unless negatives.size == 80 do throw (IO.userError "missing negative set")
  for neg in negatives do
    let label ← IO.ofExcept ((← field neg "label").getStr?)
    let frame ← field neg "frame"
    match (fromJson? frame : Except String OpenSha.Frame) with
    | .ok _ => throw (IO.userError ("unexpected decoder acceptance: " ++ label))
    | .error reason => IO.println ("rejected " ++ label ++ ": " ++ reason)
  IO.println "actual Chen Frame FromJson: 8 accepted; 80 omissions rejected"
CHEN_PROBE_EXACT
test "$(git hash-object formal/ChenWireProbe.lean)" = "97b9710d75796f0444751f8199bff063fa4d3e20"
(cd formal && lake build OpenSha.Kernel && lake env lean --run ChenWireProbe.lean ../.nsh/verify/chen-experiment/wire.json)
rm -f formal/ChenWireProbe.lean
git diff --exit-code HEAD

import OpenSha.State
open Lean OpenSha
structure FlipWitness where
  seat : Nat
  value : Nat
  deriving FromJson, DecidableEq
structure WireSample where
  name : String
  expected : Bool
  frame : Json
  scraps : List Nat
  targets : List Nat
  cards : List Nat
  flips : List FlipWitness
  deriving FromJson

def main (args : List String) : IO UInt32 := do
  let [path] := args | throw (IO.userError "expected fixture path")
  let root ← IO.ofExcept (Json.parse (← IO.FS.readFile path))
  let cases : Array WireSample ← IO.ofExcept (fromJson? root)
  let mut positives := 0
  let mut negatives := 0
  for sample in cases do
    match (fromJson? sample.frame : Except String Frame) with
    | .ok f =>
      unless sample.expected do throw (IO.userError ("unexpected decode success " ++ sample.name))
      let flips : List FlipWitness := f.people.zipIdx.flatMap fun (p,i) =>
        (p.edits.filter (fun e => e.kind == 9)).map (fun e => ⟨i,e.value⟩)
      unless f.pilot.sunLiuScraps == sample.scraps && f.pilot.sunLiuTargets == sample.targets &&
        f.pilot.sunLiuCards == sample.cards && flips == sample.flips &&
        f.pilot.supplyCard == 0 && f.pilot.supplyTargets.isEmpty && f.pilot.hanSupplies.isEmpty &&
        !f.pilot.louSpent && f.pilot.louPending.isEmpty && f.pilot.louMenu.isEmpty && !f.pilot.louResponse do
        throw (IO.userError ("decoded values differ " ++ sample.name))
      positives := positives + 1
      IO.println ("Frame decode accepted: " ++ sample.name)
    | .error reason =>
      if sample.expected then throw (IO.userError ("positive decode rejected " ++ sample.name ++ ": " ++ reason))
      negatives := negatives + 1
      IO.println ("Frame decode rejected missing field: " ++ sample.name)
  unless positives == 5 && negatives == 10*positives do throw (IO.userError "incomplete actual wire decode")
  IO.println s!"ACTUAL_LEAN_FRAME_DECODE positives={positives} negatives={negatives}"
  return 0

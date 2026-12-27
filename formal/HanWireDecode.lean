import OpenSha.State
import Lean.Data.Json

open Lean OpenSha

structure WireSample where
  name : String
  expected : Bool
  frame : Json
  card : Nat
  targets : List Nat
  pending : List HanSupply
  deriving FromJson

def main (args : List String) : IO UInt32 := do
  let [path] := args | throw (IO.userError "expected wire fixture path")
  let json ← IO.ofExcept (Json.parse (← IO.FS.readFile path))
  let samples : Array WireSample ← IO.ofExcept (fromJson? json)
  let mut positives := 0
  let mut negatives := 0
  for sample in samples do
    match (fromJson? sample.frame : Except String Frame) with
    | .ok f =>
      unless sample.expected do
        throw (IO.userError ("unexpected Frame decode success: " ++ sample.name))
      unless f.pilot.supplyCard == sample.card && f.pilot.supplyTargets == sample.targets &&
        f.pilot.hanSupplies == sample.pending && !f.pilot.louSpent &&
        f.pilot.louPending.isEmpty && f.pilot.louMenu.isEmpty && !f.pilot.louResponse do
        throw (IO.userError ("decoded values differ: " ++ sample.name))
      positives := positives + 1
      IO.println ("Frame decode accepted: " ++ sample.name)
    | .error reason =>
      if sample.expected then
        throw (IO.userError ("positive Frame decode rejected: " ++ sample.name ++ ": " ++ reason))
      negatives := negatives + 1
      IO.println ("Frame decode rejected missing field: " ++ sample.name)
  unless positives >= 3 && negatives == 7*positives do
    throw (IO.userError "incomplete real Frame wire decode")
  IO.println s!"ACTUAL_LEAN_FRAME_DECODE positives={positives} negatives={negatives}"
  return 0

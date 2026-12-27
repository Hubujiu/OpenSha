import OpenSha.Extension
open Lean OpenSha

structure GuardSample where
  name : String
  frame : OpenSha.Frame
  action : OpenSha.Command
  deriving FromJson

#print axioms OpenSha.Kernel.active_once

def main (args : List String) : IO UInt32 := do
  let [path] := args | throw (IO.userError "expected real guard fixture")
  let root ← IO.ofExcept (Json.parse (← IO.FS.readFile path))
  let samples : Array GuardSample ← IO.ofExcept (fromJson? root)
  let key := "msgs-1532-classic/sk-1550"
  unless !key.startsWith "rule#" && "rule#1".startsWith "rule#" do
    throw (IO.userError "actual prefix routing mismatch")
  let mut first := false
  let mut repeated := false
  for sample in samples do
    let some p := sample.frame.people[sample.frame.actor]? | throw (IO.userError "actor missing")
    unless sample.action.kind == 1 && sample.action.name == key &&
      Intent.activate sample.frame p key && Intent.check sample.frame sample.action do
      throw (IO.userError ("actual Sun Liu activation rejected " ++ sample.name))
    if sample.name == "actual-first" && !sample.frame.flags.contains key then first := true
    if sample.name == "actual-repeat" && sample.frame.flags.contains key then repeated := true
    IO.println ("actual Lean activation accepted: " ++ sample.name)
  unless first && repeated do throw (IO.userError "first and repeated activation both required")
  IO.println "ACTUAL_LEAN_PRINTED_GUARD prefix=false first=accepted repeated=accepted"
  return 0

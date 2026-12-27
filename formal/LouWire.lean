import OpenSha.State
open Lean OpenSha

def field (j : Json) (key : String) : IO Json := IO.ofExcept (j.getObjVal? key)
def decode (j : Json) : IO Frame := IO.ofExcept (fromJson? j)

def main (args : List String) : IO Unit := do
  let path ← match args with
    | [p] => pure p
    | _ => throw (IO.userError "expected fixture path")
  let raw ← IO.FS.readFile path
  let root ← IO.ofExcept (Json.parse raw)
  let old ← decode (← field root "old")
  unless !old.pilot.louSpent && old.pilot.louPending.isEmpty && old.pilot.louMenu.isEmpty && !old.pilot.louResponse do
    throw (IO.userError "ordinary frame defaults")
  let selected ← decode (← field root "selected")
  unless selected.generals.contains "msgs-14393-classic" do
    throw (IO.userError "missing actual Lou in selected frame")
  let pending ← decode (← field root "pending")
  unless !pending.pilot.louPending.isEmpty do
    throw (IO.userError "missing actual outstanding cost")
  let spent ← decode (← field root "spent")
  unless spent.pilot.louSpent do
    throw (IO.userError "missing actual limited-spent")
  let negatives ← IO.ofExcept ((← field root "missing").getArr?)
  unless negatives.size == 8 do throw (IO.userError "missing negative set")
  for neg in negatives do
    let label ← IO.ofExcept ((← field neg "label").getStr?)
    let frame ← field neg "frame"
    match (fromJson? frame : Except String Frame) with
    | .ok _ => throw (IO.userError ("unexpected decoder acceptance: " ++ label))
    | .error reason => IO.println ("rejected " ++ label ++ ": " ++ reason)
  IO.println "actual Frame FromJson: ordinary and selected/pending/spent Lou frames accepted; 8 omissions rejected"

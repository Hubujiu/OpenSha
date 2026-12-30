import OpenSha.ReplayWire
import OpenSha.Sibling
import OpenSha.SiblingHistory
import Lean.Data.Json

open Lean
namespace OpenSha.SiblingMenus

/-- Only new v2 evidence can supply a sibling. The archived replay
    decoder may reconstruct earlier ledgers, but never for this channel. -/
def frame (raw : Json) : Except String Frame := do
  unless (← raw.getObjValAs? Nat "evidenceVersion") == 2 do throw "expected v2 menu evidence"
  ReplayWire.current raw
  fromJson? raw

def entry (raw : Json) : Except String Entry := do
  let action ← raw.getObjValAs? Command "action"
  unless (← raw.getObj?).size == 2 && toJson action == (← raw.getObjVal? "action") do
    throw "invalid menu entry"
  return ⟨action, ← frame (← raw.getObjVal? "next")⟩

/-- The frame determines the complete draft, indexed ballot and discard
    menu. For play and response we have the public action list, verified
    one entry at a time, including its required final end or pass. -/
def shape (s : Frame) (xs : List Command) : Bool :=
  decide xs.Nodup && match s.prompt with
    | 1 | 2 => xs.map (·.choice) == List.range s.count
    | 3 => (xs.getLast?.map (·.kind)) == some 4
    | 4 => xs.map (·.costs) == s.choices.map (fun id => [id])
    | 5 => (xs.getLast?.map (·.kind)) == some 7
    | _ => false

structure Cursor where
  kernel : Kernel.Sibling.Cursor
  history : SiblingHistory.Cursor

def start (initial : Frame) : Except String Cursor := do
  let some k := Kernel.Sibling.start initial | throw "invalid menu opening"
  let some h := SiblingHistory.start initial | throw "invalid menu history"
  return ⟨k,h⟩

def step (c : Cursor) (e : Entry) : Except String Cursor := do
  let some k := Kernel.Sibling.step c.kernel e | throw "menu kernel rejected transition"
  unless (Kernel.Sibling.finish k).isSome do throw "unaligned menu journal"
  let some h := SiblingHistory.step c.history e | throw "menu history rejected transition"
  if e.next.result != 0 && !SiblingHistory.finish h then throw "unfinished terminal history"
  return ⟨k,h⟩

/-- The elected command is from the independently verified complete
    match. No step on a sibling is allowed to advance the main cursor. -/
def row (c : Cursor) (e : Entry) (raw : Json) : Except String (Cursor × Nat) := do
  let s := c.kernel.frame
  unless (← raw.getObj?).size == 4 && (← raw.getObjValAs? Nat "revision") == s.revision do
    throw "wrong menu revision"
  let xs ← raw.getObjValAs? (List Command) "actions"
  let chosen ← raw.getObjValAs? Nat "chosen"
  let branches ← (← raw.getObjVal? "siblings").getArr?
  unless xs[chosen]? == some e.action do throw "wrong selected command"
  unless xs.length == branches.size + 1 do throw "incomplete menu"
  unless toJson xs == (← raw.getObjVal? "actions") && shape s xs do throw "invalid menu shape"
  for (a,i) in xs.zipIdx do
    if i != chosen then
      let some data := branches[if i < chosen then i else i-1]? | throw "missing sibling"
      let other ← entry data
      unless other.action == a do throw s!"wrong sibling command {i}"
      if let .error msg := step c other then throw s!"sibling {i}: {msg}"
  return (← step c e, branches.size)

end OpenSha.SiblingMenus

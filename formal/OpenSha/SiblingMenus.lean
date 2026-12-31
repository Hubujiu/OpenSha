import OpenSha.ReplayWire
import OpenSha.Sibling
import OpenSha.SiblingHistory
import OpenSha.MenuDomain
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

/-- Indexed ballots and discards have a prescribed order. Play and reply
    lists have a fixed final entry, but their membership is checked against
    the independently enumerated command domain below. -/
def shape (s : Frame) (xs : List Command) : Bool :=
  decide xs.Nodup && match s.prompt with
    | 1 | 2 => xs == (List.range s.count).map (fun i => MenuDomain.body s 0 [] "" i)
    | 3 => (xs.getLast?.map (·.kind)) == some 4
    | 4 => xs == s.choices.map (fun id => MenuDomain.body s 5 [id])
    | 5 => (xs.getLast?.map (·.kind)) == some 7
    | _ => false

def complete (s : Frame) (xs : List Command) : Bool :=
  if s.prompt == 3 || s.prompt == 5 then MenuDomain.agrees s xs else true

/-- Admission checks the list of choices seen on the actual path, even
    for games that do not contribute a new skill witness. The submitted
    entry and the next frame come from the full, separately checked game. -/
def published (s : Frame) (e : Entry) (xs : List Command) : Bool :=
  xs.contains e.action && shape s xs && complete s xs

def Presented : Frame → List Entry → List (List Command) → Prop
  | _, [], [] => True
  | s, e :: es, xs :: rest => published s e xs = true ∧ Presented e.next es rest
  | _, _, _ => False

def audit : Frame → List Entry → List (List Command) → Except Nat Nat
  | _, [], [] => .ok 0
  | s, e :: es, xs :: rest =>
    if published s e xs then (audit e.next es rest).map (xs.length + ·)
    else .error s.revision
  | s, _, _ => .error s.revision

theorem audit_exact {s : Frame} {es : List Entry} {rows : List (List Command)} {n : Nat}
    (checked : audit s es rows = .ok n) :
    Presented s es rows ∧ rows.length = es.length ∧ n = (rows.map List.length).sum := by
  induction es generalizing s rows n with
  | nil => cases rows <;> simp_all [audit,Presented]
  | cons e es ih =>
    cases rows with
    | nil => simp [audit] at checked
    | cons xs rest =>
      by_cases good : published s e xs = true
      · cases h : audit e.next es rest with
        | error k => simp [audit,good,h,Except.map] at checked
        | ok m =>
          obtain ⟨seen,len,total⟩ := ih h
          simp [audit,good,h,Except.map] at checked
          simp [Presented,good,seen,len,← checked,total]
      · simp [audit,good] at checked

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
  unless complete s xs do throw "public commands differ from legal domain"
  for (a,i) in xs.zipIdx do
    if i != chosen then
      let some data := branches[if i < chosen then i else i-1]? | throw "missing sibling"
      let other ← entry data
      unless other.action == a do throw s!"wrong sibling command {i}"
      if let .error msg := step c other then throw s!"sibling {i}: {msg}"
  return (← step c e, branches.size)

end OpenSha.SiblingMenus

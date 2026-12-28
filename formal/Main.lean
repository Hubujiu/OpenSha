import OpenSha
import Lean

open OpenSha Lean

structure Transcript where
  initial : Frame
  moves : List Entry
  deriving FromJson

def validate (t : Transcript) (complete : Bool) : Except String Frame := do
  let result := Kernel.audited t.initial t.moves complete
  if let some last := result then
    unless Fleet.check t.initial none t.moves do throw "invalid fleet selection or settlement"
    unless Atlas.check t.initial t.moves do throw "invalid atlas history or payment"
    unless Rong.walk t.initial .idle t.moves do throw "invalid sealed order or reply"
    unless t.initial.pilot == {jinglue := {selfTrial := t.initial.pilot.jinglue.selfTrial}, baiyi := t.initial.pilot.baiyi.map (fun _ => ({} : BaiyiView)), yongdi := t.initial.pilot.yongdi.map (fun _ => ({} : YongdiView)), jianshu := t.initial.pilot.jianshu.map (fun _ => ({} : JianshuView)), zhenlue := t.initial.pilot.zhenlue.map (fun _ => ({} : ZhenlueView)), spCombined := t.initial.pilot.spCombined} do throw "invalid pilot initial projection"
    unless !t.initial.pilot.jinglue.selfTrial ||
      (t.initial.people.length == 5 && t.initial.book == Ruleset.standard.rules) do
      throw "invalid Jinglue self-trial ruleset scope"
    unless t.initial.pilot.baiyi.isNone ||
      (t.initial.people.length == 5 && t.initial.seatRing == List.range 5 &&
        t.initial.pilot.jinglue.selfTrial && t.initial.book == Ruleset.standard.rules &&
        t.initial.pool.flatten.all (fun n => n == "msgs-2211-classic" || Roster.names.contains n)) do
      throw "invalid isolated non-lord Baiyi opening"
    unless Kernel.Yongdi.fields t.initial &&
      (t.initial.pilot.yongdi.isNone ||
        (t.initial.people.length == 5 && t.initial.seatRing.isEmpty &&
         t.initial.pilot.baiyi.isNone && t.initial.pilot.jinglue == ({} : JinglueView) &&
         t.initial.book == Ruleset.standard.rules &&
         t.initial.pool.flatten.all (fun n => n == "msgs-1190-classic" || Roster.names.contains n))) do
      throw "invalid isolated Yongdi opening"
    unless Kernel.Jianshu.fields t.initial &&
      (t.initial.pilot.jianshu.isNone ||
        (t.initial.people.length == 5 && t.initial.seatRing.isEmpty &&
         (t.initial.pilot.yongdi.isNone || t.initial.pilot.spCombined) && t.initial.pilot.baiyi.isNone && t.initial.pilot.jinglue == ({} : JinglueView) &&
         t.initial.book == Ruleset.standard.rules &&
         t.initial.pool.flatten.all (fun n => n == "msgs-1190-classic" || Roster.names.contains n))) do
      throw "invalid isolated Jianshu opening"
    unless Kernel.Zhenlue.fields t.initial &&
      (t.initial.pilot.zhenlue.isNone ||
        (t.initial.people.length == 5 && t.initial.seatRing.isEmpty &&
         (t.initial.pilot.spCombined || (t.initial.pilot.jianshu.isNone && t.initial.pilot.yongdi.isNone)) && t.initial.pilot.baiyi.isNone &&
         t.initial.pilot.jinglue == ({} : JinglueView) && t.initial.book == Ruleset.standard.rules &&
         t.initial.pool.flatten.all (fun n => n == "msgs-1190-classic" || Roster.names.contains n))) do
      throw "invalid isolated ZhenLue opening"
    unless SeatRing.natural t.initial.people.length t.initial.seatRing ||
      (t.initial.people.length == 5 && t.initial.seatRing == SeatRing.trial &&
       t.initial.pool.flatten.all Roster.names.contains && t.initial.book == Ruleset.standard.rules &&
       !t.initial.pilot.jinglue.selfTrial) do
      throw "invalid static seat-ring trial scope"
    unless PilotReplay.check t.initial t.moves do throw "invalid pilot continuation"
    return last
  -- Only the failure path is replayed for a human-readable diagnostic.
  unless Kernel.opening t.initial do
    throw "invalid initial frame"
  let mut s := t.initial
  for e in t.moves do
    unless Kernel.accepts s e do
      throw s!"rejected after revision {s.revision}, actor {s.actor}, action {e.action.kind}"
    s := e.next
  if complete && s.result == 0 then throw "incomplete game"
  throw "extension journal does not match the rule interpreter or the submitted choices"

def validateFile (path : System.FilePath) (complete : Bool) : IO Unit := do
  let h ← IO.FS.Handle.mk path .read
  let mut games := 0
  let mut steps := 0
  repeat
    let line ← h.getLine
    if line.isEmpty then break
    let checked := do
      let json ← Json.parse line
      let transcript ← fromJson? json
      validate transcript complete
    match checked with
    | .error msg => throw (IO.userError s!"game {games+1}: {msg}")
    | .ok s =>
      games := games + 1
      steps := steps + s.revision
  if games = 0 then throw (IO.userError "empty transcript set")
  let label := if complete then (if games = 1 then "complete match" else "complete matches")
    else if games = 1 then "game prefix" else "game prefixes"
  let unit := if steps = 1 then "move" else "moves"
  IO.println s!"Lean accepted {games} {label}, {steps} submitted {unit}."

def jsonFile (path : System.FilePath) : IO Json := do
  IO.ofExcept (Json.parse (← IO.FS.readFile path))

def replayFile {α : Type} [FromJson α] (path : System.FilePath) (label : String)
    (check : α → Bool) (count : α → Nat) : IO Unit := do
  let h ← IO.FS.Handle.mk path .read
  let mut games := 0
  let mut steps := 0
  repeat
    let line ← h.getLine
    if line.isEmpty then break
    let r : α ← IO.ofExcept (fromJson? (← IO.ofExcept (Json.parse line)))
    unless check r do
      throw (IO.userError s!"{label} rejected at game {games+1}")
    games := games+1
    steps := steps+count r
  if games == 0 then throw (IO.userError s!"no {label} traces")
  IO.println s!"Lean accepted {games} {label} records, {steps} submitted moves."

def contestFile (path : System.FilePath) (complete : Bool) :=
  replayFile path "contest" (fun r => Contest.Replay.verify r complete) (·.steps.length)

structure Counterexample (α : Type) where
  label : String
  record : α
  revision : Option Nat
  deriving FromJson

/-- A malformed record or a mismatched failing step is an error, never
    evidence that the rule being tested rejected a well-typed input. -/
def negative {α : Type} [FromJson α] (rejects : α → Option Nat → Bool) : IO Unit := do
  let h ← IO.getStdin
  let mut n := 0
  repeat
    let line ← h.getLine
    if line.isEmpty then break
    let r : Counterexample α ← IO.ofExcept (fromJson? (← IO.ofExcept (Json.parse line)))
    unless rejects r.record r.revision do throw (IO.userError s!"invalid counterexample {n+1}: {r.label}")
    n := n + 1
  if n == 0 then throw (IO.userError "empty negative set")
  IO.println s!"rejected {n}"

def failsAt (r : Transcript) (i : Option Nat) : Bool :=
  match validate r true, i with
  | .error msg, some k => msg.startsWith s!"rejected after revision {k},"
  | _, _ => false

def main (args : List String) : IO UInt32 := do
  try
    match args with
    | ["negative","identity"] => negative failsAt
    | ["negative","contest"] => negative (fun r i => i.isNone && !Contest.Replay.verify r true)
    | ["negative","laboratory"] => negative (fun r i => i.isNone && !Laboratory.verify r)
    | ["generate",path] => IO.FS.writeFile path exported
    | ["samples",path] => IO.FS.writeFile path (toJson samples).compress
    | ["verify",path] => validateFile path true
    | ["prefix",path] => validateFile path false
    | ["contest",path] => contestFile path true
    | ["contest-prefix",path] => contestFile path false
    | ["subscriptions",path] => replayFile path "subscription" Ruleset.Subscription.verify (·.cases.length)
    | ["selections",path] => replayFile path "selection" TargetSum.verify (·.possible.length)
    | ["laboratory",path] => replayFile path "laboratory" Laboratory.verify (·.steps.length)
    | ["check-pack",path] =>
      let json ← jsonFile path
      let pack : Ruleset.Pack ← IO.ofExcept (fromJson? json)
      unless toJson pack == json && pack.ok do throw (IO.userError "invalid rule pack or unknown fields")
      IO.println s!"Lean accepted {pack.rules.length} rules."
    | ["audit-pack",path] =>
      let bundle : Ruleset.Replay.Bundle ← IO.ofExcept (fromJson? (← jsonFile path))
      unless Ruleset.Replay.check bundle do throw (IO.userError "invalid rule journal")
      IO.println s!"Lean accepted {bundle.journal.length} rule observations."
    | ["run-pack",path] =>
      let r : Ruleset.Request ← IO.ofExcept (fromJson? (← jsonFile path))
      let result ← IO.ofExcept (Ruleset.inspectRequest r)
      IO.println (toJson result).compress
    | _ => throw (IO.userError "usage: rules (generate|samples|verify|prefix|contest|contest-prefix|laboratory|selections|subscriptions|check-pack|run-pack|audit-pack) FILE")
    return 0
  catch err =>
    IO.eprintln s!"OpenSha: {err}"
    return 1

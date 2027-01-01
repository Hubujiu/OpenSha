import OpenSha.ReplayWire
import OpenSha.SiblingMenus
import OpenSha
import Lean

open OpenSha Lean

structure Transcript where
  initial : Frame
  moves : List Entry

instance : FromJson Transcript where
  fromJson? json := do
    let initial ← ReplayWire.frame (← json.getObjVal? "initial")
    let moves ← (← json.getObjVal? "moves").getArr?
    let moves ← moves.toList.mapM fun raw => do
      let action ← raw.getObjValAs? OpenSha.Command "action"
      let next ← ReplayWire.frame (← raw.getObjVal? "next")
      return (⟨action,next⟩ : Entry)
    return ⟨initial,moves⟩

def validate (t : Transcript) (complete : Bool) : Except String Frame := do
  let result := Kernel.audited t.initial t.moves complete
  if let some last := result then
    unless SelectionSet.check t.initial t.moves do throw "invalid ordered selection, rank history or repayment"
    unless DamageLedger.check t.initial t.moves do throw "invalid applied damage ledger"
    unless Claim.check t.initial t.moves do throw "invalid damage claim or suit payment"
    unless PhaseCost.check t.initial t.moves do throw "invalid phase costs or settlement"
    unless Collection.check t.initial t.moves do throw "invalid collection or discount ledger"
    unless Sequence.check t.initial t.moves do throw "invalid sequence ledger or declaration"
    unless Decision.check t.initial t.moves do throw "invalid sealed order or reply"
    unless t.initial.pilot == {} && PilotReplay.check t.initial t.moves do
      let mut before := t.initial
      for move in t.moves do
        unless Gift.Active.accepts before move.next move.action &&
            Gift.Recovery.accepts before move.next move.action &&
            Progress.Payment.accepts before move.next move.action do
          throw s!"invalid pilot continuation, rejected after revision {before.revision}, actor {before.actor}, action {move.action.kind}"
        before := move.next
      throw "invalid pilot continuation"
    unless Offer.check t.initial t.moves do
      let mut before := t.initial
      for move in t.moves do
        unless Offer.step before move.next move.action do
          throw s!"invalid paid selection, response or settlement, rejected after revision {before.revision}, actor {before.actor}, action {move.action.kind}"
        before := move.next
      throw "invalid paid selection, response or settlement"
    unless Field.check t.initial t.moves do throw "invalid attached card choice or settlement"
    unless Gift.check t.initial t.moves do throw "invalid gift history or reward"
    unless Reaction.check t.initial t.moves do throw "invalid reaction choice or history"
    unless Reserve.check t.initial t.moves do throw "invalid reserve choice or history"
    unless Progress.check t.initial t.moves do throw "invalid recovery or equipment reward"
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

/-- All alternatives share the already authenticated prefix. Require the
    corresponding transition itself to reject every in-range substitution. -/
def ballotAudit (t : Transcript) (mode : String) : Except String Nat := do
  let stages := if mode == "strikes" then Strike.stages else ["show","duel","answer","muster","raidPay","raidAim"]
  let accept := fun s e => if mode == "refunds" then decide (Closing.Required s e.next e.action)
    else if mode == "gifts" then Gift.Active.accepts s e.next e.action &&
      Gift.Recovery.accepts s e.next e.action && Gift.step s e.next e.action
    else if mode == "offers" then Offer.step s e.next e.action
    else if mode == "counters" then Counter.accepts s e.next e.action
    else if mode == "stocks" then Stock.accepts s e.next e.action
    else if mode == "delays" then Delay.accepts s e.next e.action
    else if mode == "judgments" then Judgment.accepts s e.next e.action
    else if mode == "suits" then Suit.accepts s e.next e.action
    else if mode == "claims" then Claim.step s e
    else if mode == "phases" then PhaseCost.step s e
    else if mode == "collections" then Collection.step s e
    else if mode == "sequences" then Sequence.step s e
    else if mode == "decisions" then Decision.step s e
    else if mode == "strikes" then PilotReplay.strikeStep s e
    else PilotReplay.commandStep s e && PilotReplay.raidStep s e
  let mut s := t.initial
  let mut n := 0
  for e in t.moves do
    if (if mode == "refunds" then decide (Closing.refundStage s)
        else if mode == "gifts" then s.pilot.giftChoice?.isSome || Gift.Recovery.inMenu s
        else if mode == "offers" then s.pilot.offer?.isSome
        else if mode == "counters" then Counter.inMenu s
        else if mode == "stocks" then Stock.inMenu s
        else if mode == "delays" then Delay.inMenu s
        else if mode == "judgments" then Judgment.inMenu s
        else if mode == "suits" then Suit.inMenu s
        else if mode == "claims" then (Claim.menu s).isSome
        else if mode == "phases" then PhaseCost.menu s
        else if mode == "collections" then (Collection.menu s).isSome
        else if mode == "sequences" then (Sequence.menu s).isSome
        else if mode == "decisions" then s.pilot.decision?.isSome else stages.contains s.pilot.tag) then
      unless e.action.kind == 0 && e.action.choice < s.count &&
          accept s e do
        throw s!"invalid original stage at {s.revision}"
      for k in [:s.count] do
        if k != e.action.choice then
          let changed := {e with action := {e.action with choice := k}}
          if accept s changed then
            throw s!"unbound {s.pilot.tag} choice {k} at {s.revision}"
          n := n+1
    s := e.next
  return n

def currentTranscript (raw : Json) : Except String Transcript := do
  let initial ← raw.getObjVal? "initial" >>= ReplayWire.frame
  let rows ← (← raw.getObjVal? "moves").getArr?
  return ⟨initial, ← rows.toList.mapM SiblingMenus.entry⟩

/-- In an intake trial the staged program book is authoritative. The
    ordinary complete replay must pass as well as every proposed menu. -/
def menuAudit (raw : Json) (t : Transcript) : Except String Nat := do
  let menus ← raw.getObjVal? "menus"
  let rows : List (List OpenSha.Command) ← fromJson? menus
  unless (← raw.getObj?).size == 3 && toJson rows == menus do throw "invalid menu evidence"
  match SiblingMenus.audit t.initial t.moves rows with
  | .ok n => return n
  | .error i => throw s!"invalid public menu at revision {i}"

def validateFile (path : System.FilePath) (complete : Bool) (mode := "") : IO Unit := do
  let h ← IO.FS.Handle.mk path .read
  let mut games := 0
  let mut steps := 0
  let mut count := 0
  repeat
    let line ← h.getLine
    if line.isEmpty then break
    let checked := do
      let json ← Json.parse line
      let transcript ← if mode == "menus" then currentTranscript json else fromJson? json
      let last ← validate transcript complete
      let n ← if mode == "menus" then menuAudit json transcript
        else if mode != "" then ballotAudit transcript mode else pure 0
      pure (last,n)
    match checked with
    | .error msg => throw (IO.userError s!"game {games+1}: {msg}")
    | .ok (s,n) =>
      games := games + 1
      steps := steps + s.revision
      count := count + n
  if games = 0 then throw (IO.userError "empty transcript set")
  let label := if complete then (if games = 1 then "complete match" else "complete matches")
    else if games = 1 then "game prefix" else "game prefixes"
  let unit := if steps = 1 then "move" else "moves"
  IO.println s!"Lean accepted {games} {label}, {steps} submitted {unit}."
  if mode == "menus" then
    IO.println s!"Lean matched {count} legal commands."
  else if mode != "" then
    let family := if mode == "gifts" then "gift" else if mode == "offers" then "offer" else if mode == "strikes" then "strike" else if mode == "decisions" then "decision" else if mode == "sequences" then "sequence" else if mode == "collections" then "collection" else if mode == "phases" then "phase" else if mode == "claims" then "claim" else if mode == "suits" then "suit" else if mode == "judgments" then "judgment" else if mode == "delays" then "delay" else if mode == "stocks" then "stock" else if mode == "counters" then "counter" else if mode == "refunds" then "refund" else mode
    IO.println s!"Lean rejected {count} other {family} choices."

def jsonFile (path : System.FilePath) : IO Json := do
  IO.ofExcept (Json.parse (← IO.FS.readFile path))

/-- Authenticate the single complete game first. Read one private menu
    at a time. A sibling may open a payment which another command would
    settle, so only terminal children have to discharge every ledger. -/
def siblingFile (path menus : System.FilePath) : IO Unit := do
  let raw ← jsonFile path
  let t ← IO.ofExcept (currentTranscript raw)
  let _ ← IO.ofExcept (validate t true)
  let moves := t.moves
  let mut cursor ← IO.ofExcept (SiblingMenus.start t.initial)
  let h ← IO.FS.Handle.mk menus .read
  let mut count := 0
  for e in moves do
    let line ← h.getLine
    if line.isEmpty then throw (IO.userError "truncated menu stream")
    match Json.parse line >>= SiblingMenus.row cursor e with
    | .error msg => throw (IO.userError s!"menu {cursor.kernel.frame.revision}: {msg}")
    | .ok (next,n) =>
      cursor := next
      count := count + n
  unless (← h.getLine).isEmpty do throw (IO.userError "trailing menu rows")
  IO.println s!"Lean accepted 1 complete match, {moves.length} submitted moves and {count} siblings."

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

/-- A ledger refusal must follow a fully verified prefix. A decode error, an
    incomplete game or a failure in another ledger is not a successful control. -/
def ledgerFailsAt (reason : String) (step : Frame → Frame → OpenSha.Command → Bool)
    (r : Transcript) (i : Option Nat) : Bool := Id.run do
  let some e := r.moves.getLast? | return false
  let .ok s := validate { r with moves := r.moves.dropLast } false | return false
  let .error msg := validate r false | return false
  return msg == reason && i == some s.revision && !step s e.next e.action

/-- Check positive frames before testing omission of each required field.
A whole-frame decode failure cannot count as a successful negative control. -/
def checkFrameFields (path : System.FilePath) : IO Unit := do
  let data ← jsonFile path
  let frames ← IO.ofExcept (data.getObjVal? "complete" >>= Json.getArr?)
  let missing ← IO.ofExcept (data.getObjVal? "missing" >>= Json.getArr?)
  if frames.isEmpty || missing.isEmpty then throw (IO.userError "no frame probes")
  let decode := ReplayWire.frame
  for frame in frames do
    discard <| IO.ofExcept (decode frame)
  for row in missing do
    let frame ← IO.ofExcept (row.getObjVal? "frame")
    if (decode frame).isOk then
      let label ← IO.ofExcept (row.getObjValAs? String "label")
      throw (IO.userError s!"accepted missing frame field {label}")
  IO.println s!"checked {frames.size} frames and rejected {missing.size} missing fields"

def main (args : List String) : IO UInt32 := do
  try
    match args with
    | ["negative","identity"] => negative failsAt
    | ["negative","reserve"] => negative (ledgerFailsAt "invalid reserve choice or history" Reserve.step)
    | ["negative","transfer"] => negative (ledgerFailsAt "invalid pilot continuation" Transfer.accepts)
    | ["negative","contest"] => negative (fun r i => i.isNone && !Contest.Replay.verify r true)
    | ["negative","laboratory"] => negative (fun r i => i.isNone && !Laboratory.verify r)
    | ["generate",path] => IO.FS.writeFile path exported
    | ["samples",path] => IO.FS.writeFile path (toJson samples).compress
    | ["verify",path] => validateFile path true
    | ["menus",path] => validateFile path true "menus"
    | ["siblings",path,menus] => siblingFile path menus
    | ["prefix",path] => validateFile path false
    | ["staged",path] => validateFile path true "staged"
    | ["refunds",path] => validateFile path true "refunds"
    | ["gifts",path] => validateFile path true "gifts"
    | ["offers",path] => validateFile path true "offers"
    | ["counters",path] => validateFile path true "counters"
    | ["stocks",path] => validateFile path true "stocks"
    | ["delays",path] => validateFile path true "delays"
    | ["judgments",path] => validateFile path true "judgments"
    | ["suits",path] => validateFile path true "suits"
    | ["frame-fields",path] => checkFrameFields path
    | ["claims",path] => validateFile path true "claims"
    | ["phases",path] => validateFile path true "phases"
    | ["collections",path] => validateFile path true "collections"
    | ["sequences",path] => validateFile path true "sequences"
    | ["decisions",path] => validateFile path true "decisions"
    | ["strikes",path] => validateFile path true "strikes"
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
    | _ => throw (IO.userError "usage: rules siblings GAME MENUS or rules (generate|samples|verify|menus|prefix|staged|strikes|decisions|sequences|collections|phases|claims|suits|judgments|delays|stocks|counters|offers|gifts|refunds|frame-fields|contest|contest-prefix|laboratory|selections|subscriptions|check-pack|run-pack|audit-pack) FILE")
    return 0
  catch err =>
    IO.eprintln s!"OpenSha: {err}"
    return 1

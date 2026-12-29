import OpenSha
import Lean

open OpenSha Lean

structure Transcript where
  initial : Frame
  moves : List Entry

/-- The 49-hero historical wire had no Yang fields. Permit that exact legacy
shape only across an entire transcript where Yang cannot be selected or
present. Partial omissions and all omissions in Yang traces are errors. -/
private def yangWireDefaults : List (String × Json) :=
  (["compareTargets","compareCards","comparePending","compareResults","yangDamage","yangClosed",
     "yangReceipt","yangOpen","yangEquipment","yangTargets"].map (fun key => (key,Json.arr #[]))) ++
  [("yangMenuHit",toJson (0 : Nat)),("yangRng",toJson (0 : Nat))]

private def wireCount (frame : Json) : Except String Nat := do
  let pilot ← frame.getObjVal? "pilot"
  let _ ← pilot.getObj?
  return (yangWireDefaults.filter fun (key,_) =>
    match pilot.getObjVal? key with | .ok _ => true | .error _ => false).length

private def legacyYangFrame (frame : Json) : Except String Json := do
  let pilot ← frame.getObjVal? "pilot"
  let tag ← (← pilot.getObjVal? "tag").getStr?
  if ["compareTarget","compareOwner","comparePeer","yangBorrow"].contains tag then
    throw "legacy Yang wire cannot contain Yang prompt"
  let people ← (← frame.getObjVal? "people").getArr?
  for person in people do
    if (← (← person.getObjVal? "general").getStr?) == "msgs-3664-classic" then
      throw "legacy Yang wire cannot contain Yang"
  let pools ← (← frame.getObjVal? "pool").getArr?
  for pool in pools do
    let generals ← pool.getArr?
    for general in generals do
      if (← general.getStr?) == "msgs-3664-classic" then
        throw "legacy Yang wire cannot contain Yang"
  let normalized := yangWireDefaults.foldl (fun obj (key,value) => obj.setObjVal! key value) pilot
  return frame.setObjVal! "pilot" normalized

private def normalizeYangWire (json : Json) : Except String Json := do
  let initial ← json.getObjVal? "initial"
  let moves ← (← json.getObjVal? "moves").getArr?
  let later ← moves.mapM (fun entry => entry.getObjVal? "next")
  let frames := #[initial] ++ later
  let counts ← frames.mapM wireCount
  if counts.all (· == yangWireDefaults.length) then return json
  unless counts.all (· == 0) do throw "mixed or partial Yang wire fields"
  let init ← legacyYangFrame initial
  let next ← moves.mapM fun entry => do
    let frame ← legacyYangFrame (← entry.getObjVal? "next")
    return entry.setObjVal! "next" frame
  return (json.setObjVal! "initial" init).setObjVal! "moves" (Json.arr next)

/-- Independent historical 50-hero compatibility. The preceding Yang
normalizer remains exact; this only adds the fourteen empty Qian fields to
whole old transcripts with no Qian seat, draft candidate or reserved prompt. -/
private def qianWireDefaults : List (String × Json) :=
  (["qianShieldTargets","qianShieldReceipt","qianTargets","qianCards","qianPending","qianResults",
     "qianWards","qianPrevented","qianExpired","qianLoss","qianDiscard"].map (fun key => (key,Json.arr #[]))) ++
  [("qianAskedTurn",toJson (0 : Nat)),("qianDoneTurn",toJson (0 : Nat)),("qianRng",toJson (0 : Nat))]

private def qianWireCount (frame : Json) : Except String Nat := do
  let pilot ← frame.getObjVal? "pilot"
  let _ ← pilot.getObj?
  return (qianWireDefaults.filter fun (key,_) =>
    match pilot.getObjVal? key with | .ok _ => true | .error _ => false).length

private def legacyQianFrame (frame : Json) : Except String Json := do
  let pilot ← frame.getObjVal? "pilot"
  let tag ← (← pilot.getObjVal? "tag").getStr?
  if ["qianTarget","qianOwner","qianPeer","qianShield"].contains tag then
    throw "legacy Qian wire cannot contain Qian prompt"
  let people ← (← frame.getObjVal? "people").getArr?
  for person in people do
    if (← (← person.getObjVal? "general").getStr?) == "msgs-12848-classic" then
      throw "legacy Qian wire cannot contain Qian"
  let pools ← (← frame.getObjVal? "pool").getArr?
  for pool in pools do
    let generals ← pool.getArr?
    for general in generals do
      if (← general.getStr?) == "msgs-12848-classic" then
        throw "legacy Qian wire cannot contain Qian"
  let normalized := qianWireDefaults.foldl (fun obj (key,value) => obj.setObjVal! key value) pilot
  return frame.setObjVal! "pilot" normalized

private def normalizeQianWire (json : Json) : Except String Json := do
  let initial ← json.getObjVal? "initial"
  let moves ← (← json.getObjVal? "moves").getArr?
  let later ← moves.mapM (fun entry => entry.getObjVal? "next")
  let frames := #[initial] ++ later
  let counts ← frames.mapM qianWireCount
  if counts.all (· == qianWireDefaults.length) then return json
  unless counts.all (· == 0) do throw "mixed or partial Qian wire fields"
  let init ← legacyQianFrame initial
  let next ← moves.mapM fun entry => do
    let frame ← legacyQianFrame (← entry.getObjVal? "next")
    return entry.setObjVal! "next" frame
  return (json.setObjVal! "initial" init).setObjVal! "moves" (Json.arr next)

/-- Preserve whole old 51-version transcripts only when the exact Jie Dai
version and its private menus are absent everywhere. The Yang and Qian
normalizers run unchanged first. No individual partial default is permitted. -/
private def daiWireDefaults : List (String × Json) :=
  [("daiTurn",toJson (0 : Nat)),("daiPaid",toJson (0 : Nat)),("daiBan",Json.arr #[]),("daiMenu",Json.arr #[])]

private def daiWireCount (frame : Json) : Except String Nat := do
  let pilot ← frame.getObjVal? "pilot"
  let _ ← pilot.getObj?
  return (daiWireDefaults.filter fun (key,_) =>
    match pilot.getObjVal? key with | .ok _ => true | .error _ => false).length

private def legacyDaiFrame (frame : Json) : Except String Json := do
  let pilot ← frame.getObjVal? "pilot"
  let tag ← (← pilot.getObjVal? "tag").getStr?
  if ["daiOffer","daiPay","daiTarget"].contains tag then
    throw "legacy Jie Dai wire cannot contain Jie Dai prompt"
  let people ← (← frame.getObjVal? "people").getArr?
  for p in people do
    if (← (← p.getObjVal? "general").getStr?) == "msgs-1556-classic" then
      throw "legacy Jie Dai wire cannot contain Jie Dai"
  let pools ← (← frame.getObjVal? "pool").getArr?
  for pool in pools do
    let generals ← pool.getArr?
    for general in generals do
      if (← general.getStr?) == "msgs-1556-classic" then
        throw "legacy Jie Dai wire cannot contain Jie Dai"
  let normalized := daiWireDefaults.foldl (fun obj (key,value) => obj.setObjVal! key value) pilot
  return frame.setObjVal! "pilot" normalized

private def normalizeDaiWire (json : Json) : Except String Json := do
  let initial ← json.getObjVal? "initial"
  let moves ← (← json.getObjVal? "moves").getArr?
  let later ← moves.mapM (fun entry => entry.getObjVal? "next")
  let frames := #[initial] ++ later
  let counts ← frames.mapM daiWireCount
  if counts.all (· == daiWireDefaults.length) then return json
  unless counts.all (· == 0) do throw "mixed or partial Jie Dai wire fields"
  let init ← legacyDaiFrame initial
  let next ← moves.mapM fun entry => do
    let frame ← legacyDaiFrame (← entry.getObjVal? "next")
    return entry.setObjVal! "next" frame
  return (json.setObjVal! "initial" init).setObjVal! "moves" (Json.arr next)

/-- Exact historical 52 and earlier wire compatibility: the three Yue
fields may be defaulted only for the whole transcript with no exact Yue
member, candidate or private prompt. All older guards remain independent. -/
private def yueWireDefaults : List (String × Json) :=
  ["yuePending","yueReceipt","yueMenu"].map (fun key => (key,Json.arr #[]))

private def yueWireCount (frame : Json) : Except String Nat := do
  let pilot ← frame.getObjVal? "pilot"
  let _ ← pilot.getObj?
  return (yueWireDefaults.filter fun (key,_) =>
    match pilot.getObjVal? key with | .ok _ => true | .error _ => false).length

private def legacyYueFrame (frame : Json) : Except String Json := do
  let pilot ← frame.getObjVal? "pilot"
  let tag ← (← pilot.getObjVal? "tag").getStr?
  if ["xiaoguo","xiaoguo-reply"].contains tag then
    throw "legacy Yue wire cannot contain Yue prompt"
  let people ← (← frame.getObjVal? "people").getArr?
  for person in people do
    if OpenSha.Offer.hasGear (← (← person.getObjVal? "general").getStr?) then
      throw "legacy Yue wire cannot contain Yue"
  let pools ← (← frame.getObjVal? "pool").getArr?
  for pool in pools do
    let generals ← pool.getArr?
    for general in generals do
      if OpenSha.Offer.hasGear (← general.getStr?) then
        throw "legacy Yue wire cannot contain Yue"
  let normalized := yueWireDefaults.foldl (fun obj (key,value) => obj.setObjVal! key value) pilot
  return frame.setObjVal! "pilot" normalized

private def normalizeYueWire (json : Json) : Except String Json := do
  let initial ← json.getObjVal? "initial"
  let moves ← (← json.getObjVal? "moves").getArr?
  let later ← moves.mapM (fun entry => entry.getObjVal? "next")
  let frames := #[initial] ++ later
  let counts ← frames.mapM yueWireCount
  if counts.all (· == yueWireDefaults.length) then return json
  unless counts.all (· == 0) do throw "mixed or partial Yue wire fields"
  let init ← legacyYueFrame initial
  let next ← moves.mapM fun entry => do
    let frame ← legacyYueFrame (← entry.getObjVal? "next")
    return entry.setObjVal! "next" frame
  return (json.setObjVal! "initial" init).setObjVal! "moves" (Json.arr next)

instance : FromJson Transcript where
  fromJson? json := do
    let normalized ← normalizeYangWire json
    let normalized ← normalizeQianWire normalized
    let normalized ← normalizeDaiWire normalized
    let normalized ← normalizeYueWire normalized
    let initial : Frame ← fromJson? (← normalized.getObjVal? "initial")
    -- The isolated Guan producer used the full Yang wire before Qian and
    -- Jie Dai were installed. There was no intermediate Guan wire.
    if initial.pool.any (fun pool => pool.contains "msgs-3120-classic") ||
       initial.people.any (fun p => p.general == "msgs-3120-classic") then
      let raw ← json.getObjVal? "initial"
      if (← wireCount raw) != yangWireDefaults.length ||
         ((← qianWireCount raw) == 0) != ((← daiWireCount raw) == 0) ||
         ((← qianWireCount raw) == 0 && (← yueWireCount raw) != 0) then
        throw "invalid Guan wire scope"
    let moves : List Entry ← fromJson? (← normalized.getObjVal? "moves")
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
    unless t.initial.pilot == {} && PilotReplay.check t.initial t.moves do throw "invalid pilot continuation"
    unless Offer.check t.initial t.moves do throw "invalid paid selection, response or settlement"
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

def validateFile (path : System.FilePath) (complete : Bool) (mode := "") : IO Unit := do
  let h ← IO.FS.Handle.mk path .read
  let mut games := 0
  let mut steps := 0
  let mut rejected := 0
  repeat
    let line ← h.getLine
    if line.isEmpty then break
    let checked := do
      let json ← Json.parse line
      let transcript ← fromJson? json
      let last ← validate transcript complete
      let n ← if mode != "" then ballotAudit transcript mode else pure 0
      pure (last,n)
    match checked with
    | .error msg => throw (IO.userError s!"game {games+1}: {msg}")
    | .ok (s,n) =>
      games := games + 1
      steps := steps + s.revision
      rejected := rejected + n
  if games = 0 then throw (IO.userError "empty transcript set")
  let label := if complete then (if games = 1 then "complete match" else "complete matches")
    else if games = 1 then "game prefix" else "game prefixes"
  let unit := if steps = 1 then "move" else "moves"
  IO.println s!"Lean accepted {games} {label}, {steps} submitted {unit}."
  if mode != "" then
    let family := if mode == "strikes" then "strike" else if mode == "decisions" then "decision" else if mode == "sequences" then "sequence" else if mode == "collections" then "collection" else if mode == "phases" then "phase" else if mode == "claims" then "claim" else if mode == "suits" then "suit" else if mode == "judgments" then "judgment" else if mode == "delays" then "delay" else if mode == "stocks" then "stock" else if mode == "counters" then "counter" else if mode == "refunds" then "refund" else mode
    IO.println s!"Lean rejected {rejected} other {family} choices."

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

/-- Check positive frames before testing omission of each required field.
A whole-frame decode failure cannot count as a successful negative control. -/
def checkFrameFields (path : System.FilePath) : IO Unit := do
  let data ← jsonFile path
  let frames ← IO.ofExcept (data.getObjVal? "complete" >>= Json.getArr?)
  let missing ← IO.ofExcept (data.getObjVal? "missing" >>= Json.getArr?)
  if frames.isEmpty || missing.isEmpty then throw (IO.userError "no frame probes")
  for frame in frames do
    discard <| IO.ofExcept (fromJson? frame : Except String Frame)
  for row in missing do
    let frame ← IO.ofExcept (row.getObjVal? "frame")
    if (fromJson? frame : Except String Frame).isOk then
      let label ← IO.ofExcept (row.getObjValAs? String "label")
      throw (IO.userError s!"accepted missing frame field {label}")
  IO.println s!"checked {frames.size} frames and rejected {missing.size} missing fields"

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
    | ["staged",path] => validateFile path true "staged"
    | ["refunds",path] => validateFile path true "refunds"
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
    | _ => throw (IO.userError "usage: rules (generate|samples|verify|prefix|staged|strikes|decisions|sequences|collections|phases|claims|suits|judgments|delays|stocks|counters|refunds|frame-fields|contest|contest-prefix|laboratory|selections|subscriptions|check-pack|run-pack|audit-pack) FILE")
    return 0
  catch err =>
    IO.eprintln s!"OpenSha: {err}"
    return 1

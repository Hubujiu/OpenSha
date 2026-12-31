import OpenSha.EventBook
import OpenSha.FieldBook
import OpenSha.InterceptBook
import OpenSha.Closing
import OpenSha.GiftAction
import OpenSha.OfferBook
import OpenSha.State
import Lean.Data.Json

open Lean

namespace OpenSha.ReplayWire

-- This is the sole decoder for the archived unversioned channel names.
-- Do not supply defaults for any missing field of a versioned frame.
private def names : List (String × String) := [
  ("yangDamage","damageEvidence"),
  ("yangClosed","closedDamage"),
  ("yangReceipt","acquisitions"),
  ("yangOpen","pendingDamage"),
  ("yangEquipment","equipmentTickets"),
  ("yangTargets","damageChoices"),
  ("yangMenuHit","damageRequest"),
  ("yangRng","damageSeed"),
  ("qianShieldTargets","lossChoices"),
  ("qianAskedTurn","lossPromptTurn"),
  ("qianDoneTurn","lossDoneTurn"),
  ("qianShieldReceipt","shieldGrants"),
  ("qianTargets","comparison2Targets"),
  ("qianCards","comparison2Cards"),
  ("qianPending","comparison2Pending"),
  ("qianResults","comparison2Results"),
  ("qianWards","sourceWards"),
  ("qianPrevented","prevented"),
  ("qianExpired","expiredWards"),
  ("qianLoss","discardLosses"),
  ("qianDiscard","sampledDiscards"),
  ("qianRng","comparisonSeed"),
  ("daiTurn","gateTurn"),
  ("daiPaid","gatePaid"),
  ("daiBan","materialBan"),
  ("daiMenu","gateMenu"),
  ("yuePending","offerCosts"),
  ("yueReceipt","offerOutcomes"),
  ("yueMenu","paymentChoices"),
  ("yueGear","paidEquipment"),
  ("pangCost","lockedAttack"),
  ("haoOrders","handOrders"),
  ("haoReceipts","handSettlements"),
  ("haoCost","handCost"),
  ("haoPicked","handPicked")]

private def tags : List (String × String) := [
  ("yangBorrow","recordDamage"),
  ("qianShield","recordLoss"),
  ("haoChoose","orderChoice"),
  ("haoPay","orderPayment"),
  ("qianTarget","compareTarget2"),
  ("qianOwner","compareOwner2"),
  ("qianPeer","comparePeer2"),
  ("daiOffer","gateOffer"),
  ("daiPay","gatePay"),
  ("daiTarget","gateTarget"),
  ("xiaoguo-reply","costOffer-reply"),
  ("xiaoguo","costOffer"),
  ("pangPay","attackPrice"),
  ("pangAim","attackTarget"),
  ("pangReply","compulsoryReply"),
  ("manJunReply","familyReply"),
  ("dengOffer","discardRequest"),
  ("dengGive","discardPayment"),
  ("guoView","inspectTarget"),
  ("guoGift","batchGift"),
  ("guoRefill","optionalRefill"),
  ("guoReturn","restoreDiscard"),
  ("guoUse","followPhysical")]

private def required : List String :=
  ["compareTargets","compareCards","comparePending","compareResults","returns","paymentTracks"] ++
    (names.filter (·.1 != "yueGear")).map Prod.snd

private def hasField (obj : Json) (name : String) := (obj.getObjVal? name).toOption.isSome

private def singlePayment (pilot : Json) :=
  hasField pilot "yizan" || hasField pilot "longyuan"

/-- Earlier producers always emitted both scalars. A single conversion
    subscriber is the only unambiguous source of a nonzero receipt. -/
private def upgradePayment (frame : Json) : Except String Json := do
  let pilot ← frame.getObjVal? "pilot"
  if hasField pilot "paymentTracks" || !hasField pilot "yizan" || !hasField pilot "longyuan" then
    throw "missing or mixed historical payment fields"
  let uses ← pilot.getObjValAs? Nat "yizan"
  let active ← pilot.getObjValAs? Bool "longyuan"
  let people ← (← frame.getObjVal? "people").getArr?
  let mut source : Option (Nat × Progress.Plan) := none
  for (p,i) in people.toList.zipIdx do
    if let some a := Progress.atPoint (← p.getObjValAs? String "general") "conversion" then
      if source.isSome then throw "ambiguous historical payment source"
      source := some (i,a)
  let mut tracks : List PaymentTrack := []
  if uses != 0 || active then
    let some (seat,a) := source | throw "absent historical payment source"
    let discount := (Progress.discountFor a).map (·.id)
    if active && discount.isNone then throw "absent historical discount"
    tracks := [⟨seat,a.id,uses,if active then discount.getD 0 else 0⟩]
  let entries := (← pilot.getObj?).fold (fun xs k v =>
    if k == "yizan" || k == "longyuan" then xs else (k,v) :: xs) []
  return frame.setObjVal! "pilot" (Json.mkObj (("paymentTracks",toJson tracks) :: entries))

/-- Earlier producers authenticated a boolean and the chosen action. Only
    restore a positive request from an eligible installed owner with a
    positive overflow. The following receipt is determined by this request
    and the immediately following command. -/
private def upgradePhase (frame : Json) (answer : List Nat := []) : Except String Json := do
  if hasField frame "phaseWindow" || !hasField frame "keji" then
    throw "missing or mixed historical phase fields"
  let asking ← frame.getObjValAs? Bool "keji"
  let entries := (← frame.getObj?).fold (fun xs k v =>
    if k == "keji" then xs else (k,v) :: xs) []
  let w : PhaseWindow := {answer}
  let plain := Json.mkObj (("phaseWindow",toJson w) :: entries)
  if !asking then return plain
  let s : Frame ← fromJson? plain
  unless s.canSkip && s.owed > 0 do throw "invalid historical phase request"
  return plain.setObjVal! "phaseWindow" (toJson {w with request := s.skipRequest})

def current (frame : Json) : Except String Unit := do
  if hasField frame "ruleAnswer" then
    let k ← frame.getObjValAs? Ruleset.Key "ruleAnswer"
    unless toJson k == (← frame.getObjVal? "ruleAnswer") && k.id > 0 && k.id ≤ 2147483647 &&
        k.owner < (← (← frame.getObjVal? "people").getArr?).size do
      throw "invalid rule answer key"
  let version := (frame.getObjVal? "evidenceVersion").toOption
  if version == some (toJson (1 : Nat)) then
    if hasField frame "ruleEdition" || hasField frame "pointOffer" || hasField frame "reviewed" then throw "edition in a v1 transcript"
  else if version == some (toJson (2 : Nat)) then
    unless (frame.getObjVal? "ruleEdition").toOption == some (toJson (1 : Nat)) do
      throw "missing or unsupported rule edition"
    if hasField frame "reviewed" && (frame.getObjVal? "reviewed").toOption != some (toJson true) then
      throw "noncanonical deck profile"
    let _ ← frame.getObjValAs? (List Nat) "pointOffer"
  else throw "unknown or mixed replay evidence version"
  let pilot ← frame.getObjVal? "pilot"
  let tag ← (← pilot.getObjVal? "tag").getStr?
  if singlePayment pilot then throw "mixed payment fields in a versioned frame"
  if hasField frame "keji" then throw "mixed phase fields in a versioned frame"
  let phase ← frame.getObjValAs? PhaseWindow "phaseWindow"
  unless toJson phase == (← frame.getObjVal? "phaseWindow") do throw "noncanonical phase window"
  if hasField pilot "paymentTracks" then
    let tracks ← pilot.getObjValAs? (List PaymentTrack) "paymentTracks"
    unless toJson tracks == (← pilot.getObjVal? "paymentTracks") do throw "noncanonical payment ledger"
  if hasField pilot "recovery" then
    let w ← pilot.getObjValAs? ReturnWindow "recovery"
    unless toJson w == (← pilot.getObjVal? "recovery") do throw "noncanonical recovery window"
  if hasField pilot "giftRefill" then
    let _ ← pilot.getObjValAs? Bool "giftRefill"
  if hasField pilot "giftChoice" then
    let w ← pilot.getObjValAs? GiftChoice "giftChoice"
    unless toJson w == (← pilot.getObjVal? "giftChoice") do throw "noncanonical gift choice"
  if names.any (fun row => hasField pilot row.1) || tags.any (·.1 == tag) then
    throw "legacy fields or prompt in a versioned frame"
  for key in required do
    unless hasField pilot key do throw s!"missing replay evidence {key}"

/-- The archived 49, 50, 51, 52 and 53 producers, and the later stock
    producer, all emitted this entire closing ledger. It distinguishes a
    historical trace from a versioned trace with its marker stripped. -/
private def legacy (frame : Json) : Except String Unit := do
  let pilot ← frame.getObjVal? "pilot"
  let tag ← (← pilot.getObjVal? "tag").getStr?
  if hasField pilot "giftChoice" then
    unless Gift.isPhase (← pilot.getObjValAs? GiftChoice "giftChoice") do
      throw "unexpected active menu in historical producer"
  if hasField frame "reviewed" || hasField frame "ruleAnswer" || hasField frame "phaseWindow" || hasField pilot "paymentTracks" || hasField pilot "recovery" || hasField pilot "giftRefill" || hasField frame "ruleEdition" || hasField frame "pointOffer" || hasField frame "evidenceVersion" || names.any (fun row => hasField pilot row.2) ||
      tags.any (·.2 == tag) then throw "missing version or ambiguous replay evidence"
  unless ["haoOrders","haoReceipts","haoCost","haoPicked"].all (hasField pilot) do
    throw "unrecognized historical replay evidence"

private def upgrade (frame : Json) : Except String Json := do
  let frame ← upgradePayment frame
  let pilot ← frame.getObjVal? "pilot"
  let tag ← (← pilot.getObjVal? "tag").getStr?
  let currentTag := (tags.lookup tag).getD tag
  -- Historical games paid the card's printed colour. The current wire
  -- retains the colour observed before any equipment was removed.
  let paid ← pilot.getObjValAs? Nat "daiPaid"
  unless paid <= Deck.size do throw "invalid legacy payment"
  let receipt := if paid == 0 then [] else [paid-1,(Deck.card (paid-1)).suit % 2]
  let entries := (← pilot.getObj?).fold (fun xs k v =>
    let value := if k == "tag" then toJson currentTag else if k == "daiPaid" then toJson receipt else v
    ((names.lookup k).getD k,value) :: xs) []
  let result := (frame.setObjVal! "pilot" (Json.mkObj entries)).setObjVal! "evidenceVersion" (toJson (1 : Nat))
  let result ← upgradePhase result
  current result
  return result

/-- These are the four *historically* sparse channels. A default is
    admissible only if the whole channel is absent in the whole game and
    there is no candidate, occupant or prompt that could have used it. -/
private structure Channel where
  label : String
  member : String → Bool
  prompts : List String
  lists : List String
  counts : List String := []
  optional : List String := []

-- Channel labels are historical encodings. Their membership comes from
-- the installed programs that require the evidence, including future rows.
private def records (kind version : String) :=
  EventProgram.records.any fun row => row.evidence == kind && row.versionKey == version

private def usesPlayPile (version : String) :=
  (Field.store version).any (·.listen == "playUse")

private def channels : List Channel := [
  { label := "Yang", member := records "actualDamage",
    prompts := ["compareTarget","compareOwner","comparePeer","yangBorrow"],
    lists := ["compareTargets","compareCards","comparePending","compareResults","yangDamage",
      "yangClosed","yangReceipt","yangOpen","yangEquipment","yangTargets"],
    counts := ["yangMenuHit","yangRng"] },
  { label := "Qian", member := records "discardLoss",
    prompts := ["qianTarget","qianOwner","qianPeer","qianShield"],
    lists := ["qianShieldTargets","qianShieldReceipt","qianTargets","qianCards","qianPending","qianResults",
      "qianWards","qianPrevented","qianExpired","qianLoss","qianDiscard"],
    counts := ["qianAskedTurn","qianDoneTurn","qianRng"] },
  { label := "Jie Dai", member := (fun v => (Intercept.preparation v).isSome),
    prompts := ["daiOffer","daiPay","daiTarget"], lists := ["daiBan","daiMenu"],
    counts := ["daiTurn","daiPaid"] },
  { label := "Yue", member := Offer.hasGear, prompts := ["xiaoguo","xiaoguo-reply"],
    lists := ["yuePending","yueReceipt","yueMenu"], optional := ["yueGear"] }]

private def Channel.scope (a : Channel) (frame : Json) : Except String Bool := do
  let pilot ← frame.getObjVal? "pilot"
  let fields := a.lists ++ a.counts
  if fields.all (hasField pilot) then return true
  if (fields ++ a.optional).any (hasField pilot) then throw s!"mixed or partial {a.label} wire fields"
  if a.prompts.contains (← (← pilot.getObjVal? "tag").getStr?) then
    throw s!"legacy {a.label} wire cannot contain {a.label} prompt"
  for person in (← (← frame.getObjVal? "people").getArr?) do
    if a.member (← (← person.getObjVal? "general").getStr?) then
      throw s!"legacy {a.label} wire cannot contain {a.label}"
  for pool in (← (← frame.getObjVal? "pool").getArr?) do
    for general in (← pool.getArr?) do
      if a.member (← general.getStr?) then throw s!"legacy {a.label} wire cannot contain {a.label}"
  return false

private def complete (absent : List Channel) (frame : Json) : Except String Json := do
  let mut pilot ← frame.getObjVal? "pilot"
  for channel in absent do
    for key in channel.lists do pilot := pilot.setObjVal! key (Json.arr #[])
    for key in channel.counts do pilot := pilot.setObjVal! key (toJson (0 : Nat))
  upgrade (frame.setObjVal! "pilot" pilot)

def normalize (json : Json) : Except String Json := do
  let raw ← json.getObjVal? "initial"
  let moves ← (← json.getObjVal? "moves").getArr?
  if hasField raw "evidenceVersion" then
    -- Two published versioned layouts had a boolean phase marker,
    -- first with two scalar counters, then a per-program ledger. The
    -- header and the selected layout stay mandatory throughout a game.
    if hasField raw "keji" then
      let scalar := singlePayment (← raw.getObjVal? "pilot")
      let stage := fun f => if scalar then upgradePayment f else pure f
      let first ← upgradePhase (← stage raw)
      current first
      let mut before : Frame ← fromJson? first
      let mut next := #[]
      for e in moves do
        let c ← e.getObjValAs? Command "action"
        let frame ← upgradePhase (← stage (← e.getObjVal? "next")) (Closing.receipt before c)
        current frame
        before ← fromJson? frame
        next := next.push (e.setObjVal! "next" frame)
      return (json.setObjVal! "initial" first).setObjVal! "moves" (Json.arr next)
    current raw
    for e in moves do current (← e.getObjVal? "next")
    return json
  legacy raw
  let absent ← channels.filterM fun a => return !(← a.scope raw)
  for e in moves do
    let frame ← e.getObjVal? "next"
    legacy frame
    for a in channels do
      if (← a.scope frame) == absent.any (·.label == a.label) then
        throw s!"mixed or partial {a.label} wire fields"
  let first ← complete absent raw
  let initial : Frame ← fromJson? first
  -- The isolated Guan producer used the full Yang wire before Qian and
  -- Jie Dai were installed. There was no intermediate Guan wire.
  if initial.pool.any (fun pool => pool.any usesPlayPile) ||
     initial.people.any (fun p => usesPlayPile p.general) then
    let missing := absent.map (·.label)
    unless [[],["Yue"],["Qian","Jie Dai","Yue"]].contains missing do
      throw "invalid Guan wire scope"
  -- Older producers recorded active choices as command indices alone.
  -- Recover only a continuation proven by the preceding authenticated
  -- menu or an exact printed activation. Never infer it from a label.
  let mut before := initial
  let mut next := #[]
  for entry in moves do
    let mut frame ← complete absent (← entry.getObjVal? "next")
    let c ← entry.getObjValAs? Command "action"
    let t : Frame ← fromJson? frame
    if before.asking then
      frame := frame.setObjVal! "phaseWindow" (toJson {t.phaseWindow with answer := Closing.receipt before c})
    if let some w := Gift.Recovery.issued before t c then
      let pilot ← frame.getObjVal? "pilot"
      frame := frame.setObjVal! "pilot" (pilot.setObjVal! "recovery" (toJson w))
    if (Gift.Active.ticket before).isSome || c.kind == 1 && (Gift.action c.name).isSome then
      let some outcome := Gift.Active.expected before t c |
        throw s!"invalid historical gift after revision {before.revision}"
      unless t.pilot.giftChoice?.isNone do throw "ambiguous historical payment"
      let mut pilot ← frame.getObjVal? "pilot"
      if let some w := outcome.menu then pilot := pilot.setObjVal! "giftChoice" (toJson w)
      if let some yes := outcome.refill then pilot := pilot.setObjVal! "giftRefill" (toJson yes)
      frame := frame.setObjVal! "pilot" pilot
    before ← fromJson? frame
    next := next.push (entry.setObjVal! "next" frame)
  return (json.setObjVal! "initial" first).setObjVal! "moves" (Json.arr next)

end OpenSha.ReplayWire

import OpenSha.State
import OpenSha.EventBook
import Lean.Elab.BuiltinTerm
open Lean
namespace OpenSha.ReplayWire

-- Match the structure decoder: an Option projection is sparse, and its
-- trailing question mark (if present) is not part of the JSON key.
local elab "wireFields% " type:ident : term => do
  let name ← Lean.realizeGlobalConstNoOverload type
  let mut required := #[]
  let mut optional := #[]
  for field in getStructureFields (← getEnv) name do
    let projection ← getConstInfo (name ++ field)
    let key := field.toString
    if projection.type.getForallBody.isAppOf ``Option then
      optional := optional.push (if key.endsWith "?" then key.dropRight 1 else key)
    else
      required := required.push key
  return toExpr (required.toList,optional.toList)

private structure Shape where
  required : List String
  optional : List String
  deriving ToJson

private def shape (fields : List String × List String) (extra : List String := []) : Shape :=
  ⟨extra ++ fields.1, fields.2⟩

private def pilotShape := shape (wireFields% Pilot)
private def frameShape := shape (wireFields% Frame) ["evidenceVersion"]
private def version := 3

-- Only replay-visible prompt kinds belong here. Program-defined closing prompts
-- are contributed by the installed event book.
private def prompts := [
  "", "costOffer","costOffer-reply","attackPrice","attackTarget","compulsoryReply","familyReply",
  "gateOffer","gatePay","gateTarget","recordDamage","recordLoss","orderChoice","orderPayment",
  "compareTarget","compareOwner","comparePeer","compareTarget2","compareOwner2","comparePeer2",
  "judgmentPay","judgmentTarget","judgmentStatus","judgmentRetrial","suitReward","suitTarget","suitPay",
  "delayReuse","delayClear","phasePlan","phaseAttack","phaseSettle",
  "claim-initial","claim-reclaim","claim-debit","claim-pay","claim-inspect","claim-suit","claim-credit","claim-redirect",
  "discardRequest","discardPayment","inspectTarget","batchGift","optionalRefill",
  "planOffer","sealPlan","counterPlan","planObtain","suitOffer",
  "restoreDiscard","followPhysical","loyalty","raidPay","raidAim","show","duel","answer","muster"
  ] ++ EventProgram.closing.map (·.tag)

def schema : Json := Json.mkObj [
  ("version",toJson version), ("frame",toJson frameShape), ("pilot",toJson pilotShape),
  ("prompts",toJson prompts)]

private def Shape.index (s : Shape) : Std.HashMap String Bool :=
  Std.HashMap.ofList (s.required.map (·,true) ++ s.optional.map (·,false))

private def frameKeys := frameShape.index
private def pilotKeys := pilotShape.index

-- Deriving FromJson alone tolerates unknown keys and fills defaults.
-- Require complete, unambiguous evidence before constructing a frame.
private def checkKeys (json : Json) (s : Shape) (keys : Std.HashMap String Bool) : Except String Unit := do
  let count ← (← json.getObj?).foldM (fun count key value => do
    match keys[key]? with
    | some true => return count + 1
    | some false =>
      if value == Json.null then throw s!"null replay field {key}"
      return count
    | none => throw s!"unsupported replay fields: {key}") 0
  if count != s.required.length then
    for key in s.required do
      unless (json.getObjVal? key).isOk do throw s!"missing replay evidence {key}"
    throw "invalid replay evidence"

private def hasField (obj : Json) (name : String) := (obj.getObjVal? name).toOption.isSome

def frame (frame : Json) : Except String Frame := do
  unless (frame.getObjVal? "evidenceVersion").toOption == some (toJson version) do
    throw "unknown or mixed replay evidence version"
  checkKeys frame frameShape frameKeys
  if hasField frame "reviewed" then
    unless (← frame.getObjValAs? Bool "reviewed") && (← (← frame.getObjVal? "people").getArr?).size == 5 do
      throw "noncanonical deck profile"
  if hasField frame "ruleAnswer" then
    let k ← frame.getObjValAs? Ruleset.Key "ruleAnswer"
    unless toJson k == (← frame.getObjVal? "ruleAnswer") && k.id > 0 && k.id ≤ 2147483647 &&
        k.owner < (← (← frame.getObjVal? "people").getArr?).size do
      throw "invalid rule answer key"
  let pilot ← frame.getObjVal? "pilot"
  checkKeys pilot pilotShape pilotKeys
  let tag ← (← pilot.getObjVal? "tag").getStr?
  unless prompts.contains tag do throw "unsupported replay prompt"
  let phase ← frame.getObjValAs? PhaseWindow "phaseWindow"
  unless toJson phase == (← frame.getObjVal? "phaseWindow") do throw "noncanonical phase window"
  let tracks ← pilot.getObjValAs? (List PaymentTrack) "paymentTracks"
  unless toJson tracks == (← pilot.getObjVal? "paymentTracks") do throw "noncanonical payment ledger"
  if hasField pilot "recovery" then
    let w ← pilot.getObjValAs? ReturnWindow "recovery"
    unless toJson w == (← pilot.getObjVal? "recovery") do throw "noncanonical recovery window"
  if hasField pilot "giftChoice" then
    let w ← pilot.getObjValAs? GiftChoice "giftChoice"
    unless toJson w == (← pilot.getObjVal? "giftChoice") do throw "noncanonical gift choice"
  fromJson? frame

end OpenSha.ReplayWire

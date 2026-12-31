import OpenSha.Closing
import OpenSha.PaymentReplay
import OpenSha.UnifiedTransfer
import OpenSha.RefundBook
import OpenSha.CounterReplay
import OpenSha.StockReplay
import OpenSha.DelayReplay
import OpenSha.JudgmentReplay
import OpenSha.SuitReplay
import OpenSha.ClaimReplay
import OpenSha.PhaseCostReplay
import OpenSha.CollectionReplay
import OpenSha.SequenceReplay
import OpenSha.DecisionBook
import OpenSha.StrikeBook
import OpenSha.StagedBook
import OpenSha.ProgressBook
import OpenSha.ReserveBook
import OpenSha.ReactionBook
import OpenSha.GiftBook
import OpenSha.GiftPhase
import OpenSha.GiftAction
import OpenSha.GiftReturn
import OpenSha.FieldBook
import OpenSha.OfferBook
import OpenSha.OfferPayment
import OpenSha.SetBook
import OpenSha.TransferBook
import OpenSha.InterceptBook
import OpenSha.HistoryBook
import OpenSha.EventBook
import OpenSha.Unified
import OpenSha.UnifiedLowering
import OpenSha.Ruleset.Contract
import OpenSha.Intent
import Lean

open Lean OpenSha OpenSha.Ruleset

namespace UnifiedChecks

def join := Unified.join
def sequence := Unified.sequence

def boundWho (seat : Option Nat) : Who → Who
  | .target => seat.map Who.seat |>.getD .target
  | who => who

def bindGuard (seat : Option Nat) : Guard → Guard
  | .isActor who => .isActor (boundWho seat who)
  | .isTarget who => .isTarget (boundWho seat who)
  | .takesPart who => .takesPart (boundWho seat who)
  | .isTurn who => .isTurn (boundWho seat who)
  | .living who => .living (boundWho seat who)
  | .injured who => .injured (boundWho seat who)
  | .linked who => .linked (boundWho seat who)
  | .faceDown who => .faceDown (boundWho seat who)
  | .hpAtMost who n => .hpAtMost (boundWho seat who) n
  | .handAtLeast who n => .handAtLeast (boundWho seat who) n
  | .hasSkill who name => .hasSkill (boundWho seat who) name
  | .equipped who name => .equipped (boundWho seat who) name
  | guard => guard

def bindOperation (seat : Option Nat) : Operation → Operation
  | .draw who n => .draw (boundWho seat who) n
  | .heal who n => .heal (boundWho seat who) n
  | .damage who n element => .damage (boundWho seat who) n element
  | .loseHp who n => .loseHp (boundWho seat who) n
  | .loseMaxHp who n => .loseMaxHp (boundWho seat who) n
  | .extraTurn who => .extraTurn (boundWho seat who)
  | .takeJudgement who => .takeJudgement (boundWho seat who)
  | operation => operation

def conditional : Nat → Option Nat → Json → Program → Program → Except String Program
  | 0, _, _, _, _ => .error "Predicate depth exceeded"
  | fuel+1, seat, json, yes, no => do
    if let .ok value := json.getObjVal? "all" then
      let items ← value.getObjValAs? (List Json) "items"
      items.foldrM (fun item rest => conditional fuel seat item rest no) yes
    else if let .ok value := json.getObjVal? "any" then
      let items ← value.getObjValAs? (List Json) "items"
      items.foldrM (fun item rest => conditional fuel seat item yes rest) no
    else if let .ok value := json.getObjVal? "not" then
      conditional fuel seat (← value.getObjVal? "test") no yes
    else
      return .branch (bindGuard seat (← fromJson? json)) yes no

def compile : Nat → Option Nat → Json → Except String Program
  | 0, _, _ => .error "Program depth exceeded"
  | fuel+1, seat, json => do
    if json == toJson "skip" then return .skip
    if let .ok value := json.getObjVal? "act" then
      return .act (bindOperation seat (← value.getObjValAs? Operation "effect"))
    else if let .ok value := json.getObjVal? "seq" then
      return join (← compile fuel seat (← value.getObjVal? "first"))
        (← compile fuel seat (← value.getObjVal? "rest"))
    else if let .ok value := json.getObjVal? "branch" then
      let yes ← compile fuel seat (← value.getObjVal? "yes")
      let no ← compile fuel seat (← value.getObjVal? "no")
      conditional fuel seat (← value.getObjVal? "test") yes no
    else if let .ok value := json.getObjVal? "ask" then
      return .ask (← compile fuel seat (← value.getObjVal? "yes"))
        (← compile fuel seat (← value.getObjVal? "no"))
    else if let .ok value := json.getObjVal? "batch" then
      return sequence (← (← value.getObjValAs? (List Json) "items").mapM (compile fuel seat))
    else if let .ok value := json.getObjVal? "repeat" then
      let count ← value.getObjValAs? Nat "count"
      if count > 16 then throw "Repeat bound exceeded"
      let body ← compile fuel seat (← value.getObjVal? "body")
      return sequence (List.replicate count body)
    else if let .ok value := json.getObjVal? "forSeats" then
      let seats ← value.getObjValAs? (List Nat) "seats"
      if seats.length > 10 || seats.any (· >= 10) || !decide seats.Nodup then
        throw "Invalid seat enumeration"
      let body ← value.getObjVal? "body"
      if seats.isEmpty then
        let _ ← compile fuel seat body
      return sequence (← seats.mapM (fun index => compile fuel (some index) body))
    else throw "Unknown source program"

def vitalsJson (v : Health.Vitals) : Json :=
  Json.mkObj [("hp", toJson v.hp), ("cap", toJson v.cap), ("life", toJson v.life)]

def accepted (value : Json) : Json := Json.mkObj [("accepted", toJson true), ("value", value)]
def rejected : Json := Json.mkObj [("accepted", toJson false)]

def process (json : Json) : Except String Json := do
  let domain ← json.getObjValAs? String "domain"
  match domain with
  | "refund" =>
    let some a := Refund.lookup (← json.getObjValAs? Nat "id") | return rejected
    let i ← json.getObjValAs? Nat "owner"
    let j ← json.getObjValAs? Nat "recipient"
    let used ← json.getObjValAs? (List Nat) "used"
    let stock ← json.getObjValAs? Bool "stock"
    return accepted (Json.arr #[toJson (Refund.eligible a i j),toJson (Refund.available a i j used),
      toJson (Refund.owed a (i == j) stock),toJson (Refund.draws a)])
  | "refundBatch" =>
    let some a := Refund.lookup (← json.getObjValAs? Nat "id") | return rejected
    let initial ← json.getObjValAs? Nat "initial"
    let paid ← json.getObjValAs? Nat "paid"
    let debt ← json.getObjValAs? Nat "debt"
    return accepted (toJson (Refund.complete a initial paid debt))
  | "counterMenu" =>
    let some a := Counter.lookup (← json.getObjValAs? Nat "id") | return rejected
    let owner ← json.getObjValAs? Nat "owner"
    let source ← json.getObjValAs? Nat "source"
    let target ← json.getObjValAs? Nat "target"
    let cards ← json.getObjValAs? (List Nat) "cards"
    let live ← json.getObjValAs? Bool "live"
    let hand := Counter.handMenu (owner == target) target cards
    return accepted (Json.arr #[toJson (Counter.permitted a owner source target),
      toJson (Counter.menu a (!cards.isEmpty) live),toJson hand])
  | "counterGuard" =>
    let some a := Counter.lookup (← json.getObjValAs? Nat "id") | return rejected
    let n ← json.getObjValAs? Nat "n"
    let m ← json.getObjValAs? Nat "m"
    let black ← json.getObjValAs? Bool "black"
    let code ← json.getObjValAs? Nat "code"
    return accepted (Json.arr #[toJson (Counter.byHands a n m),toJson (Counter.byColour a black),
      toJson (code/163),toJson (code%163)])
  | "pileSearch" =>
    let owner ← json.getObjValAs? Nat "owner"
    let pile ← json.getObjValAs? (List Nat) "pile"
    let rng ← json.getObjValAs? Nat "rng"
    let groups ← json.getObjValAs? (List Nat) "groups"
    let x := Stock.run owner {pile,rng} groups
    return accepted (Json.arr #[toJson x.pile,toJson x.rng,toJson x.got,toJson x.moves])
  | "pilePayment" =>
    let some a := Stock.lookup (← json.getObjValAs? Nat "id") | return rejected
    let groups ← json.getObjValAs? (List Nat) "groups"
    let names ← json.getObjValAs? (List String) "names"
    let spent ← json.getObjValAs? Bool "spent"
    let n ← json.getObjValAs? Nat "n"
    let supply := (groups.filter (fun f => Stock.group f == a.groups.headD 0)).length
    return accepted (Json.arr #[toJson (Stock.enough spent n supply),toJson (Stock.extra a.rate names),
      toJson (Stock.limitMark a)])
  | "pileUse" =>
    let some a := Stock.lookup (← json.getObjValAs? Nat "id") | return rejected
    let f ← json.getObjValAs? Nat "family"
    let paid ← json.getObjValAs? (List Nat) "paid"
    let got ← json.getObjValAs? (List Nat) "got"
    let again ← json.getObjValAs? Bool "again"
    let left := Stock.owed a again got
    return accepted (Json.arr #[toJson (Stock.other a f),toJson left,toJson (Stock.keep left paid),toJson (Stock.mark a)])
  | "delayOrigin" =>
    let some a := Delay.lookup (← json.getObjValAs? Nat "id") | return rejected
    let owner ← json.getObjValAs? Nat "owner"
    let source ← json.getObjValAs? Nat "source"
    let group ← json.getObjValAs? Nat "group"
    let suit ← json.getObjValAs? Nat "suit"
    let discarded ← json.getObjValAs? Bool "discarded"
    let placed ← json.getObjValAs? (List Nat) "placed"
    let target ← json.getObjValAs? Nat "target"
    let card ← json.getObjValAs? Nat "card"
    let seq ← json.getObjValAs? Nat "seq"
    return accepted (Json.arr #[toJson (Delay.origin a owner source group suit discarded),
      toJson (Delay.available a owner target placed),toJson (Delay.kind a),
      toJson (Delay.ticketMark a owner card),toJson (Delay.issuedMark a seq)])
  | "delayOpening" =>
    let some a := Delay.lookup (← json.getObjValAs? Nat "id") | return rejected
    let owner ← json.getObjValAs? Nat "owner"
    let target ← json.getObjValAs? Nat "target"
    let flags ← json.getObjValAs? (List String) "flags"
    let phase ← json.getObjValAs? Nat "phase"
    let skipped ← json.getObjValAs? Bool "skipped"
    let hits ← json.getObjValAs? Nat "hits"
    return accepted (Json.arr #[toJson (Delay.opening a owner target flags phase skipped),
      toJson (Delay.startMark a owner),toJson (Delay.finishMark a owner),toJson (Delay.reward a hits)])
  | "trialRules" =>
    let some a := Judgment.lookup (← json.getObjValAs? Nat "id") | return rejected
    let owner ← json.getObjValAs? Nat "owner"
    let target ← json.getObjValAs? Nat "target"
    let flags ← json.getObjValAs? (List String) "flags"
    let suit ← json.getObjValAs? Nat "suit"
    let group ← json.getObjValAs? Nat "group"
    let hp ← json.getObjValAs? Int "hp"
    let cap ← json.getObjValAs? Nat "cap"
    let f := Judgment.category group
    return accepted (Json.arr #[toJson (Judgment.mark a f),toJson (Judgment.fresh a flags f),
      toJson (Judgment.allowed a flags owner target hp cap),toJson (Judgment.wins a suit),
      toJson (Judgment.draws a hp cap),toJson (Judgment.exclude a target)])
  | "orientationRules" =>
    let some a := Judgment.lookup (← json.getObjValAs? Nat "id") | return rejected
    let owner ← json.getObjValAs? Nat "owner"
    let seq ← json.getObjValAs? Nat "seq"
    let tickets ← json.getObjValAs? (List OrientationTicket) "tickets"
    let k ← json.getObjValAs? String "kind"
    let active ← json.getObjValAs? Bool "active"
    let accept ← json.getObjValAs? Bool "accept"
    return accepted (Json.arr #[toJson (Judgment.branch a k active),toJson (Judgment.grant a accept),
      toJson (Judgment.mark a (toString seq)),toJson (Judgment.consume tickets owner seq)])
  | "distinctSuits" =>
    let some a := Suit.lookup (← json.getObjValAs? Nat "id") | return rejected
    let scraps ← json.getObjValAs? (List Nat) "scraps"
    let hp ← json.getObjValAs? Int "hp"
    let cap ← json.getObjValAs? Nat "cap"
    return accepted (Json.arr #[toJson (decide (Suit.eligible a.minimum scraps)),toJson (Suit.benefits a hp cap)])
  | "suitPayment" =>
    let some a := Suit.lookup (← json.getObjValAs? Nat "id") | return rejected
    let owner ← json.getObjValAs? Nat "owner"
    let target ← json.getObjValAs? Nat "target"
    let flags ← json.getObjValAs? (List String) "flags"
    let suit ← json.getObjValAs? Nat "suit"
    let hand ← json.getObjValAs? (List Nat) "hand"
    let plays ← json.getObjValAs? (List Nat) "plays"
    return accepted (Json.arr #[toJson (Suit.unused a flags owner target),toJson (Suit.locks a owner target suit),
      toJson (Suit.amount a suit),toJson (Suit.playable hand plays),toJson (Suit.stopped a)])
  | "claimMeter" =>
    let some a := Claim.lookup (← json.getObjValAs? Nat "id") | return rejected
    let n ← json.getObjValAs? Nat "n"
    let active ← json.getObjValAs? (List Nat) "active"
    let issued ← json.getObjValAs? (List Nat) "issued"
    let cards := Claim.recover issued active
    return accepted (Json.arr #[toJson (Claim.opening a),toJson cards,
      toJson (Claim.draws n cards.length),toJson (Claim.debit a n)])
  | "suitGroups" =>
    let some a := Claim.lookup (← json.getObjValAs? Nat "id") | return rejected
    let n ← json.getObjValAs? Nat "n"
    let hand ← json.getObjValAs? (List Nat) "hand"
    let mask ← json.getObjValAs? Nat "mask"
    let taken ← json.getObjValAs? Nat "taken"
    let suits := hand.map (· % 4)
    let paid := Claim.group hand (· % 4) (Claim.bits mask)
    return accepted (Json.arr #[toJson (Claim.present suits),toJson (Claim.masks a n suits),toJson paid,
      toJson (Claim.comparison a paid.length taken),toJson (Claim.credit a n)])
  | "delegate" =>
    let some a := Claim.lookup (← json.getObjValAs? Nat "id") | return rejected
    let owner ← json.getObjValAs? Nat "owner"
    let live ← json.getObjValAs? (List Nat) "live"
    let factions ← json.getObjValAs? (List String) "factions"
    let last ← json.getObjValAs? Nat "last"
    let round ← json.getObjValAs? Nat "round"
    return accepted (Json.arr #[toJson (Claim.delegates a owner live factions),
      toJson (Claim.available last round)])
  | "phaseSelection" =>
    let some a := PhaseCost.lookup (← json.getObjValAs? Nat "id") | return rejected
    let available ← json.getObjValAs? Nat "available"
    let mask ← json.getObjValAs? Nat "mask"
    return accepted (Json.arr #[toJson (PhaseCost.masks a available),toJson (PhaseCost.skips a mask),
      toJson (PhaseCost.overlaps a mask),toJson (PhaseCost.flip a mask),
      toJson ((PhaseCost.selected a mask).map (fun r => (r.cue,r.blocked)))])
  | "phaseOpponents" =>
    let some a := PhaseCost.lookup (← json.getObjValAs? Nat "id") | return rejected
    let seats ← json.getObjValAs? (List Nat) "seats"
    let owner ← json.getObjValAs? Nat "owner"
    let prior ← json.getObjValAs? (Option Nat) "prior"
    let targets := PhaseCost.opponents a owner prior seats
    let codes := PhaseCost.choices a targets
    return accepted (Json.arr #[toJson targets,toJson codes,toJson (codes.map (PhaseCost.attack a))])
  | "phaseSettlement" =>
    let some a := PhaseCost.lookup (← json.getObjValAs? Nat "id") | return rejected
    let old ← json.getObjValAs? Nat "old"
    let turn ← json.getObjValAs? Nat "turn"
    let past ← json.getObjValAs? Nat "past"
    let earned ← json.getObjValAs? Nat "earned"
    let hp ← json.getObjValAs? Int "hp"
    let total := PhaseCost.total old turn past earned
    return accepted (Json.arr #[toJson total,toJson (PhaseCost.qualifies a total hp)])
  | "visitSeats" =>
    let some a := Collection.lookup (← json.getObjValAs? Nat "id") | return rejected
    let live ← json.getObjValAs? (List Nat) "live"
    let owner ← json.getObjValAs? Nat "owner"
    let first ← json.getObjValAs? Nat "first"
    return accepted (toJson (Collection.visit a live owner first))
  | "visitRoute" =>
    let some a := Collection.lookup (← json.getObjValAs? Nat "id") | return rejected
    let suit ← json.getObjValAs? Nat "suit"
    let hand ← json.getObjValAs? (List Nat) "hand"
    let index ← json.getObjValAs? Nat "index"
    let k ← json.getObjValAs? Nat "card"
    return accepted (Json.arr #[toJson (Collection.receives a suit),
      toJson (Collection.reveal hand index), toJson (Collection.removeHeld hand k)])
  | "equipmentDiscount" =>
    let some a := Collection.lookup (← json.getObjValAs? Nat "id") | return rejected
    let before ← json.getObjValAs? Nat "before"
    let moved ← json.getObjValAs? Nat "moved"
    let owned ← json.getObjValAs? Nat "owned"
    let credit := Collection.credit a before moved
    return accepted (toJson [credit,Collection.price a credit owned])
  | "absentFamily" =>
    let some a := Collection.lookup (← json.getObjValAs? Nat "id") | return rejected
    let families ← json.getObjValAs? (List String) "families"
    let (offer,range,branch) := Collection.outcome a families
    return accepted (Json.arr #[toJson offer,toJson range,toJson branch])
  | "paidDistance" =>
    let some a := Collection.lookup (← json.getObjValAs? Nat "id") | return rejected
    let flags ← json.getObjValAs? (List String) "flags"
    let family ← json.getObjValAs? String "family"
    return accepted (toJson (Collection.scope a flags family))
  | "sequenceStep" =>
    let state ← json.getObjValAs? Frame "state"
    let entry ← json.getObjValAs? Entry "entry"
    return accepted (toJson (Sequence.step state entry))
  | "rescueWindow" =>
    let round ← json.getObjValAs? Nat "round"
    let event ← json.getObjValAs? Nat "event"
    let spent ← json.getObjValAs? Nat "spent"
    let denied ← json.getObjValAs? Nat "denied"
    return accepted (toJson (Sequence.available round event spent denied))
  | "rescueHelpers" =>
    let live ← json.getObjValAs? (List Nat) "live"
    let owner ← json.getObjValAs? Nat "owner"
    let patient ← json.getObjValAs? Nat "patient"
    return accepted (toJson (Sequence.helpers live owner patient))
  | "suitPrice" =>
    let id ← json.getObjValAs? Nat "id"
    let some a := Sequence.lookup id | return rejected
    let suits ← json.getObjValAs? (List Nat) "suits"
    return accepted (toJson (Sequence.price a suits.length, Sequence.complete a.price suits))
  | "rescueGate" =>
    let paid ← json.getObjValAs? Bool "paid"
    let dying ← json.getObjValAs? Bool "dying"
    let allowed ← json.getObjValAs? Bool "allowed"
    let playable ← json.getObjValAs? Bool "playable"
    return accepted (toJson (Sequence.rescue paid dying allowed playable))
  | "playNames" =>
    let id ← json.getObjValAs? Nat "id"
    let some a := Sequence.lookup id | return rejected
    let prior ← json.getObjValAs? (List String) "prior"
    let name ← json.getObjValAs? String "name"
    let family ← json.getObjValAs? String "family"
    let index ← json.getObjValAs? Nat "index"
    let names := Sequence.remember a prior name family
    return accepted (toJson (names, Sequence.position a names index))
  | "sequenceDepth" =>
    let saved ← json.getObjValAs? (Option Nat) "saved"
    let depth ← json.getObjValAs? Nat "depth"
    return accepted (toJson (Sequence.resumes saved depth))
  | "decisionCell" =>
    let version ← json.getObjValAs? String "version"
    let some a := Decision.matrix version | return rejected
    let row ← json.getObjValAs? Nat "row"
    let column ← json.getObjValAs? Nat "column"
    let owned ← json.getObjValAs? Nat "owned"
    let some c := Decision.selected a row column | return rejected
    return accepted (toJson (Decision.branch c owned, Decision.price c owned))
  | "decisionImpact" =>
    let version ← json.getObjValAs? String "version"
    let some a := Decision.matrix version | return rejected
    let row ← json.getObjValAs? Nat "row"
    let column ← json.getObjValAs? Nat "column"
    let some c := Decision.selected a row column | return rejected
    let actor ← json.getObjValAs? Nat "actor"
    let target ← json.getObjValAs? Nat "target"
    let (recipient,source) := Decision.route c actor target
    return accepted (toJson [recipient,(source.map Nat.succ).getD 0,c.amount,actor,c.draw])
  | "blindSource" =>
    let count ← json.getObjValAs? Nat "count"
    let gear ← json.getObjValAs? (List Nat) "gear"
    let delay ← json.getObjValAs? (List Nat) "delay"
    return accepted (toJson (Decision.sources (count > 0) gear delay))
  | "drawClaim" =>
    let pending ← json.getObjValAs? (List Nat) "pending"
    let add ← json.getObjValAs? Nat "add"
    let seat ← json.getObjValAs? Nat "seat"
    let claims := Decision.defer pending add
    return accepted (toJson [claims,Decision.consume claims seat])
  | "conditionalFace" =>
    let version ← json.getObjValAs? String "version"
    let some a := Decision.filterFace version | return rejected
    let active ← json.getObjValAs? Bool "active"
    let hp ← json.getObjValAs? Nat "hp"
    let raw ← json.getObjValAs? String "raw"
    let used ← json.getObjValAs? String "used"
    let virtual ← json.getObjValAs? Bool "virtual"
    return accepted (toJson (Decision.asFace a active hp raw, active && Decision.announce a hp raw used virtual))
  | "retained" =>
    let version ← json.getObjValAs? String "version"
    let changed ← json.getObjValAs? Bool "changed"
    let suppressed ← json.getObjValAs? Bool "suppressed"
    return accepted (toJson (Roster.publicSkills version changed changed suppressed))
  | "learnedSkills" =>
    let version ← json.getObjValAs? String "version"
    let awakened ← json.getObjValAs? Bool "awakened"
    let returned ← json.getObjValAs? Bool "returned"
    let suppressed ← json.getObjValAs? Bool "suppressed"
    return accepted (Json.arr #[toJson (Roster.grants version awakened returned),
      toJson (Roster.publicSkills version awakened returned suppressed)])
  | "strikeTarget" =>
    let version ← json.getObjValAs? String "version"
    let some a := Strike.lookup version | return rejected
    let targets ← json.getObjValAs? (List Nat) "targets"
    let target ← json.getObjValAs? Nat "target"
    return accepted (toJson (Strike.permitted a targets target))
  | "sealedCounter" =>
    let version ← json.getObjValAs? String "version"
    let some a := Strike.lookup version | return rejected
    let attack ← json.getObjValAs? Nat "attack"
    let reply ← json.getObjValAs? Nat "reply"
    let cue := ((Strike.resolve a attack reply).map Strike.Plan.cue).getD a.cue
    return accepted (toJson cue)
  | "reservedGroup" =>
    let version ← json.getObjValAs? String "version"
    let some a := Strike.lookup version | return rejected
    let inks ← json.getObjValAs? (List Nat) "inks"
    let pile ← json.getObjValAs? (List Nat) "pile"
    let cards := Strike.reserve a inks pile
    return accepted (toJson [cards,[Strike.bonus a inks cards]])
  | "suitGate" =>
    let inks ← json.getObjValAs? (List Nat) "inks"
    let materials ← json.getObjValAs? (List Nat) "materials"
    return accepted (toJson (Strike.refused inks materials))
  | "weaponFilter" =>
    let armed ← json.getObjValAs? Bool "armed"
    let active ← json.getObjValAs? Bool "active"
    let face ← json.getObjValAs? String "face"
    return accepted (toJson (Strike.normalize active armed face))
  | "preserveShown" =>
    let active ← json.getObjValAs? Bool "active"
    let hit ← json.getObjValAs? Bool "hit"
    let leaves ← json.getObjValAs? Bool "leaves"
    let eqp ← json.getObjValAs? Bool "eqp"
    return accepted (toJson (Staged.retained active hit leaves eqp))
  | "nextPlay" =>
    let shown ← json.getObjValAs? Nat "shown"
    let turn ← json.getObjValAs? Nat "turn"
    let due ← json.getObjValAs? (Option Nat) "due"
    let used ← json.getObjValAs? Bool "used"
    let block ← json.getObjValAs? Bool "block"
    return accepted (toJson [Staged.due shown turn due used,Staged.scope block shown turn])
  | "shownRank" =>
    let version ← json.getObjValAs? String "version"
    let some a := Staged.deferred version | return rejected
    let left ← json.getObjValAs? Nat "left"
    let right ← json.getObjValAs? Nat "right"
    return accepted (toJson [Staged.adjusted a left,Staged.lower a left,(Staged.wins a left right).toNat])
  | "emptyEquipment" =>
    let version ← json.getObjValAs? String "version"
    let some a := Staged.equip version | return rejected
    let taken ← json.getObjValAs? (List String) "taken"
    let disabled ← json.getObjValAs? (List String) "disabled"
    let q := Staged.vacancies a.slots taken disabled
    return accepted (toJson [q,Staged.advance q])
  | "paidRange" =>
    let paid ← json.getObjValAs? Nat "paid"
    let gap ← json.getObjValAs? Nat "gap"
    let family ← json.getObjValAs? String "family"
    let started ← json.getObjValAs? Bool "started"
    return accepted (toJson [Staged.radius gap paid,(Staged.first paid started family).toNat])
  | "primaryChoice" =>
    let ids ← json.getObjValAs? (List Nat) "ids"
    let choice ← json.getObjValAs? Nat "choice"
    let paid ← json.getObjValAs? Nat "paid"
    let count ← json.getObjValAs? Nat "count"
    if !ids.contains choice then return rejected
    let rest := Staged.removePrimary ids choice
    return accepted (toJson [rest,[(Staged.more count paid rest.length).toNat]])
  | "victimCode" =>
    let seat ← json.getObjValAs? Nat "seat"
    let victim ← json.getObjValAs? (Option Nat) "victim"
    return accepted (toJson (Staged.encode seat ((victim.map (·+1)).getD 0)))
  | "damageReward" =>
    let version ← json.getObjValAs? String "version"
    let some a := Staged.extend version | return rejected
    let hit ← json.getObjValAs? Nat "hit"
    let settled ← json.getObjValAs? Bool "settled"
    return accepted (toJson (Staged.reward a hit settled))
  | "actualHeal" =>
    let phase ← json.getObjValAs? Nat "phase"
    let actor ← json.getObjValAs? Nat "actor"
    let owner ← json.getObjValAs? Nat "owner"
    let turn ← json.getObjValAs? Nat "turn"
    let amount ← json.getObjValAs? Nat "amount"
    return accepted (toJson (Progress.actual phase owner actor turn amount))
  | "rememberDraw" =>
    let past ← json.getObjValAs? (List Nat) "past"
    let actor ← json.getObjValAs? Nat "actor"
    let chose ← json.getObjValAs? Bool "chose"
    let drew ← json.getObjValAs? Bool "drew"
    return accepted (toJson (Progress.remember past actor chose drew))
  | "livingWound" =>
    let life ← json.getObjValAs? Nat "life"
    let hp ← json.getObjValAs? Int "hp"
    let cap ← json.getObjValAs? Nat "cap"
    return accepted (toJson (Progress.eligible life hp cap))
  | "lossIndex" =>
    let src ← json.getObjValAs? Nat "src"
    let dst ← json.getObjValAs? Nat "dst"
    let slot ← json.getObjValAs? Nat "slot"
    return accepted (toJson (Progress.exit src dst slot))
  | "commitLimit" =>
    let uses ← json.getObjValAs? Nat "uses"
    let minimum ← json.getObjValAs? Nat "minimum"
    let prepare ← json.getObjValAs? Bool "prepare"
    return accepted (toJson (Progress.earned uses minimum prepare))
  | "taggedPair" =>
    let command ← json.getObjValAs? OpenSha.Command "command"
    let awake ← json.getObjValAs? Bool "awake"
    let owned ← json.getObjValAs? (List Nat) "owned"
    let paid := Progress.paid 1 awake owned command
    return accepted (Json.mkObj [("paid",toJson paid),
      ("receipts",toJson (if paid then Progress.receipts command else []))])
  | "phaseRoute" =>
    let hand ← json.getObjValAs? Int "hand"
    let allowance ← json.getObjValAs? Int "allowance"
    let eligible ← json.getObjValAs? Int "eligible"
    let edition ← json.getObjValAs? Int "edition"
    return accepted (toJson (Closing.closePlay.eval [hand,allowance,eligible,edition]))
  | "phaseChoice" =>
    let state ← json.getObjValAs? Frame "state"
    let entry ← json.getObjValAs? Entry "entry"
    unless Closing.phaseStep state entry.next entry.action do return rejected
    return accepted (Json.arr #[toJson state.skipRequest,toJson (Closing.receipt state entry.action)])
  | "paymentTrack" =>
    let state ← json.getObjValAs? Frame "state"
    let entry ← json.getObjValAs? Entry "entry"
    let ok := Progress.Payment.accepts state entry.next entry.action
    return if ok then accepted (toJson true) else rejected
  | "taggedAuthority" =>
    let state ← json.getObjValAs? Frame "state"
    let command ← json.getObjValAs? OpenSha.Command "command"
    let some p := state.people[state.actor]? | return rejected
    return accepted (Json.mkObj [("paid", toJson (Intent.material state p command)),
      ("valid", toJson (Intent.check state command))])
  | "balanceHands" | "balanceBatch" =>
    let id ← json.getObjValAs? Nat "id"
    let some a := Reserve.byId id | return rejected
    let held ← json.getObjValAs? Nat "held"
    let source ← json.getObjValAs? Nat "source"
    let payable ← json.getObjValAs? Nat "payable"
    let (n,m) := Reserve.boundedQuote (a.batch && (← json.getObjValAs? String "domain") == "balanceBatch") a.bound a.gap held source payable
    return accepted (if n == 0 && m == 0 then Json.null else Json.mkObj [("draw",toJson n),("min",toJson m)])
  | "rankHands" =>
    let hands ← json.getObjValAs? (List (Option Nat)) "hands"
    let actor ← json.getObjValAs? Nat "actor"
    let greatest ← json.getObjValAs? Bool "greatest"
    let other ← json.getObjValAs? Bool "other"
    return accepted (toJson (Reserve.extreme hands greatest other actor))
  | "suitException" =>
    let flags ← json.getObjValAs? (List String) "flags"
    let seat ← json.getObjValAs? Nat "seat"
    let suit ← json.getObjValAs? Nat "suit"
    return accepted (toJson (Reserve.suitExempt flags seat suit))
  | "stillOwned" =>
    let [lost,ownSrc,viaTable,ownDst,toTable] ← json.getObjValAs? (List Bool) "facts" | return rejected
    return accepted (toJson (Reserve.departed lost ownSrc viaTable ownDst toTable))
  | "alternate" =>
    let [yin,active,spent] ← json.getObjValAs? (List Bool) "facts" | return rejected
    return accepted (toJson (Reserve.alternate yin active spent))
  | "escrowWindow" =>
    let target ← json.getObjValAs? Nat "target"
    let owner ← json.getObjValAs? Nat "owner"
    let amount ← json.getObjValAs? Nat "amount"
    let slash ← json.getObjValAs? Bool "slash"
    let live ← json.getObjValAs? Bool "live"
    return accepted (toJson (Reserve.eligible owner target slash amount live))
  | "privateHand" =>
    let owner ← json.getObjValAs? Nat "owner"
    let viewer ← json.getObjValAs? Nat "viewer"
    let agree ← json.getObjValAs? Bool "agree"
    return accepted (toJson (Reserve.preview owner viewer agree))
  | "deathCredit" =>
    let id ← json.getObjValAs? Nat "id"
    let hit ← json.getObjValAs? (Option Nat) "hit"
    let dead ← json.getObjValAs? Bool "dead"
    return accepted (toJson (Reserve.credit id hit dead))
  | "freshSuit" =>
    let seen ← json.getObjValAs? (List String) "seen"
    let suit ← json.getObjValAs? String "suit"
    let paid ← json.getObjValAs? Nat "paid"
    let judging ← json.getObjValAs? Bool "judging"
    return accepted (toJson (Reaction.fresh seen suit paid judging))
  | "reactionBranch" =>
    let id ← json.getObjValAs? Nat "id"
    let some a := Reaction.byId id | return rejected
    let n ← json.getObjValAs? Nat "n"
    let linked ← json.getObjValAs? Bool "linked"
    let b := if a.point == "freshSuit" then a.branches.find? (·.index == n) else Reaction.color a (n == 1)
    let some b := b | return accepted Json.null
    let pair := Reaction.reward b linked
    return accepted (Json.mkObj [("op",toJson b.op),("cue",toJson pair.1),("amount",toJson pair.2)])
  | "mirror" =>
    let actor ← json.getObjValAs? Nat "actor"
    let owner ← json.getObjValAs? Nat "owner"
    let linked ← json.getObjValAs? Nat "linked"
    let used ← json.getObjValAs? Bool "used"
    return accepted (toJson (Reaction.mirror owner linked actor used))
  | "pointGate" =>
    let total ← json.getObjValAs? Nat "total"
    let spent ← json.getObjValAs? Nat "spent"
    let waiting ← json.getObjValAs? Bool "waiting"
    return accepted (toJson (Reaction.canResolve total spent waiting))
  | "originalSet" =>
    let seats ← json.getObjValAs? (List Nat) "seats"
    let actor ← json.getObjValAs? Nat "actor"
    let minimum ← json.getObjValAs? Nat "minimum"
    return accepted (toJson (Reaction.original seats actor minimum))
  | "handRestriction" =>
    let flags ← json.getObjValAs? (List String) "flags"
    let turn ← json.getObjValAs? Nat "turn"
    let actor ← json.getObjValAs? Nat "actor"
    let category ← json.getObjValAs? Nat "category"
    return accepted (toJson (Reaction.restricted flags turn actor category))
  | "giftTargets" =>
    let state ← json.getObjValAs? Frame "state"
    let id ← json.getObjValAs? Nat "id"
    return accepted (toJson (Gift.Recovery.actions state id))
  | "giftReturn" =>
    let state ← json.getObjValAs? Frame "state"
    let entry ← json.getObjValAs? Entry "entry"
    let ok := Gift.Recovery.accepts state entry.next entry.action
    return if ok then accepted (toJson true) else rejected
  | "giftAction" =>
    let state ← json.getObjValAs? Frame "state"
    let entry ← json.getObjValAs? Entry "entry"
    let ok := Gift.Active.accepts state entry.next entry.action
    return if ok then accepted (toJson true) else rejected
  | "giftCost" =>
    let ranks ← json.getObjValAs? (List Nat) "ranks"
    let n ← json.getObjValAs? Nat "n"
    return accepted (Json.mkObj [("any",toJson (Gift.possible n ranks)),
      ("prefixes",toJson (ranks.map fun r => Gift.usable n r (ranks.erase r)))])
  | "giftNames" =>
    let names ← json.getObjValAs? (List String) "names"
    let held ← json.getObjValAs? (List String) "held"
    let left ← json.getObjValAs? Nat "left"
    return accepted (Json.mkObj [("eligible",toJson (Gift.eligible names held)),
      ("refill",toJson (Gift.refill names left))])
  | "giftCredit" =>
    let [d,t,p,r,h] ← json.getObjValAs? (List Bool) "facts" | return rejected
    return accepted (toJson (Gift.credit d t p r h))
  | "giftBound" =>
    let n ← json.getObjValAs? Nat "n"
    let paid ← json.getObjValAs? Nat "paid"
    return accepted (toJson [Gift.entryBound n,Gift.paymentBound n paid])
  | "giftRequest" =>
    let version ← json.getObjValAs? String "version"
    let phase ← json.getObjValAs? String "phase"
    let hp ← json.getObjValAs? Nat "hp"
    let n ← json.getObjValAs? Nat "n"
    let amount ← json.getObjValAs? Nat "amount"
    let fixed ← json.getObjValAs? Nat "fixed"
    return accepted (Json.mkObj [("limit",toJson (Gift.bonus version amount)),
      ("discard",toJson (Gift.discardRequest version n)),
      ("count",toJson (Gift.count fixed hp n)),
      ("phase",toJson ((Gift.byPhase version phase).map Gift.Plan.id))])
  | "fieldBudget" =>
    let v ← json.getObjValAs? String "version"
    let flags ← json.getObjValAs? (List String) "flags"
    let play ← json.getObjValAs? Bool "play"
    let n ← json.getObjValAs? Nat "n"
    let base ← json.getObjValAs? Nat "base"
    return accepted (Json.mkObj [("bonus",toJson (Field.bonus v flags)),
      ("limit",toJson (Field.allowance v n)),("quota",toJson (Field.quotaBase base (Field.penalty flags) play)),
      ("hidden",toJson ((Field.store v).any (·.hidden)))])
  | "fieldUnlock" =>
    let key ← json.getObjValAs? String "key"
    let some a := Field.byGrant key | return rejected
    let n ← json.getObjValAs? Nat "n"
    let dead ← json.getObjValAs? Nat "dead"
    let spent ← json.getObjValAs? Bool "spent"
    let flags ← json.getObjValAs? (List String) "flags"
    let board ← json.getObjValAs? Bool "board"
    return accepted (toJson [Field.eligible a n dead,Field.allowed a n spent flags board])
  | "fieldSwap" =>
    let fs ← json.getObjValAs? (List Nat) "fields"
    let hand ← json.getObjValAs? (List Nat) "hand"
    let given ← json.getObjValAs? (List Nat) "given"
    let taken ← json.getObjValAs? (List Nat) "taken"
    return accepted (toJson (Field.exchange fs hand given taken))
  | "offerCharge" =>
    let id ← json.getObjValAs? Nat "id"
    let some a := Offer.book.find? (·.id == id) | return rejected
    let reply ← json.getObjValAs? Bool "reply"
    let card ← json.getObjValAs? Nat "card"
    return accepted (toJson (Offer.matchesCharge a reply card))
  | "offerSettlement" =>
    let id ← json.getObjValAs? Nat "id"
    let some a := Offer.book.find? (·.id == id) | return rejected
    let declined ← json.getObjValAs? Bool "declined"
    let some op := Offer.paymentEffect a declined | return rejected
    return accepted (toJson (op.name,op.arg,op.amount))
  | "offerBranch" =>
    let id ← json.getObjValAs? Nat "id"
    let bits ← json.getObjValAs? (List Bool) "bits"
    let some a := Offer.book.find? (·.id == id) | return rejected
    let [atk,higher,duel,noReply,dodge] := bits | return rejected
    let f := Offer.Facts.mk atk higher duel noReply dodge
    let some clause := Offer.selected a f | return rejected
    return accepted (Json.mkObj [("index",toJson (Offer.branch a f)),
      ("operations",toJson (clause.ops.map (fun op => (op.name,op.arg,op.amount))))])
  | "offerFamily" =>
    let spent ← json.getObjValAs? (List Nat) "spent"
    let reply ← json.getObjValAs? Nat "reply"
    return accepted (toJson (Offer.otherFamily spent reply))
  | "offerView" =>
    let actor ← json.getObjValAs? Nat "actor"
    let viewer ← json.getObjValAs? Nat "viewer"
    let live ← json.getObjValAs? Bool "live"
    let hand ← json.getObjValAs? (List Nat) "hand"
    return accepted (toJson (Offer.observation actor viewer live hand))
  | "rankHistory" =>
    let n ← json.getObjValAs? Nat "current"
    let p ← json.getObjValAs? Nat "previous"
    let version ← json.getObjValAs? String "version"
    let (unlimited,draw) := ((SelectionSet.rankFor version).map
      (fun a => SelectionSet.relation a p n)).getD (false,false)
    return accepted (Json.mkObj [("unlimited",toJson unlimited),("draw",toJson draw)])
  | "rankSum" =>
    let d ← json.getObjValAs? Nat "d"
    let ranks ← json.getObjValAs? (List Nat) "ranks"
    return accepted (toJson (SelectionSet.rankSum d ranks))
  | "seatOrder" =>
    let owner ← json.getObjValAs? Nat "owner"
    let size ← json.getObjValAs? Nat "size"
    let seats ← json.getObjValAs? (List Nat) "seats"
    return accepted (toJson (SelectionSet.order size owner seats))
  | "setMenu" =>
    let id ← json.getObjValAs? Nat "id"
    let lost ← json.getObjValAs? Nat "lost"
    let pool ← json.getObjValAs? (List Nat) "pool"
    let seats ← json.getObjValAs? (List Nat) "seats"
    let paid ← json.getObjValAs? (List Nat) "paid"
    let chosen ← json.getObjValAs? (List Nat) "chosen"
    let some a := SelectionSet.actions.find? (·.id == id) | return rejected
    return accepted (toJson (SelectionSet.menu a lost pool seats paid chosen))
  | "targetRadius" =>
    let facts ← json.getObjValAs? (List Nat) "facts"
    let [owner,source,target,d,limit] := facts | return rejected
    return accepted (toJson (Transfer.within owner source target d limit))
  | "allocation" =>
    let id ← json.getObjValAs? Nat "id"
    let f ← json.getObjValAs? Transfer.Facts "facts"
    let some a := Transfer.book.find? (·.id == id) | return rejected
    let rows ← (Transfer.choices a f).mapM fun c => do
      let some b := a.branches[c.index]? | throw "Missing transfer branch"
      let moves := Transfer.moves f b c
      return Json.mkObj [("choice",toJson c),("moves",toJson moves),
        ("banned",toJson (Transfer.banned f b c)),("extra",toJson b.quota),
        ("boost",toJson b.boost),("follow",toJson b.follow)]
    return accepted (toJson rows)
  | "credit" =>
    let version ← json.getObjValAs? String "version"
    let d ← json.getObjValAs? Int "d"
    let hp ← json.getObjValAs? Int "hp"
    let cap ← json.getObjValAs? Int "cap"
    let active ← json.getObjValAs? Bool "active"
    return accepted (toJson (Intercept.distance d version active hp cap))
  | "hitGuards" =>
    let id ← json.getObjValAs? Nat "id"
    let facts ← json.getObjValAs? (List String) "facts"
    let some a := Intercept.book.find? (·.id == id) | return rejected
    return accepted (toJson (Intercept.enabled a.body facts))
  | "hitVerdict" =>
    let test ← json.getObjValAs? String "test"
    let card ← json.getObjValAs? (Option String) "card"
    return accepted (toJson (Intercept.verdict test card))
  | "hitPrice" =>
    let cost ← json.getObjValAs? Nat "cost"
    let hand ← json.getObjValAs? (List Nat) "hand"
    let paid ← json.getObjValAs? (List Nat) "paid"
    return accepted (toJson (Intercept.bill cost hand paid))
  | "materialGate" =>
    let kinds ← json.getObjValAs? (List String) "kinds"
    let kind ← json.getObjValAs? String "kind"
    let colour ← json.getObjValAs? Nat "colour"
    let materials ← json.getObjValAs? (List Nat) "materials"
    return accepted (toJson (Intercept.permits kinds kind colour materials))
  | "challenge" =>
    let id ← json.getObjValAs? Nat "id"
    let some a := Challenge.book.find? (·.id == id) | return rejected
    let flags ← json.getObjValAs? (List Bool) "facts"
    let [alive,other,spent,peer,higher,near] := flags | return rejected
    let left ← json.getObjValAs? Nat "left"
    let right ← json.getObjValAs? Nat "right"
    if left < 1 || left > 13 || right < 1 || right > 13 then return rejected
    let r := if a.settle.isEmpty then "paid" else Challenge.rank left right
    return accepted (Json.mkObj [
      ("allowed",toJson (Challenge.allowed a alive other spent peer higher near)),
      ("result",toJson r),("program",toJson (Challenge.program a r))])
  | "relation" =>
    let source ← json.getObjValAs? Nat "source"
    let opened ← json.getObjValAs? Nat "opened"
    let actor ← json.getObjValAs? Nat "actor"
    let turn ← json.getObjValAs? Nat "turn"
    let rng ← json.getObjValAs? Nat "rng"
    let pool ← json.getObjValAs? (List Nat) "pool"
    return accepted (Json.mkObj [("expired",toJson (Challenge.expires source opened actor turn)),
      ("sample",toJson (Challenge.sample pool rng))])
  | "heldGear" =>
    let flags ← json.getObjValAs? (List Bool) "facts"
    let [a,b,c,d,e,f,g] := flags | return rejected
    return accepted (toJson (EventProgram.admissibleEquipment a b c d e f g))
  | "recordSeat" =>
    let id ← json.getObjValAs? Nat "id"
    let some a := EventProgram.records.find? (·.id == id) | return rejected
    let alive ← json.getObjValAs? Bool "alive"
    let actor ← json.getObjValAs? Nat "owner"
    let source ← json.getObjValAs? Nat "source"
    let target ← json.getObjValAs? Nat "target"
    return accepted (toJson (EventProgram.eligible a.excludeSource alive actor source target))
  | "matchHand" =>
    let id ← json.getObjValAs? Nat "id"
    let some a := EventProgram.records.find? (·.id == id) | return rejected
    let x ← json.getObjValAs? Nat "ownerHand"
    let y ← json.getObjValAs? Nat "targetHand"
    return accepted (toJson (EventProgram.handDelta x y a.cap))
  | "orderBoundary" =>
    let actor ← json.getObjValAs? Nat "owner"
    let target ← json.getObjValAs? Nat "target"
    let opened ← json.getObjValAs? Nat "opened"
    let seat ← json.getObjValAs? Nat "seat"
    let turn ← json.getObjValAs? Nat "turn"
    let ownDone ← json.getObjValAs? Bool "ownDone"
    let live ← json.getObjValAs? Bool "live"
    return accepted (toJson (EventProgram.orderStage actor target opened seat turn ownDone live))
  | "history" =>
    let id ← json.getObjValAs? Nat "id"
    let some a := UseHistory.book.find? (·.id == id) | return rejected
    let n ← json.getObjValAs? Nat "count"
    let hp ← json.getObjValAs? Nat "hp"
    let cap ← json.getObjValAs? Nat "cap"
    let flags ← json.getObjValAs? (List String) "flags"
    let ds ← json.getObjValAs? (List Nat) "distances"
    let near := UseHistory.neighbors ds
    return accepted (Json.mkObj [
      ("edit",toJson (UseHistory.committed a n)),
      ("credit",toJson (UseHistory.rangeCredit UseHistory.book a.versionKey flags)),
      ("extra",toJson (if near then a.targets else 0)),
      ("bypass",toJson (near && a.bypass)),
      ("ready",toJson (UseHistory.ready a flags hp cap))])
  | "listeners" =>
    let keys ← json.getObjValAs? (List String) "keys"
    let point ← json.getObjValAs? String "point"
    let source ← json.getObjValAs? Bool "source"
    let n ← json.getObjValAs? Nat "materials"
    let claimed ← json.getObjValAs? Bool "claimed"
    let plans := EventProgram.listeners EventProgram.book keys point source n claimed
    return accepted (toJson (plans.map EventProgram.Plan.id))
  | "drawDeficit" =>
    let held ← json.getObjValAs? Nat "held"
    let goal ← json.getObjValAs? Nat "goal"
    let limit ← json.getObjValAs? Nat "limit"
    if limit == 0 || limit > 32 then return rejected
    return accepted (toJson (EventProgram.drawDeficit held goal limit))
  | "handThreshold" =>
    let size ← json.getObjValAs? Nat "size"
    let hp ← json.getObjValAs? Nat "hp"
    let cap ← json.getObjValAs? Nat "cap"
    let bound ← json.getObjValAs? String "bound"
    let fixed ← json.getObjValAs? Nat "fixed"
    return accepted (toJson (EventProgram.below size hp cap bound fixed))
  | "giftPairs" =>
    let hand ← json.getObjValAs? (List Nat) "hand"
    let living ← json.getObjValAs? (List Nat) "living"
    let owner ← json.getObjValAs? Nat "owner"
    let given ← json.getObjValAs? Nat "given"
    let cap ← json.getObjValAs? Nat "cap"
    return accepted (toJson (EventProgram.giftPairs hand living owner given cap))
  | "closing" =>
    let tag ← json.getObjValAs? String "tag"
    let accept ← json.getObjValAs? Bool "accept"
    let available ← json.getObjValAs? Nat "available"
    let some a := EventProgram.receipt tag | return rejected
    return accepted (toJson (EventProgram.settlement a accept available))
  | "bundles" =>
    let xs ← json.getObjValAs? (List Nat) "pool"
    let lo ← json.getObjValAs? Nat "lo"
    let hi ← json.getObjValAs? Nat "hi"
    if lo < 1 || hi > 2 || lo > hi then return rejected
    return accepted (toJson (EventProgram.bundles lo hi xs))
  | "turnBonus" =>
    let flags ← json.getObjValAs? (List String) "flags"
    let face ← json.getObjValAs? String "face"
    return accepted (toJson (EventProgram.turnBonus EventProgram.book flags face))
  | "nextPoint" =>
    let count ← json.getObjValAs? Nat "count"
    return accepted (toJson (EventProgram.nextPoint count))
  | "judgementBranch" =>
    let id ← json.getObjValAs? Nat "id"
    let block ← json.getObjValAs? Nat "block"
    let index ← json.getObjValAs? Nat "index"
    let suit ← json.getObjValAs? String "suit"
    let some a := EventProgram.book.find? (·.id == id) | return rejected
    let some b := a.branches.find? (fun b => b.block == block && b.index == index) | return rejected
    let (next,before) := EventProgram.outcome b suit
    return accepted (Json.mkObj [("block",toJson next),("before",toJson before)])
  | "selection" =>
    let key ← json.getObjValAs? String "key"
    let pool ← json.getObjValAs? (List Nat) "pool"
    let available ← json.getObjValAs? (List Nat) "available"
    let selected ← json.getObjValAs? OpenSha.ActionProgram.Selection "selected"
    let some a := OpenSha.ActionProgram.lookup key | throw "Unknown activation"
    return match OpenSha.ActionProgram.menu a pool available selected with
    | some menu => accepted (toJson menu)
    | none => rejected
  | "threshold" =>
    let marks ← json.getObjValAs? (List String) "marks"
    let flags ← json.getObjValAs? (List String) "flags"
    let increment ← json.getObjValAs? Nat "increment"
    let prior := marks.zipIdx.foldl (fun n (k,i) => if flags.contains k then i+1 else n) 0
    let (newIndex,crossed) := OpenSha.ActionProgram.progress prior increment marks.length
    let flag := if newIndex > prior then marks[newIndex-1]? else none
    return accepted (Json.mkObj [("flag",toJson flag),("crossed",toJson crossed)])
  | "query" =>
    let facts ← json.getObjValAs? OpenSha.Query.Facts "facts"
    let keys ← json.getObjValAs? (List String) "keys"
    let pt ← json.getObjValAs? String "point"
    let hits := OpenSha.Query.run OpenSha.Query.book keys pt facts
    return accepted (toJson (hits.map (fun r => (r.id,r.value))))
  | "health" =>
    let v ← json.getObjVal? "state"
    let before : Health.Vitals := ⟨← v.getObjValAs? Int "hp", ← v.getObjValAs? Int "cap",
      ← v.getObjValAs? Int "life"⟩
    let delta ← json.getObjValAs? Health.Delta "delta"
    return match Health.run before [delta] with
      | none => rejected
      | some after => accepted (vitalsJson after)
  | "usage" =>
    let state ← json.getObjValAs? Usage.State "state"
    let mode ← json.getObjValAs? Nat "mode"
    let limit ← json.getObjValAs? Nat "limit"
    return match Usage.run limit state [mode] with
      | none => rejected
      | some (after, bonus) => accepted (Json.mkObj [("budget", toJson after), ("bonus", toJson bonus)])
  | "routing" =>
    let state ← json.getObjValAs? (Array Nat) "state"
    let moves ← json.getObjValAs? (List Routing.Move) "moves"
    let seats ← json.getObjValAs? Nat "seats"
    return match Routing.run seats state moves with
      | none => rejected
      | some after => accepted (toJson after)
  | "reply" =>
    let serial ← json.getObjValAs? Nat "serial"
    let owner ← json.getObjValAs? Nat "owner"
    let reply ← json.getObjValAs? Reply "reply"
    let cursor : Cursor Bool := ⟨serial, .ask false ⟨owner, 1⟩ (fun yes => .done yes)⟩
    return match cursor.move (.reply reply) with
      | none => rejected
      | some (_, next) => accepted (Json.mkObj [("serial", toJson next.serial),
        ("answer", toJson next.work.state)])
  | "compile" =>
    let program ← compile 33 none (← json.getObjVal? "source")
    if program.nodes > 256 then throw "Expanded program too large"
    return accepted (toJson program)
  | "lower" | "projection" =>
    let view ← json.getObjValAs? View "view"
    let event ← json.getObjValAs? Signal "event"
    let key ← json.getObjValAs? Key "key"
    let title ← json.getObjValAs? String "title"
    let operation ← json.getObjValAs? Operation "operation"
    let plan := UnifiedLowering.lower view event key title operation
    if domain == "projection" then return accepted (toJson (UnifiedTransfer.project view plan))
    return accepted plan.json
  | "quota" =>
    let book ← json.getObjValAs? Library "book"
    let view ← json.getObjValAs? View "view"
    let event ← json.getObjValAs? Signal "event"
    let native ← json.getObjValAs? Bool "native"
    if !approved book then throw "Unapproved quota rules"
    let source := {event with point := "@unlimitedUse", amount := if native then 1 else 0}
    let granted := Modifiers.query book (pool book view.people.length) view source ⟨0,1⟩ source.amount == 1
    let limit := Modifiers.quota book (pool book view.people.length) view event granted
    return accepted (Json.mkObj [("limit",toJson limit),("granted",toJson granted)])
  | "intentQuota" =>
    let state ← json.getObjValAs? Frame "state"
    let command ← json.getObjValAs? OpenSha.Command "command"
    let owner ← match state.people[state.owner]? with
      | none => throw "Missing quota owner"
      | some p => pure p
    return accepted (Json.mkObj [("valid",toJson (Intent.check state command)),
      ("extended",toJson (Intent.extended state owner command))])
  | _ => throw "Unknown reference domain"

end UnifiedChecks

def main : IO UInt32 := do
  let input ← IO.getStdin
  let output ← IO.getStdout
  repeat
    let line ← input.getLine
    if line.isEmpty then break
    let result := do
      let json ← Json.parse line
      UnifiedChecks.process json
    let reply := match result with
      | .ok value => value
      | .error message => Json.mkObj [("error", toJson message)]
    output.putStrLn reply.compress
  return 0

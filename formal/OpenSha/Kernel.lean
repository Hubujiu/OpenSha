import OpenSha.PhaseCostBook
import OpenSha.SequenceBook
import OpenSha.EventBook
import OpenSha.EquipmentReply
import OpenSha.MaterialGate
import OpenSha.Endowment
import OpenSha.TrialDeck
import OpenSha.Verdict
import OpenSha.Closing
import OpenSha.Selection
import OpenSha.Inventory
import OpenSha.Piles
import OpenSha.Chen
import OpenSha.PrivateCompare
import OpenSha.YangBorrow
import OpenSha.QianShixia

/-!
A command has a revision and a seat. The expansion layer proposes the next
decision boundary. The kernel certifies the transition or keeps the old
frame. Neither the proof nor the checker assumes that proposals are correct.
-/
namespace OpenSha
open Checks

structure Entry where
  action : Command
  next : Frame
  deriving Lean.FromJson, Lean.ToJson, Repr

namespace Kernel

def possessions (s : Frame) (c : Command) : List Nat :=
  if c.kind = 5 then s.choices
  else (s.people[s.actor]?.map Person.privateCards).getD []

def charge (c : Command) : Bool :=
  if c.kind = 5 ∨ c.kind = 3 then c.costs.length == 1
  else if c.kind = 2 ∨ c.kind = 6 then !c.costs.isEmpty
  else c.costs.isEmpty

def targetable (s : Frame) (i : Nat) : Bool :=
  (s.people[i]?.map Person.life) == some 0

def authorizes (s : Frame) (c : Command) : Bool :=
  decide (command.code.eval [s.result,s.revision,s.actor,s.prompt,s.count,
    c.stamp,c.actor,c.kind,c.choice] = 1) &&
  charge c && decide c.costs.Nodup && c.costs.all (fun i => (possessions s c).contains i) &&
  (c.kind == 2 || c.targets.isEmpty) && decide c.targets.Nodup && c.targets.all (targetable s) && Intent.check s c

structure Admissible (s : Frame) (c : Command) : Prop where
  control : CommandOK s.result s.revision s.actor s.prompt s.count c.stamp c.actor c.kind c.choice
  quantity : charge c = true
  distinct : c.costs.Nodup
  owned : ∀ i ∈ c.costs, i ∈ possessions s c
  playTargets : c.kind = 2 ∨ c.targets = []
  different : c.targets.Nodup
  living : ∀ i ∈ c.targets, (s.people[i]?.map Person.life) = some 0
  intent : Intent.check s c = true

theorem authorizes_iff (s : Frame) (c : Command) :
    authorizes s c = true ↔ Admissible s c := by
  simp only [authorizes, Bool.and_eq_true, Bool.or_eq_true, decide_eq_true_eq, command_iff,
    List.all_eq_true, List.contains_iff, beq_iff_eq, List.isEmpty_iff, targetable, and_assoc]
  constructor
  · rintro ⟨a,b,d,e,f,g,h,i⟩
    exact ⟨a,b,d,e,f,g,h,i⟩
  · rintro ⟨a,b,d,e,f,g,h,i⟩
    exact ⟨a,b,d,e,f,g,h,i⟩

theorem right_seat {s : Frame} {c : Command} (accepted : authorizes s c) :
    c.actor = s.actor ∧ c.stamp = s.revision ∧ s.result = 0 := by
  have h := ((authorizes_iff s c).mp accepted).control
  unfold CommandOK at h
  omega

theorem discard_hand_only {s : Frame} {c : Command} (accepted : authorizes s c) (d : s.prompt = 4) :
    c.kind = 5 ∧ c.costs.length = 1 ∧ ∀ i ∈ c.costs, i ∈ s.activeHand := by
  have h := (authorizes_iff s c).mp accepted
  have k : c.kind = 5 := by have := only_discard h.control (by omega); omega
  refine ⟨k, by simpa [charge,k] using h.quantity, ?_⟩
  intro i paid
  have selected : i ∈ s.choices := by simpa [possessions,k] using h.owned i paid
  exact (List.mem_filter.mp selected).1

theorem discard_not_protected {s : Frame} {c : Command} (accepted : authorizes s c) (d : s.prompt = 4) :
    ∀ i ∈ c.costs, s.exempt i = false ∧ s.handGate "@discardable" i true = true := by
  intro i paid
  have k := (discard_hand_only accepted d).1
  have selected : i ∈ s.choices := by
    simpa [possessions,k] using ((authorizes_iff s c).mp accepted).owned i paid
  have h := (Bool.and_eq_true _ _).mp (List.mem_filter.mp selected).2
  simpa using h.1

def dealing (s t : Frame) := s.prompt == 1 && t.prompt != 1

def startingVitals (deal : Bool) (size : Nat) (p q : Person) : Health.Vitals :=
  if deal then
    let cap := (q.base : Int) + Identity.lordBonus.eval [q.role,size]
    ⟨cap,cap,0⟩
  else p.vitals

def awakenedOK (p q : Person) :=
  let src := Field.unlock q.general
  if p.awakened then q.awakened && p.general == q.general && src.isSome
  else !q.awakened || (p.general == q.general && src.any fun a =>
    decide (a.minimum ≤ p.fields.length) && q.changes.any (fun d => d.kind == 3 && d.amount == a.cost))

def grantsGrowth (p q : Person) : Bool :=
  (Progress.growth p.general).isSome && q.general == p.general && p.life == 0 && !p.returned && q.returned

def balanced (deal : Bool) (size : Nat) (p q : Person) : Bool :=
  awakenedOK p q && (!deal || (p.life == 0 && (q.base == 3 || q.base == 4))) &&
  (Endowment.run (startingVitals deal size p q) q.changes (grantsGrowth p q) == some q.vitals)

theorem ledger_exact {deal : Bool} {size : Nat} {p q : Person} (ok : balanced deal size p q) :
    Endowment.run (startingVitals deal size p q) q.changes (grantsGrowth p q) = some q.vitals :=
  by
    simp only [balanced, Bool.and_eq_true, beq_iff_eq] at ok
    exact ok.2

theorem unchanged_without_delta {size : Nat} {p q : Person} (ok : balanced false size p q)
    (quiet : q.changes = []) : q.vitals = p.vitals := by
  have h := ledger_exact ok
  rw [quiet, Endowment.run] at h
  split at h
  · contradiction
  · exact (Option.some.inj h).symm

theorem no_revival {deal : Bool} {size : Nat} {p q : Person} (ok : balanced deal size p q)
    (dead : p.life = 2) : q.life = 2 := by
  cases deal with
  | true => simp [balanced,dead] at ok
  | false =>
    have h := ledger_exact ok
    have deny : grantsGrowth p q = false := by simp [grantsGrowth,dead]
    rw [deny, Endowment.ordinary] at h
    change Health.run p.vitals q.changes = some q.vitals at h
    have life := congrArg Health.Vitals.life (Health.death_stable (v := p.vitals)
      (by simp [Person.vitals,dead]) h).2
    unfold Person.vitals at life
    dsimp only at life
    omega

/-- The entry accounts for the old turn *before* resetting. No card use
can occur on a new turn before the first player decision in this pack. -/
def usageMatches (s t : Frame) : Bool :=
  match Usage.run 1 s.usage t.modes with
  | none => false
  | some (u,b) => b == t.bonuses && t.usage == if s.turn = t.turn then u else Usage.fresh

def finishClock (result : Nat) (c : Schedule.Clock) :=
  if result = 0 then c else {c with queue := []}

def scheduled (s t : Frame) : Bool :=
  (Schedule.run s.first s.clock t.ticks).map (finishClock t.result) == some t.clock

def activeCards (s t : Frame) :=
  s.resolving ++ (t.transfers.filter (fun m => m.dst == 2)).map Routing.Move.id

def extraReceipts (c : Command) : List Conversions.Receipt :=
  if (c.kind == 2 || c.kind == 6) && Progress.registered c.choice && c.costs.length == 2
    then Progress.receipts c else []

def menuReceipts (s : Frame) (c : Command) : List Conversions.Receipt :=
  match s.pilot.declaration with
  | none => []
  | some m => if c.kind == 0 then Conversions.issue 2 m.name m.cards[c.choice]?.toList else []

def declarationOK (s t : Frame) (c : Command) : Bool :=
  match s.pilot.declaration with
  | none => true
  | some m => (s.people[s.actor]?).any fun p =>
    c.kind == 0 && c.choice <= m.cards.length && s.prompt == 2 && s.phase == 5 && s.actor == s.owner &&
    p.life == 0 && m.cards.length+1 == s.count &&
    (Sequence.repeated p.general).any (fun a =>
      Sequence.declaration a p.hand m.cards m.prior m.position m.name) &&
    match m.cards[c.choice]? with
    | none => true
    | some id => t.transfers.find? (fun m => m.id == id) == some ⟨id,3+4*s.actor,2,false⟩

def inUse (s : Frame) (c : Command) :=
  (s.receipts ++ extraReceipts c ++ menuReceipts s c) ++ Conversions.issue c.kind c.name c.costs

def closingFlip (s : Frame) (c : Command) (p : Person) :=
  (EventProgram.receipt s.pilot.tag).any fun a =>
    a.flip && s.prompt == 2 && s.phase == 5 && s.count == 2 &&
    s.owner == s.actor && s.generals[s.actor]? == some a.owner &&
    p.general == a.owner && p.life == 0 && c.kind == 0 && c.choice == 0

def phaseFlip (s : Frame) (c : Command) (p : Person) :=
  s.pilot.tag == "phasePlan" && s.prompt == 2 && s.phase == 0 && s.owner == s.actor &&
    s.generals[s.actor]? == some p.general && p.life == 0 && c.kind == 0 &&
    (PhaseCost.exchange p.general).any fun a =>
      s.pilot.phaseAccount?.any fun x => x.program == a.id &&
        (x.menu[c.choice]?).any (PhaseCost.flip a)
def phaseRestore (s : Frame) (c : Command) (p : Person) :=
  s.pilot.tag == "phaseSettle" && s.prompt == 2 && s.phase == 5 && s.count == 2 &&
    s.owner == s.actor && s.generals[s.actor]? == some p.general && p.life == 0 &&
    c.kind == 0 && c.choice == 0 && (PhaseCost.settle p.general).any fun a =>
      s.pilot.phaseAccount?.any fun x => x.program == a.id && PhaseCost.qualifies a x.harm p.hp

def offerFlip (s : Frame) (c : Command) (p : Person) : Option Nat :=
  let plan := s.generals[s.owner]?.bind fun v =>
    Offer.book.find? fun a => a.version == v && a.clauses.any (fun row =>
      row.guard == "noReply" && row.ops.any (·.name == "turnOver"))
  if s.pilot.tag == "manJunReply" && s.prompt == 2 && s.phase == 3 && s.count > 0 &&
    s.owner != s.actor &&
    (s.people[s.owner]?.map Person.life).getD 2 == 0 && decide (s.people[s.actor]? = some p) &&
    p.life == 0 && plan.any (fun a => s.flags.contains a.key) && c.kind == 0 && c.choice+1 == s.count
  then some s.owner else none

def sunLiuOwner (s : Frame) : Bool :=
  (s.people[s.owner]?).any (fun p => p.general == "msgs-1532-classic" && p.life == 0)

def sunLiuTargets (s : Frame) : List Nat :=
  s.people.zipIdx.filterMap fun (p,i) =>
    if p.life == 0 && !p.hand.isEmpty && !s.flags.contains ("jiyu/target/" ++ toString i) then some i else none

def guiReady (s : Frame) : Bool :=
  sunLiuOwner s && s.phase == 5 && s.actor == s.owner && s.pilot.sunLiuScraps.length >= 2 &&
    decide (s.pilot.sunLiuScraps.map (fun i => (Deck.card i).suit)).Nodup &&
    !s.flags.contains "msgs-1532-classic/sk-1549"

def sunLiuCard (s : Frame) (c : Command) : Option Nat :=
  match s.people[s.actor]? with
  | none => none
  | some p =>
    if s.pilot.tag == "sunLiuPay" && s.prompt == 2 && s.phase == 3 && sunLiuOwner s &&
      c.kind == 0 && !s.flags.contains "jiyu/stop" && (sunLiuTargets s).contains s.actor &&
      s.pilot.sunLiuCards == p.hand && s.pilot.sunLiuCards.length == s.count
    then s.pilot.sunLiuCards[c.choice]? else none

def sunLiuFlip (s : Frame) (c : Command) (p : Person) : Option Nat :=
  match sunLiuCard s c with
  | none => none
  | some card => if decide (s.people[s.owner]? = some p) && (Deck.card card).suit == 0 then some card else none

def sunLiuMatches (s t : Frame) (c : Command) : Bool :=
  let scraps := if s.turn == t.turn && (s.people[s.owner]?.map Person.general) == some "msgs-1532-classic"
    then s.pilot.sunLiuScraps else []
  let scrapOK := if s.turn == t.turn && sunLiuOwner s && s.phase == 4 && s.actor == s.owner && s.prompt == 4 && c.kind == 5 then
    match c.costs with
    | [id] => t.transfers.contains ⟨id,3+4*s.owner,1,false⟩ && t.pilot.sunLiuScraps == scraps ++ [id]
    | _ => false
    else t.pilot.sunLiuScraps == scraps
  let ask := c.kind == 1 && c.name == "msgs-1532-classic/sk-1550"
  let askOK := if ask then
    sunLiuOwner s && s.phase == 3 && s.actor == s.owner && t.pilot.tag == "sunLiuTarget" && t.prompt == 2 &&
    t.actor == s.owner && t.pilot.sunLiuTargets == sunLiuTargets s && t.count == t.pilot.sunLiuTargets.length+1
    else t.pilot.tag != "sunLiuTarget"
  let select := s.pilot.tag == "sunLiuTarget" && c.kind == 0 && c.choice+1 < s.count
  let selectOK := if select then
    match s.pilot.sunLiuTargets[c.choice]? with
    | none => false
    | some target =>
      sunLiuOwner s && s.actor == s.owner && s.phase == 3 && s.pilot.sunLiuTargets == sunLiuTargets s &&
      s.count == s.pilot.sunLiuTargets.length+1 && t.pilot.tag == "sunLiuPay" && t.prompt == 2 &&
      t.actor == target && t.owner == s.owner &&
      (s.people[target]?).any (fun p => t.pilot.sunLiuCards == p.hand) && t.count == t.pilot.sunLiuCards.length
    else t.pilot.tag != "sunLiuPay"
  let costOK := if s.pilot.tag == "sunLiuPay" then
    match sunLiuCard s c with
    | none => false
    | some card =>
      (t.transfers.filter (fun m => m == ⟨card,3+4*s.actor,1,false⟩)).length == 1 &&
      (t.people[s.actor]?).any (fun p =>
        let losses := (p.changes.filter (fun d => d.kind == 1)).map (·.amount)
        if (Deck.card card).suit == 0 then losses == [1] else losses.isEmpty) &&
      (s.turn != t.turn || (t.flags.contains "msgs-1532-classic/sk-1550" &&
        t.flags.contains ("jiyu/target/" ++ toString s.actor) &&
        t.flags.contains ("jiyu/" ++ toString s.owner ++ "/" ++ toString (Deck.card card).suit)))
    else true
  let guiOffer := t.pilot.tag != "sunLiuGui" || (guiReady t && t.prompt == 2 &&
    (t.people[t.owner]?).any (fun p => t.count == 2+ (decide (p.hp < (p.cap : Int))).toNat))
  let guiUse := if s.pilot.tag == "sunLiuGui" then
    guiReady s && c.kind == 0 &&
    (s.people[s.owner]?).any (fun p => s.count == 2+(decide (p.hp < (p.cap : Int))).toNat) &&
    (t.people[s.owner]?).any (fun p =>
      let draws := (t.transfers.filter (fun m => m.src == 0 && m.dst == 3+4*s.owner)).length
      let heals := (p.changes.filter (fun d => d.kind == 2)).map (·.amount)
      if c.choice == 0 then draws == min 1 (s.draw.length+s.discard.length) && heals.isEmpty
      else if c.choice == 1 && s.count == 3 then draws == 0 && heals == [1]
      else c.choice+1 == s.count && draws == 0 && heals.isEmpty)
    else true
  scrapOK && askOK && (t.pilot.tag == "sunLiuTarget" || t.pilot.sunLiuTargets.isEmpty) &&
    selectOK && (t.pilot.tag == "sunLiuPay" || t.pilot.sunLiuCards.isEmpty) && costOK && guiOffer && guiUse

def statusMatches (rs : List Conversions.Receipt) (cards : List Nat) (p q : Person)
    (ren : Bool := false) (flip : Bool := false) (restore : Bool := false) (man : Option Nat := none) (sun : Option Nat := none) (chen : Option Nat := none) :=
  (q.edits.filter (·.kind == 4)).length == ren.toNat &&
    (q.edits.filter (·.kind == 5)).length == flip.toNat &&
    (q.edits.filter (·.kind == 6)).length == restore.toNat &&
    (q.edits.filter (·.kind == 7)).length == man.isSome.toNat &&
    (q.edits.filter (·.kind == 7)).all (fun e => man == some e.value) &&
    (q.edits.filter (·.kind == 8)).length == chen.isSome.toNat &&
    (q.edits.filter (·.kind == 8)).all (fun e => chen == some e.value) &&
    (q.edits.filter (·.kind == 9)).length == sun.isSome.toNat &&
    (q.edits.filter (·.kind == 9)).all (fun e => sun == some e.value) &&
    (Status.run rs cards p.status q.edits).map (Status.final q.life) == some q.status

/-- The old status predicate remains the default; only an exact Qian
end-menu receipt enters this separately authorized positive-shield path. -/
def statusMatchesQian (rs : List Conversions.Receipt) (cards : List Nat) (p q : Person)
    (ren flip restore : Bool) (man sun chen : Option Nat) (grant : Bool) : Bool :=
  if !grant then statusMatches rs cards p q ren flip restore man sun chen else
  (q.edits.filter (·.kind == 4)).length == ren.toNat &&
    (q.edits.filter (·.kind == 5)).length == flip.toNat &&
    (q.edits.filter (·.kind == 6)).length == restore.toNat &&
    (q.edits.filter (·.kind == 7)).length == man.isSome.toNat &&
    (q.edits.filter (·.kind == 7)).all (fun e => man == some e.value) &&
    (q.edits.filter (·.kind == 8)).length == chen.isSome.toNat &&
    (q.edits.filter (·.kind == 8)).all (fun e => chen == some e.value) &&
    (q.edits.filter (·.kind == 9)).length == sun.isSome.toNat &&
    (q.edits.filter (·.kind == 9)).all (fun e => sun == some e.value) &&
    (q.edits.filter (·.kind == 10)).length == 1 &&
    (q.edits.filter (·.kind == 10)).all (fun e => e.value == 1) &&
    (Status.runQian rs cards p.status q.edits).map (Status.final q.life) == some q.status

theorem status_no_qian_credit (rs : List Conversions.Receipt) (cards : List Nat) (p q : Person)
    (ren flip restore : Bool) (man sun chen : Option Nat) :
    statusMatchesQian rs cards p q ren flip restore man sun chen false =
      statusMatches rs cards p q ren flip restore man sun chen := by simp [statusMatchesQian]

theorem status_stable {rs : List Conversions.Receipt} {cards : List Nat} {p q : Person} (ok : statusMatches rs cards p q)
    (quiet : q.edits = []) (alive : q.life ≠ 2) : q.status = p.status := by
  simp only [statusMatches, Bool.and_eq_true] at ok
  simpa [quiet,Status.run,Status.final,alive] using Eq.symm (beq_iff_eq.mp ok.2)

-- A private menu holds the exact discarded physical card and legal seats.
-- The hand hop is only the same seat's payment for the subsequent delay.
def supplyRoute (s t : Frame) : Bool :=
  let id := s.pilot.supplyCard - 1
  let h := 3 + 4*s.actor
  s.pilot.tag == "shenduan" && s.pilot.supplyCard > 0 && s.prompt == 2 &&
    s.generals[s.actor]? == some "msgs-2731-classic" &&
    (s.people[s.actor]?.map Person.life) == some 0 &&
    s.pilot.supplyTargets.length+1 == s.count && decide s.pilot.supplyTargets.Nodup &&
    s.pilot.supplyTargets.all (fun i => i != s.actor &&
      (s.people[i]?).any (fun p => p.life == 0 && !p.delayKinds.contains 1)) &&
    s.discard.contains id && (Deck.card id).family == 0 && (Deck.card id).suit % 2 == 0 &&
    s.flags.contains ("supplyB/" ++ toString s.actor ++ "/" ++ toString id) &&
    t.transfers.take 2 == [⟨id,1,h,false⟩,⟨id,h,2,false⟩] &&
    (t.transfers.drop 2).all (fun m => m.src != 1 || m.dst == 0) &&
    t.transfers.all (fun m => !m.bottom || (m.src == 2 && m.dst == 0)) &&
    TrialDeck.run ⟨s.draw.reverse,s.discard.reverse,false⟩ t.transfers ==
      some ⟨t.draw.reverse,t.discard.reverse,false⟩

def supplySources (s t : Frame) :=
  t.flags.all fun f => !f.startsWith "supplyB/" ||
    t.discard.any fun id => (Deck.card id).family == 0 && (Deck.card id).suit % 2 == 0 &&
      (List.range s.people.length).any fun actor =>
      s.generals[actor]? == some "msgs-2731-classic" &&
      f == ("supplyB/" ++ toString actor ++ "/" ++ toString id) &&
      ((s.turn == t.turn && s.flags.contains f && !t.transfers.any (·.id == id)) ||
       t.transfers.contains ⟨id,3+4*actor,1,false⟩)

def supplyUse (s : Frame) (e : Entry) : Bool :=
  supplyRoute s e.next && e.action.kind == 0 && e.action.choice + 1 < s.count &&
    (s.pilot.supplyTargets[e.action.choice]?).any (fun target =>
      (e.next.transfers.drop 2).all (fun m => m.id != s.pilot.supplyCard-1 ||
         m.src != 2 || Routing.kind m.dst != 5 || m.dst == 5+4*target))

def supplyTargetsMatch (s : Frame) (e : Entry) : Bool :=
  let added : List HanSupply := if supplyUse s e then
    [⟨s.pilot.supplyCard-1,s.pilot.supplyTargets[e.action.choice]?.getD 0⟩] else []
  let active := s.pilot.hanSupplies ++ added
  let next := active.filter (fun r => e.next.resolving.contains r.card &&
    !e.next.transfers.any (fun m => m.id == r.card && m.src == 2 && m.dst != 2))
  decide (active.map HanSupply.card).Nodup &&
    active.all (fun r => e.next.transfers.all (fun m =>
      m.id != r.card || m.src != 2 || Routing.kind m.dst != 5 || m.dst == 5+4*r.target)) &&
    next == e.next.pilot.hanSupplies

def receiptsB (s : Frame) (e : Entry) :=
  if supplyUse s e then
    Conversions.advance s.receipts 2 "兵粮寸断" [s.pilot.supplyCard-1] (e.next.transfers.drop 1)
  else Conversions.advance (s.receipts ++ extraReceipts e.action ++ menuReceipts s e.action)
    e.action.kind e.action.name e.action.costs e.next.transfers

def reclaim (s t : Frame) : Bool :=
  if supplyRoute s t then true else
  let xs := t.transfers.filter (fun m => m.src == 1)
  let returned := s.pilot.tag == "guoReturn" && s.generals[s.actor]?.any Gift.mayReturn &&
    s.prompt == 2 && s.phase == 5 && t.transfers.length == 1 && xs.length == 1 &&
    xs.all (fun m => m.dst == 3 + 4*s.owner && !m.bottom && s.pilot.returns.contains m.id)
  let qing := s.qing.card > 0 && s.qing.eligible && s.prompt == 2 && s.phase == 4 && Closing.qMoves s t
  (qing || returned || (s.pilot.tag == "loyalty" && s.generals[s.actor]?.any Transfer.records &&
    s.prompt == 2 && s.actor == s.owner && s.phase == 3 && !xs.isEmpty &&
    xs.map Routing.Move.id == s.pilot.dodges &&
    xs.all (fun m => Routing.kind m.dst == 3 && !m.bottom) &&
    t.transfers.all (fun m => m.src != 0 && m.dst != 0))) &&
    TrialDeck.run ⟨s.draw.reverse,s.discard.reverse,false⟩ t.transfers ==
      some ⟨t.draw.reverse,t.discard.reverse,false⟩

def deckOrder (s t : Frame) :=
  Piles.check (dealing s t) t.initialOrder s.draw s.discard t.draw t.discard t.transfers || reclaim s t

theorem deckOrder_iff (s t : Frame) :
    deckOrder s t = true ↔ Piles.Valid (dealing s t) t.initialOrder s.draw s.discard t.draw t.discard t.transfers ∨
      reclaim s t = true := by simp only [deckOrder,Bool.or_eq_true,Piles.check_iff]

-- The private beneficiary ledger is append-only. Only answering a recovery
-- offer for two cards can add a seat, never declining or drawing for self.
/-- A single command can cross several whole turns. A face-up reset
consumes the phase slots without visiting their activation windows. -/
def enteredPrepare (s t : Frame) (seat : Nat) : Bool :=
  let (_,visited) := t.ticks.foldl (fun (owner,ok) tick =>
    let actor := if tick.kind <= 1 then tick.value else owner
    (actor, ok || actor == seat && tick.kind == 2 && tick.value == 0)) (s.owner,false)
  visited && (t.people[seat]?).any (fun p => !p.edits.any (·.kind == 2))

def injuredAtGrowth (s t : Frame) (patients : List Nat) : Bool :=
  t.pilot.awakeningProof.any fun w =>
    patients.contains w.patient &&
    match s.people[w.patient]?, t.people[w.patient]? with
    | some p, some q => w.prefix <= q.changes.length &&
      (Health.run p.vitals (q.changes.take w.prefix)).any (fun a => a.life == 0 && a.hp < a.cap)
    | _, _ => false

def sunWitness (s t : Frame) (c : Command) : Bool :=
  (List.range s.people.length).all fun i =>
    match s.people[i]?, t.people[i]? with
    | some p, some q =>
      let add := p.aiding && c.kind == 0 && c.choice == 0 && !p.patients.contains s.owner &&
        t.transfers.any (fun m => m.src == 0 && m.dst == 3 + 4*s.owner)
      let xs := if add then p.patients ++ [s.owner] else p.patients
      (Progress.recovery p.general || (!p.returned && !p.aiding && p.patients.isEmpty)) &&
      (Progress.recovery q.general || (!q.returned && !q.aiding && q.patients.isEmpty)) &&
      q.patients == xs && (!p.returned || q.returned) &&
      (!q.aiding || (!q.returned && t.prompt == 2 && t.actor == i && t.phase == 3 &&
        (t.people[t.owner]?).any fun a => a.changes.any (·.kind == 2))) &&
      (p.returned || !q.returned || (grantsGrowth p q && enteredPrepare s t i &&
        q.changes.zipIdx.any (fun (d,j) => d.kind == 2 && d.amount == 1 && j > 0 &&
          (q.changes[j-1]?).any (·.kind == 5)) && injuredAtGrowth s t p.patients))
    | _, _ => false

/-- Deposits for third parties occupy the attachment zone but never the
holder's own skill pile. Reclassifying a card in place is forbidden. -/
def escrowGate (s t : Frame) (p q : Person) (i : Nat) : Bool :=
  let pile := 43+i
  let moved := fun id src dst => t.transfers.contains ⟨id,src,dst,false⟩
  let posted := q.escrow.filter fun id => !p.escrow.contains id
  let released := p.escrow.filter fun id => !q.escrow.contains id
  (posted.isEmpty || (s.people[s.actor]?).any fun sender =>
    s.prompt == 2 && s.phase == 3 && s.actor == s.owner &&
    (Reserve.atPoint sender.general "playStart").isSome && s.actor != i && p.life == 0 &&
    posted == (sender.hand ++ sender.equipment).filter (fun id => Reserve.postSuit sender.general (Deck.card id).suit) &&
    posted.all (fun id => moved id 2 pile && (moved id (3+4*s.actor) 2 || moved id (4+4*s.actor) 2))) &&
  released.all (fun id => q.life == 2 && moved id pile 1 ||
    moved id pile 2 && (List.range t.people.length).any (fun j => moved id 2 (3+4*j)))

/-- Check the threshold at the answering frame, before later compulsory effects can move cards again. -/
def attachedGate (s t : Frame) : Bool :=
  s.people.zipIdx.all fun (p,i) =>
    (t.people[i]?).any fun q =>
      let ready := (Field.unlock p.general).any fun a =>
        Field.eligible a p.fields.length (s.people.filter (·.life == 2)).length
      let window := s.actor == i && s.owner == i && s.phase == 0 && s.prompt == 2 && p.life == 0
      escrowGate s t p q i && (p.awakened || !q.awakened || (ready && window)) &&
      if !(Field.store p.general).any (·.listen == "playUse") then true else
      let pile := 43+i
      let controlled := s.actor == i && s.owner == i && s.prompt == 2 && p.life == 0
      let moved := fun id src dst => t.transfers.contains ⟨id,src,dst,false⟩
      let gained := q.fields.filter fun id => !p.fields.contains id
      let lost := p.fields.filter fun id => !q.fields.contains id
      if !p.awakened && q.awakened then
        let given := (t.transfers.filter (fun m => m.src == 2 && m.dst == pile)).map Routing.Move.id
        let taken := (t.transfers.filter (fun m => m.src == pile && m.dst == 2)).map Routing.Move.id
        controlled && s.phase == 0 && ready && Field.exchange p.fields p.hand given taken &&
        given.all (fun id => p.hand.contains id && moved id (3+4*i) 2) &&
        taken.all (fun id => p.fields.contains id && moved id 2 (3+4*i)) &&
        (if q.life == 2 then q.fields.isEmpty else
          gained.length == given.length && lost.length == taken.length &&
          gained.all given.contains && lost.all taken.contains)
      else if q.life == 2 || (gained.isEmpty && lost.isEmpty) then true
      else controlled && s.phase == 3 && (match gained,lost with
        | [id],[] => moved id 2 pile && s.people.zipIdx.any fun (a,j) =>
            j != i && a.life == 0 && (moved id (3+4*j) 2 || moved id (4+4*j) 2)
        | [],[id] => p.awakened && moved id pile 2 && moved id 2 1 &&
            s.people.zipIdx.any fun (a,j) => a.life == 0 &&
              (a.equipment.any (fun n => moved n (4+4*j) 1) || a.delays.any (fun n => moved n (5+4*j) 1))
        | _,_ => false)

def advances (s t : Frame) (c : Command) : Bool :=
  decide (advance.code.eval [s.revision,t.revision,s.turn,t.turn,s.phase,t.phase,s.owner,t.owner] = 1) &&
  attachedGate s t && sunWitness s t c && (s.roles == t.roles) && (s.first == t.first) && usageMatches s t && scheduled s t && deckOrder s t &&
  (s.people.zip t.people).zipIdx.all (fun (pair,i) => statusMatchesQian (inUse s c) (activeCards s t) pair.1 pair.2 (closingFlip s c pair.1) (phaseFlip s c pair.1) (phaseRestore s c pair.1) (offerFlip s c pair.1) (sunLiuFlip s c pair.1) (Chen.flip s t pair.1) (QianShixia.grant s t c i)) &&
  (s.people.zip t.people).all (fun pair => balanced (dealing s t) s.people.length pair.1 pair.2)

/-- The command stream, including forced plays and counterspells, determines
the owner's turn count. A handler cannot mint an extra use or erase one. -/
def useLedger (s t : Frame) (c : Command) : Bool :=
  let used := c.actor == s.owner && (c.kind == 2 || (c.kind == 6 && (s.demand == 4 || s.demand == 3 || s.borrowUse)) ||
    (c.kind == 0 && s.followUps.contains c.choice))
  UseHistory.book.all fun a =>
    if a.listen != "use" then true else
    let active := (t.people[t.owner]?.map Person.general) == some a.versionKey
    let tag := a.key ++ "/use"
    UseHistory.tally t.flags tag ==
      UseHistory.nextUses (s.turn == t.turn) active used (UseHistory.tally s.flags tag)

def Extends (s : Frame) (e : Entry) :=
  e.next.book = s.book ∧ (s.turn = e.next.turn →
    (∀ f ∈ s.flags, f.startsWith "rule#" = true → f ∈ e.next.flags) ∧
    (e.action.kind = 1 → e.action.name.startsWith "rule#" = true → e.action.name ∈ e.next.flags) ∧
    ∀ m ∈ s.ruleMarks, m ∈ e.next.ruleMarks) ∧ useLedger s e.next e.action = true

instance (s : Frame) (e : Entry) : Decidable (Extends s e) := by
  unfold Extends; infer_instance

def Issued (s : Frame) (e : Entry) :=
  e.action.kind = 1 → e.action.name.startsWith "rule#" = true →
    ∃ r ∈ s.book, e.action.name = Intent.activatedName r.id ∧ Intent.canInvoke s r.id = true ∧
      e.next.journal.head? = some (.begin s.rulesView ⟨"主动发动",s.actor,none,"","",r.id,none⟩)

instance (s : Frame) (e : Entry) : Decidable (Issued s e) := by unfold Issued; infer_instance

def accepts (s : Frame) (e : Entry) : Bool :=
  authorizes s e.action && Selection.check s e.next e.action.choice &&
  Intent.debitOK s e.next e.action && Inventory.paid s e.next e.action && advances s e.next e.action &&
  decide (Closing.Required s e.next e.action) && decide (Closing.Remembers s e.next e.action) &&
  Verdict.check s e.next && e.next.check && decide (Extends s e) && decide (Issued s e) &&
  decide (declarationOK s e.next e.action = true ∧ e.next.receipts = receiptsB s e ∧ supplySources s e.next = true ∧ (supplyRoute s e.next = true → supplyUse s e = true) ∧ supplyTargetsMatch s e = true ∧ sunLiuMatches s e.next e.action = true ∧ Chen.ledgerMatches s e.next e.action = true ∧ PrivateCompare.accepts s e.next e.action = true ∧ YangBorrow.accepts s e.next e.action = true ∧ QianShixia.accepts s e.next e.action = true ∧ MaterialGate.accepts s e.next e.action = true ∧ EquipmentReply.accepts s e.next e.action = true)

def commit (s : Frame) (e : Entry) : Frame := if accepts s e then e.next else s

structure Transition (s : Frame) (e : Entry) : Prop where
  action : Admissible s e.action
  selection : Selection.Valid s e.next e.action.choice
  debited : Intent.debitOK s e.next e.action = true
  transfers : Inventory.Paid s e.next e.action
  clock : AdvanceOK s.revision e.next.revision s.turn e.next.turn s.phase e.next.phase s.owner e.next.owner
  honor : attachedGate s e.next = true
  sun : sunWitness s e.next e.action = true
  roles : s.roles = e.next.roles
  lord : s.first = e.next.first
  usage : usageMatches s e.next = true
  scheduler : scheduled s e.next = true
  piles : Piles.Valid (dealing s e.next) e.next.initialOrder s.draw s.discard
    e.next.draw e.next.discard e.next.transfers ∨ reclaim s e.next = true
  status : ∀ entry ∈ (s.people.zip e.next.people).zipIdx,
    let pair := entry.1
    statusMatchesQian (inUse s e.action) (activeCards s e.next) pair.1 pair.2 (closingFlip s e.action pair.1) (phaseFlip s e.action pair.1) (phaseRestore s e.action pair.1) (offerFlip s e.action pair.1) (sunLiuFlip s e.action pair.1) (Chen.flip s e.next pair.1) (QianShixia.grant s e.next e.action entry.2) = true
  ledger : ∀ pair ∈ s.people.zip e.next.people,
    balanced (dealing s e.next) s.people.length pair.1 pair.2 = true
  closing : Closing.Required s e.next e.action
  remembers : Closing.Remembers s e.next e.action
  timely : Verdict.BeforeEnd s.first s.roles s.clock.alive e.next.ticks
  deaths : Verdict.Accounted s e.next
  valid : e.next.Safe
  extensions : Extends s e
  issued : Issued s e
  converts : declarationOK s e.next e.action = true ∧ e.next.receipts = receiptsB s e ∧ supplySources s e.next = true ∧ (supplyRoute s e.next = true → supplyUse s e = true) ∧ supplyTargetsMatch s e = true ∧ sunLiuMatches s e.next e.action = true ∧ Chen.ledgerMatches s e.next e.action = true ∧ PrivateCompare.accepts s e.next e.action = true ∧ YangBorrow.accepts s e.next e.action = true ∧ QianShixia.accepts s e.next e.action = true ∧ MaterialGate.accepts s e.next e.action = true ∧ EquipmentReply.accepts s e.next e.action = true

theorem accepts_iff (s : Frame) (e : Entry) : accepts s e = true ↔ Transition s e := by
  simp only [accepts, advances, Bool.and_eq_true, authorizes_iff, Selection.check_iff, Inventory.paid_iff,deckOrder_iff, decide_eq_true_eq, advance_iff,
    beq_iff_eq, Verdict.check_iff, Frame.check_iff, List.all_eq_true, and_assoc]
  constructor
  · rintro ⟨a,p,q,f,b,hg,sun,c,d,u,w,l,x,i,m,n,j,k,h,r,y,z⟩; exact ⟨a,p,q,f,b,hg,sun,c,d,u,w,l,x,i,m,n,j,k,h,r,y,z⟩
  · rintro ⟨a,p,q,f,b,hg,sun,c,d,u,w,l,x,i,m,n,j,k,h,r,y,z⟩; exact ⟨a,p,q,f,b,hg,sun,c,d,u,w,l,x,i,m,n,j,k,h,r,y,z⟩

theorem no_phase_holes {s : Frame} {e : Entry} (ok : accepts s e)
    (same : s.turn = e.next.turn) :
    Schedule.stages e.next.ticks =
      List.range' s.clock.cursor (e.next.clock.cursor - s.clock.cursor) := by
  have h := ((accepts_iff _ _).mp ok).scheduler
  have found : ∃ last, Schedule.run s.first s.clock e.next.ticks = some last ∧
      finishClock e.next.result last = e.next.clock := by
    cases run : Schedule.run s.first s.clock e.next.ticks with
    | none => simp [scheduled,run] at h
    | some last => exact ⟨last,rfl,by simpa [scheduled,run] using h⟩
  obtain ⟨last,path,done⟩ := found
  have turn : last.turn = e.next.turn := by
    have t := congrArg Schedule.Clock.turn done
    unfold finishClock at t
    split at t <;> exact t
  have cursor : last.cursor = e.next.clock.cursor := by
    have t := congrArg Schedule.Clock.cursor done
    unfold finishClock at t
    split at t <;> exact t
  rw [← cursor]
  exact ((Schedule.forward path).2 (same.trans turn.symm)).2.2

theorem no_teleport {s : Frame} {e : Entry} {i a b : Nat} (safe : s.Safe)
    (ok : accepts s e) (before : (i,a) ∈ Inventory.zones s)
    (after : (i,b) ∈ Inventory.zones e.next) (moved : a ≠ b) :
    i ∈ e.next.transfers.map Routing.Move.id := by
  have step := (accepts_iff _ _).mp ok
  apply Classical.byContradiction
  intro none
  have h := Routing.untouched step.transfers.moves none
  rw [Inventory.correct safe before,Inventory.correct step.valid after] at h
  exact moved (Option.some.inj h.symm)

theorem charged_cards_move {s : Frame} {e : Entry} {i : Nat}
    (ok : accepts s e) (cost : i ∈ e.action.costs) :
    ∃ m ∈ e.next.transfers, m.id = i ∧
      m.dst = if e.action.kind = 2 ∨ e.action.kind = 6 then 2 else 1 :=
  Inventory.payment_found ((accepts_iff _ _).mp ok).transfers cost

theorem reject_preserves (s : Frame) (e : Entry) (invalid : ¬Transition s e) :
    commit s e = s := by simp [commit, accepts_iff, invalid]

theorem reject_wrong_seat (s : Frame) (e : Entry) (wrong : e.action.actor ≠ s.actor) :
    commit s e = s := by
  apply reject_preserves
  intro h
  exact wrong (right_seat ((authorizes_iff _ _).mpr h.action)).1

theorem reject_stale (s : Frame) (e : Entry) (stale : e.action.stamp ≠ s.revision) :
    commit s e = s := by
  apply reject_preserves
  intro h
  exact stale (right_seat ((authorizes_iff _ _).mpr h.action)).2.1

theorem terminal_fixed (s : Frame) (e : Entry) (ended : s.result ≠ 0) :
    commit s e = s := by
  apply reject_preserves
  intro h
  exact ended (right_seat ((authorizes_iff _ _).mpr h.action)).2.2

theorem step_safe {s : Frame} (valid : s.Safe) (e : Entry) : (commit s e).Safe := by
  unfold commit
  split
  · exact ((accepts_iff _ _).mp (by assumption)).valid
  · exact valid

theorem all_proposals_safe (s : Frame) (valid : s.Safe) (es : List Entry) :
    (es.foldl commit s).Safe := by
  induction es generalizing s with
  | nil => exact valid
  | cons e es ih => exact ih _ (step_safe valid e)

theorem terminal_forever (s : Frame) (ended : s.result ≠ 0) (es : List Entry) :
    es.foldl commit s = s := by
  induction es with
  | nil => rfl
  | cons e es ih => rw [List.foldl_cons, terminal_fixed s e ended]; exact ih

def replay (s : Frame) : List Entry → Option Frame
  | [] => some s
  | e :: es => if accepts s e then replay e.next es else none

structure History (s t : Frame) (steps : Nat) : Prop where
  safe : t.Safe
  revision : t.revision = s.revision + steps
  roles : s.roles = t.roles
  lord : s.first = t.first
  forward : s.turn < t.turn ∨ (s.turn = t.turn ∧ s.phase ≤ t.phase ∧ s.owner = t.owner)

/-- Unbounded induction on the actual command stream, not a bound on match length. -/
theorem replay_safe {s t : Frame} {es : List Entry}
    (h : s.Safe) (accepted : replay s es = some t) : History s t es.length := by
  induction es generalizing s with
  | nil =>
    simp [replay] at accepted
    subst t
    exact ⟨h,rfl,rfl,rfl,.inr ⟨rfl,Nat.le_refl _,rfl⟩⟩
  | cons e es ih =>
    rw [replay] at accepted
    split at accepted
    · rename_i yes
      have step := (accepts_iff _ _).mp yes
      obtain ⟨valid,rev,roles,first,forward⟩ := ih step.valid accepted
      have clock := step.clock
      unfold AdvanceOK at clock
      exact ⟨valid,by rw [List.length_cons]; omega,step.roles.trans roles,
         step.lord.trans first,by omega⟩
    · contradiction

theorem generals_fixed {s t : Frame} {es : List Entry}
    (play : s.prompt ≠ 1) (ok : replay s es = some t) :
    t.prompt ≠ 1 ∧ t.generals = s.generals := by
  induction es generalizing s with
  | nil => simp [replay] at ok; subst s; exact ⟨play,rfl⟩
  | cons e es ih =>
    rw [replay] at ok
    split at ok
    · rename_i yes
      have h := ((accepts_iff _ _).mp yes).selection
      rw [Selection.Valid,if_neg play] at h
      have rest := ih h.1 ok
      exact ⟨rest.1,rest.2.trans h.2⟩
    · contradiction

theorem cards_after_replay {s t : Frame} {es : List Entry}
    (h : s.check = true) (accepted : replay s es = some t) :
    ∀ i < 162, t.cards.count i = 1 := by
  have r := replay_safe ((Frame.check_iff _).mp h) accepted
  exact Cards.exactly_once r.safe.deck

/-- Each prefix has its own valid boundary. Invalid intermediate states cannot
be hidden by a later action restoring a missing card. -/
theorem prefix_safe {s t : Frame} {xs ys : List Entry} (h : s.Safe)
    (accepted : replay s (xs ++ ys) = some t) :
    ∃ middle, replay s xs = some middle ∧ middle.Safe ∧ replay middle ys = some t := by
  induction xs generalizing s with
  | nil => exact ⟨s,rfl,h,accepted⟩
  | cons e xs ih =>
    rw [List.cons_append, replay] at accepted
    split at accepted
    · rename_i yes
      obtain ⟨m,run,safe,tail⟩ := ih ((accepts_iff _ _).mp yes).valid accepted
      exact ⟨m,by rw [replay,if_pos yes]; exact run,safe,tail⟩
    · contradiction
end Kernel
end OpenSha

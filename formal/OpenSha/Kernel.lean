import OpenSha.Endowment
import OpenSha.TrialDeck
import OpenSha.Verdict
import OpenSha.Closing
import OpenSha.Selection
import OpenSha.Inventory
import OpenSha.Piles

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
  if p.awakened then q.awakened && q.general == "msgs-263-classic"
  else !q.awakened || (q.general == "msgs-263-classic" && p.general == q.general &&
    decide (3 ≤ p.fields.length) && q.changes.any (fun d => d.kind == 3 && d.amount == 1))

def grantSun (p q : Person) : Bool :=
  p.general == "msgs-3004-classic" && q.general == p.general && p.life == 0 && !p.returned && q.returned

def yongdiGrowth (s t : Frame) (p q : Person) : Bool :=
  match s.pilot.yongdi,t.pilot.yongdi with
  | some a,some b => a.grant.isEmpty && (match b.grant with
    | [_,recipient,_] => s.people[recipient]? == some p && t.people[recipient]? == some q
    | _ => false)
  | _,_ => false

def balanced (deal : Bool) (size : Nat) (p q : Person) (extraGrant : Bool := false) : Bool :=
  awakenedOK p q && (!deal || (p.life == 0 && (q.base == 3 || q.base == 4))) &&
  (Endowment.run (startingVitals deal size p q) q.changes (grantSun p q || extraGrant) == some q.vitals)

theorem ledger_exact {deal : Bool} {size : Nat} {p q : Person} {extraGrant : Bool} (ok : balanced deal size p q extraGrant) :
    Endowment.run (startingVitals deal size p q) q.changes (grantSun p q || extraGrant) = some q.vitals :=
  by
    simp only [balanced, Bool.and_eq_true, beq_iff_eq] at ok
    exact ok.2

theorem unchanged_without_delta {size : Nat} {p q : Person} {extraGrant : Bool} (ok : balanced false size p q extraGrant)
    (quiet : q.changes = []) : q.vitals = p.vitals := by
  have h := ledger_exact ok
  rw [quiet, Endowment.run] at h
  split at h
  · contradiction
  · exact (Option.some.inj h).symm

theorem no_revival {deal : Bool} {size : Nat} {p q : Person} {extraGrant : Bool} (ok : balanced deal size p q extraGrant)
    (dead : p.life = 2) : q.life = 2 := by
  cases deal with
  | true => simp [balanced,dead] at ok
  | false =>
    have h := ledger_exact ok
    have stable : q.vitals = p.vitals := Endowment.no_revival (by simp [Person.vitals,dead]) h
    have life := congrArg Health.Vitals.life stable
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
  if (c.kind == 2 || c.kind == 6) && c.choice == 2469 && c.costs.length == 2
    then Yizan.receipts c else []

def inUse (s : Frame) (c : Command) :=
  (s.receipts ++ extraReceipts c) ++ Conversions.issue c.kind c.name c.costs

def renFlip (s : Frame) (c : Command) (p : Person) :=
  s.pilot.tag == "jushou" && s.prompt == 2 && s.phase == 5 && s.count == 2 &&
    s.owner == s.actor && s.generals[s.actor]? == some "msgs-1990-classic" &&
    p.general == "msgs-1990-classic" && p.life == 0 && c.kind == 0 && c.choice == 0

def xiaFlip (s : Frame) (c : Command) (p : Person) :=
  s.pilot.tag == "xiaPlan" && s.prompt == 2 && s.phase == 0 &&
    s.owner == s.actor && s.generals[s.actor]? == some "msgs-14396-classic" &&
    p.general == "msgs-14396-classic" && p.life == 0 && c.kind == 0 &&
    [3,6,7].contains (s.pilot.xiaMenus[c.choice]?.getD 0)
def xiaRestore (s : Frame) (c : Command) (p : Person) :=
  s.pilot.tag == "xiaRecover" && s.prompt == 2 && s.phase == 5 && s.count == 2 &&
    s.owner == s.actor && s.generals[s.actor]? == some "msgs-14396-classic" &&
    p.general == "msgs-14396-classic" && p.life == 0 && c.kind == 0 && c.choice == 0 &&
    decide ((s.pilot.xiaHarm : Int) >= p.hp)

def manFlip (s : Frame) (c : Command) (p : Person) : Option Nat :=
  if s.pilot.tag == "manJunReply" && s.prompt == 2 && s.phase == 3 && s.count > 0 &&
    s.owner != s.actor && s.generals[s.owner]? == some "msgs-3300-classic" &&
    (s.people[s.owner]?.map Person.life).getD 2 == 0 && decide (s.people[s.actor]? = some p) &&
    p.life == 0 && s.flags.contains "msgs-3300-classic/sk-3301" && c.kind == 0 && c.choice+1 == s.count
  then some s.owner else none

def statusMatches (rs : List Conversions.Receipt) (cards : List Nat) (p q : Person)
    (ren : Bool := false) (flip : Bool := false) (restore : Bool := false) (man : Option Nat := none) :=
  (q.edits.filter (·.kind == 4)).length == ren.toNat &&
    (q.edits.filter (·.kind == 5)).length == flip.toNat &&
    (q.edits.filter (·.kind == 6)).length == restore.toNat &&
    (q.edits.filter (·.kind == 7)).length == man.isSome.toNat &&
    (q.edits.filter (·.kind == 7)).all (fun e => man == some e.value) &&
    (Status.run rs cards p.status q.edits).map (Status.final q.life) == some q.status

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
  else Conversions.advance (s.receipts ++ extraReceipts e.action) e.action.kind e.action.name e.action.costs e.next.transfers

namespace Jinglue

def version := "msgs-2211-classic"
def skill := version ++ "/sk-2245"

def live (s : Frame) (i : Nat) :=
  (s.people[i]?).any (fun p => p.general == version && p.life == 0)

def targets (s : Frame) : List Nat :=
  (s.people.zipIdx.filter (fun (p,i) => (i != s.actor || s.pilot.jinglue.selfTrial) && p.life == 0 && !p.hand.isEmpty)).map Prod.snd

def fields (s : Frame) : Bool :=
  let j := s.pilot.jinglue
  let ownerExists := s.people.any (fun p => p.general == version)
  decide j.visited.Nodup && j.visited.all (fun i => i < s.people.length) &&
  (ownerExists || (j.visited.isEmpty && j.mark.isEmpty && j.stage == "")) &&
  (match j.mark with
   | [] => true
   | [o,b,id,stamp] => (o != b || j.selfTrial) && live s o && stamp <= s.revision && j.visited.contains b &&
       (s.people[b]?).any (fun p => p.life != 2 && (p.hand ++ p.equipment ++ p.delays ++ s.resolving).contains id)
   | _ => false) &&
  (if j.stage == "" then j.target == 0 && j.menu.isEmpty
   else j.mark.isEmpty && s.prompt == 2 && s.phase == 3 && s.owner == s.actor && live s s.actor &&
      !s.flags.contains skill && s.count == j.menu.length+1 &&
      (if j.stage == "target" then j.target == 0 && !j.menu.isEmpty && j.menu == targets s
       else j.stage == "card" && j.target > 0 && (targets s).contains (j.target-1) &&
         (s.people[j.target-1]?).any (fun p => p.hand == j.menu)))

/-- Narrow, previously marked physical card may leave trash only after
a recorded disposal in this transition, never a freely named pile card. -/
def recovery (s t : Frame) : Bool :=
  match s.pilot.jinglue.mark, t.transfers.filter (fun m => m.src == 1 && Routing.kind m.dst == 3) with
  | [o,b,id,_], [m] => live s o && (o != b || s.pilot.jinglue.selfTrial) && m.id == id && m.dst == 3+4*o && !m.bottom &&
      t.pilot.jinglue.mark.isEmpty && t.transfers.any (fun x => x.id == id && x.dst == 1)
  | _, _ => false

def lifecycle (s t : Frame) (c : Command) : Bool :=
  let a := s.pilot.jinglue
  let b := t.pilot.jinglue
  fields s && fields t && a.selfTrial == b.selfTrial &&
  (s.turn != t.turn || !s.flags.contains skill || t.flags.contains skill) &&
  (if c.kind == 1 && c.name == skill then
    a.stage == "" && a.mark.isEmpty && b.stage == "target" && a.visited == b.visited && t.transfers.isEmpty
   else if a.stage == "target" && c.kind == 0 && c.choice < a.menu.length then
    b.stage == "card" && b.target == a.menu[c.choice]?.getD 0 + 1 &&
      a.visited == b.visited && t.transfers.isEmpty
   else if a.stage == "card" && c.kind == 0 && c.choice < a.menu.length then
    let holder := a.target-1
    let id := a.menu[c.choice]?.getD 0
    let visited := if a.visited.contains holder then a.visited else a.visited ++ [holder]
    b.stage == "" && b.mark == [s.actor,holder,id,t.revision] && b.visited == visited &&
      t.flags.contains skill && t.transfers.isEmpty
   else b.stage == "" && a.visited == b.visited &&
    (match a.mark with
     | [] => b.mark.isEmpty
     | [o,h,id,_] =>
       let moves := t.transfers.filter (fun m => m.id == id)
       let disposed := moves.any (fun m => m.dst == 1 || ![2,3+4*h,4+4*h,5+4*h].contains m.dst)
       let used := c.actor == h && c.costs.contains id &&
         (c.kind == 2 || (c.kind == 6 && (s.demand == 3 || s.demand == 4 || s.borrowUse)))
       if !b.mark.isEmpty then b.mark == a.mark && !disposed && !used
       else if t.result != 0 || !live t o then true
       else if moves.isEmpty then a.selfTrial && o == h && s.owner == h && s.turn < t.turn &&
         (s.people[o]?).any (fun p => p.hand.contains id) && (t.people[o]?).any (fun p => p.hand.contains id)
       else !(used && recovery s t)
     | _ => false))

end Jinglue

namespace Baiyi

def key := "msgs-2211-classic/sk-2246"

def spent (s : Frame) := (s.pilot.baiyi.map BaiyiView.spent).getD false

def targets (s : Frame) (first : Option Nat := none) :=
  (s.people.zipIdx.filter (fun (p,i) => p.life == 0 && i != s.actor && i != s.first && first != some i)).map Prod.snd

def fields (s : Frame) : Bool :=
  let ring := s.seatRing
  match s.pilot.baiyi with
  | none => decide (SeatRing.Valid s.people.length ring)
  | some b =>
    s.people.length == 5 && ring.length == 5 && ring[s.first]? == some s.first &&
    s.pilot.jinglue.selfTrial &&
    (if b.spent then SeatRing.singleSwap 5 ring && s.people.any (fun p => p.general == Jinglue.version)
     else ring == List.range 5) &&
    (if b.stage == "" then b.first == 0 && b.menu.isEmpty
     else !b.spent && s.prompt == 2 && s.phase == 3 && s.actor == s.owner && Jinglue.live s s.actor &&
       (s.people[s.actor]?).any (fun p => p.hp < p.cap) && s.count == b.menu.length+1 &&
       (if b.stage == "first" then b.first == 0 && b.menu.length >= 2 && b.menu == targets s
        else b.stage == "second" && b.first > 0 && (targets s).contains (b.first-1) &&
          !b.menu.isEmpty && b.menu == targets s (some (b.first-1))))

-- The single spent entitlement cannot be manufactured or reset in an
-- unrelated transition. A change of real seating consumes it permanently.
def budget (s t : Frame) :=
  if s.seatRing == t.seatRing then spent s == spent t else !spent s && spent t

def quiet (s t : Frame) :=
  t.turn == s.turn && t.owner == s.owner && t.actor == s.actor && t.phase == s.phase &&
  t.round == s.round && t.anchor == s.anchor && t.transfers.isEmpty &&
  t.people == s.people.map (fun p => {p with changes := [],edits := []})

def noSwapTick (t : Frame) := !t.ticks.any (fun x => x.kind == 5)

def lifecycle (s t : Frame) (c : Command) : Bool :=
  budget s t && fields s && fields t &&
  (match s.pilot.baiyi,t.pilot.baiyi with
  | none,none => s.seatRing == t.seatRing && noSwapTick t
  | some a,some b =>
    let stable := s.seatRing == t.seatRing
    let menu := quiet s t && t.ticks.isEmpty && stable && a.spent == b.spent
    if c.kind == 1 && c.name == key then menu && !a.spent && a.stage == "" && b.stage == "first"
    else if a.stage == "first" && c.kind == 0 then menu &&
      (if c.choice == a.menu.length then b.stage == "" && t.prompt == 3
       else b.stage == "second" && b.first == a.menu[c.choice]?.getD 0 + 1)
    else if a.stage == "second" && c.kind == 0 then
      if c.choice == a.menu.length then menu && b.stage == "" && t.prompt == 3
      else quiet s t && !a.spent && b.spent && b.stage == "" && t.prompt == 3 &&
        t.seatRing == SeatRing.swap s.seatRing (a.first-1) (a.menu[c.choice]?.getD 0) &&
        t.ticks == [⟨5,(a.first-1)*16+a.menu[c.choice]?.getD 0⟩]
    else stable && noSwapTick t && b.stage == "" && a.spent == b.spent
  | _,_ => false)

theorem consumed {s t : Frame} {c : Command} (ok : lifecycle s t c = true)
    (changed : s.seatRing ≠ t.seatRing) : spent s = false ∧ spent t = true := by
  have h : budget s t = true := ((Bool.and_eq_true _ _).mp ((Bool.and_eq_true _ _).mp ((Bool.and_eq_true _ _).mp ok).1).1).1
  simpa [budget,changed,beq_iff_eq] using h

theorem persistent {s t : Frame} {c : Command} (ok : lifecycle s t c = true)
    (used : spent s = true) : spent t = true ∧ t.seatRing = s.seatRing := by
  by_cases eq : s.seatRing = t.seatRing
  · have h : budget s t = true := ((Bool.and_eq_true _ _).mp ((Bool.and_eq_true _ _).mp ((Bool.and_eq_true _ _).mp ok).1).1).1
    refine ⟨?_,eq.symm⟩
    simpa [budget,eq,used] using h
  · have h := (consumed ok eq).1
    rw [used] at h
    contradiction

end Baiyi

def reclaim (s t : Frame) : Bool :=
  if supplyRoute s t then true else
  let xs := t.transfers.filter (fun m => m.src == 1)
  let guo := s.pilot.tag == "guoReturn" && s.generals[s.actor]? == some "msgs-17464-classic" &&
    s.prompt == 2 && s.phase == 5 && t.transfers.length == 1 && xs.length == 1 &&
    xs.all (fun m => m.dst == 3 + 4*s.owner && !m.bottom && s.pilot.returns.contains m.id)
  let qing := s.qing.card > 0 && s.qing.eligible && s.prompt == 2 && s.phase == 4 && Closing.qMoves s t
  (Jinglue.recovery s t || qing || guo || (s.pilot.tag == "loyalty" && s.generals[s.actor]? == some "msgs-2973-classic" &&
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
def sunWitness (s t : Frame) (c : Command) : Bool :=
  (List.range s.people.length).all fun i =>
    match s.people[i]?, t.people[i]? with
    | some p, some q =>
      let add := p.aiding && c.kind == 0 && c.choice == 0 && !p.patients.contains s.owner &&
        t.transfers.any (fun m => m.src == 0 && m.dst == 3 + 4*s.owner)
      let xs := if add then p.patients ++ [s.owner] else p.patients
      (p.general == "msgs-3004-classic" || (!p.returned && !p.aiding && p.patients.isEmpty)) &&
      (q.general == "msgs-3004-classic" || (!q.returned && !q.aiding && q.patients.isEmpty)) &&
      q.patients == xs && (!p.returned || q.returned) &&
      (!q.aiding || (!q.returned && t.prompt == 2 && t.actor == i && t.phase == 3 &&
        (t.people[t.owner]?).any fun a => a.changes.any (·.kind == 2))) &&
      (p.returned || !q.returned || (grantSun p q && t.owner == i &&
        t.ticks.contains ⟨2,0⟩ && q.changes.any (fun d => d.kind == 2 && d.amount == 1) &&
        p.patients.any fun j => (s.people[j]?).any fun a => a.life == 0 && a.hp < (a.cap : Int)))
    | _, _ => false

def advances (s t : Frame) (c : Command) : Bool :=
  decide (advance.code.eval [s.revision,t.revision,s.turn,t.turn,s.phase,t.phase,s.owner,t.owner] = 1) &&
  sunWitness s t c && (s.roles == t.roles) && (s.first == t.first) && usageMatches s t && scheduled s t && deckOrder s t &&
  (s.people.zip t.people).all (fun pair => statusMatches (inUse s c) (activeCards s t) pair.1 pair.2 (renFlip s c pair.1) (xiaFlip s c pair.1) (xiaRestore s c pair.1) (manFlip s c pair.1)) &&
  (s.people.zip t.people).all (fun pair => balanced (dealing s t) s.people.length pair.1 pair.2 (yongdiGrowth s t pair.1 pair.2))

/-- Content remains immutable across commits. A once-per-turn active
ability cannot be re-enabled by a nested event or a new prompt. -/
def benxiLedger (s t : Frame) (c : Command) : Bool :=
  let tag := "msgs-3345-classic/sk-3346/use"
  let old := (s.flags.filter (· == tag)).length
  let next := (t.flags.filter (· == tag)).length
  if s.turn != t.turn || (t.people[t.owner]?.map Person.general) != some "msgs-3345-classic" then next == 0
  else
    let used := c.actor == s.owner && (c.kind == 2 || (c.kind == 6 && (s.demand == 4 || s.demand == 3 || s.borrowUse)) ||
      (c.kind == 0 && s.followUps.contains c.choice))
    next == old + used.toNat

def Extends (s : Frame) (e : Entry) :=
  e.next.book = s.book ∧ (s.turn = e.next.turn →
    (∀ f ∈ s.flags, f.startsWith "rule#" = true → f ∈ e.next.flags) ∧
    (e.action.kind = 1 → e.action.name.startsWith "rule#" = true → e.action.name ∈ e.next.flags) ∧
    ∀ m ∈ s.ruleMarks, m ∈ e.next.ruleMarks) ∧ benxiLedger s e.next e.action = true

instance (s : Frame) (e : Entry) : Decidable (Extends s e) := by
  unfold Extends; infer_instance

def Issued (s : Frame) (e : Entry) :=
  e.action.kind = 1 → e.action.name.startsWith "rule#" = true →
    ∃ r ∈ s.book, e.action.name = Intent.activatedName r.id ∧ Intent.canInvoke s r.id = true ∧
      e.next.journal.head? = some (.begin s.rulesView ⟨"主动发动",s.actor,none,"","",r.id,none⟩)

instance (s : Frame) (e : Entry) : Decidable (Issued s e) := by unfold Issued; infer_instance

namespace Yongdi

def version := "msgs-1190-classic"

def fields (s : Frame) : Bool :=
  match s.pilot.yongdi with
  | none => !(s.people.any (fun p => p.general == version) || s.pool.flatten.contains version) || s.pilot.jianshu.isSome || s.pilot.zhenlue.isSome
  | some y =>
    s.people.length == 5 && s.seatRing.isEmpty && s.pilot.baiyi.isNone && s.pilot.jinglue == ({} : JinglueView) &&
    (match y.grant with
    | [issuer,recipient,stamp] =>
      issuer != recipient && stamp > 0 && stamp ≤ s.revision &&
      (s.people[issuer]?).any (fun p => p.general == version) &&
      (s.people[recipient]?).any (fun p => p.general == "曹操" && p.role != 0) && y.menu.isEmpty
    | [] => match y.menu with
      | [] => true
      | [recipient] =>
        s.prompt == 2 && s.count == 2 && recipient != s.actor &&
        (s.people[s.actor]?).any (fun p => p.general == version && p.life == 0 &&
          p.changes.any (fun d => d.kind == 0 && d.amount > 0)) &&
        (s.people[recipient]?).any (fun p => p.general == "曹操" && p.life == 0 && p.role != 0)
      | _ => false
    | _ => false)

def lifecycle (s t : Frame) (c : Command) : Bool :=
  fields s && fields t &&
  (match s.pilot.yongdi,t.pilot.yongdi with
  | none,none => true
  | some a,some b =>
    if !a.grant.isEmpty then a.grant == b.grant
    else if b.grant.isEmpty then !(a.menu.length == 1 && c.kind == 0 && c.choice == 0)
    else match a.menu with
      | [recipient] =>
        c.kind == 0 && c.choice == 0 && b.grant == [s.actor,recipient,t.revision] &&
        (t.people[recipient]?).any (fun p => (p.changes.filter (fun d => d.kind == 5 && d.amount == 1)).length == 1)
      | _ => false
  | _,_ => false)

theorem recorded_immutable {s t : Frame} {c : Command} {a b : YongdiView}
    (before : s.pilot.yongdi = some a) (after : t.pilot.yongdi = some b)
    (issued : a.grant.isEmpty = false) (ok : lifecycle s t c = true) :
    a.grant = b.grant := by
  simp [lifecycle,before,after,issued,and_assoc] at ok
  exact ok.2.2

end Yongdi

namespace Jianshu

def version := "msgs-1190-classic"
def hand (i : Nat) := 3+4*i
def gear (i : Nat) := 4+4*i
def physical (t : Frame) (card src dst : Nat) :=
  t.transfers.any (fun m => m.id == card && m.src == src && m.dst == dst)
def winnerOf (r : JianshuReceipt) :=
  let a := (Deck.card (r.first-1)).rank
  let b := (Deck.card (r.second-1)).rank
  if a == b then 0 else (if a > b then r.left else r.right)+1
def losers (r : JianshuReceipt) :=
  if r.winner == 0 then [r.left,r.right]
  else [if r.winner == r.left+1 then r.right else r.left]

def receiptFields (s : Frame) (r : JianshuReceipt) : Bool :=
  ["picking","settling","done"].contains r.phase &&
  [r.actor,r.left,r.right].all (fun i => i < s.people.length) &&
  decide ([r.actor,r.left,r.right].Nodup) &&
  (s.people[r.actor]?).any (fun p => p.general == version) &&
  r.gift < 162 && (Deck.card r.gift).suit % 2 == 0 &&
  r.stamp > 0 && r.stamp ≤ s.revision && r.first ≤ 162 && r.second ≤ 162 &&
  r.discarded.all (fun i => i < 162) && decide r.discarded.Nodup &&
  r.discarded.length ≤ 2 && decide r.losses.Nodup &&
  (if r.second > 0 then
    r.first > 0 && r.first != r.second && r.phase != "picking" &&
    r.winner == winnerOf r && r.losses.all ((losers r).contains) &&
    (r.winner != 0 || r.discarded.isEmpty)
   else r.winner == 0 && r.discarded.isEmpty && r.losses.isEmpty && r.phase == "picking")

def beforeGift (s : Frame) (j : JianshuView) : Bool :=
  if j.stage == "" then j.menu.isEmpty && j.card == 0 && j.left == 0
  else
    s.prompt == 2 && s.actor == s.owner && s.phase == 3 && s.count == j.menu.length+1 &&
    (s.people[s.actor]?).any (fun p => p.general == version && p.life == 0 &&
      (if j.stage == "card" then j.card == 0 && j.left == 0 && j.menu == Intent.jianBlack p
       else if j.stage == "left" then j.card > 0 && j.left == 0 &&
         (Intent.jianBlack p).contains (j.card-1) && j.menu == Intent.jianLeft s s.actor
       else j.stage == "right" && j.card > 0 && j.left > 0 &&
         (Intent.jianBlack p).contains (j.card-1) && (Intent.jianLeft s s.actor).contains (j.left-1) &&
         j.menu == Intent.jianRight s s.actor (j.left-1)))

def afterGift (s : Frame) (j : JianshuView) (r : JianshuReceipt) : Bool :=
  j.card == 0 && j.left == 0 && receiptFields s r &&
  (if j.stage == "" then j.menu.isEmpty
   else s.prompt == 2 && s.count == j.menu.length &&
    (if j.stage == "first" then r.phase == "picking" && r.first == 0 && s.actor == r.left &&
      (s.people[r.left]?).any (fun p => j.menu == p.hand)
     else if j.stage == "second" then r.phase == "picking" && r.first > 0 && r.second == 0 && s.actor == r.right &&
       (s.people[r.left]?).any (fun p => p.hand.contains (r.first-1)) &&
       (s.people[r.right]?).any (fun p => j.menu == p.hand)
     else j.stage == "penalty" && r.phase == "settling" && r.winner > 0 &&
       r.discarded.length < 2 && s.actor == r.winner-1 &&
       (s.people[s.actor]?).any (fun p => j.menu == p.hand ++ p.equipment)))

def fields (s : Frame) : Bool :=
  match s.pilot.jianshu with
  | none => true
  | some j =>
    s.people.length == 5 && s.seatRing.isEmpty && (s.pilot.yongdi.isNone || s.pilot.spCombined) &&
    s.pilot.baiyi.isNone && s.pilot.jinglue == ({} : JinglueView) &&
    match j.receipt with
    | none => beforeGift s j
    | some r => afterGift s j r

def commitGift (s t : Frame) (a : JianshuView) (n : JianshuReceipt) (c : Command) :=
  a.stage == "right" && c.kind == 0 && n.actor == s.actor && n.left == a.left-1 &&
  a.menu[c.choice]? == some n.right && n.gift == a.card-1 && n.stamp == t.revision &&
  n.first == 0 && n.second == 0 && n.phase == "picking" &&
  physical t n.gift (hand n.actor) (hand n.left)

def chooseBefore (a b : JianshuView) (c : Command) :=
  if c.kind == 1 && c.name == "间书" then b.stage == "card"
  else if a.stage != "" && c.kind == 0 then
    if c.choice == a.menu.length then b.stage == ""
    else if a.stage == "card" then b.stage == "left" && b.card > 0 && a.menu[c.choice]? == some (b.card-1)
    else if a.stage == "left" then b.stage == "right" && b.card == a.card && b.left > 0 && a.menu[c.choice]? == some (b.left-1)
    else false
  else b.stage == ""

def immutable (r n : JianshuReceipt) :=
  r.actor == n.actor && r.left == n.left && r.right == n.right && r.gift == n.gift &&
  r.stamp == n.stamp && (r.first == 0 || r.first == n.first) &&
  (r.second == 0 || (r.second == n.second && r.winner == n.winner)) &&
  (r.phase != "done" || n.phase == "done") && (r.phase != "settling" || n.phase != "picking")

def firstChoice (s t : Frame) (a b : JianshuView) (r n : JianshuReceipt) (c : Command) :=
  if r.first == 0 && n.first > 0 then
    a.stage == "first" && c.kind == 0 && a.menu[c.choice]? == some (n.first-1) &&
    b.stage == "second" && t.transfers.isEmpty && t.people == s.people.map (fun p => {p with changes := [],edits := []})
  else !(a.stage == "first" && c.kind == 0 && n.first == 0)

def secondChoice (t : Frame) (a : JianshuView) (r n : JianshuReceipt) (c : Command) :=
  if r.second == 0 && n.second > 0 then
    a.stage == "second" && c.kind == 0 && a.menu[c.choice]? == some (n.second-1) &&
    physical t (n.first-1) (hand r.left) 1 && physical t (n.second-1) (hand r.right) 1
  else !(a.stage == "second" && c.kind == 0 && n.second == 0)

def penalties (s t : Frame) (a : JianshuView) (r n : JianshuReceipt) (c : Command) :=
  let added := n.discarded.drop r.discarded.length
  n.discarded.take r.discarded.length == r.discarded &&
  (match added with
   | [] => !(a.stage == "penalty" && c.kind == 0)
   | [id] => a.stage == "penalty" && c.kind == 0 && a.menu[c.choice]? == some id &&
     (physical t id (hand s.actor) 1 || physical t id (gear s.actor) 1)
   | _ => false) &&
  n.losses.take r.losses.length == r.losses &&
  (n.losses.drop r.losses.length).all (fun i => (t.people[i]?).any (fun p => p.changes.any (fun d => d.kind == 1 && d.amount == 1)))

def finish (s t : Frame) (r n : JianshuReceipt) :=
  if r.phase != "done" && n.phase == "done" then
    n.second > 0 && (losers n).all (fun i => n.losses.contains i || (t.people[i]?).any (fun p => p.life == 2)) &&
    (n.winner == 0 || n.discarded.length == 2 || s.turn != t.turn ||
      (t.people[n.winner-1]?).any (fun p => p.life != 0 || (p.hand.isEmpty && p.equipment.isEmpty)))
  else true

def lifecycle (s t : Frame) (c : Command) : Bool :=
  fields s && fields t &&
  match s.pilot.jianshu,t.pilot.jianshu with
  | none,none => true
  | some a,some b =>
    match a.receipt,b.receipt with
    | none,none => chooseBefore a b c
    | none,some n => commitGift s t a n c
    | some r,some n => immutable r n && firstChoice s t a b r n c &&
      secondChoice t a r n c && penalties s t a r n c && finish s t r n
    | _,_ => false
  | _,_ => false

theorem equal_rank_no_winner (r : JianshuReceipt)
    (equal : (Deck.card (r.first-1)).rank = (Deck.card (r.second-1)).rank) :
    winnerOf r = 0 := by simp [winnerOf,equal]

theorem first_is_private {s t : Frame} {a b : JianshuView} {r n : JianshuReceipt} {c : Command}
    (empty : r.first = 0) (chosen : n.first > 0) (ok : firstChoice s t a b r n c = true) :
    t.transfers = [] := by
  simp [firstChoice,empty,chosen,and_assoc] at ok
  rcases ok with ⟨_,_,_,_,movement,_⟩
  exact movement

end Jianshu

namespace Zhenlue

def version := "msgs-1190-classic"
def familyOf (name : String) :=
  if Intent.family name == "锦囊" then 1 else if Intent.family name == "延时" then 2 else 0

def live (s : Frame) (id : Nat) :=
  s.resolving.contains id || s.people.any (fun p => p.delays.contains id)

def shape (s : Frame) (o : ZhenlueOrigin) :=
  o.card < 162 && o.stamp > 0 && o.stamp ≤ s.revision && (o.family == 1 || o.family == 2) &&
  familyOf o.name == o.family &&
  (s.people[o.actor]?).any (fun p => o.locked == (o.family == 1 && p.general == version))

def allowedCounter (origin latest : ZhenlueOrigin) (chain seats : List Nat) :=
  (!origin.locked || chain.isEmpty) && (!latest.locked || seats.isEmpty)

theorem locked_latest_no_response (origin latest : ZhenlueOrigin) (chain seats : List Nat)
    (locked : latest.locked = true) (ok : allowedCounter origin latest chain seats = true) :
    seats = [] := by
  simp [allowedCounter,locked] at ok
  exact ok.2

theorem locked_original_no_chain (origin latest : ZhenlueOrigin) (chain seats : List Nat)
    (locked : origin.locked = true) (ok : allowedCounter origin latest chain seats = true) :
    chain = [] := by
  simp [allowedCounter,locked] at ok
  exact ok.1

def windowMatch (s : Frame) (z : ZhenlueView) (bases : List ZhenlueOrigin) (w : ZhenlueWindow) (x : Windows.Window) :=
  match bases,z.active.find? (fun o => o.card == w.latest) with
  | [origin],some last =>
    origin.card == w.base && s.resolving.contains w.latest &&
    x.chain.all (fun id => z.active.any (fun o => o.card == id && o.name == "无懈可击")) &&
    origin.actor == w.actor && last.actor == w.latestActor && w.subject == x.subject &&
    (!w.judging || origin.family == 2) &&
    w.latest == (x.chain.reverse.head?).getD w.base &&
    (x.chain.isEmpty || last.name == "无懈可击") && allowedCounter origin last x.chain x.seats
  | _,_ => false

def combinedFields (s : Frame) : Bool :=
  !s.pilot.spCombined || (s.pilot.yongdi.isSome && s.pilot.jianshu.isSome && s.pilot.zhenlue.isSome &&
    s.people.length == 5 && s.seatRing.isEmpty && s.pilot.baiyi.isNone && s.pilot.jinglue == ({} : JinglueView))

def fields (s : Frame) : Bool :=
  combinedFields s &&
  match s.pilot.zhenlue with
  | none => true
  | some z =>
    let all := s.windows.filter (fun w => w.kind == 0)
    let bases := z.active.filter (fun o => o.name != "无懈可击" && s.resolving.contains o.card)
    s.people.length == 5 && s.seatRing.isEmpty && (s.pilot.spCombined || (s.pilot.yongdi.isNone && s.pilot.jianshu.isNone)) &&
    s.pilot.baiyi.isNone && s.pilot.jinglue == ({} : JinglueView) &&
    z.active.all (fun o => shape s o && live s o.card) && decide (z.active.map ZhenlueOrigin.card).Nodup &&
    z.created.all (fun o => shape s o && o.stamp == s.revision) && z.created.length ≤ 1 &&
    z.vetoes.all (fun v => v.card < 162 && v.actor < s.people.length && v.subject < s.people.length &&
      v.stamp == s.revision && (v.kind == "trick" || v.kind == "counter")) &&
    z.windows.length == all.length && (z.windows.zip all).all (fun (w,x) => windowMatch s z bases w x)

def physical (s t : Frame) (actor id : Nat) :=
  t.transfers.any (fun m => m.id == id && m.dst == 2 &&
    (m.src == 3+4*actor || m.src == 4+4*actor ||
      (m.src == 6+4*actor && (s.people[actor]?).any (fun p => p.storage.contains id))))

def issued (s t : Frame) (c : Command) : Option (List ZhenlueOrigin) :=
  if c.kind == 2 || (c.kind == 6 && s.demand == 3) then
    match c.costs with
    | id :: _ =>
      let name := Intent.effective c
      let f := familyOf name
      if f == 1 || f == 2 then
        if c.costs == [id] && physical s t c.actor id then
          some [⟨id,c.actor,name,f,t.revision,f == 1 && (s.people[c.actor]?).any (fun p => p.general == version)⟩]
        else none
      else some []
    | [] => some []
  else some []

def vetoMatches (origins : List ZhenlueOrigin) (v : ZhenlueVeto) :=
  origins.any (fun o => o.card == v.card && o.actor == v.actor && o.locked && o.family == 1 &&
    (if v.kind == "counter" then o.name == "无懈可击" else o.name != "无懈可击"))

def lifecycle (s t : Frame) (c : Command) : Bool :=
  fields s && fields t && (s.pilot.spCombined == t.pilot.spCombined) &&
  match s.pilot.zhenlue,t.pilot.zhenlue with
  | none,none => true
  | some a,some b =>
    match issued s t c with
    | none => false
    | some expected =>
      b.created == expected &&
      b.active == ((a.active.filter (fun o => !expected.any (fun x => x.card == o.card))) ++ expected).filter (fun o => live t o.card) &&
      b.vetoes.all (vetoMatches (a.active ++ expected))
  | _,_ => false

theorem combined_scope_stable (s t : Frame) (c : Command)
    (ok : lifecycle s t c = true) : s.pilot.spCombined = t.pilot.spCombined := by
  simp only [lifecycle,Bool.and_eq_true,beq_iff_eq] at ok
  exact ok.1.2

end Zhenlue

def accepts (s : Frame) (e : Entry) : Bool :=
  authorizes s e.action && Selection.check s e.next e.action.choice &&
  Intent.debitOK s e.next e.action && Inventory.paid s e.next e.action && advances s e.next e.action &&
  decide (Closing.Required s e.next e.action) && decide (Closing.Remembers s e.next e.action) &&
  Verdict.check s e.next && e.next.check && decide (Extends s e) && decide (Issued s e) && Yongdi.lifecycle s e.next e.action && Jianshu.lifecycle s e.next e.action && Zhenlue.lifecycle s e.next e.action &&
  decide (e.next.receipts = receiptsB s e ∧ supplySources s e.next = true ∧ (supplyRoute s e.next = true → supplyUse s e = true) ∧ supplyTargetsMatch s e = true ∧ Jinglue.lifecycle s e.next e.action = true ∧ Baiyi.lifecycle s e.next e.action = true)

def commit (s : Frame) (e : Entry) : Frame := if accepts s e then e.next else s

structure Transition (s : Frame) (e : Entry) : Prop where
  action : Admissible s e.action
  selection : Selection.Valid s e.next e.action.choice
  debited : Intent.debitOK s e.next e.action = true
  transfers : Inventory.Paid s e.next e.action
  clock : AdvanceOK s.revision e.next.revision s.turn e.next.turn s.phase e.next.phase s.owner e.next.owner
  sun : sunWitness s e.next e.action = true
  roles : s.roles = e.next.roles
  lord : s.first = e.next.first
  usage : usageMatches s e.next = true
  scheduler : scheduled s e.next = true
  piles : Piles.Valid (dealing s e.next) e.next.initialOrder s.draw s.discard
    e.next.draw e.next.discard e.next.transfers ∨ reclaim s e.next = true
  status : ∀ pair ∈ s.people.zip e.next.people,
    statusMatches (inUse s e.action) (activeCards s e.next) pair.1 pair.2 (renFlip s e.action pair.1) (xiaFlip s e.action pair.1) (xiaRestore s e.action pair.1) (manFlip s e.action pair.1) = true
  ledger : ∀ pair ∈ s.people.zip e.next.people,
    balanced (dealing s e.next) s.people.length pair.1 pair.2 (yongdiGrowth s e.next pair.1 pair.2) = true
  closing : Closing.Required s e.next e.action
  remembers : Closing.Remembers s e.next e.action
  timely : Verdict.BeforeEnd s.first s.roles s.clock.alive e.next.ticks
  deaths : Verdict.Accounted s e.next
  valid : e.next.Safe
  extensions : Extends s e
  issued : Issued s e
  yongdi : Yongdi.lifecycle s e.next e.action = true
  jianshu : Jianshu.lifecycle s e.next e.action = true
  zhenlue : Zhenlue.lifecycle s e.next e.action = true
  converts : e.next.receipts = receiptsB s e ∧ supplySources s e.next = true ∧ (supplyRoute s e.next = true → supplyUse s e = true) ∧ supplyTargetsMatch s e = true ∧ Jinglue.lifecycle s e.next e.action = true ∧ Baiyi.lifecycle s e.next e.action = true

theorem accepts_iff (s : Frame) (e : Entry) : accepts s e = true ↔ Transition s e := by
  simp only [accepts, advances, Bool.and_eq_true, authorizes_iff, Selection.check_iff, Inventory.paid_iff,deckOrder_iff, decide_eq_true_eq, advance_iff,
    beq_iff_eq, Verdict.check_iff, Frame.check_iff, List.all_eq_true, and_assoc]
  constructor
  · rintro ⟨a,p,q,f,b,sun,c,d,u,w,l,x,i,m,n,j,k,h,r,y,yd,js,zl,z⟩; exact ⟨a,p,q,f,b,sun,c,d,u,w,l,x,i,m,n,j,k,h,r,y,yd,js,zl,z⟩
  · rintro ⟨a,p,q,f,b,sun,c,d,u,w,l,x,i,m,n,j,k,h,r,y,yd,js,zl,z⟩; exact ⟨a,p,q,f,b,sun,c,d,u,w,l,x,i,m,n,j,k,h,r,y,yd,js,zl,z⟩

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

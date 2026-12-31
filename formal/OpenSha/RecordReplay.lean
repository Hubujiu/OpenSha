import OpenSha.EventBook
import OpenSha.Intent

namespace OpenSha.RecordReplay

open EventProgram

/-- The projection decodes the flat historical fields once. The rules below
    are indexed by evidence and use only the installed subscription. -/
structure Ledger where
  damage : List DamageEvidence
  openHits : List Nat
  closed : List Nat
  acquisition : List Acquisition
  equipment : List EquipmentTicket
  hit : Nat
  rng : Nat
  damageTargets : List Nat
  fromDamage : Bool
  losses : List LossEvidence
  asked : Nat
  done : Nat
  grant : List TurnGrant
  lossTargets : List Nat
  fromLoss : Bool
  orders : List HandOrder
  settled : List HandSettlement
  cost : Nat
  picked : List Nat
  scheduling : Bool
  paying : Bool

def view (p : Pilot) : Ledger :=
  ⟨p.damageEvidence,p.pendingDamage,p.closedDamage,p.acquisitions,p.equipmentTickets,p.damageRequest,p.damageSeed,
   p.damageChoices,p.tag == "recordDamage",p.discardLosses,p.lossPromptTurn,p.lossDoneTurn,p.shieldGrants,
   p.lossChoices,p.tag == "recordLoss",p.handOrders,p.handSettlements,p.handCost,p.handPicked,
   p.tag == "orderChoice",p.tag == "orderPayment"⟩

def emptyDamage (p : Ledger) :=
  p.damage.isEmpty && p.openHits.isEmpty && p.closed.isEmpty && p.acquisition.isEmpty &&
  p.equipment.isEmpty && p.hit == 0 && p.rng == 0 && p.damageTargets.isEmpty && !p.fromDamage

def emptyLoss (p : Ledger) :=
  p.losses.isEmpty && p.asked == 0 && p.done == 0 && p.grant.isEmpty && p.lossTargets.isEmpty && !p.fromLoss

def emptyOrder (p : Ledger) :=
  p.orders.isEmpty && p.settled.isEmpty && p.cost == 0 && p.picked.isEmpty && !p.scheduling && !p.paying

/-- Verify operation order on the lowered data as well as at the DSL
    boundary. Announcements have no private ledger effect. -/
def covered (a : RecordPlan) :=
  let ops := a.operations.filter (· != "announce")
  (a.operations.filter (· == "announce")).length == 1 &&
    match a.evidence with
    | "actualDamage" => a.needsPool && a.credit == 0 && a.cap == 0 &&
        ops == ["sampleOwned","moveCard","revealCard","useEquipment"] &&
        a.operations.getLast? == some "useEquipment"
    | "discardLoss" => !a.needsPool && !a.excludeSource && ops == ["shield"] && a.credit == 1 && a.cap == 0
    | "closing" => !a.needsPool && !a.excludeSource && ops == ["schedule","matchHand"] &&
        a.credit == 0 && a.cap > 0 && a.cap <= 162
    | _ => false

theorem installed_coverage : records.all covered = true := by decide

def hand (i : Nat) := 3 + 4*i

def present (s : Frame) (a : RecordPlan) :=
  s.revision != 0 && s.people.any (fun p => p.general == a.versionKey)

def pool (p : Person) := p.hand ++ p.equipment

def targets (s : Frame) (a : RecordPlan) (owner source : Nat) :=
  s.people.zipIdx.filterMap fun (p,i) =>
    if eligible a.excludeSource (p.life == 0) owner source i &&
      (!a.needsPool || !(pool p).isEmpty) then some (i+1) else none

def menu (s : Frame) (a : RecordPlan) (owner source : Nat) (wire : Option (List Nat)) :=
  let seats := targets s a owner source
  let choices := replyTargets seats (a.optional s.ruleEdition)
  s.result == 0 && s.actor == owner && s.prompt == 2 &&
  (s.people[owner]?).any (fun p => p.general == a.versionKey && p.life == 0 && Intent.has s owner p a.key) &&
  (a.evidence == "actualDamage" || (s.owner == owner && s.phase == 5)) &&
  (!a.needsPool || !s.book.any (·.point == "@canGain")) &&
  !seats.isEmpty && s.count == choices.length && wire.all (· == choices)

theorem positive_targets (s : Frame) (a : RecordPlan) (owner source : Nat) :
    ∀ x ∈ targets s a owner source, 0 < x := by
  intro x hx
  obtain ⟨⟨p,i⟩,_,ok⟩ := List.mem_filterMap.mp hx
  dsimp at ok
  split at ok <;> simp at ok
  omega

theorem required_target {s : Frame} {a : RecordPlan} {owner source : Nat} {xs : List Nat}
    (h : menu s a owner source (some xs) = true) (req : a.optional s.ruleEdition = false) :
    0 ∉ xs := by
  simp only [menu, Bool.and_eq_true, Option.all_some, beq_iff_eq] at h
  have choices := h.2
  rw [choices, req]
  intro hz
  exact (mandatory_selection (positive_targets s a owner source) hz).2 rfl

theorem menu_authority {s : Frame} {a : RecordPlan} {owner source : Nat} {wire : Option (List Nat)}
    (h : menu s a owner source wire = true) :
    s.actor = owner ∧ (s.people[owner]?).any
      (fun p => p.general == a.versionKey && p.life == 0 && Intent.has s owner p a.key) = true := by
  simp only [menu, Bool.and_eq_true, beq_iff_eq] at h
  exact ⟨h.1.1.1.1.1.1.1.2,h.1.1.1.1.1.2⟩

def ticket (x : Ledger) := x.damage.find? (fun h => h.seq == x.hit)

def ordered (xs : List Nat) (last : Nat) : Bool :=
  match xs with
  | [] => true
  | x::rest => x > last && ordered rest x

def damageMenu (s : Frame) (a : RecordPlan) (x : Ledger) : Bool :=
  if !present s a then emptyDamage x else
  decide x.openHits.Nodup && ordered x.openHits 0 &&
    x.openHits.all (fun id => !x.closed.contains id && x.damage.any (fun h => h.seq == id)) &&
  (if !x.fromDamage then x.hit == 0 && x.rng == 0 && x.damageTargets.isEmpty
   else (ticket x).any fun h => x.openHits.contains h.seq && x.rng < 4294967296 &&
      menu s a h.actor h.source (some x.damageTargets))

def damageValid (t : Frame) (a : RecordPlan) (h : DamageEvidence) :=
  h.revision == t.revision && h.source <= t.people.length && h.amount > 0 &&
  (t.people[h.actor]?).any (fun p => p.general == a.versionKey &&
    (p.changes[h.index]?).any (fun d => d.kind == 0 && d.amount == h.amount))

def expected (t : Frame) (a : RecordPlan) : List (Nat × Nat) :=
  t.people.zipIdx.flatMap fun (p,i) =>
    if p.general == a.versionKey then p.changes.zipIdx.filterMap (fun (d,j) =>
      if d.kind == 0 then some (i,j) else none) else []

/-- Permission queries see the post-transfer board. Disabled slots and the
    training-only hand lock are not available in identity matches. -/
def immediateUse (s : Frame) (actor donor card : Nat) : Bool :=
  let slot := Deck.gear card
  if slot.isEmpty then false else
  let people := s.people.zipIdx.map fun (p,i) =>
    if i == actor then {p with hand := p.hand ++ [card]}
    else if i == donor then {p with hand := p.hand.erase card, equipment := p.equipment.erase card}
    else p
  let after := {s with people := people}
  let pass := fun point => Intent.gateFor after actor point (Deck.face card)
  let free := !s.people[actor]?.any (fun p => p.equipment.any (fun id => Deck.gear id == slot))
  admissibleEquipment true true true true free (pass "@canReplace") (pass "@canPay" && pass "@canUse")

def acquire (s t : Frame) (h : DamageEvidence) (target : Nat) (r : Acquisition) (rngBefore : Nat) : Bool :=
  match s.people[target-1]? with
  | none => false
  | some donor =>
    match Challenge.sample (pool donor) rngBefore with
    | none => false
    | some (card,rng) =>
      let src := (if donor.hand.contains card then 3 else 4) + 4*(target-1)
      let moves := t.transfers.filter (fun m => m.id == card)
      let expectedUse := immediateUse s h.actor (target-1) card
      moves.head?.any (fun m => m.src == src && m.dst == hand h.actor && !m.bottom) &&
      r.card == card+1 && r.rngBefore == rngBefore && r.rngAfter == rng && r.equip == expectedUse &&
      expectedUse == (moves.drop 1).any (fun m => m.src == hand h.actor && m.dst == 2) &&
      (!expectedUse || moves[1]?.any (fun m => m.src == hand h.actor && m.dst == 2 && !m.bottom))

def exitMove (t : Frame) (x : EquipmentTicket) :=
  t.transfers.find? (fun m => m.id == x.card && m.src == 2)

def equipment (t : Frame) (a : RecordPlan) (p q : Ledger) : Bool :=
  let entries := p.equipment ++ q.acquisition.filterMap (fun r =>
    if r.equip then some (⟨r.seq,r.actor,r.card-1⟩ : EquipmentTicket) else none)
  decide (entries.map (·.card)).Nodup &&
  entries.all (fun x => Deck.gear x.card != "" &&
    (t.people[x.actor]?).any (fun who => who.general == a.versionKey &&
      match exitMove t x with
      | some m => m.dst == 4+4*x.actor || (m.dst == 1 && (who.life == 2 || t.result != 0))
      | none => t.resolving.contains x.card)) &&
  (let left := entries.filter (fun x => (exitMove t x).isNone)
   (t.result == 0 || left.isEmpty) && q.equipment == left)

def damage (s t : Frame) (c : Command) (a : RecordPlan) (p q : Ledger) : Bool :=
  let added := q.damage.drop p.damage.length
  let keys := added.map (fun h => (h.actor,h.index))
  let wanted := expected t a
  damageMenu s a p && damageMenu t a q && equipment t a p q && q.damage.take p.damage.length == p.damage &&
    decide (q.damage.map (·.seq)).Nodup && ordered (added.map (·.seq)) ((p.damage.getLast?).map (·.seq) |>.getD 0) &&
    added.all (damageValid t a) && keys.length == wanted.length && decide keys.Nodup &&
    wanted.all keys.contains && q.openHits.all (fun id => p.openHits.contains id || added.any (fun h => h.seq == id)) &&
  (if !p.fromDamage then q.closed == p.closed && q.acquisition.isEmpty
   else match ticket p,p.damageTargets[c.choice]?,q.acquisition with
    | some h,some target,[r] =>
      c.kind == 0 && r.seq == h.seq && r.actor == h.actor && r.target == target &&
      q.closed == p.closed ++ [h.seq] &&
      (if target == 0 then r.card == 0 && r.rngBefore == 0 && r.rngAfter == 0 && !r.equip else acquire s t h target r p.rng)
    | _,_,_ => false)
def boundaries (s t : Frame) : List (Nat × Nat) :=
  let b := t.ticks.foldl (fun (st : Nat × List Bool × List (Nat × Nat)) tick =>
    let (turn,live,out) := st
    if tick.kind == 4 then (turn,live.set tick.value false,out)
    else if tick.kind == 0 || tick.kind == 1 && live[tick.value]?.getD false then
      (turn+1,live,out++[(turn+1,tick.value)])
    else st) (s.turn,s.people.map (·.life != 2),[(s.turn,s.owner)])
  b.2.2

def losses (s t : Frame) (a : RecordPlan) (p q : Ledger) : Bool :=
  let added := q.losses.drop p.losses.length
  q.losses.take p.losses.length == p.losses && decide (added.map (·.index)).Nodup &&
  ordered (added.map (·.seq)) ((p.losses.getLast?).map (·.seq) |>.getD 0) &&
  added.all (fun r => r.revision == t.revision && r.turn >= s.turn && r.turn <= t.turn &&
    (boundaries s t).contains (r.turn,r.owner) &&
    (t.people[r.owner]?).any (fun who => who.general == a.versionKey) && r.actor < t.people.length &&
    ((r.kind == "discard" && r.actor == r.owner) || r.kind == "take") &&
    (t.transfers[r.index]?).any (fun m => m.id == r.card && m.dst == 1 && [hand r.owner,4+4*r.owner,5+4*r.owner].contains m.src))

def lossMenu (s : Frame) (a : RecordPlan) (p : Ledger) :=
  if !present s a then emptyLoss p else
  if !p.fromLoss then p.lossTargets.isEmpty else
  p.asked == s.turn && p.done != s.turn && p.losses.any (fun x => x.owner == s.owner && x.turn == s.turn) &&
    menu s a s.owner 0 (some p.lossTargets)

def granted (s t : Frame) (c : Command) (a : RecordPlan) (p q : Ledger) : Bool :=
  lossMenu s a p && lossMenu t a q &&
  (if p.fromLoss then
    (p.lossTargets[c.choice]?).any (fun target =>
      c.kind == 0 && q.done == s.turn && q.grant == [⟨s.owner,s.turn,target⟩])
   else q.done == p.done && q.grant.isEmpty) &&
  (if q.fromLoss then q.asked == t.turn && p.asked != t.turn && (!p.fromLoss || t.turn > s.turn)
   else q.asked == p.asked)

def credit (s t : Frame) (c : Command) (seat : Nat) : Nat :=
  let p := view s.pilot
  if p.fromLoss && p.lossTargets[c.choice]? == some (seat+1) then
    match subscription "discardLoss" with
    | some a => if covered a && granted s t c a p (view t.pilot) then a.credit else 0
    | none => 0
  else 0

theorem credit_authority {s t : Frame} {c : Command} {seat : Nat}
    (h : credit s t c seat ≠ 0) :
    (view s.pilot).fromLoss = true ∧ (view s.pilot).lossTargets[c.choice]? = some (seat+1) := by
  by_cases ok : ((view s.pilot).fromLoss && (view s.pilot).lossTargets[c.choice]? == some (seat+1)) = true
  · simpa using ok
  · exact False.elim (h (by simp [credit,ok]))

theorem single_recipient {s t : Frame} {c : Command} {i j : Nat}
    (x : credit s t c i ≠ 0) (y : credit s t c j ≠ 0) : i = j := by
  have e := (credit_authority x).2.symm.trans (credit_authority y).2
  simpa using e

def orderWindow (s : Frame) (a : RecordPlan) (h : Nat) (p : Ledger) :=
  if !present s a then emptyOrder p else
  if p.scheduling then menu s a h 0 none && p.cost == 0 && p.picked.isEmpty && !p.orders.any (·.turn == s.turn)
  else if !p.paying then p.cost == 0 && p.picked.isEmpty
  else match s.people[s.actor]? with
    | none => false
    | some who => h < s.people.length && s.prompt == 2 && s.phase == 5 && who.life == 0 &&
      p.cost <= who.hand.length && p.cost > p.picked.length &&
      decide p.picked.Nodup && p.picked.all who.hand.contains && s.count == who.hand.length-p.picked.length

def countAt (s t : Frame) (i pos : Nat) : Int :=
  ((s.people[i]?.map (·.hand.length)).getD 0 : Int) +
  (t.transfers.take pos).foldl (fun n m => n + bit (m.dst == hand i) - bit (m.src == hand i)) 0

def stockAt (s t : Frame) (pos : Nat) : Int :=
  (s.draw.length+s.discard.length : Int) + (t.transfers.take pos).foldl
    (fun n m => n + bit (m.dst == 0 || m.dst == 1) - bit (m.src == 0 || m.src == 1)) 0

theorem above_cap_discards_only_excess : handDelta 7 8 5 = -1 := by decide
theorem above_cap_no_forced_discard : handDelta 7 6 5 = 0 := by decide

def orderedReceipts (s t : Frame) (plan : RecordPlan) (h : Nat) (bounds : List (Nat × Nat))
    (orders : List HandOrder) (stop last : Nat) (pending : Option Nat) :
    List HandSettlement → Option (List HandOrder × Option Nat)
  | [] => some (orders,pending)
  | r :: rs => do
    let o ← orders.find? (fun o => o.turn == r.orderTurn && o.target == r.target)
    let stage := EventProgram.orderStage h o.target o.turn r.closing r.turn o.ownDone (!r.expired)
    let own := stage == "first"
    let other := stage == "last"
    let dead := [s.people[h]?,t.people[h]?,s.people[r.target]?,t.people[r.target]?].any
      (fun p => p.any (·.life == 2))
    if !(r.target < t.people.length && r.start >= stop && r.stop >= r.start &&
      r.stop <= t.transfers.length && r.turn >= last && bounds.contains (r.turn,r.closing) &&
      (r.turn != t.turn || t.phase == 5) && (if r.expired then dead else own || other)) then none else
    let d := if r.expired then 0 else handDelta (countAt s t h r.start) (countAt s t r.target r.start) plan.cap
    let slice := (t.transfers.drop r.start).take (r.stop-r.start)
    let valid := if d > 0 then
      slice.all (fun m => m.src == 0 && m.dst == hand r.target || m.src == 1 && m.dst == 0) &&
      (slice.filter (fun m => m.dst == hand r.target)).length == (min d (stockAt s t r.start)).toNat
      else slice.isEmpty
    if !(d == r.delta && valid && (d >= 0 || pending.isNone && t.actor == r.target)) then none else
    let next := orders.flatMap (fun a => if a != o then [a] else
      if r.expired || other then [] else [{a with ownDone := true}])
    orderedReceipts s t plan h bounds next r.stop r.turn (if d < 0 then some (-d).toNat else pending) rs

def ordersMatch (s t : Frame) (a : Command) (plan : RecordPlan) (p q : Ledger) : Bool :=
  let h := t.generals.idxOf plan.versionKey
  let b := s.generals.idxOf plan.versionKey
  orderWindow s plan b p && orderWindow t plan h q &&
    if h >= t.people.length then p.orders.isEmpty && q.orders.isEmpty && q.settled.isEmpty else
    let selected := if p.scheduling && a.kind == 0 then ((targets s plan h 0)[a.choice]?).map (·-1) else none
    let added := if selected.isSome then [{target := selected.getD 0,turn := s.turn,ownDone := false : HandOrder}] else []
    let orders := p.orders ++ added
    let card := if p.paying && a.kind == 0 then
      ((s.people[s.actor]?.map (fun who => who.hand.filter (fun id => !p.picked.contains id))).getD [])[a.choice]? else none
    let ids := p.picked ++ card.toList
    (!p.scheduling || a.kind == 0 && a.choice < s.count && (selected.isNone || !p.orders.any (fun o => o.turn == s.turn))) &&
    (!p.paying || card.isSome) &&
    if p.paying && ids.length < p.cost then
      t.turn == s.turn && q.paying && t.actor == s.actor && q.cost == p.cost &&
        q.picked == ids && q.orders == orders && q.settled.isEmpty && t.transfers.isEmpty
    else (!p.paying || (((t.transfers.filter fun m => m.src == hand s.actor && m.dst == 1).take ids.length).map (·.id) == ids)) &&
      let bounds := boundaries s t
      match orderedReceipts s t plan h bounds orders 0 0 none q.settled with
      | none => false
      | some (remaining,pending) =>
        q.paying == pending.isSome &&
        (pending.isNone || (q.cost == pending.getD 0 && q.picked.isEmpty)) &&
        q.orders == remaining &&
        (t.result != 0 || !remaining.any fun o => bounds.any fun (n,i) =>
          n < t.turn && (if !o.ownDone then n == o.turn && i == h else n > o.turn && i == o.target))

def recipients (s : Frame) (others : Bool) :=
  ((List.range s.people.length).map fun i => (s.actor+i) % s.people.length).filter fun i =>
    (!others || i != s.actor) && s.people[i]?.any (·.life != 2)

def options (cards seats : List Nat) :=
  cards.flatMap fun card => seats.map fun seat => (card,seat)

theorem option_membership {cards seats : List Nat} {card seat : Nat} :
    (card,seat) ∈ options cards seats ↔ card ∈ cards ∧ seat ∈ seats := by
  simp [options]

theorem option_count (cards seats : List Nat) :
    (options cards seats).length = cards.length * seats.length := by
  induction cards with
  | nil => simp [options]
  | cons c cs ih => simp only [options, List.flatMap_cons, List.length_append, List.length_map,
      List.length_cons] at *
                    rw [ih, Nat.add_mul, Nat.one_mul, Nat.add_comm]

def pointWindow (s : Frame) : Bool :=
  match s.pointOffer?.getD [] with
  | [] => true
  | program::n::cards => s.ruleEdition == 1 && n > 0 && n ≤ 255 &&
      s.result == 0 && s.prompt == 2 &&
      ((s.people[s.actor]?).any fun p => p.life == 0 &&
        byPoint.any fun (id,key) => id == program && Intent.has s s.actor p key) &&
      match allocation program with
      | none => cards.isEmpty && s.count > 1
      | some (amount,others) =>
        if cards.isEmpty then s.count == 2 else
        cards.length ≤ amount && decide cards.Nodup && s.count > 0 &&
        cards.all (fun i => s.resolving.contains i && !s.market.contains i) &&
        s.count == (options cards (recipients s others)).length
  | _ => false

def openBatch (s t : Frame) (program n : Nat) :=
  match allocation program with
  | none => true
  | some (amount,others) =>
    let size := min amount (s.draw.length + s.discard.length)
    let opened := (t.transfers.filter (fun (m : Routing.Move) => m.src == 0 && m.dst == 2)).map Routing.Move.id
    (recipients s others).isEmpty || size == 0 ||
      (t.actor == s.actor && opened.length == size && t.pointOffer? == some (program::n::opened))

def giveOne (s t : Frame) (program n i : Nat) (cards : List Nat) :=
  match allocation program with
  | none => false
  | some (_,others) =>
    match (options cards (recipients s others))[i]? with
    | none => false
    | some (card,target) =>
      let rest := cards.erase card
      t.transfers.head?.any (fun (m : Routing.Move) => m.src == 2 && m.dst == hand target && m.id == card && !m.bottom) &&
      if rest.isEmpty then n == 1 || (t.actor == s.actor && t.pointOffer? == some [program,n-1])
      else t.actor == s.actor && t.pointOffer? == some (program::n::rest)

theorem given_once {s t : Frame} {program n i : Nat} {cards : List Nat}
    (ok : giveOne s t program n i cards = true) :
    ∃ card target, card ∈ cards ∧ (cards.erase card).length + 1 = cards.length ∧
      t.transfers.head?.any (fun (m : Routing.Move) => m.src == 2 && m.dst == hand target && m.id == card && !m.bottom) = true := by
  unfold giveOne at ok
  split at ok
  · contradiction
  split at ok
  · contradiction
  next card target selected =>
    have bound := List.mem_of_getElem? selected
    have owns := (option_membership.mp bound).1
    refine ⟨card,target,owns,?_,((Bool.and_eq_true _ _).mp ok).1⟩
    rw [List.length_erase_of_mem owns]
    have := List.length_pos_of_mem owns
    omega

/-- A decline is a silent continuation, even when the initial damage was
    accompanied by card movement or HP edits. These deltas are single-step. -/
def continues (s t : Frame) (program n : Nat) : Prop :=
  t.pointOffer? = some [program,n-1] ∧ t.actor = s.actor ∧ t.count = s.count ∧
  t.turn = s.turn ∧ t.owner = s.owner ∧ t.phase = s.phase ∧ t.transfers = [] ∧
  t.people = s.people.map (fun p => {p with changes := [], edits := []}) ∧
  t.draw = s.draw ∧ t.discard = s.discard ∧ t.resolving = s.resolving

instance (s t : Frame) (program n : Nat) : Decidable (continues s t program n) := by
  unfold continues
  infer_instance

def pointStep (s t : Frame) (c : Command) :=
  pointWindow s && pointWindow t &&
    match s.pointOffer? with
    | some [program,n] =>
      if c.kind = 0 ∧ c.choice+1 = s.count ∧ 1 < n then decide (continues s t program n)
      else if c.choice+1 ≠ s.count then openBatch s t program n else true
    | some (program::n::card::rest) => giveOne s t program n c.choice (card::rest)
    | _ => true

def accepts (s t : Frame) (c : Command) :=
  pointStep s t c &&
  let p := view s.pilot
  let q := view t.pilot
  (match subscription "actualDamage" with
   | some a => covered a && damage s t c a p q
   | none => emptyDamage p && emptyDamage q) &&
  (match subscription "discardLoss" with
   | some a => covered a && losses s t a p q && granted s t c a p q
   | none => emptyLoss p && emptyLoss q) &&
  (match subscription "closing" with
   | some a => covered a && ordersMatch s t c a p q
   | none => emptyOrder p && emptyOrder q)

theorem declined_point {s t : Frame} {c : Command} {program n : Nat}
    (h : accepts s t c = true) (offer : s.pointOffer? = some [program,n])
    (choose : c.kind = 0) (pass : c.choice+1 = s.count) (more : 1 < n) :
    continues s t program n := by
  simp only [accepts, Bool.and_eq_true] at h
  have step := h.1
  simp [pointStep, offer, choose, pass, more] at step
  exact step.2

theorem no_lost_point {s t : Frame} {c : Command} {program n : Nat}
    (h : accepts s t c = true) (offer : s.pointOffer? = some [program,n+2])
    (choose : c.kind = 0) (pass : c.choice+1 = s.count) :
    t.pointOffer? = some [program,n+1] ∧ t.actor = s.actor ∧ t.transfers = [] := by
  have again := declined_point h offer choose pass (by omega)
  exact ⟨again.1,again.2.1,again.2.2.2.2.2.2.1⟩

end OpenSha.RecordReplay

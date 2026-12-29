import OpenSha.Intent
import OpenSha.Impact
import OpenSha.PhysicalCost

namespace OpenSha.Offer

theorem unique_end_payment :
    ((book.filter (·.timing == "otherEnd")).map Plan.version).Nodup := by decide

def paymentTag (reply : Bool) := if reply then "costOffer-reply" else "costOffer"

def paymentPlan (s : Frame) (source : Nat) : Option Plan := do
  let p ← s.people[source]?
  book.find? fun a => a.version == p.general && a.timing == "otherEnd"

def paymentOwner (s : Frame) (a : Plan) (source : Nat) : Bool :=
  a.timing == "otherEnd" && a.target == "active" && s.phase == 5 && s.owner != source &&
  !s.pilot.silenced.contains source &&
  s.people[source]?.any (fun p => p.general == a.version && p.life == 0 && Intent.has s source p a.key) &&
  s.people[s.owner]?.any (fun p => p.life == 0 && !p.edits.any (·.kind == 2))

def matchesCharge (a : Plan) (reply : Bool) (id : Nat) :=
  id < Deck.size && if reply then
    a.response == "forceOwned" || a.response == "equipment" && (Deck.card id).family == 3
  else if a.spend == "attack" then Targeting.tag (Deck.face id) == 1
  else a.spend == "basic" && (Deck.card id).family == 0

def paymentPool (s : Frame) (a : Plan) (seat : Nat) (reply : Bool) :=
  let ids := (s.people[seat]?.map (fun p => if reply then forcedPool p.hand p.equipment else p.hand)).getD []
  Intent.discardableCards s seat seat (ids.filter (matchesCharge a reply))

def paymentCards (s : Frame) (a : Plan) (source : Nat) (reply : Bool) :=
  paymentPool s a (if reply then s.owner else source) reply

def program (w : OfferWindow) := book.find? (·.id == w.id)

def actionTag (a : Plan) (stage : String) : String :=
  if a.response == "forceOwned" then
    if stage == "price" then "attackPrice" else if stage == "target" then "attackTarget" else "compulsoryReply"
  else if a.spend == "handSet" && stage == "reply" then "familyReply" else ""

def locked (a : Plan) (w : OfferWindow) :=
  if a.spend == "attack" && w.stage != "price" then (w.paid.head?.map (·+1)).getD 0 else 0

/-- The compact prompt and locked card are additional evidence, never a
    substitute for the installed program or the ordered choice window. -/
def actionEvidence (p : Pilot) : Bool :=
  let signature := p.offer?.bind fun w => (program w).map fun a => (actionTag a w.stage, locked a w)
  let (tag,id) := signature.getD ("",0)
  p.lockedAttack == id && if tag != "" then p.tag == tag else
    !["attackPrice","attackTarget","compulsoryReply","familyReply"].contains p.tag

theorem no_unbound_charge {p : Pilot} (ok : actionEvidence p) (closed : p.offer? = none) :
    p.lockedAttack = 0 := by
  simp [actionEvidence,closed] at ok
  exact ok.1

theorem attack_charge {p : Pilot} {w : OfferWindow} {a : Plan} {id : Nat}
    (ok : actionEvidence p) (window : p.offer? = some w) (plan : program w = some a)
    (spend : a.spend = "attack") (charged : w.stage ≠ "price") (paid : w.paid = [id]) :
    p.lockedAttack = id+1 := by
  simp [actionEvidence,window,plan,locked,spend,charged,paid] at ok
  exact ok.1

def ticket (s : Frame) (source cost : Nat) : OfferCost := ⟨source,s.owner,s.turn,cost⟩

/-- The generic menu identifies the installed program. The physical menu
    must reproduce all the same choices, in order, before the final pass. -/
def paymentMenu (s : Frame) (a : Plan) (w : OfferWindow) : Option (List Nat) := do
  let reply := w.stage == "reply"
  let p := s.pilot
  if !(w.id == a.id && paymentOwner s a w.owner && w.target == s.owner+1 && s.prompt == 2 &&
    (reply || w.stage == "price") && p.tag == paymentTag reply && p.paidEquipment?.isNone) then none
  if reply then
    let [id] := w.paid | none
    guard (s.actor == s.owner && matchesCharge a false id && p.offerCosts == [ticket s w.owner id] &&
      s.discard.contains id)
  else guard (s.actor == w.owner && p.offerCosts.isEmpty && w.paid.isEmpty)
  let cards := paymentCards s a w.owner reply
  guard (!cards.isEmpty && p.paymentChoices == cards)
  return cards.map (·+1) ++ [0]

theorem bound_price {s a w menu} (h : paymentMenu s a w = some menu) :
    w.id = a.id ∧ w.target = s.owner+1 ∧ paymentOwner s a w.owner := by
  by_cases ok : w.id = a.id ∧ w.target = s.owner+1 ∧ paymentOwner s a w.owner
  · exact ok
  · by_cases id : w.id = a.id
    · by_cases t : w.target = s.owner+1
      · have bad : paymentOwner s a w.owner = false := by simpa [id,t] using ok
        simp [paymentMenu,guard,bad] at h
      · simp [paymentMenu,guard,t] at h
    · simp [paymentMenu,guard,id] at h

def paymentFrame (s : Frame) : Bool := Id.run do
  let p := s.pilot
  if !(actionEvidence p) || p.offerCosts.length > 1 || p.offerOutcomes.length > 1 ||
      p.offerOutcomes.any (fun r => (paymentPlan s r.source).isNone || r.target == r.source ||
        r.target >= s.people.length || ![1,2].contains r.branch) then return false
  if p.tag == paymentTag false || p.tag == paymentTag true then
    let some w := p.offer? | return false
    let some a := paymentPlan s w.owner | return false
    let some menu := paymentMenu s a w | return false
    return s.count == menu.length && w.menu == menu
  if p.offer?.any (fun w => (paymentPlan s w.owner).any (·.id == w.id)) ||
      !p.paymentChoices.isEmpty then return false
  let some paid := p.paidEquipment? | return p.offerCosts.isEmpty
  let [q] := p.offerCosts | return false
  let some a := paymentPlan s q.source | return false
  return paid > 0 && s.prompt == 2 && paymentOwner s a q.source && q.target == s.owner && q.turn == s.turn &&
    matchesCharge a false q.cost && matchesCharge a true (paid-1) && s.discard.contains (paid-1) &&
    p.offerOutcomes.isEmpty

def inPile (i : Nat) : Int := if i == 0 || i == 1 then 1 else 0
def available (s t : Frame) (start : Nat) : Int :=
  ((s.draw.length+s.discard.length : Nat) : Int) +
    (t.transfers.take start).foldl (fun n m => n + inPile m.dst - inPile m.src) 0

def priceFacts (declined : Bool) : Facts := ⟨false,false,false,declined,false⟩

def replyFlip (s : Frame) (c : Command) (p : Person) : Option Nat := do
  let w ← s.pilot.offer?
  let a ← program w
  let source ← s.people[w.owner]?
  guard (actionEvidence s.pilot && a.timing == "action" && a.response == "otherFamily" &&
    s.prompt == 2 && s.phase == 3 && w.stage == "reply" && w.owner == s.owner &&
    w.target == s.actor+1 && w.owner != s.actor && s.people[s.actor]? == some p && p.life == 0 &&
    source.life == 0 && source.general == a.version && s.flags.contains a.key &&
    !w.paid.isEmpty && w.menu.length == s.count && c.kind == 0 && c.choice+1 == s.count &&
    w.menu[c.choice]? == some 0 && runs a (priceFacts true) "turnOver")
  return w.owner

def paymentEffect (a : Plan) (declined : Bool) : Option Op := do
  if a.timing != "otherEnd" then none
  let clause ← selected a (priceFacts declined)
  let [op] := clause.ops.filter (·.name != "announce") | none
  return op

theorem effect_from_plan {a : Plan} {declined : Bool} {op : Op}
    (ok : paymentEffect a declined = some op) :
    ∃ c, selected a (priceFacts declined) = some c ∧ holds (priceFacts declined) c.guard ∧ op ∈ c.ops := by
  cases sel : selected a (priceFacts declined) with
  | none => simp [paymentEffect,sel] at ok
  | some c =>
    refine ⟨c,rfl,first_match sel,?_⟩
    by_cases h : a.timing = "otherEnd"
    · simp [paymentEffect,sel,h] at ok
      split at ok
      · rename_i x ops
        simp at ok
        subst x
        have member : op ∈ c.ops.filter (·.name != "announce") := by simp [ops]
        exact (List.mem_filter.mp member).1
      · contradiction
    · simp [paymentEffect,h] at ok

/-- Check the installed typed clauses rather than assuming a fixed award
    or penalty. A paid reply draws exactly the declared positive amount;
    declining issues a single positive damage proposal. -/
theorem installed_payment_effects : (book.filter (·.timing == "otherEnd")).all (fun a =>
    (paymentEffect a true).any (fun op => op.name == "damage" && op.amount > 0) &&
    (paymentEffect a false).any (fun op => op.name == "draw" && op.arg == "source" && op.amount > 0)) := by
  decide

def chargedPrefix (t : Frame) (route : List Routing.Move) :=
  !route.isEmpty && t.transfers.take route.length == route

theorem physical_charge {t : Frame} {p : Person} {seat id : Nat}
    (ok : chargedPrefix t (PhysicalCost.route p seat id)) :
    id ∈ p.hand ∨ id ∈ p.equipment := by
  by_cases h : id ∈ p.hand
  · exact .inl h
  · by_cases g : id ∈ p.equipment
    · exact .inr g
    · simp [chargedPrefix,PhysicalCost.absent h g] at ok

def delivery (s t : Frame) (r : OfferOutcome) (op : Op) (id : Nat) : Bool := Id.run do
  let some p := s.people[r.target]? | return false
  let cost := PhysicalCost.route p r.target id
  if s.pilot.paidEquipment?.isNone && (!chargedPrefix t cost || r.drawStart < cost.length) then return false
  let receiver := if op.arg == "source" then r.source else r.target
  let span := (t.transfers.drop r.drawStart).take (r.drawEnd-r.drawStart)
  let avail := available s t r.drawStart
  return op.name == "draw" && ["source","target"].contains op.arg &&
    r.branch == 1 && r.gear == id+1 && r.drawEnd >= r.drawStart && r.drawEnd <= t.transfers.length &&
    (r.drawAvailable : Int) == avail && r.drawn == min r.drawAvailable op.amount &&
    PhysicalCost.draws t (List.replicate r.drawn receiver) r.drawStart &&
    (span.filter (·.src == 0)).length == r.drawn && span.all (fun m => !m.bottom &&
      (m.src == 1 && m.dst == 0 || m.src == 0 && m.dst == 3+4*receiver))

def settlement (s t : Frame) (q : OfferCost) (answer : Option Nat) : Bool := Id.run do
  let some a := paymentPlan s q.source | return false
  let [r] := t.pilot.offerOutcomes | return false
  if (⟨r.source,r.target,r.turn,r.cost⟩ : OfferCost) != q || !t.pilot.offerCosts.isEmpty ||
      t.pilot.tag == paymentTag true || r.hitIndex != 0 then return false
  let some op := paymentEffect a answer.isNone | return false
  if let some id := answer then return delivery s t r op id
  return op.name == "damage" && r.branch == 2 && r.gear == 0 && r.drawStart == 0 && r.drawEnd == 0 &&
    r.drawAvailable == 0 && r.drawn == 0 &&
    (t.people[q.target]?.any (fun p => p.changes[r.hitIndex]? == some ⟨0,op.amount⟩) ||
      t.intervened (some q.source) q.target op.amount)

def paymentDue (s : Frame) :=
  (List.range s.people.length).find? fun i => (paymentPlan s i).any fun a =>
    paymentOwner s a i && !(paymentCards s a i false).isEmpty

def paymentStep (s t : Frame) (c : Command) : Bool := Id.run do
  if !(paymentFrame s && paymentFrame t) then return false
  let p := s.pilot
  let q := t.pilot
  let ask := p.tag == paymentTag false
  let reply := p.tag == paymentTag true
  let entered := t.ticks.any (fun k => k.kind == 2 && k.value == 5)
  if q.tag == paymentTag false &&
      (!entered || (ask || reply) && s.turn == t.turn || paymentDue t != some t.actor) then return false
  if !ask && !reply && entered && t.prompt != 0 && (paymentDue t).isSome &&
      q.tag != paymentTag false then return false
  if let some paid := p.paidEquipment? then
    if q.paidEquipment?.isSome then return p.paidEquipment? == q.paidEquipment? && p.offerCosts == q.offerCosts
    return p.offerCosts.head?.any fun w => settlement s t w (some (paid-1))
  if !ask && !reply then return q.tag != paymentTag true && q.offerCosts.isEmpty && q.offerOutcomes.isEmpty
  if c.kind != 0 || c.choice > p.paymentChoices.length then return false
  let selected := p.paymentChoices[c.choice]?
  if ask then
    let some id := selected | return q.tag != paymentTag true && q.offerCosts.isEmpty && q.offerOutcomes.isEmpty &&
      !(t.transfers.head?.any (fun m => m.src == 3+4*s.actor && m.dst == 1))
    let some source := s.people[s.actor]? | return false
    let some a := paymentPlan s s.actor | return false
    let bill := PhysicalCost.route source s.actor id
    if !(chargedPrefix t bill) then return false
    let w := ticket s s.actor id
    if (paymentCards s a s.actor true).isEmpty then return settlement s t w none
    return q.tag == paymentTag true && t.actor == s.owner && t.owner == s.owner && s.turn == t.turn &&
      t.transfers.length == bill.length && q.offerCosts == [w] && q.offerOutcomes.isEmpty
  let [w] := p.offerCosts | return false
  if let some paid := q.paidEquipment? then
    let some id := selected | return false
    let some owner := s.people[s.owner]? | return false
    return paid == id+1 && p.offerCosts == q.offerCosts && chargedPrefix t (PhysicalCost.route owner s.owner id)
  return settlement s t w selected

end OpenSha.Offer

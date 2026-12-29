import OpenSha.Intent
import OpenSha.Impact

namespace OpenSha.EquipmentReply

def askTag : String := "costOffer"
def replyTag : String := "costOffer-reply"
def basic (p : Person) := p.hand.filter (fun id => (Deck.card id).family == 0)
def gears (p : Person) := p.hand.filter (fun id => (Deck.card id).family == 3) ++ p.equipment

def owner (s : Frame) (source target : Nat) : Bool :=
  source != target && s.owner == target && s.phase == 5 && !s.pilot.silenced.contains source &&
  s.people[source]?.any (fun y => Offer.hasGear y.general && y.life == 0) &&
  s.people[target]?.any (fun p => p.life == 0 && !p.edits.any (·.kind == 2))

def ticket (s : Frame) (source cost : Nat) : OfferCost := ⟨source,s.owner,s.turn,cost⟩
def sameTicket (q : OfferCost) (r : OfferOutcome) : Bool :=
  q.source == r.source && q.target == r.target && q.turn == r.turn && q.cost == r.cost

def frame (s : Frame) : Bool :=
  let p := s.pilot
  let source := s.generals.findIdx Offer.hasGear
  if source >= s.people.length then
    p.offerCosts.isEmpty && p.offerOutcomes.isEmpty && p.paymentChoices.isEmpty && p.tag != askTag && p.tag != replyTag
  else
    p.offerOutcomes.length <= 1 && p.offerCosts.length <= 1 &&
    p.offerOutcomes.all (fun r => r.source == source && r.target != source && r.target < s.people.length && [1,2].contains r.branch) &&
    if p.paidEquipment != 0 then
      p.offerCosts.head?.any (fun q =>
        s.prompt == 2 && p.tag != askTag && p.tag != replyTag && q.source == source && q.target == s.owner &&
        q.turn == s.turn && (Deck.card q.cost).family == 0 && (Deck.card (p.paidEquipment-1)).family == 3 &&
        s.discard.contains (p.paidEquipment-1) && owner s source q.target && p.paymentChoices.isEmpty && p.offerOutcomes.isEmpty)
    else if p.tag == askTag then
      s.people[source]?.any (fun y => let menu := basic y
        s.actor == source && owner s source s.owner && s.prompt == 2 &&
        !menu.isEmpty && s.count == menu.length+1 && p.paymentChoices == menu && p.offerCosts.isEmpty)
    else if p.tag == replyTag then
      match p.offerCosts, s.people[s.owner]? with
      | [q], some victim =>
        let menu := gears victim
        q.source == source && q.target == s.owner && q.turn == s.turn &&
        (Deck.card q.cost).family == 0 && s.discard.contains q.cost &&
        owner s source s.owner && s.actor == s.owner && s.prompt == 2 &&
        !menu.isEmpty && s.count == menu.length+1 && p.paymentChoices == menu
      | _,_ => false
    else p.offerCosts.isEmpty && p.paymentChoices.isEmpty

/-- Exact paid equipment; installed treasure discards its storage before
    the physical selected card. The original hand card has no storage. -/
def gearPrefix (p : Person) (seat id : Nat) : List Routing.Move :=
  let held := p.hand.contains id
  let stored := if !held && Deck.gear id == "treasure" then p.storage else []
  (stored.map fun card => Routing.Move.mk card (6+4*seat) 1 false) ++
    [⟨id,(if held then 3 else 4)+4*seat,1,false⟩]

def inPile (i : Nat) : Int := if i == 0 || i == 1 then 1 else 0
def available (s t : Frame) (start : Nat) : Int :=
  ((s.draw.length+s.discard.length : Nat) : Int) +
    (t.transfers.take start).foldl (fun n m => n + inPile m.dst - inPile m.src) 0

def outcome (s t : Frame) (q : OfferCost) (gear : Option Nat) : Bool :=
  match t.pilot.offerOutcomes with
  | [r] =>
    sameTicket q r && t.pilot.offerCosts.isEmpty && t.pilot.tag != replyTag &&
    match gear with
    | none => r.branch == 2 && r.gear == 0 && r.drawStart == 0 && r.drawEnd == 0 &&
        r.drawAvailable == 0 && r.drawn == 0 && r.hitIndex == 0 &&
        (t.people[q.target]?.any (fun p => p.changes[r.hitIndex]? == some ⟨0,1⟩) ||
          t.intervened (some q.source) q.target 1)
    | some id =>
      s.people[q.target]?.any (fun p =>
        let paidMoves := if s.pilot.paidEquipment != 0 then [] else gearPrefix p q.target id
        let span := (t.transfers.drop r.drawStart).take (r.drawEnd-r.drawStart)
        let avail := available s t r.drawStart
        let drawn := (span.filter (fun m => m.src == 0 && m.dst == 3+4*q.source && !m.bottom)).length
        r.branch == 1 && r.gear == id+1 && r.hitIndex == 0 &&
        t.transfers.take paidMoves.length == paidMoves &&
        r.drawStart >= paidMoves.length && r.drawEnd >= r.drawStart && r.drawEnd <= t.transfers.length &&
        (r.drawAvailable : Int) == avail && r.drawn == (if avail > 0 then 1 else 0) &&
        r.drawn == drawn && span.all (fun m => !m.bottom &&
          (m.src == 1 && m.dst == 0 || m.src == 0 && m.dst == 3+4*q.source)))
  | _ => false

def accepts (s t : Frame) (c : Command) : Bool :=
  let a := s.pilot
  let b := t.pilot
  let ask := a.tag == askTag
  let reply := a.tag == replyTag
  let enteredEnd := t.ticks.any (fun k => k.kind == 2 && k.value == 5)
  let source := t.generals.findIdx Offer.hasGear
  frame s && frame t &&
  (!( !ask && !reply && enteredEnd && owner t source t.owner && t.prompt != 0 && t.people[source]?.any (fun p => !(basic p).isEmpty)) || b.tag == askTag) &&
  (b.tag != askTag || (t.ticks.any (fun k => k.kind == 2 && k.value == 5) && (!(ask || reply) || s.turn != t.turn))) &&
  if a.paidEquipment != 0 then
    if b.paidEquipment != 0 then b.paidEquipment == a.paidEquipment && a.offerCosts == b.offerCosts
    else a.offerCosts.head?.any (fun q => outcome s t q (some (a.paidEquipment-1)))
  else if !ask && !reply then b.tag != replyTag && b.offerCosts.isEmpty && b.offerOutcomes.isEmpty
  else c.kind == 0 && c.choice <= a.paymentChoices.length &&
    if ask then
      match a.paymentChoices[c.choice]? with
      | none => b.tag != replyTag && b.offerCosts.isEmpty && b.offerOutcomes.isEmpty &&
          !(t.transfers.head?.any (fun m => m.src == 3+4*s.actor && m.dst == 1))
      | some id =>
        let q := ticket s s.actor id
        t.transfers.head? == some ⟨id,3+4*s.actor,1,false⟩ &&
        (s.people[s.owner]?.any fun p =>
          if (gears p).isEmpty then outcome s t q none
          else b.tag == replyTag && t.actor == s.owner && t.owner == s.owner &&
            t.turn == s.turn && t.phase == 5 && t.transfers.length == 1 &&
            b.offerCosts == [q] && b.offerOutcomes.isEmpty)
    else match a.offerCosts with
      | [q] =>
        if b.paidEquipment == 0 then outcome s t q a.paymentChoices[c.choice]?
        else a.paymentChoices[c.choice]?.any (fun id => b.paidEquipment == id+1 && a.offerCosts == b.offerCosts &&
          s.people[s.owner]?.any (fun p =>
            let paid := gearPrefix p s.owner id
            t.transfers.take paid.length == paid))
      | _ => false

end OpenSha.EquipmentReply

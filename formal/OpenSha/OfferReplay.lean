import OpenSha.Distribution
import OpenSha.SetReplay

namespace OpenSha.Offer
open Intent Targeting

def seat (i : Nat) := i + 201
def card (i : Nat) := i + 1
def confirm := 301
def launch := 302
def hand (i : Nat) := 3 + 4*i

def bill (t : Frame) (i : Nat) (ids : List Nat) :=
  t.transfers.take ids.length == ids.map (fun id => ⟨id,hand i,1,false⟩)

theorem bill_order {t i ids} (h : bill t i ids) :
    (t.transfers.take ids.length).map Routing.Move.id = ids := by
  simp [bill] at h
  simp [h,Function.comp_def]

def expected (s : Frame) (a : Plan) (w : OfferWindow) : Option (List Nat) := do
  let p ← s.people[w.owner]?
  let stage := w.stage
  let paid := w.paid
  let i := w.target - 1
  guard (p.general == a.version && p.life == 0 && s.prompt == 2 && s.count > 0 &&
    s.actor == (if stage == "reply" then i else w.owner) && decide paid.Nodup)
  if stage == "price" && a.spend == "basic" then
    guard (paid.isEmpty && w.target == s.owner + 1 && w.owner != s.owner && s.phase == 5)
    return (EquipmentReply.basic p).map card ++ [0]
  if stage == "price" || stage == "target" then
    guard (w.target == 0 && offerReady s p a)
    let seats := (offerSeats s w.owner p a).map seat
    if a.spend == "attack" then
      let ids := p.hand.filter fun id => tag (Deck.face id) == 1
      if stage == "price" && paid.isEmpty then return ids.map card ++ [0]
      guard (stage == "target" && paid.length == 1 && paid.all ids.contains)
      return seats ++ [0]
    if a.spend == "hp" then
      guard (stage == "target" && paid.isEmpty)
      return seats ++ [0]
    guard (a.spend == "handSet" && stage == "price")
    let ids := discardableHand s w.owner w.owner
    guard (paid.all ids.contains)
    return (if paid.isEmpty then [] else seats) ++ (ids.filter (!paid.contains ·)).map card ++ [0]
  if stage == "seats" then
    guard (a.timing == "ownerEnd" && w.target == 0 && s.phase == 5 && s.owner == w.owner && !s.flags.contains a.key)
    let seats := offerSeats s w.owner p a
    guard (!seats.isEmpty && paid.all seats.contains)
    return (seats.filter (!paid.contains ·)).map seat ++ (if paid.isEmpty then [] else [confirm]) ++ [0]
  guard (w.target > 0)
  let t ← s.people[i]?
  guard (t.life == 0)
  if stage == "show" then
    guard (a.spend == "show" && paid.isEmpty && !p.hand.isEmpty)
    return p.hand.map card ++ [0]
  if stage == "inspect" then
    guard (a.response == "inspect" && s.owner == w.owner && s.phase == 3 && w.owner != i &&
      s.flags.contains a.key && paid.isEmpty && !t.hand.isEmpty)
    let xs := observation w.owner s.actor (p.life == 0 && t.life == 0) t.hand
    return if xs.any (fun id => Deck.face id == "闪") then [launch] else
      (discardableHand s w.owner i).map card
  guard (stage == "reply" && !paid.isEmpty)
  if a.response == "forceOwned" then
    guard (paid.length == 1 && s.pilot.pangCost == paid.head!+1 && s.owner == w.owner &&
      w.owner != s.actor && s.phase == 3 && tag (Deck.face paid.head!) == 1)
    return (forcedPool t.hand t.equipment).map card
  if a.response == "equipment" then
    guard (paid == s.pilot.yuePending.map YuePending.cost && paid.length == 1)
    return (EquipmentReply.gears t).map card ++ [0]
  guard (a.response == "otherFamily")
  if a.spend == "show" then guard (paid.length == 1 && paid.all p.hand.contains)
  else guard (s.phase == 3 && s.owner == w.owner && s.actor != w.owner && s.flags.contains a.key)
  let groups := paid.map (fun id => (Deck.card id).family)
  let ids := (discardableHand s i i).filter (fun id => otherFamily groups (Deck.card id).family)
  return ids.map card ++ [0]

def program (w : OfferWindow) := book.find? (·.id == w.id)
def valid (s : Frame) (w : OfferWindow) :=
  w.menu.length == s.count && (program w).any fun a => expected s a w == some w.menu

theorem reconstructed {s w} (h : valid s w) :
    w.menu.length = s.count ∧ ∃ a, program w = some a ∧ expected s a w = some w.menu := by
  cases e : program w <;> simp [valid,e] at h ⊢
  exact h

def follow (t : Frame) (a : Plan) (stage : String) (owner target : Nat) (paid : List Nat) :=
  t.pilot.offer?.any fun w => w.id == a.id && w.stage == stage && w.owner == owner &&
    w.target == target && w.paid == paid

theorem follow_bound {t a stage i j ids} (h : follow t a stage i j ids) :
    ∃ w, t.pilot.offer? = some w ∧ w.id = a.id ∧ w.owner = i ∧ w.target = j ∧ w.paid = ids := by
  cases e : t.pilot.offer? <;> simp [follow,e] at h ⊢
  exact ⟨h.1.1.1.1,h.1.1.2,h.1.2,h.2⟩

def draws (t : Frame) (ids : List Nat) :=
  let moves := (t.transfers.filter (fun m => m.src != 1 || m.dst != 0)).take ids.length
  moves.map (fun m => (m.src,m.dst)) == ids.map (fun i => (0,hand i))

def seated (s t : Frame) (w : OfferWindow) (a : Plan) (x : Nat) :=
  if x == 0 || x == confirm then
    (t.turn != s.turn || t.flags.contains a.key) &&
      (t.turn != s.turn || t.pilot.offer?.all (fun v => v.id != w.id))
  else SelectionSet.neutral s t && follow t a "seats" w.owner 0 (w.paid ++ [x-201])

def reply (s t : Frame) (a : Plan) (w : OfferWindow) (x : Nat) : Bool := Id.run do
  let i := w.target-1
  let some p := s.people[w.owner]? | return false
  let some q := t.people[w.owner]? | return false
  let some v := t.people[i]? | return false
  if a.response == "otherFamily" then
    if x > 0 then return bill t i [x-1]
    if a.spend == "show" then
      return decide (p.hp >= (p.cap : Int)) || q.changes.contains ⟨2,1⟩
    let n := min w.paid.length (s.draw.length+s.discard.length)
    return v.edits.contains ⟨7,w.owner⟩ && draws t (List.replicate n i)
  if a.response == "forceOwned" then
    let some r := s.people[i]? | return false
    let charged := EquipmentReply.gearPrefix r i (x-1)
    return t.transfers.take charged.length == charged
  return a.response == "equipment"

def actionStep (s t : Frame) (w : OfferWindow) (a : Plan) (x : Nat) : Bool := Id.run do
  if ! (x > 0) then return t.pilot.offer?.isNone && t.prompt == 3 && SelectionSet.neutral s t
  if x < 201 then
    let stage := if a.spend == "attack" then "target" else "price"
    return SelectionSet.neutral s t && follow t a stage w.owner 0 (w.paid ++ [x-1])
  let i := x-201
  if a.spend == "hp" then
    let some p := t.people[w.owner]? | return false
    let some q := t.people[i]? | return false
    return p.changes.head? == some ⟨1,1⟩ && (t.turn != s.turn || t.flags.contains a.key) &&
      (p.life != 0 || q.life != 0 || q.hand.isEmpty || follow t a "inspect" w.owner (i+1) [] ||
        t.pilot.inspection?.any (fun z => z.actor == w.owner && z.target == i))
  return bill t w.owner w.paid && follow t a "reply" w.owner (i+1) w.paid

def resumed (s t : Frame) (c : Command) : Bool := Id.run do
  let before := s.pilot.inspection?
  let after := t.pilot.inspection?
  if let some w := s.pilot.offer? then
    if w.stage == "inspect" then
      let some z := before | return false
      return after.isNone && z.id == w.id && z.actor == w.owner && z.target+1 == w.target
  if let some v := t.pilot.offer? then
    if v.stage == "inspect" then
      let some z := after | return false
      if z.id != v.id || z.actor != v.owner || z.target+1 != v.target then return false
  let some z := after | return true
  let some a := book.find? (·.id == z.id) | return false
  if !(a.response == "inspect" && z.actor == t.owner && z.turn == t.turn && z.actor != z.target &&
      t.generals[z.actor]? == some a.version && z.target < t.people.length && z.depth > 0 &&
      t.flags.contains a.key) then return false
  if let some x := before then return x == z
  return s.pilot.offer?.any (fun w => w.stage == "target" && w.id == z.id && w.owner == z.actor &&
    w.menu[c.choice]? == some (seat z.target))

def step (s t : Frame) (c : Command) : Bool := Id.run do
  let old := s.pilot.offer?
  let next := t.pilot.offer?
  if !(old.all (valid s) && next.all (valid t) && resumed s t c && Distribution.check s t c) then return false
  if c.kind == 1 then
    if let some a := byKey c.name then
      let some p := s.people[s.actor]? | return false
      return old.isNone && offerReady s p a && SelectionSet.neutral s t &&
        follow t a (if a.spend == "hp" then "target" else "price") s.actor 0 []
  let some w := old | return next.all (fun v =>
    v.stage == "seats" && v.paid.isEmpty || v.stage == "show" ||
    v.stage == "price" && (program v).any (fun a => a.timing == "otherEnd") ||
    v.stage == "inspect" && s.pilot.inspection?.isSome)
  let some a := program w | return false
  let some x := w.menu[c.choice]? | return false
  if c.kind != 0 then return false
  if w.stage == "price" && a.spend == "basic" then
    return next.all (fun v => v.id != w.id || x > 0 && follow t a "reply" w.owner w.target [x-1])
  if w.stage == "seats" then return seated s t w a x
  if w.stage == "price" || w.stage == "target" then return actionStep s t w a x
  if w.stage == "show" then
    if x == 0 then return next.all (fun v => v.id != w.id)
    return follow t a "reply" w.owner w.target [x-1] && t.transfers.isEmpty
  if w.stage == "inspect" then
    if x == launch then return ownerRange a.version a w.owner s.owner t.flags (w.target-1) s.turn
    return bill t (w.target-1) [x-1]
  return w.stage == "reply" && reply s t a w x

def check (s : Frame) : List Entry → Bool
  | [] => true
  | e :: es => step s e.next e.action && check e.next es

theorem accepted_first {s e es} (h : check s (e :: es)) :
    step s e.next e.action ∧ check e.next es := by simpa [check] using h

end OpenSha.Offer

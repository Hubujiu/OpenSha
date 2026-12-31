import OpenSha.Kernel
import OpenSha.StagedBook
import OpenSha.NamedUse

namespace OpenSha.SelectionSet
open Intent

def hand (i : Nat) := 3 + 4*i

def neutral (s t : Frame) :=
  t.turn == s.turn && t.phase == s.phase && t.actor == s.actor && t.flags == s.flags &&
  t.transfers.isEmpty && t.draw == s.draw && t.discard == s.discard && t.resolving == s.resolving &&
  t.people == s.people.map (fun p => {p with changes := [], edits := []})

def selecting (s : Frame) (a : Plan) (w : SetTicket) : Option Menu := do
  let p ← s.people[s.actor]?
  guard (w.stage == "select" && w.id == a.id && w.owner == s.actor && w.count == 0 &&
    s.prompt == 2 && groupReady s p a)
  let m ← menu a ((p.cap : Int)-p.hp).toNat (pricePool s p a) (groupSeats s a) w.cards w.targets
  guard (m.count == s.count)
  return m

-- Removal of a loaded treasure may discard its cargo first. Ignore only
-- that compartment when matching each charged card against the prefix.
def bill (s t : Frame) (i dest : Nat) (cards : List Nat) :=
  s.people[i]?.any fun p =>
    let actual := (t.transfers.filter (fun m => m.src != hand i + 3)).take cards.length
    actual == cards.map (fun id => ⟨id, hand i + (!p.hand.contains id).toNat, dest, false⟩)

theorem bill_order {s t i dest ids} (h : bill s t i dest ids) :
    (((t.transfers.filter (fun m => m.src != hand i + 3)).take ids.length).map Routing.Move.id) = ids := by
  cases h' : s.people[i]? <;> simp [bill,h'] at h
  rw [h]
  simp [Function.comp_def]

def search (s t : Frame) (a : Plan) (w : SetTicket) :=
  let r := rankSum a.modulus (w.cards.map fun i => (Deck.card i).rank)
  let found := s.draw.filter (fun i => (Deck.card i).rank == r)
  let gained := (t.transfers.filter (fun m => m.dst == hand w.owner)).map (·.id)
  if found.isEmpty then gained.isEmpty && t.draw == s.draw
  else match gained with
    | [i] => found.contains i && t.draw == s.draw.erase i
    | _ => false

def resets (t : Frame) (a : Plan) (i : Nat) :=
  t.people[i]?.any fun q =>
    (!a.reset.contains "release" || q.edits.head? == some ⟨1,1⟩ && !q.status.linked) &&
    (!a.reset.contains "faceUp" || !q.status.faceDown)

theorem released {t a i} (ok : resets t a i) (r : "release" ∈ a.reset) :
    ∃ q, t.people[i]? = some q ∧ q.edits.head? = some ⟨1,1⟩ ∧ q.status.linked = false := by
  cases h : t.people[i]? <;> simp [resets,h,r] at ok ⊢
  exact ok.1

theorem turned_up {t a i} (ok : resets t a i) (r : "faceUp" ∈ a.reset) :
    ∃ q, t.people[i]? = some q ∧ q.status.faceDown = false := by
  cases h : t.people[i]? <;> simp [resets,h,r] at ok ⊢
  exact ok.2

def healing (s t : Frame) (a : Plan) (i : Nat) :=
  s.people[i]?.any fun p => t.people[i]?.any fun q =>
    q.changes.any (fun d => d.kind == 2 && d.amount == min a.amount ((p.cap : Int)-p.hp).toNat)

-- A colour-dependent price can kill the payer after healing other seats.
def lethalPrice (t : Frame) (a : Plan) (w : SetTicket) :=
  let n := penalty a (w.cards.map Deck.red)
  n > 0 && t.people[w.owner]?.any fun q =>
    match q.changes.reverse with
    | death :: loss :: _ => death.kind == 4 && loss.kind == 1 && loss.amount == n
    | _ => false

def settlement (s t : Frame) (a : Plan) (w : SetTicket) : Bool := Id.run do
  if a.once then
    if s.turn == t.turn then
      if !t.flags.contains a.key then return false
    else
      let selfDamage := a.effect == "damage" && w.targets.contains w.owner
      if !((selfDamage || lethalPrice t a w) && t.turn > s.turn &&
        t.people[w.owner]?.any (·.life == 2)) then return false
  if !bill s t w.owner 1 w.cards then return false
  if a.modulus > 0 then return search s t a w
  if !w.targets.all (resets t a) then return false
  let seats := order s.people.length w.owner w.targets
  if a.effect == "draw" then
    let required := (seats.flatMap fun i => List.replicate a.amount (hand i)).take (s.draw.length+s.discard.length)
    -- A custom gain listener can pause before the second draw.
    let expected := if s.book.any (·.point == "获得牌后") then required.take 1 else required
    let moves := (t.transfers.filter fun x => x.src == 0).map (·.dst)
    return moves.take expected.length == expected
  if a.effect == "heal" && (t.turn != s.turn || t.prompt == 3) then
    let n := penalty a (w.cards.map Deck.red)
    let some q := t.people[w.owner]? | return false
    return seats.all (healing s t a) &&
      ((n > 0 : Bool) == q.changes.any (fun d => d.kind == 1 && d.amount == a.loss))
  return true

def validOffer (s : Frame) (a : Exchange) (w : SetTicket) : Bool :=
  s.people[w.owner]?.any fun p => s.people[s.owner]?.any fun t =>
    p.general == a.version && has s w.owner p a.key && !s.flags.contains a.key &&
    w.stage == "offer" && w.count == 0 && w.cards.isEmpty && w.targets.isEmpty &&
    s.prompt == 2 && s.count == 2 && s.actor == s.owner && s.phase == 5 &&
    p.life == 0 && t.life == 0 && t.hand.length < a.threshold

def remaining (s : Frame) (a : Exchange) (w : SetTicket) : Option (List Nat) := do
  let p ← s.people[w.owner]?
  let pool := if a.equipped then p.hand ++ p.equipment else p.hand
  guard (w.stage == "return" && p.general == a.version && p.life == 0 && s.phase == 5 &&
    s.actor == w.owner && w.owner != s.owner && s.prompt == 2 && w.targets.isEmpty &&
    s.flags.contains a.key && w.cards.length < w.count && w.count ≤ pool.length &&
    subset w.cards pool && s.count == pool.length - w.cards.length)
  return pool.filter (!w.cards.contains ·)

/-- An enabled last-hand rule can suspend the bill. Only transfers already
    paid from the active hand to the receiver count towards the debt. -/
def deferred (s : Frame) : Option SetTicket := do
  guard (s.phase == 5 && s.actor == s.owner && s.prompt == 2 && s.count == 2 && s.pilot.group?.isNone)
  let donor ← s.people[s.owner]?
  guard (donor.hand.isEmpty && Closing.lossRule s none)
  let gifts := s.transfers.filter (·.src == hand s.owner)
  let first ← gifts.head?
  let i := (first.dst - 3) / 4
  let p ← s.people[i]?
  let a ← exchanges.find? (·.version == p.general)
  guard (i != s.owner && s.flags.contains a.key && p.life == 0 &&
    gifts.all (fun m => m.dst == hand i && !m.bottom) &&
    p.hand.drop (p.hand.length - gifts.length) == gifts.map Routing.Move.id)
  return ⟨a.id,"return",i,gifts.length,[],[]⟩

def resume (s t : Frame) (c : Command) (bill : SetTicket) :=
  c.kind == 0 && c.actor == s.actor && c.choice < s.count && t.turn == s.turn && t.owner == s.owner &&
    t.pilot.group? == some bill &&
    exchanges.any (fun a => a.id == bill.id && (remaining t a bill).isSome)

theorem resume_exact {s t c bill} (ok : resume s t c bill) :
    t.pilot.group? = some bill ∧ t.turn = s.turn ∧ t.owner = s.owner := by
  simp only [resume,Bool.and_eq_true,beq_iff_eq] at ok
  exact ⟨ok.1.2,ok.1.1.1.2,ok.1.1.2⟩

def opening (s t : Frame) (c : Command) (v : SetTicket) : Bool := Id.run do
  if v.stage == "select" then
    let some a := actions.find? (·.id == v.id) | return false
    return (selecting t a v).isSome && ((c.kind == 1 && c.name == a.key) ||
      s.pilot.group?.any fun w => w.stage == "select" && w.id == v.id)
  let some a := exchanges.find? (·.id == v.id) | return false
  if v.stage == "offer" then return validOffer t a v
  return (remaining t a v).isSome && s.pilot.group?.any fun w =>
    w.id == v.id && w.owner == v.owner && w.stage != "select"

def choose (s t : Frame) (c : Command) (a : Plan) (w : SetTicket) : Bool := Id.run do
  let some m := selecting s a w | return false
  let v := t.pilot.group?
  if let some x := m.options[c.choice]? then
    let next := if m.pickingCards then {w with cards := w.cards ++ [x]}
      else {w with targets := w.targets ++ [x]}
    return neutral s t && v == some next
  if c.choice+1 == s.count then return t.prompt == 3 && v.isNone && neutral s t
  return !(v.any (·.stage == "select")) && m.ready && c.choice == m.options.length && settlement s t a w

def repay (s t : Frame) (c : Command) (a : Exchange) (w : SetTicket) : Bool := Id.run do
  let some xs := remaining s a w | return false
  let some x := xs[c.choice]? | return false
  let cards := w.cards ++ [x]
  if cards.length < w.count then
    return neutral s t && t.pilot.group? == some {w with cards := cards}
  return !(t.pilot.group?.any (·.stage == "return")) && cards.length == w.count && bill s t w.owner (hand s.owner) cards

-- RecordReplay verifies the actual interval and hand-size arithmetic.
def closingDraw (s t : Frame) :=
  t.pilot.handSettlements.any fun r =>
    !r.expired && r.start == 0 && r.stop > 0 && r.delta > 0 &&
    r.target == s.owner && r.closing == s.owner && r.turn == s.turn && r.orderTurn < s.turn &&
    s.pilot.handOrders.any (fun o => o.ownDone && o.target == s.owner && o.turn == r.orderTurn)

def exchange (s t : Frame) (c : Command) (a : Exchange) (w : SetTicket) : Bool := Id.run do
  if !validOffer s a w then return false
  let some p := s.people[s.owner]? | return false
  let n := min a.draws (s.draw.length+s.discard.length)
  let moves := t.transfers.filter fun m => !(m.src == 1 && m.dst == 0)
  let draws := (moves.take n).filter fun m => m.src == 0 && m.dst == hand s.owner
  let returning := t.pilot.group?.any (·.stage == "return")
  if c.choice != 0 then return !returning && (draws.isEmpty || closingDraw s t)
  if draws.length != n then return false
  let xs := p.hand ++ draws.map (·.id)
  if w.owner == s.owner || xs.isEmpty then return !returning
  let bill := t.pilot.group?.orElse fun _ => deferred t
  return bill == some ⟨w.id,"return",w.owner,handBill a p.hand.length (s.draw.length+s.discard.length),[],[]⟩ &&
    (moves.drop n).take xs.length == xs.map fun id => ⟨id,hand s.owner,hand w.owner,false⟩

def checkStep (s t : Frame) (c : Command) : Bool := Id.run do
  if let some bill := deferred s then return resume s t c bill
  if let some bill := deferred t then
    let some w := s.pilot.group? | return false
    if !(w.stage == "offer" && c.choice == 0 && w.id == bill.id && w.owner == bill.owner &&
        s.turn == t.turn && s.owner == t.owner) then return false
  if !(t.pilot.group?.all (opening s t c)) then return false
  if c.kind == 1 then
    if let some a := action c.name then
      return s.pilot.group?.isNone && neutral s t && t.pilot.group? == some ⟨a.id,"select",s.actor,0,[],[]⟩ &&
        s.people[s.actor]?.any fun p => groupReady s p a
  let some w := s.pilot.group? | return true
  if c.kind != 0 || c.actor != s.actor || c.choice >= s.count then return false
  if let some a := actions.find? (·.id == w.id) then return choose s t c a w
  let some a := exchanges.find? (·.id == w.id) | return false
  if w.stage == "return" then return repay s t c a w
  return exchange s t c a w

-- A committed use includes an off-turn rescue, borrowed attack or counter.
-- Ordinary replies and recasts never advance the remembered number.
def used (s : Frame) (e : Entry) : Option Nat := do
  let p ← s.people[s.actor]?
  let _ ← rankFor p.general
  return atlasRank (← Kernel.committedCosts s e.next e.action)

def equipmentRankPlan (s : Frame) (i : Nat) : Option RankPlan := do
  let p ← s.people[i]?
  let a ← rankFor p.general
  guard (has s i p a.key)
  return a

-- A grant can commit several cards for a recipient other than the actor.
-- Only fresh gain/payment pairs count. An installation resumed after a
-- weapon response has already paid the card held in processing.
def grantedRank (s t : Frame) (c : Command) : Option Nat := do
  guard (t.pilot.spent && s.turn == t.turn && s.owner == t.owner)
  let a ← s.generals[s.owner]?.bind Staged.equip
  let seats := List.range s.people.length
  let i ← if s.pilot.tag == "muster" then
      (seats.filter fun i => s.people[i]?.any fun p =>
        p.life == 0 && !(Staged.vacancies a.slots p.slots []).isEmpty)[c.choice]?
    else seats.find? fun i => s.pilot.spent && s.people[i]?.any fun p =>
      p.equipment.any (fun id => Deck.face id == "银月枪") &&
      t.transfers.any (fun x => x.src == 2 && x.dst == hand i + 1 && s.resolving.contains x.id)
  let _ ← equipmentRankPlan s i
  let paid ← ((t.transfers.zip t.transfers.tail).filterMap fun (m,use) =>
    if m.src == 2 && m.dst == hand i && Deck.gear m.id != "" &&
      use == ⟨m.id, hand i, 2, false⟩ then some m.id else none).getLast?
  return (Deck.card paid).rank

/-- A cancellation prompt can hold an earned reward above the use. It
    still belongs to the user and still requires this single payment. -/
def heldRankDraw (s t : Frame) (c : Command) : Option DrawTask := do
  let w ← t.pilot.reserve?
  guard (w.stage == "cut" && w.target == s.actor && w.owner == t.actor && w.owner != w.target &&
    t.turn == s.turn && t.owner == s.owner && t.prompt == 2 && t.count == 2)
  let p ← s.people[s.actor]?
  let a ← rankFor p.general
  let some [id] := Kernel.committedCosts s t c | none
  guard (t.resolving.contains id && Reserve.matchesUse w { c with costs := [id] } &&
    (relation a s.atlasRank (Deck.card id).rank).2)
  return ⟨a.id,s.actor,a.draws⟩

def history (s : Frame) (e : Entry) :=
  let t := e.next
  let n := (used s e).getD 0
  let draws := s.people[s.actor]?.any fun p => (rankFor p.general).any fun a =>
    (relation a s.atlasRank n).2
  let drink := e.action.kind == 2 && Targeting.tag (effective e.action) == 3 && repeatDrink s e.action
  let spent := t.modes.any fun m => m == 1 || m == 2 || m == 3 || m == 4
  t.atlasRank == (grantedRank s t e.action).getD ((used s e).getD s.atlasRank) &&
    (!draws || (heldRankDraw s t e.action).isSome || (s.draw.isEmpty && s.discard.isEmpty) ||
      t.transfers.any (fun x => x.src == 0 && x.dst == hand s.actor)) &&
    t.atlasWine == (if spent || t.turn != s.turn then 0 else s.atlasWine + drink.toNat)

def walk (s : Frame) : List Entry → Bool
  | [] => true
  | e :: es => history s e && checkStep s e.next e.action && walk e.next es

def check (s : Frame) (es : List Entry) :=
  s.atlasRank == 0 && s.atlasWine == 0 && s.pilot.group?.isNone && walk s es

theorem accepted_first {s e es} (h : check s (e::es)) :
    history s e ∧ checkStep s e.next e.action := by
  simp only [check,walk,Bool.and_eq_true] at h
  exact h.2.1

end OpenSha.SelectionSet

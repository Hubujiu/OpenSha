import OpenSha.Kernel
import OpenSha.CollectionBook

namespace OpenSha.Collection

def window (s : Frame) := s.pilot.collection?
def menu (s : Frame) := (window s).filter (·.stage != "pending")
def forPlan (s : Frame) (a : Program) := (window s).filter (·.id == a.id)
def live (s : Frame) := s.people.zipIdx.filterMap fun (p,i) => if p.life == 0 then some i else none
def hand (i : Nat) := 3+4*i
def gear (i : Nat) := hand i + 1
def pool (p : Person) := p.hand ++ p.equipment
def family (id : Nat) := Intent.family (Deck.face id)

def targets (s : Frame) :=
  match s.people[s.owner]? with
  | none => []
  | some p => (List.range s.people.length).filter fun (i : Nat) =>
    i != s.owner && (s.people[i]?).any fun (q : Person) => q.life == 0 &&
      !Intent.blockedBySkill s i q 7 "决斗" q.hand.length && Intent.threatensAfter s s.owner i p q []

def validSeat (s : Frame) (p : Person) (i : Nat) :=
  (p.heldExempt?.all fun xs => (visits p.general).any fun a => i == s.owner && !xs.isEmpty &&
    decide xs.Nodup && xs.all fun id => p.hand.contains id && receives a (Deck.card id).suit) &&
  (p.equipmentExits?.all fun n => (discount p.general).any fun a => 0 < n && n ≤ a.base)

def deferred (s : Frame) (w : CollectionWindow) (p : Person) :=
  w.cost == 0 && w.selected.isEmpty && w.choices.isEmpty &&
    s.pilot.reward?.any (fun r => r.stage == "aid" && r.owner == s.actor) &&
    s.people[s.actor]?.any Person.aiding && p.changes.any (fun d => d.kind == 2 && 0 < d.amount) &&
    s.transfers.any (fun m => m.src == gear w.owner && m.dst == 1 && Deck.face m.id == "白银狮子")

theorem deferred_payment {s w p} (ok : deferred s w p) :
    (∃ d ∈ p.changes, d.kind = 2 ∧ 0 < d.amount) ∧
    ∃ m ∈ s.transfers, m.src = gear w.owner ∧ m.dst = 1 ∧ Deck.face m.id = "白银狮子" := by
  simp [deferred,and_assoc] at ok
  exact ok.2.2.2.2.2

def valid (s : Frame) : Bool := Id.run do
  if !s.people.zipIdx.all (fun (p,i) => validSeat s p i) then return false
  let some w := window s | return true
  let some a := lookup w.id | return false
  let some p := s.people[w.owner]? | return false
  if w.owner != s.owner || a.version != p.general || p.life != 0 || !Intent.has s w.owner p a.key ||
      s.prompt != 2 || !decide w.choices.Nodup || !decide w.seats.Nodup then return false
  if a.kind == "visit" then
    if s.phase != 0 || w.cost != 0 || !w.selected.isEmpty ||
      w.seats.any (fun i => i == w.owner || s.people[i]?.isNone) then return false
    if w.stage == "start" then
      return s.actor == s.owner && w.seats.isEmpty && s.count == w.choices.length+1 &&
        w.choices.length > 1 && w.choices == live s
    if w.stage == "pending" then return !w.seats.isEmpty && w.choices.isEmpty
    let some q := s.people[s.actor]? | return false
    return w.stage == "show" && w.seats.head? == some s.actor && q.life == 0 &&
      s.count > 0 && w.choices.length == s.count && w.choices == q.hand
  if s.phase != 3 || !s.flags.contains a.key || !w.seats.isEmpty then return false
  if w.stage == "pending" then return deferred s w p
  if s.owner != s.actor then return false
  if w.stage == "target" then
    return w.cost == 0 && w.selected.isEmpty && s.count == w.choices.length+1 && !w.choices.isEmpty &&
      s.followUps == List.range w.choices.length && w.choices == targets s
  return w.stage == "pay" && s.count == w.choices.length && w.cost > w.selected.length &&
    w.cost == price a p.equipmentExits (pool p).length && decide w.selected.Nodup &&
    w.selected.all (pool p).contains && w.choices == (pool p).filter (!w.selected.contains ·)

def note (a : Program) (actor : Nat) (branch : String) (seats cards : List Nat) : CollectionNote :=
  ⟨a.id,actor,0,branch,seats,cards⟩

def stage (w : Option CollectionWindow) := w.map CollectionWindow.stage
def seatReady (s : Frame) (i : Nat) := s.people[i]?.any (fun p => p.life == 0 && !p.hand.isEmpty)
def trackVisit (s t : Frame) (c : Command) (a : Program) : Option (List CollectionNote) := do
  let w := forPlan s a
  let n := forPlan t a
  let h := t.generals.idxOf a.version
  if h ≥ t.people.length then
    guard (w.isNone && n.isNone)
    return []
  let p ← s.people[h]?
  let q ← t.people[h]?
  let mut rest := []
  let mut gain : Option Nat := none
  let mut notes := []
  if let some v := w then
    if v.stage == "start" then
      if let some first := v.choices[c.choice]? then
        notes := [note a h a.cue [first] []]
        rest := visit a (live s) h first
    else if v.stage == "show" then
      let giver ← s.people[s.actor]?
      let id ← reveal giver.hand c.choice
      let take := receives a (Deck.card id).suit
      guard (t.transfers.head? == some ⟨id,hand s.actor,if take then hand h else 1,false⟩)
      if take then gain := some id
      rest := v.seats.drop 1
    else rest := v.seats
  let remaining := rest.dropWhile (fun i => !seatReady s i)
  if stage n == some "pending" then
    guard (t.turn == s.turn && n.any (·.seats == rest))
  else if t.turn == s.turn && t.phase == 0 then
    guard ((stage n == some "show") == !remaining.isEmpty &&
      (remaining.isEmpty || n.any (·.seats == remaining)))
  else
    guard ((t.result != 0 || remaining.isEmpty) && (stage n != some "show" || t.turn != s.turn))
  guard (w.isNone || stage n != some "start" || t.turn != s.turn)
  let kept := t.transfers.zipIdx.foldl (fun cards (m,i) =>
    let xs := if m.src == hand h && m.dst != m.src then removeHeld cards m.id else cards
    if i == 0 then xs ++ gain.toList else xs) p.heldExempt
  guard (q.heldExempt == if s.turn == t.turn then kept else [])
  return notes

def trackDiscount (s t : Frame) (c : Command) (a : Program) : Option (List CollectionNote) := do
  let w := forPlan s a
  let n := forPlan t a
  let i := t.generals.idxOf a.version
  let activate := c.kind == 1 && c.name == a.key
  if i ≥ t.people.length then
    guard (!activate && w.isNone && n.isNone && !t.flags.contains a.key && !t.flags.contains (flag a))
    return []
  let p ← s.people[i]?
  let q ← t.people[i]?
  let exits := (t.transfers.filter (fun m => m.src == gear i && m.dst != m.src)).length
  guard (q.equipmentExits == credit a p.equipmentExits exits)
  guard (t.flags.contains a.key == (t.turn == s.turn && (s.flags.contains a.key || activate)))
  let mut paid : Option (List Nat) := none
  let mut notes := []
  if activate then
    guard (w.isNone && s.actor == i && s.owner == i && s.phase == 3 && !s.flags.contains a.key &&
      Intent.has s i p a.key)
    let count := min a.draw (s.draw.length + s.discard.length)
    let draws := t.transfers.filter (fun m => m.src == 0 && m.dst == hand i)
    guard ((draws.length == count || t.result != 0) && !draws.any Routing.Move.bottom)
    notes := [note a i a.cue [] []]
    let required := price a p.equipmentExits ((pool p).length + count)
    if required == 0 then paid := some []
    else guard (n.any fun v => v.stage == "pay" && v.cost == required && v.selected.isEmpty)
  else if stage w == some "pay" then
    let some v := w | none
    let id ← v.choices[c.choice]?
    let ids := v.selected ++ [id]
    if ids.length < v.cost then
      guard (n.any fun u => u.stage == "pay" && t.turn == s.turn && t.transfers.isEmpty &&
        u.cost == v.cost && u.selected == ids)
    else
      let moves := t.transfers.filter (fun m => m.dst == 1 && (m.src == hand i || m.src == gear i))
      let route := ids.map fun k => Routing.Move.mk k (if p.hand.contains k then hand i else gear i) 1 false
      guard (stage n != some "pay" && moves == route)
      paid := some ids
  else guard (stage n != some "pay")
  let reward := paid.map fun cards => outcome a (cards.map family)
  if let some (_,_,branch) := reward then
    notes := notes ++ [note a i branch [] (paid.getD [])]
  guard (t.flags.contains (flag a) == (s.turn == t.turn &&
    (s.flags.contains (flag a) || reward.any fun r => r.2.1)))
  let issued := reward.any fun r => r.1
  let owed := issued || stage w == some "pending"
  let waiting := issued && t.pilot.reward?.any (·.stage == "aid")
  guard (!owed || (s.turn == t.turn && i == t.owner && t.result == 0))
  guard ((stage n == some "pending") == waiting)
  guard ((stage n == some "target") == (owed && !waiting && !(targets t).isEmpty))
  if stage w == some "target" then
    let some v := w | none
    let target := offered v.choices c.choice
    guard (t.modes.contains 3 == target.isSome)
    if let some j := target then notes := notes ++ [note a i "" [j] []]
  return notes

def expected (s t : Frame) (c : Command) : Option (List CollectionNote) := do
  let rows ← book.mapM fun a => if a.kind == "visit" then trackVisit s t c a else trackDiscount s t c a
  return rows.flatten

def receipts : Nat → List CollectionNote → List CollectionNote → Bool
  | _, [], [] => true
  | last, x::xs, y::ys => y.seq > last && x == { y with seq := 0 } && receipts y.seq xs ys
  | _, _, _ => false

theorem receipts_count {last : Nat} {xs ys : List CollectionNote} (h : receipts last xs ys) :
    xs.length = ys.length := by
  induction xs generalizing ys last with
  | nil => cases ys <;> simp_all [receipts]
  | cons x xs ih =>
    cases ys with
    | nil => simp [receipts] at h
    | cons y ys =>
      have ok := (Bool.and_eq_true _ _ |>.mp h).2
      exact congrArg Nat.succ (ih ok)

def resolved (s : Frame) (e : Entry) :=
  (expected s e.next e.action).any fun rows => receipts 0 rows e.next.pilot.collectionNotes

def step (s : Frame) (e : Entry) :=
  valid s && valid e.next &&
    ((menu s).isNone || (e.action.kind == 0 && e.action.actor == s.actor && e.action.choice < s.count)) &&
    resolved s e

def walk (s : Frame) : List Entry → Bool
  | [] => true
  | e::es => step s e && walk e.next es

def check (s : Frame) (es : List Entry) :=
  (window s).isNone && s.pilot.collectionNotes?.isNone &&
    s.people.all (fun p => p.heldExempt?.isNone && p.equipmentExits?.isNone) && walk s es

theorem first_step {s : Frame} {e : Entry} {es : List Entry} (h : walk s (e::es)) :
    step s e ∧ walk e.next es := by simpa [walk] using h

theorem step_receipts {s : Frame} {e : Entry} (h : step s e) :
    resolved s e := (Bool.and_eq_true _ _ |>.mp h).2

end OpenSha.Collection

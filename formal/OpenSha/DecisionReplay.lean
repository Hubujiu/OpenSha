import OpenSha.Kernel
import OpenSha.DecisionBook

namespace OpenSha.Decision

def program (s : Frame) := s.generals[s.owner]?.bind matrix
def menu (s : Frame) := s.pilot.decision?
def claims (s : Frame) := s.pilot.claims?.getD []
def consumed (s : Frame) := s.pilot.consumed?.getD []
def hand (i : Nat) := 3 + 4*i
def empty (t : Frame) := (menu t).isNone && t.decisionBranch == ""
def targets (s : Frame) := s.people.zipIdx.filterMap fun (p,i) =>
  if i != s.owner && p.life == 0 then some (i+1) else none
def choices (q : Person) := sources (!q.hand.isEmpty) q.equipment q.delays

def valid (s : Frame) : Bool := Id.run do
  let some w := menu s | return true
  let some a := program s | return false
  let some p := s.people[s.owner]? | return false
  let some q := s.people[w.target]? | return false
  let some actor := s.people[w.actor]? | return false
  if w.id != a.id || s.phase != 3 || s.prompt != 2 || w.choices.isEmpty || w.choices.length != s.count ||
    !decide w.choices.Nodup || actor.life != 0 then return false
  if w.stage == "pay" then
    let pool := actor.hand ++ actor.equipment
    return w.actor == s.actor && w.actor != w.target && (w.actor == s.owner || w.target == s.owner) &&
      s.flags.contains a.key && w.row == 0 && w.column == 0 && w.count > w.cards.length &&
      w.count ≤ pool.length && decide w.cards.Nodup && w.cards.all pool.contains &&
      w.choices == pool.filter (fun i => !w.cards.contains i)
  if !Intent.has s s.owner p a.key || w.actor != s.owner || s.flags.contains a.key ||
    w.count != 0 || !w.cards.isEmpty || s.actor != (if w.stage == "reply" then w.target else w.actor) then
    return false
  if w.stage == "target" then
    return w.row == 0 && w.column == 0 && w.target == 0 && w.choices == targets s ++ [0]
  if w.actor == w.target || q.life != 0 then return false
  if w.stage == "order" then
    return w.row == 0 && w.column == 0 && w.choices == List.range' 1 a.rows ++ [0]
  if w.row == 0 || w.row > a.rows then return false
  if w.stage == "reply" then return w.column == 0 && w.choices == answers a w.row
  return w.stage == "take" && w.column > 0 && w.choices == choices q &&
    (selected a (w.row-1) (w.column-1)).any (·.kind == "obtain")

def quiet (s t : Frame) :=
  t.people == s.people.map (fun p => {p with changes := [], edits := []}) &&
    t.owner == s.owner && t.turn == s.turn && t.phase == s.phase && t.transfers.isEmpty &&
    t.flags == s.flags && t.decisionBranch == ""

def advancing (s t : Frame) (a : Program) (stage : String) :=
  quiet s t && (menu t).any (fun w => w.id == a.id && w.stage == stage && w.actor == s.owner)

def drawVisits (s t : Frame) : List Nat := Id.run do
  let mut owner := s.owner
  let mut dead := s.people.zipIdx.filterMap fun (p,i) => if p.life == 2 then some i else none
  let mut turned := t.people.zipIdx.flatMap fun (p,i) =>
    p.edits.filterMap (fun c => if c.kind == 2 then some i else none)
  let mut visits := []
  for tick in t.ticks do
    if tick.kind == 0 || tick.kind == 1 then owner := tick.value
    if tick.kind == 4 then dead := tick.value :: dead
    if tick.kind == 2 && tick.value == 2 && !dead.contains owner then
      if turned.contains owner then turned := turned.erase owner
      else visits := owner :: visits
  return visits.reverse

def drawStep (s t : Frame) (add : Option Nat) : Bool := Id.run do
  let mut pending := (add.map (defer (claims s))).getD (claims s)
  if pending.isEmpty then return (consumed t).isEmpty && (claims t).isEmpty
  let mut used := []
  for i in drawVisits s t do
    if pending.contains i then
      used := i :: used
      pending := consume pending i
  return used.reverse == consumed t && pending == claims t

def issued (s : Frame) (c : Command) : Option (List Nat) := do
  let w ← menu s
  guard (w.stage == "reply")
  let a ← program s
  let cell ← selected a (w.row-1) c.choice
  guard (cell.kind == "damage")
  let (target,source) := route cell s.owner w.target
  return [target,(source.map Nat.succ).getD 0,cell.amount,s.owner,cell.draw]

def payment (s t : Frame) (w : DecisionMenu) (id : Nat) : Bool := Id.run do
  let cards := w.cards ++ [id]
  if cards.length < w.count then
    return quiet s t && (menu t).any fun v =>
      v.stage == "pay" && v.id == w.id && v.actor == w.actor && v.target == w.target &&
      v.count == w.count && v.cards == cards
  let some p := s.people[w.actor]? | return false
  let ms := t.transfers.filter (fun m => m.src != hand w.actor + 3)
  let paid := cards.map fun i =>
    Routing.Move.mk i (if p.hand.contains i then hand w.actor else hand w.actor + 1) (hand w.target) false
  return empty t && ms.take paid.length == paid

def due (t : Frame) (a : Program) (payer receiver amount : Nat) :=
  if amount == 0 then (menu t).isNone else
  (menu t).any fun w => w.stage == "pay" && w.id == a.id && w.actor == payer && w.target == receiver &&
    w.cards.isEmpty && w.count == amount

def obtained (s t : Frame) (target code : Nat) (p : Person) :=
  (t.transfers.find? (fun x => x.src != hand target + 3)).any fun x =>
    x.dst == hand s.owner && !x.bottom &&
      if code == 0 then x.src == hand target && p.hand.contains x.id else
      x.id + 1 == code && x.src == hand target + (if p.equipment.contains x.id then 1 else 2)

def settle (s t : Frame) (a : Program) (w : DecisionMenu) (code : Nat) : Bool := Id.run do
  let some q := s.people[w.target]? | return false
  let column := if w.stage == "reply" then code else w.column
  let some cell := selected a (w.row-1) (column-1) | return false
  if w.stage == "reply" && cell.kind == "obtain" && !(choices q).isEmpty then
    return advancing s t a "take" && drawStep s t none && (menu t).any (fun v =>
      v.target == w.target && v.row == w.row && v.column == column)
  let owned := q.hand.length + q.equipment.length
  if t.decisionTarget != w.target || (s.turn == t.turn && !t.flags.contains a.key) ||
    t.decisionBranch != branch cell owned then return false
  if cell.kind == "give" then
    let count := price cell owned
    return due t a w.target s.owner count && drawStep s t (if count == 0 then some w.target else none)
  if !drawStep s t none then return false
  if cell.kind == "damage" then return (menu t).isNone
  if w.stage == "take" && !obtained s t w.target code q then return false
  let some p := t.people[s.owner]? | return false
  return due t a s.owner w.target (price cell (p.hand.length+p.equipment.length))

def step (s : Frame) (e : Entry) : Bool := Id.run do
  let t := e.next
  let c := e.action
  if !valid s || !valid t || t.pilot.issued? != issued s c ||
    (t.decisionBranch == "" && t.decisionTarget != 0) then return false
  let some w := menu s | do
    if !drawStep s t none then return false
    if c.kind != 1 || !book.any (fun a => a.kind == "matrix" && a.key == c.name) then return empty t
    let some a := program s | return false
    return a.key == c.name && !(targets s).isEmpty && advancing s t a "target"
  let some a := program s | return false
  let some code := w.choices[c.choice]? | return false
  if c.kind != 0 || c.actor != s.actor then return false
  if w.stage == "pay" then return payment s t w code && drawStep s t none
  if w.stage == "target" || w.stage == "order" then
    if !drawStep s t none then return false
    if code == 0 then return quiet s t && (menu t).isNone && t.actor == s.owner && t.prompt == 3
    let some v := menu t | return false
    if w.stage == "target" then return advancing s t a "order" && v.target + 1 == code
    return advancing s t a "reply" && v.target == w.target && v.row == code
  return settle s t a w code

def walk (s : Frame) : List Entry → Bool
  | [] => true
  | e :: es => step s e && walk e.next es
def check (s : Frame) (es : List Entry) :=
  empty s && s.pilot.issued?.isNone && s.decisionTarget == 0 && (claims s).isEmpty && (consumed s).isEmpty && walk s es

theorem accepted_first {s : Frame} {e : Entry} {es : List Entry} (h : walk s (e :: es)) :
    step s e ∧ walk e.next es := by simpa [walk] using h

theorem payment_exact {s t : Frame} {w : DecisionMenu} {id : Nat}
    (incomplete : (w.cards ++ [id]).length < w.count) (h : payment s t w id) :
    quiet s t ∧ (menu t).any (fun v => v.stage == "pay" && v.id == w.id && v.actor == w.actor &&
      v.target == w.target && v.count == w.count && v.cards == w.cards ++ [id]) := by
  simp only [payment,incomplete,if_true,Id.run,pure,Bool.and_eq_true] at h
  exact h

end OpenSha.Decision

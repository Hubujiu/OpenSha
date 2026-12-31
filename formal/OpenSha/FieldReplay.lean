import OpenSha.SetReplay

namespace OpenSha.Field

def card (id : Nat) := [id+1]
def boardOf (p : Person) := p.equipment ++ p.delays
def rest (ids reserved : List Nat) := (ids.filter fun n => !reserved.contains n).map card

def costs (s : Frame) (p : Person) (a : Unlock) : List (List Nat) :=
  let seats := s.people.zipIdx.filter (fun x => x.1.life == 0)
  if a.board then seats.flatMap fun (t,j) =>
    (boardOf t).flatMap fun n => p.fields.map (fun k => [k+1,j+1,n+1])
  else p.fields.flatMap fun n => seats.map fun (_,j) => [n+1,j+1,0]

def collectMenu (s : Frame) (p : Person) (w : FieldWindow) (a : Store) : Option (List (List Nat)) := do
  let stage := w.stage
  if stage == "store" && a.listen == "evade" then return [[1],[]]
  if stage == "reduce" && a.window == "otherPlay" && s.phase == 3 &&
      s.actor != s.owner && !p.fields.isEmpty then return p.fields.map card ++ [[]]
  if stage == "sample" && a.listen == "playUse" && s.phase == 3 && s.actor == s.owner then
    return s.people.zipIdx.filterMap fun (t,j) =>
      if j != s.actor && t.life == 0 && !(t.hand ++ t.equipment).isEmpty then some (card j) else none
  if a.listen == "damagePoint" then
    if stage == "accept" then return [[1],[]]
    if stage == "deposit" then return p.hand.map card
  guard (stage == "select" && a.listen == "afterDamage")
  let pool := p.hand ++ p.equipment
  guard (w.given.length < min w.bound pool.length && selection pool w.given w.bound)
  return rest pool w.given ++ (if w.given.isEmpty then [] else [[0]]) ++ [[]]

def unlockMenu (s : Frame) (p : Person) (w : FieldWindow) (a : Unlock) : Option (List (List Nat)) := do
  guard (s.actor == s.owner && a.id == w.id)
  if w.stage == "grant" then
    guard (s.phase == 3 && allowed a p.fields.length p.awakened s.flags
      (s.people.any fun t => t.life == 0 && !(boardOf t).isEmpty))
    return costs s p a ++ [[]]
  guard (!p.awakened && s.phase == 0 && eligible a p.fields.length (s.people.filter (·.life == 2)).length)
  if w.stage == "reward" && !a.swap then return if p.hp < p.cap then [[1],[2]] else [[1]]
  let xs := w.given
  let ys := w.taken
  guard (w.stage == "exchange" && a.swap && xs.all p.hand.contains && ys.all p.fields.contains)
  if xs.length == ys.length + 1 then return rest p.fields ys
  guard (xs.length == ys.length)
  return (if xs.length < p.fields.length then rest p.hand xs else []) ++ [[0]]

def expected (s : Frame) (w : FieldWindow) : Option (List (List Nat)) := do
  let p ← s.people[s.actor]?
  guard (s.prompt == 2 && s.count > 0 && p.life == 0 && decide (w.given ++ w.taken).Nodup &&
    (w.stage == "select" || w.bound == 0) &&
    (w.stage == "exchange" || w.taken.isEmpty && (w.stage == "select" || w.given.isEmpty)))
  if let some a := store p.general then
    if a.id == w.id then return ← collectMenu s p w a
  let a ← unlock p.general
  unlockMenu s p w a

def valid (s : Frame) (w : FieldWindow) :=
  s.count == w.menu.length && expected s w == some w.menu

theorem reconstructed {s w} (h : valid s w) :
    s.count = w.menu.length ∧ expected s w = some w.menu := by simpa [valid] using h

def moved (t : Frame) (id src dst : Nat) := t.transfers.contains ⟨id,src,dst,false⟩
def ids (t : Frame) (src dst : Nat) :=
  (t.transfers.filter (fun m => m.src == src && m.dst == dst)).map Routing.Move.id
def hand (i : Nat) := 3+4*i
def pile (i : Nat) := 43+i
def drawn (s t : Frame) (i n paid : Nat) :=
  let count := min (s.draw.length + s.discard.length + paid) n
  let moves := ((t.transfers.drop paid).filter (fun m => m.src != 1 || m.dst != 0)).take count
  moves.length == count && moves.all (fun m => m.src == 0 && m.dst == hand i && !m.bottom)

def stay (s t : Frame) (w : FieldWindow) (xs ys : List Nat) :=
  SelectionSet.neutral s t && t.pilot.field?.any fun v =>
    v.id == w.id && v.stage == w.stage && v.bound == w.bound && v.given == xs && v.taken == ys

def depositNext (t : Frame) (w : FieldWindow) :=
  t.pilot.field?.any (fun v => v.id == w.id && v.stage == "deposit")

def decline (s t : Frame) (p q : Person) (w : FieldWindow) :=
  if w.stage == "grant" then SelectionSet.neutral s t && t.owner == s.actor && t.pilot.field?.isNone
  else if w.stage == "reduce" then !(p.fields.any fun id => moved t id (pile s.actor) 1 && q.life != 2)
  else if w.stage == "accept" then !depositNext t w
  else (ids t 2 (pile s.actor)).isEmpty

def grantStep (s t : Frame) (a : Unlock) (id j z : Nat) :=
  let paid := if a.direct then moved t id (pile s.actor) 1
    else moved t id (pile s.actor) 2 && moved t id 2 1
  paid && if z != 0 then moved t (z-1) (4+4*j) 1 || moved t (z-1) (5+4*j) 1
  else (t.turn != s.turn || !a.once || t.flags.contains a.grant) &&
    !a.board && drawn s t j a.cards (if a.direct then 1 else 2)

def settle (s t : Frame) (p q : Person) (w : FieldWindow) (choice : List Nat) : Bool := Id.run do
  let i := s.actor
  let stage := w.stage
  let xs := w.given
  let ys := w.taken
  let added := ids t 2 (pile i)
  let some x := choice.head? | return decline s t p q w
  let id := x-1
  if stage == "store" then return added.length == 1 && added.all (fun n => moved t n 0 2)
  if stage == "reduce" then
    let some a := store p.general | return false
    return a.window == "otherPlay" && moved t id (pile i) 1 && (s.turn != t.turn || t.flags.contains a.flag)
  if stage == "sample" then
    return added.length == 1 && added.all (fun n => moved t n (hand id) 2 || moved t n (4+4*id) 2)
  if stage == "accept" then
    let some a := store p.general | return false
    if s.pilot.silenced.contains i then return !(depositNext t w)
    if p.hand.isEmpty && s.draw.isEmpty && s.discard.isEmpty then return q.hand.isEmpty
    return depositNext t w && t.actor == i && drawn s t i a.rate 0
  if stage == "deposit" then return added == [id] && moved t id (hand i) 2
  if stage == "select" then
    let chosen := if x == 0 then xs else xs ++ [id]
    if x > 0 && chosen.length < min w.bound (p.hand.length+p.equipment.length) then
      return stay s t w chosen []
    return added == chosen && chosen.all fun n => moved t n (hand i) 2 || moved t n (4+4*i) 2
  let some a := unlock p.general | return false
  if stage == "reward" then
    let some d := q.changes.head? | return false
    return !a.swap && q.awakened && if x == 2 then
      d.kind == 2 && d.amount == min a.heal (p.cap-p.hp).toNat
    else d.kind == 3 && d.amount == a.cost && drawn s t i a.draw 0
  if stage == "exchange" then
    if x > 0 then
      if xs.length == ys.length then return stay s t w (xs ++ [id]) ys
      return stay s t w xs (ys ++ [id])
    return q.awakened && exchange p.fields p.hand xs ys && added == xs && ids t (pile i) 2 == ys
  let [n,y,z] := choice | return false
  return stage == "grant" && grantStep s t a (n-1) (y-1) z

def step (s t : Frame) (c : Command) : Bool := Id.run do
  let next := t.pilot.field?
  if !(next.all (valid t)) then return false
  if let some v := next then
    if v.stage == "deposit" && !(s.pilot.field?.any fun w =>
        w.stage == "accept" && w.id == v.id && t.actor == s.actor) then return false
    if v.stage == "grant" && !(c.kind == 1 && (byGrant c.name).any (·.id == v.id)) then return false
    if (!v.given.isEmpty || !v.taken.isEmpty) && !(s.pilot.field?.any fun w =>
        w.id == v.id && w.stage == v.stage && t.actor == s.actor) then return false
  let some w := s.pilot.field? | do
    if c.kind == 1 then
      if let some a := byGrant c.name then
        return SelectionSet.neutral s t && next.any (fun v => v.stage == "grant" && v.id == a.id)
    return (s.people.zip t.people).all fun (p,q) =>
      (p.awakened || !q.awakened) && (store p.general).all fun a =>
        q.fields.all p.fields.contains &&
          (q.life == 2 || a.window == "prepare" || q.fields.length == p.fields.length)
  let some p := s.people[s.actor]? | return false
  let some q := t.people[s.actor]? | return false
  let some choice := w.menu[c.choice]? | return false
  return valid s w && c.kind == 0 && c.actor == s.actor && settle s t p q w choice

def check (s : Frame) : List Entry → Bool
  | [] => true
  | e :: es => step s e.next e.action && check e.next es

theorem accepted_first {s e es} (h : check s (e :: es)) :
    step s e.next e.action ∧ check e.next es := by simpa [check] using h

end OpenSha.Field

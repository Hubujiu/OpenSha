import OpenSha.ReactionReplay

namespace OpenSha.Reserve

def recorded (s : Frame) := s.pilot.namedCards?.getD []
def polar (s : Frame) := s.pilot.polarity?.getD []
def watched (s : Frame) := s.pilot.pledges?.getD []
def code (n : Nat) := [n+1]
def names := ((Deck.rows.filter (·.family != 3)).map (·.name)).eraseDups
def available (s : Frame) (owner : Nat) :=
  (List.range names.length).filterMap fun n =>
    if (recorded s).any (fun r => r[0]? == some owner && r[2]? == some (n+1)) then none else some (code n)

def owned (p : Person) := p.hand ++ p.equipment

def quoteFor (s : Frame) (w : ReserveWindow) (a : Plan) (p t : Person) :=
  let allowed := p.hand.filter (fun id => Reaction.canDiscard s w.owner (some id))
  let (draw,price) := boundedQuote (a.batch && s.ruleEdition == 1) a.bound a.gap p.hand.length t.hand.length allowed.length
  (draw,price,if draw > 0 then [] else allowed)

def candidates (s : Frame) (a : Plan) (actor : Nat) :=
  extreme (s.people.map fun t => if t.life == 0 then some t.hand.length else none) a.greatest a.other actor

def namedMenu (s : Frame) (w : ReserveWindow) (p : Person) : Option (List (List Nat)) := do
  let i := w.owner
  if w.stage == "cut" then
    let [card] := w.selected | none
    guard (i != s.owner && w.target != i && p.fields.contains card && (recorded s).contains [i,card,w.ref])
    return [[1],[]]
  guard (s.phase == 5 && s.owner == i && !(owned p).isEmpty && w.target == 0)
  let list := available s i
  if w.stage == "name" then return list ++ [[]]
  guard (w.stage == "seal" && list.contains [w.ref])
  return (owned p).map code ++ [[]]

def priceMenu (s : Frame) (w : ReserveWindow) (a : Plan) (p t : Person) : Option (List (List Nat)) := do
  guard (w.stage == "price" && w.count > 0 && t.life == 0)
  let (draw,price,cards) := quoteFor s w a p t
  guard ((draw > 0 || price > 0) && w.selected.all cards.contains &&
    w.selected.eraseDups == w.selected && (w.selected.isEmpty || w.selected.length < cards.length))
  let left := cards.filter (!w.selected.contains ·)
  return left.map code ++ (if w.selected.length >= price then [[0]] else []) ++ [[]]

def publicMenu (s : Frame) (w : ReserveWindow) (a : Plan) (p t : Person) : Option (List (List Nat)) := do
  if w.stage == "post" then
    guard (w.target == 0 && w.owner == s.owner && s.phase == 3 && !s.flags.contains a.key &&
      s.people.all (·.escrow.isEmpty) && !(post (owned p) (fun id => (Deck.card id).suit) a.suit).isEmpty)
    let valid := s.people.zipIdx.filter fun (q,j) => q.life == 0 && w.owner != j
    return valid.map (fun x => code x.2) ++ [[]]
  guard (w.stage == "claim" && w.target != w.owner &&
    eligible w.target w.target (w.ref == 1) w.count (t.life == 0 && s.people[s.actor]?.any (·.life == 0)))
  return t.escrow.map code ++ [[]]

def alternateMenu (s : Frame) (w : ReserveWindow) (a : Plan) (p t : Person) : Option (List (List Nat)) := do
  if w.stage == "fill" then
    guard (t.life == 2)
    let valid := s.people.zipIdx.filter fun (q,_) => q.life == 0 && q.hand.length < a.bound
    return valid.map (fun x => code x.2) ++ [[]]
  let cards := (owned p).filter fun id => Intent.gateFor s w.owner "@canGift" (Deck.face id)
  let active := w.stage == "send"
  guard (!cards.isEmpty && alternate ((polar s).contains w.owner) active (s.flags.contains a.key))
  if active then
    guard (s.phase == 3 && s.owner == w.owner && w.target == 0)
    let seats := (candidates s a w.owner).filter (· != w.owner)
    return (seats.flatMap fun n => cards.map fun card => [n+1,card+1]) ++ [[]]
  guard (t.life == 0 && w.owner != w.target)
  if w.stage == "show" then return [[1],[]]
  guard (w.stage == "return")
  return cards.map code

def expected (s : Frame) (w : ReserveWindow) : Option (List (List Nat)) := do
  let p ← s.people[w.owner]?
  let t ← s.people[w.target]?
  let a ← byId w.id
  guard (s.prompt == 2 && p.life == 0 && p.general == a.version && Intent.has s w.owner p a.key &&
    (if w.stage == "reply" then w.target == s.actor else w.stage == "claim" || w.owner == s.actor) &&
    (["price","cut"].contains w.stage || w.selected.isEmpty) &&
    (["price","claim","consent","reply","inspect"].contains w.stage || w.count == 0) &&
    (["seal","cut","claim"].contains w.stage || w.ref == 0))
  match a.point with
  | "closing" => namedMenu s w p
  | "afterDamage" => priceMenu s w a p t
  | "beforeHit" =>
    guard (t.life == 0 && w.owner != w.target && w.count > 0)
    match w.stage with
    | "consent" => return [[1],[]]
    | "reply" => return [[1],[2]]
    | "inspect" => return [[1]]
    | _ => none
  | "playStart" => publicMenu s w a p t
  | "targeted" =>
    guard (w.stage == "rank" && w.owner != w.target)
    return (candidates s a w.owner).map code ++ [[]]
  | "alternate" => alternateMenu s w a p t
  | _ => none

def valid (s : Frame) (w : ReserveWindow) :=
  w.menu.length == s.count && w.menu.any (!·.isEmpty) && expected s w == some w.menu
theorem exact_menu {s w} (h : valid s w) :
    w.menu.length = s.count ∧ expected s w = some w.menu := by
  simp [valid] at h
  exact ⟨h.1.1,h.2⟩

def moved (t : Frame) (id src dst : Nat) :=
  t.transfers.contains ⟨id,src,dst,false⟩

def origin (p : Person) (i id : Nat) := (if p.hand.contains id then 3 else 4) + 4*i

def hurt (t : Frame) (source victim n : Nat) :=
  t.people[victim]?.any (fun p => p.changes.any (fun x => x.kind == 0 && x.amount == n)) ||
  t.intervened (some source) victim n

def cue (t : Frame) (w : ReserveWindow) (a : Plan) (idx : Nat) :=
  a.cues[idx]?.any fun name => t.pilot.reserveCue? == some (toString w.owner ++ "/" ++ a.key ++ "/" ++ name)

def resume (s t : Frame) (w : ReserveWindow) (stage : String) (test : ReserveWindow → Bool) :=
  t.pilot.reserveCue?.isNone && SelectionSet.neutral {s with actor := t.actor} t &&
  t.pilot.reserve?.any fun v => v.id == w.id && v.owner == w.owner && v.stage == stage && test v

def priceStep (s t : Frame) (w : ReserveWindow) (a : Plan) (p q : Person) (n : Nat) : Bool := Id.run do
  let (draw,price,pool) := quoteFor s w a p q
  let cards := if n == 0 then w.selected else w.selected ++ [n-1]
  if n > 0 && cards.length < pool.length then
    return resume s t w "price" fun v => v.target == w.target && v.count == w.count && v.selected == cards
  if draw > 0 then return cue t w a 0 && Field.drawn s t w.owner draw 0
  return cue t w a 1 && cards.length >= price &&
    t.transfers.take cards.length == cards.map (fun id => ⟨id,3+4*w.owner,1,false⟩) &&
    hurt t w.owner w.target a.amount

def settle (s t : Frame) (w : ReserveWindow) (a : Plan) (xs : List Nat) : Bool := Id.run do
  let i := w.owner
  let j := w.target
  let some p := s.people[i]? | return false
  let some q := s.people[j]? | return false
  let n :: rest := xs | return t.pilot.reserveCue?.isNone &&
    !(w.stage == "consent" && t.pilot.reserve?.any fun v => v.id == a.id && v.stage == "reply")
  let give := fun id dst => moved t id (origin p i id) dst
  match a.point with
  | "closing" =>
    if w.stage == "name" then return resume s t w "seal" (·.ref == n)
    if w.stage == "seal" then return cue t w a 0 && give (n-1) 2 && moved t (n-1) 2 (43+i)
    return cue t w a 1 && moved t (w.selected.headD 162) (43+i) 1 && Field.drawn s t i a.amount 1
  | "afterDamage" => return priceStep s t w a p q n
  | "beforeHit" =>
    if w.stage == "consent" || w.stage == "reply" && n == 1 then
      return resume s t w (if w.stage == "consent" then "reply" else "inspect")
        (fun v => v.target == j && v.count == w.count)
    if w.stage == "reply" then return cue t w a 1
    return cue t w a 0 && (post q.hand (fun id => (Deck.card id).suit) a.suit).all
      (fun id => moved t id (3+4*j) (3+4*i))
  | "playStart" =>
    if w.stage == "post" then
      return cue t w a 0 && (post (owned p) (fun id => (Deck.card id).suit) a.suit).all
        (fun id => give id 2 && moved t id 2 (43+(n-1)))
    return cue t w a 1 && moved t (n-1) (43+j) 2 && moved t (n-1) 2 (3+4*s.actor)
  | "targeted" => return cue t w a 0 && Field.drawn s t (n-1) a.amount 0
  | "alternate" =>
    if w.stage == "show" then return resume s t w "return" (·.target == j)
    if w.stage == "fill" then
      return cue t w a 1 && s.people[n-1]?.any fun r => Field.drawn s t (n-1) (a.bound-r.hand.length) 0
    if w.stage == "return" then return cue t w a 2 && give (n-1) (3+4*j)
    return cue t w a 0 && give (rest.headD 0 - 1) (3+4*(n-1)) && hurt t i (n-1) a.amount
  | _ => return false

def possessed (i z : Nat) := (3 + 4*i ≤ z && z ≤ 6 + 4*i) || z == 43+i
def observe (r : Pledge) (m : Routing.Move) :=
  if r.card != m.id then r else
    {r with lost := departed r.lost (possessed r.receiver m.src) (m.src == 2) (possessed r.receiver m.dst) (m.dst == 2)}

theorem lost_forever {r : Pledge} (h : r.lost) (ms : List Routing.Move) :
    (ms.foldl observe r).lost := by
  induction ms generalizing r with
  | nil => exact h
  | cons x xs ih =>
    apply ih
    unfold observe
    split <;> simp [h,lost_sticky]

def required (v : ReserveWindow) : Option String :=
  match v.stage with
  | "seal" => some "name"
  | "reply" => some "consent"
  | "inspect" => some "reply"
  | "return" => some "show"
  | "price" => if v.selected.isEmpty then none else some "price"
  | _ => none

def consent (w v : ReserveWindow) (c : Command) (prior : String) :=
  w.id == v.id && w.owner == v.owner && w.stage == prior && c.kind == 0 &&
  w.menu[c.choice]?.any fun row => row.head?.any fun n =>
    if prior == "name" then n == v.ref else if prior == "price" then decide (n > 0) else n == 1

theorem no_private_menu_after_pass {w v : ReserveWindow} {c : Command} {prior : String} (pass : w.menu[c.choice]? = some ([] : List Nat)) :
    consent w v c prior = false := by simp [consent,pass]

def reachable (s t : Frame) (c : Command) : Bool := Id.run do
  if c.kind == 1 && s.people[c.actor]?.any (fun p => (atPoint p.general "alternate").any (·.key == c.name)) then
    return t.pilot.reserve?.any fun v => v.stage == "send" && v.owner == c.actor && (byId v.id).any (·.key == c.name)
  let some v := t.pilot.reserve? | return true
  if v.stage == "send" then return false
  let some prior := required v | return true
  return s.pilot.reserve?.any fun w => consent w v c prior

def step (s t : Frame) (c : Command) : Bool := Id.run do
  if !reachable s t c then return false
  if !t.pilot.reserve?.all (valid t) || s.pilot.reserve?.isNone && t.pilot.reserveCue?.isSome then return false
  let mut marks := recorded s
  let mut modes := polar s
  let mut gifts := watched s
  let mut flags := s.flags.filter exceptionFlag
  if let some w := s.pilot.reserve? then
    if !valid s w || c.kind != 0 || c.actor != s.actor then return false
    let some a := byId w.id | return false
    let some xs := w.menu[c.choice]? | return false
    if !settle s t w a xs then return false
    if let some n := xs.head? then
      if w.stage == "seal" then marks := marks ++ [[w.owner,n-1,w.ref]]
      if w.stage == "cut" then marks := marks.filter (fun r => r[1]? != w.selected.head?)
      if w.stage == "send" then modes := (modes ++ [w.owner]).mergeSort
      if w.stage == "return" then
        modes := modes.filter (· != w.owner)
        gifts := gifts ++ [⟨w.owner,w.target,n-1,s.turn,false⟩]
      if w.stage == "reply" && n == 2 then
        let flag := a.flag ++ toString w.target
        if !flags.contains flag then flags := flags ++ [flag]
  let live := marks.filter (fun r => t.people[r.headD 10]?.any (·.life != 2))
  let due := gifts.filter (·.turn == t.turn)
  return recorded t == live && polar t == modes && t.flags.filter exceptionFlag == (if t.turn == s.turn then flags else []) &&
    (t.result != 0 && (watched t).isEmpty || watched t == due.map (fun r => t.transfers.foldl observe r))

def check (s : Frame) : List Entry → Bool
  | [] => true
  | e :: es => step s e.next e.action && check e.next es

theorem accepted_first {s e es} (h : check s (e :: es)) :
    step s e.next e.action ∧ check e.next es := by simpa [check] using h

end OpenSha.Reserve

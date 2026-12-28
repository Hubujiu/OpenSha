import OpenSha.Distribution

namespace OpenSha.Gift

-- A single command can cross multiple turns, and an extra turn for a
-- deceased player is skipped. Replay the same public schedule as the kernel.
def expired (s t : Frame) (g : GiftMark) : Bool := Id.run do
  let mut turn := s.turn
  let mut owner := s.owner
  let mut dead := s.people.zipIdx.filterMap (fun (p,i) => if p.life == 2 then some i else none)
  for tick in t.ticks do
    if tick.kind == 4 then dead := tick.value :: dead
    if tick.kind == 0 || tick.kind == 1 && !dead.contains tick.value then
      if owner == g.target && turn > g.turn then return true
      owner := tick.value
      turn := turn + 1
  return false

def registered (s t : Frame) (c : Command) : List GiftMark := Id.run do
  let some p := s.people[s.owner]? | return []
  let some a := byTrigger p.general "activate" | return []
  if a.reward != "trackUse" || s.turn != t.turn || s.phase != 3 || s.prompt != 2 ||
      c.kind != 0 || c.actor != s.owner then return []
  return (List.range s.people.length).flatMap fun i =>
    let flag := paymentFlag a i
    if i == s.owner || s.flags.contains flag || !t.flags.contains flag then []
    else t.transfers.filterMap fun m =>
      if m.src == 3+4*s.owner && m.dst == 3+4*i && !m.bottom then
        some ⟨a.id,s.owner,i,m.id,s.turn⟩ else none

def physUse (c : Command) (g : GiftMark) (borrow : Bool) :=
  c.actor == g.target && c.name == "" && c.costs == [g.id] &&
    (c.kind == 2 || c.kind == 6 && borrow)

theorem physUse_only {c g b} (h : physUse c g b) :
    c.actor = g.target ∧ c.name = "" ∧ c.costs = [g.id] := by
  simp only [physUse,Bool.and_eq_true,beq_iff_eq] at h
  exact ⟨h.1.1.1,h.1.1.2,h.1.2⟩

def ledger (s t : Frame) (c : Command) : Bool := Id.run do
  let mut pending : List GiftMark := []
  let mut rewards := t.pilot.giftRewards?.getD []
  for g in s.pilot.gifts?.getD [] do
    let some p := s.people[g.owner]? | return false
    let some q := s.people[g.target]? | return false
    let some a := byTrigger p.general "activate" | return false
    if a.id != g.program || a.reward != "trackUse" || g.owner == g.target ||
        g.turn > s.turn || !q.hand.contains g.id then return false
    let first := t.transfers.zipIdx.find? fun (m,_) => m.id == g.id && m.src == 3+4*g.target
    match first with
    | none =>
      if !expired s t g then pending := g :: pending
    | some (m,pos) =>
      if m.dst == 2 && physUse c g s.borrowUse && p.life == 0 && !s.pilot.silenced.contains g.owner then
        let r :: rs := rewards | return false
        if r.start <= pos || !Distribution.movesOK t 0 (s.draw.length+s.discard.length)
            ⟨g.id,g.owner,a.amount⟩ ⟨r.id,r.owner,r.start,r.stop⟩ then return false
        rewards := rs
  let actual := t.pilot.gifts?.getD []
  return rewards.isEmpty && pending.reverse ++ registered s t c == actual && decide (actual.map GiftMark.id).Nodup

def plan (s : Frame) : Option Plan := do
  let p ← s.people[s.owner]?
  byPhase p.general (if s.phase == 3 then "play" else if s.phase == 4 then "discard" else "")

def canGain (s : Frame) (i : Nat) (id : Option Nat) :=
  if s.book.any (·.point == "@canGain") then
    let name := (id.map Deck.face).getD ""
    let e := Ruleset.Signal.mk "@canGain" s.owner (some i) name (Intent.family name) 1 none
    decide (Ruleset.Modifiers.query s.book (Ruleset.pool s.book s.people.length)
      s.rulesView e ⟨0,1⟩ 1 = 1)
  else true

def materials (s : Frame) (i : Nat) : List Nat :=
  match s.people[i]? with
  | none => []
  | some p => (p.hand ++ p.equipment).filter fun n => Intent.gateFor s i "@canGift" (Deck.face n)

def choices (s : Frame) (w : GiftChoice) : Option (List (List Nat)) := do
  let a ← plan s
  let p ← s.people[s.owner]?
  guard (a.id == w.id && s.prompt == 2 && p.life == 0 && !s.pilot.silenced.contains s.owner &&
    p.hand.length >= a.minimum)
  if w.stage == "exact" then
    let t ← s.people[w.other]?
    let giver := if a.fromOwner then s.owner else w.other
    let pool := materials s giver
    guard (t.life == 0 && s.owner != w.other && giver == s.actor &&
      w.shown == (if a.fromOwner then [] else p.hand) &&
      w.paid.length < count a.count p.hp.toNat pool.length &&
      decide w.paid.Nodup && w.paid.all pool.contains)
    return (pool.filter fun id => !w.paid.contains id).map fun n => [n]
  guard (w.stage == a.first && s.owner == s.actor && w.other == 0 && w.paid.isEmpty && w.shown.isEmpty)
  let rows := s.people.zipIdx.flatMap fun (t,i) =>
    if i == s.owner || t.life != 0 || (t.hand ++ t.equipment).isEmpty ||
        !a.fromOwner && count a.count p.hp.toNat (materials s i).length == 0 then []
    else if w.stage == "reveal" then [[i]]
    else ((visible t.hand t.equipment).filter (canGain s i)).map fun id =>
      [i,(id.map (·+1)).getD 0]
  guard (!rows.isEmpty)
  return rows ++ [[]]

def valid (s : Frame) (w : GiftChoice) :=
  w.menu.length == s.count && choices s w == some w.menu

theorem exact_menu {s w} (h : valid s w) :
    w.menu.length = s.count ∧ choices s w = some w.menu := by simpa [valid] using h

def start (s t : Frame) (w : GiftChoice) (other : Nat) (paid : List Nat) :=
  t.turn == s.turn && t.owner == s.owner && t.phase == s.phase &&
    t.pilot.giftChoice?.any fun v =>
      v.id == w.id && v.stage == "exact" && v.other == other && v.paid == paid

def payment (p : Person) (giver target id : Nat) : List Routing.Move :=
  let equipment := p.equipment.contains id
  let cargo := if equipment && Deck.gear id == "treasure" then
    p.storage.map fun k => Routing.Move.mk k (6+4*giver) 1 false else []
  cargo ++ [⟨id,3+4*giver+equipment.toNat,3+4*target,false⟩]

def requested (s t : Frame) (c : Command) : Bool := Id.run do
  if t.pilot.giftChoice?.isNone then
    if t.pilot.tag == "dengOffer" || t.pilot.tag == "dengGive" then return false
    if t.phase == 3 && (t.prompt == 2 || t.prompt == 3) && t.actor == t.owner &&
        t.ticks.any (fun x => x.kind == 2 && x.value == 3) then
      if let some a := plan t then
        if (choices {t with prompt := 2} ⟨a.id,a.first,0,[],[],[]⟩).isSome then return false
  if let some v := t.pilot.giftChoice? then
    if !valid t v || (v.stage != "exact" && !t.ticks.any fun x => x.kind == 2 && x.value == t.phase)
      then return false
  let closed := !t.pilot.giftChoice?.any (·.stage == "exact")
  let some w := s.pilot.giftChoice? | return closed
  let some a := plan s | return false
  let some p := s.people[s.owner]? | return false
  let some choice := w.menu[c.choice]? | return false
  if !valid s w || c.kind != 0 || c.actor != s.actor then return false
  let n :: rest := choice | return closed
  if w.stage == "reveal" then return t.transfers.isEmpty && start s t w n []
  if w.stage == "obtain" then
    let some q := s.people[n]? | return false
    let some m := t.transfers.head? | return false
    let some code := rest.head? | return false
    if code == 0 && !q.hand.contains m.id then return false
    let moves := payment q n s.owner (if code == 0 then m.id else code-1)
    if t.transfers.take moves.length != moves then return false
    if count a.count p.hp.toNat (materials t s.owner).length == 0 then return closed
    return t.transfers == moves && start s t w n []
  let giver := if a.fromOwner then s.owner else w.other
  let target := if a.fromOwner then w.other else s.owner
  let ids := w.paid ++ [n]
  if ids.length < count a.count p.hp.toNat (materials s giver).length then
    return t.transfers.isEmpty && start s t w w.other ids
  let some actor := s.people[giver]? | return false
  let moves := ids.flatMap (payment actor giver target)
  return closed && t.transfers.take moves.length == moves

def step (s t : Frame) (c : Command) := requested s t c && ledger s t c

def check (s : Frame) : List Entry → Bool
  | [] => true
  | e :: es => step s e.next e.action && check e.next es

theorem accepted_first {s e es} (h : check s (e :: es)) :
    step s e.next e.action ∧ check e.next es := by simpa [check] using h

end OpenSha.Gift

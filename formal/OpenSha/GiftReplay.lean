import OpenSha.Distribution
import OpenSha.GiftPhase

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
  let some w := s.pilot.giftChoice? | return []
  if a.reward != "trackUse" || w.stage != "target" || a.id != w.id ||
      s.turn != t.turn || s.phase != 3 || s.prompt != 2 || c.kind != 0 || c.actor != s.owner then return []
  let some [i] := w.menu[c.choice]? | return []
  let flag := paymentFlag a i
  if s.owner == i || s.flags.contains flag || !t.flags.contains flag then return []
  let moves := w.paid.flatMap (payment p s.owner i)
  if moves.isEmpty || t.transfers.take moves.length != moves then return []
  return w.paid.map fun id => ⟨a.id,s.owner,i,id,s.turn⟩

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

def requested (s t : Frame) (c : Command) : Bool := Id.run do
  if !(phaseEvidence s && phaseEvidence t) then return false
  if (phaseChoice t).isNone then
    if t.phase == 3 && (t.prompt == 2 || t.prompt == 3) && t.actor == t.owner &&
        t.ticks.any (fun x => x.kind == 2 && x.value == 3) then
      if let some a := plan t then
        if (choices {t with prompt := 2} ⟨a.id,a.first,0,[],[],[]⟩).isSome then return false
  if let some v := phaseChoice t then
    if !valid t v || (v.stage != "exact" && !t.ticks.any fun x => x.kind == 2 && x.value == t.phase)
      then return false
  let closed := !t.pilot.giftChoice?.any (·.stage == "exact")
  let some w := phaseChoice s | return closed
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

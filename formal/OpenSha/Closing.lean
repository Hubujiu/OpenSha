import OpenSha.Intent

namespace OpenSha.Closing
open Expr

/-- Disposition on ending play in the standard identity pack.
1 = no excess, 2 = offer 克己, 3 = discard the excess. -/
def closePlay := Expr.ite (Expr.eq Rules.overflow 0) 1 (Expr.ite (Expr.eq (arg 2) 1) 2 3)

theorem close_formula (hand hp skip : Int) :
    closePlay.eval [hand,hp,skip] =
      if max 0 (hand - max 0 hp) = 0 then 1 else if skip = 1 then 2 else 3 := by
  change (if (if max 0 (hand - max 0 hp) = 0 then (1:Int) else 0) = 1 then (1:Int)
    else if (if skip = 1 then (1:Int) else 0) = 1 then 2 else 3) = _
  simp

def route (s : Frame) := closePlay.eval [s.activeHand.length,s.allowance,bit s.canSkip]

theorem route_formula (s : Frame) : route s =
    if s.owed = 0 then 1 else if s.canSkip then 2 else 3 := by
  rw [route,close_formula,Frame.owed,Rules.discard_formula]
  unfold bit
  repeat' first | split | omega

/-- One phase may finish and several turns can elapse before the next
decision. Entering the end phase is already past the discard stage. -/
def Past (turn : Nat) (t : Frame) := turn < t.turn ∨ (turn = t.turn ∧ 4 < t.phase)
instance (turn : Nat) (t : Frame) : Decidable (Past turn t) := by unfold Past; infer_instance
def han (s : Frame) := s.generals[s.owner]? == some "msgs-2731-classic"
def cost (s : Frame) (n : Nat) := if han s then n * 2 else n
def offer (s : Frame) := han s && s.phase == 4 && s.prompt == 2 &&
  s.actor == s.owner && s.pilot.tag == "shenduan"
/-- Delayed tricks are countered at judgment, not during placement.
    Each discard therefore admits at most one extra decision. -/
def weight (s : Frame) :=
  if s.keji then cost s s.owed + 1
  else if s.prompt = 4 then cost s s.count
  else cost s s.owed + 1
def marked (s t : Frame) (id : Nat) := han s && t.turn == s.turn &&
  t.flags.contains ("supplyB/" ++ toString s.actor ++ "/" ++ toString id)
def eligible (s t : Frame) (id : Nat) :=
  marked s t id && t.actor == s.actor && t.activeHP == s.activeHP &&
  t.allowance == s.allowance && t.activeHand == s.activeHand.erase id &&
  t.pilot.range == id+1 && t.count >= 2 && t.discard.contains id &&
  (Deck.card id).family == 0 && (Deck.card id).suit % 2 == 0 &&
  t.count == t.pilot.supplySeats.length+1 && decide t.pilot.supplySeats.Nodup &&
  t.pilot.supplySeats.all (fun i => i != s.actor &&
    (s.people[i]?.any fun p => p.life == 0 && !p.delayKinds.contains 1))
def opens (s t : Frame) (id : Nat) :=
  eligible s t id && t.turn == s.turn && offer t && decide (0 < weight t ∧ weight t < weight s)
def payment (s t : Frame) (c : Command) :=
  let id := s.pilot.range - 1
  let h := 3+4*s.actor
  if c.choice + 1 == s.count then
    !(t.transfers.head?.any fun m => m.src == 1 && m.dst == h)
  else s.pilot.supplySeats[c.choice]?.any fun seat =>
    t.transfers.take 3 == [⟨id,1,h,false⟩,⟨id,h,2,false⟩,⟨id,2,5+4*seat,false⟩]

def Ask (s t : Frame) := t.turn = s.turn ∧ t.keji = true ∧ t.activeHand = s.activeHand ∧
  t.allowance = s.allowance ∧ t.activeHP = s.activeHP ∧ t.actor = s.actor ∧ han t = han s
def Force (s t : Frame) (n : Nat) (hand : List Nat) := t.turn = s.turn ∧ t.prompt = 4 ∧
  t.actor = s.actor ∧ t.activeHP = s.activeHP ∧ t.allowance = s.allowance ∧ t.activeHand = hand ∧ t.count = n ∧ han t = han s

/-- The intervening choices may never be an arbitrary skill menu.
A single discard removes the selected card, keeping the order of the rest. -/
def Required (s t : Frame) (c : Command) : Prop :=
  if c.kind = 4 then
    if route s = 1 then Past s.turn t
    else if route s = 2 then Ask s t else Force s t s.owed s.activeHand
  else if s.keji then
    if c.choice = 0 then Past s.turn t else Force s t s.owed s.activeHand
  else if s.prompt = 4 then
    if marked s t (c.costs.headD 162) || offer t then opens s t (c.costs.headD 162) = true
    else if s.count = 1 then Past s.turn t
    else Force s t (s.count-1) (s.activeHand.erase (c.costs.headD 162))
  else if offer s then payment s t c = true ∧
    (if s.owed = 0 then Past s.turn t else Force s t s.owed s.activeHand)
  else True

/-- An active attack, including a converted slash, prevents using 克己
for the rest of this play phase. -/
def Remembers (s t : Frame) (c : Command) :=
  s.turn = t.turn →
    ("usedAttack" ∈ s.flags ∨ (c.kind = 2 ∧ Targeting.tag (Intent.effective c) = 1)) →
      "usedAttack" ∈ t.flags

instance (s t : Frame) (c : Command) : Decidable (Required s t c) := by
  unfold Required Past Ask Force; infer_instance
instance (s t : Frame) (c : Command) : Decidable (Remembers s t c) := by
  unfold Remembers; infer_instance

end OpenSha.Closing

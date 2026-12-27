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

def route (s : Frame) := closePlay.eval [s.activeHand.length,s.discardAllowance,bit s.canSkip]

theorem route_formula (s : Frame) : route s =
    if s.owed = 0 then 1 else if s.canSkip then 2 else 3 := by
  rw [route,close_formula,Frame.owed,Rules.discard_formula]
  unfold bit
  repeat' first | split | omega

/-- One phase may finish and several turns can elapse before the next
decision. Entering the end phase is already past the discard stage. -/
def Past (turn : Nat) (t : Frame) := turn < t.turn ∨ (turn = t.turn ∧ 4 < t.phase)
def Ask (s t : Frame) := t.turn = s.turn ∧ t.keji = true ∧ t.activeHand = s.activeHand ∧
  t.discardAllowance = s.discardAllowance ∧ t.activeHP = s.activeHP ∧ t.actor = s.actor
def Force (s t : Frame) (n : Nat) (hand : List Nat) := t.turn = s.turn ∧ t.prompt = 4 ∧
  t.actor = s.actor ∧ t.activeHP = s.activeHP ∧ t.discardAllowance = s.discardAllowance ∧ t.activeHand = hand ∧ t.count = n

/-- The intervening choices may never be an arbitrary skill menu.
A single discard removes the selected card, keeping the order of the rest. -/
def Required (s t : Frame) (c : Command) : Prop :=
  if c.kind = 4 then
    if route s = 1 then Past s.turn t
    else if route s = 2 then Ask s t else Force s t s.owed s.activeHand
  else if s.keji then
    if c.choice = 0 then Past s.turn t else Force s t s.owed s.activeHand
  else if s.prompt = 4 then
    if s.count = 1 then Past s.turn t
    else Force s t (s.count-1) (s.activeHand.erase (c.costs.headD 162))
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

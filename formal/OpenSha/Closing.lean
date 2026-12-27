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
def cost (s : Frame) (n : Nat) := if han s then n * 2048 else n
def offer (s : Frame) := han s && s.phase == 4 && s.prompt == 2 &&
  s.actor == s.owner && s.pilot.tag == "shenduan"
def counter (s : Frame) := han s && s.phase == 4 && s.prompt == 5 && s.demand == 3 &&
  s.receipts.any (fun r => r.kind == 1 && s.resolving.contains r.id)
def pause (s : Frame) := offer s || counter s
def due (s : Frame) := ({s with actor := s.owner} : Frame).owed
/-- A counter consumes a fresh physical card or passes priority to a shorter queue.
    162 physical cards and at most ten seats fit below the next discard. -/
def weight (s : Frame) :=
  if s.keji then cost s s.owed + 1
  else if s.prompt = 4 then cost s s.count
  else due s * 2048 + (if offer s then 2047 else
    (s.windows.head?.map fun w => (162 - w.chain.length) * 11 + w.seats.length).getD 0 + 1)
def marked (s t : Frame) (id : Nat) := han s && t.turn == s.turn &&
  t.flags.contains ("supplyB/" ++ toString s.actor ++ "/" ++ toString id)
def opens (s t : Frame) (id : Nat) :=
  marked s t id && offer t && t.actor == s.actor && t.activeHP == s.activeHP &&
  t.allowance == s.allowance && t.activeHand == s.activeHand.erase id &&
  t.pilot.range == id+1 && t.count >= 2 && t.discard.contains id &&
  (Deck.card id).family == 0 && (Deck.card id).suit % 2 == 0 &&
  !t.keji && decide (0 < weight t ∧ weight t < weight s)
def resumes (s t : Frame) (c : Command) :=
  let cancel := offer s && c.choice + 1 == s.count
  let id := s.pilot.range - 1
  let paid := t.transfers.take 2 == [⟨id,1,3+4*s.actor,false⟩,⟨id,3+4*s.actor,2,false⟩]
  (!offer s || (if cancel then !paid else paid)) &&
    (if decide (Past s.turn t) then due s == 0 else
     t.turn == s.turn && t.owner == s.owner && han t && !t.keji &&
     decide (0 < weight t ∧ weight t < weight s) &&
     ((counter t && !cancel) || (t.prompt == 4 && t.actor == s.owner && t.count == due s &&
       (!cancel || t.activeHand == s.activeHand))))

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
  else if pause s then resumes s t c = true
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

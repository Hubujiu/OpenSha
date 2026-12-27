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
def Ask (s t : Frame) := t.turn = s.turn ∧ t.keji = true ∧ t.activeHand = s.activeHand ∧
  t.allowance = s.allowance ∧ t.activeHP = s.activeHP ∧ t.actor = s.actor
def Force (s t : Frame) (n : Nat) (hand : List Nat) := t.turn = s.turn ∧ t.prompt = 4 ∧
  t.actor = s.actor ∧ t.activeHP = s.activeHP ∧ t.allowance = s.allowance ∧ t.activeHand = hand ∧ t.count = n

-- 率言 precedes, and never replaces, compulsory discard. Only
-- these two finite choices can interpose. No other actions reopen play.
def donors (s : Frame) := (List.range s.people.length).filter fun i =>
  i != s.owner && (s.people[i]?.map (fun p => p.life == 0 && !(p.hand ++ p.equipment).isEmpty)).getD false

def ready (s : Frame) :=
  (s.people[s.owner]?.map fun p => p.general == "msgs-2797-classic" &&
    p.hand.length >= 2 && p.hp > 0).getD false && !(donors s).isEmpty

def stage (s : Frame) := s.prompt == 2 && !s.keji && s.phase == 4 &&
  (s.pilot.tag == "dengOffer" || s.pilot.tag == "dengGive")

def left (s : Frame) :=
  ((s.people[s.owner]?.map fun p => p.hand.length - p.hp.toNat).getD 0) +
   (if s.pilot.tag == "dengOffer" then 3 else 2)

def fixed (s t : Frame) := s.turn == t.turn && s.owner == t.owner && stage t &&
  t.transfers.isEmpty && t.people == s.people.map (fun p => {p with changes := [], edits := []})

def opens (s t : Frame) := fixed s t && t.pilot.tag == "dengOffer" &&
  t.actor == s.owner && t.count == (donors s).length + 1

def finish (s t : Frame) (cards : List Nat) :=
  match s.people[s.owner]? with
  | none => false
  | some p =>
    let n := cards.length - p.hp.toNat
    if n == 0 then (s.turn < t.turn || (s.turn == t.turn && t.phase > 4))
    else t.turn == s.turn && t.phase == 4 && t.actor == s.owner && t.prompt == 4 &&
      t.count == n && t.activeHand == cards && t.activeHP == p.hp

def respond (s t : Frame) (c : Command) :=
  ready s && c.kind == 0 &&
  if s.pilot.tag == "dengOffer" then
    s.actor == s.owner && s.count == (donors s).length + 1 &&
    match (donors s)[c.choice]? with
    | none => finish s t s.activeHand
    | some i => fixed s t && t.pilot.tag == "dengGive" && t.actor == i &&
      (s.people[i]?.map fun p => t.count == p.hand.length + p.equipment.length).getD false
  else
    (donors s).contains s.actor &&
    match s.people[s.actor]?, s.people[s.owner]? with
    | some p, some q =>
      let ids := p.hand ++ p.equipment
      s.count == ids.length &&
      match ids[c.choice]? with
      | some id =>
        t.transfers.any (fun m => m.id == id && m.src == 3 + 4*s.actor + (!p.hand.contains id).toNat &&
          m.dst == 3 + 4*s.owner) && finish s t (q.hand ++ [id])
      | none => false
    | _, _ => false

def Offered (s t : Frame) := opens s t = true ∧ stage t = true ∧ t.turn = s.turn ∧ left t = s.owed + 3
def Answered (s t : Frame) (c : Command) := respond s t c = true ∧
  (Past s.turn t ∨ (t.turn = s.turn ∧
    ((stage t = true ∧ left t < left s) ∨ (t.prompt = 4 ∧ t.count < left s))))

/-- The intervening choices may never be an arbitrary skill menu.
A single discard removes the selected card, keeping the order of the rest. -/
def Required (s t : Frame) (c : Command) : Prop :=
  if c.kind = 4 then
    if ready s then Offered s t else if route s = 1 then Past s.turn t
    else if route s = 2 then Ask s t else Force s t s.owed s.activeHand
  else if s.keji then
    if c.choice = 0 then Past s.turn t else Force s t s.owed s.activeHand
  else if s.prompt = 4 then
    if s.count = 1 then Past s.turn t
    else Force s t (s.count-1) (s.activeHand.erase (c.costs.headD 162))
  else if stage s then Answered s t c
  else (t.pilot.tag != "dengGive" && (t.pilot.tag != "dengOffer" ||
    ((s.turn < t.turn || s.phase < 3) && stage t && ready t && t.actor == t.owner &&
      t.count == (donors t).length + 1))) = true

/-- An active attack, including a converted slash, prevents using 克己
for the rest of this play phase. -/
def Remembers (s t : Frame) (c : Command) :=
  s.turn = t.turn →
    ("usedAttack" ∈ s.flags ∨ (c.kind = 2 ∧ Targeting.tag (Intent.effective c) = 1)) →
      "usedAttack" ∈ t.flags

instance (s t : Frame) (c : Command) : Decidable (Required s t c) := by
  unfold Required Offered Answered Past Ask Force; infer_instance
instance (s t : Frame) (c : Command) : Decidable (Remembers s t c) := by
  unfold Remembers; infer_instance

end OpenSha.Closing

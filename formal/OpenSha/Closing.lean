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
def LegacyRequired (s t : Frame) (c : Command) : Prop :=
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

-- A single printed Qingjian pilot is the only authorized return owner.
def qOwner (s : Frame) : Option Nat := (List.range s.people.length).find? fun i =>
  (s.people[i]?).any fun p => p.general == "msgs-13676-classic" && p.life == 0

def qStage (s : Frame) : Prop := 0 < s.qing.card
instance (s : Frame) : Decidable (qStage s) := by unfold qStage; infer_instance

def qFields (s : Frame) : Bool :=
  s.qing.eligible == (s.turn != 0 && (qOwner s).isSome && !s.qing.used.contains s.owner) &&
  (s.round != 0 || s.qing.used.isEmpty) &&
  (s.people.filter (fun p => p.general == "msgs-13676-classic")).length <= 1 &&
  s.qing.used.all (· < s.people.length) && s.qing.used.length == s.qing.used.eraseDups.length &&
  (s.qing.card == 0 || (s.prompt == 2 && s.phase == 4 && !s.keji && s.count == 2 && s.qing.initial == 1 &&
    s.qing.eligible && qOwner s == some s.actor && s.discard.contains (s.qing.card-1)))

def qMoves (s t : Frame) : Bool :=
  let card := s.qing.card - 1
  let draws := t.transfers.filter fun m => m.src == 0 && m.dst == 3+4*s.actor
  let available := !s.draw.isEmpty || !(s.discard.erase card).isEmpty
  t.transfers.head? == some ⟨card,1,3+4*s.owner,false⟩ &&
  draws.length == (if available then 1 else 0) &&
  t.transfers.tail.all (fun m => !m.bottom && ((m.src == 1 && m.dst == 0) || (m.src == 0 && m.dst == 3+4*s.actor))) &&
  (s.people[s.owner]?).any (fun p =>
     t.activeHand == p.hand ++ [card] ++ (if s.owner == s.actor then draws.map Routing.Move.id else []))

def qOpen (s t : Frame) (c : Command) : Prop :=
  s.prompt = 4 ∧ c.kind = 5 ∧ s.count = 1 ∧ s.qing.initial = 1 ∧ s.qing.eligible = true ∧
  t.turn = s.turn ∧ t.owner = s.owner ∧ t.qing.eligible = true ∧ t.qing.initial = 1 ∧
  t.qing.card = c.costs.headD 162 + 1 ∧ t.prompt = 2 ∧ t.phase = 4 ∧
  t.transfers = [⟨c.costs.headD 162,3+4*s.owner,1,false⟩] ∧
  ((t.people[s.owner]?).map Person.hand).getD [] = s.activeHand.erase (c.costs.headD 162)

def qAnswer (s t : Frame) (c : Command) : Prop :=
  s.qing.eligible = true ∧ s.prompt = 2 ∧ s.phase = 4 ∧ c.kind = 0 ∧ t.qing.card = 0 ∧
  (if c.choice = 0 then t.turn = s.turn ∧ t.owner = s.owner ∧ t.actor = s.owner ∧ t.phase = 4 ∧ t.prompt = 4 ∧
    t.qing.eligible = false ∧ t.count = 1 + (if s.owner = s.actor ∧ (!s.draw.isEmpty || !(s.discard.erase (s.qing.card-1)).isEmpty) = true then 1 else 0) ∧
    qMoves s t = true
   else c.choice = 1 ∧ Past s.turn t)

def qLedger (s t : Frame) (c : Command) : Prop :=
  if s.round = t.round then t.qing.used = (if qStage s ∧ c.choice = 0 then s.qing.used ++ [s.owner] else s.qing.used)
  else t.qing.used = []

def qInitial (s t : Frame) : Prop :=
  t.qing.eligible = true → t.prompt = 4 →
  t.qing.initial = (if s.prompt = 4 ∧ s.turn = t.turn then s.qing.initial else t.count)

def qStable (s t : Frame) (c : Command) : Prop :=
  (c.kind = 4 ∨ s.keji = true ∨ s.prompt = 4 ∨ stage s = true) → ¬ Past s.turn t → t.qing.eligible = s.qing.eligible

-- The optional v2 self-mark supplies precisely one physical return on
-- this owner's own discard phase; it is not a general hand refilling rule.
def jToken (s : Frame) : Nat :=
  if s.pilot.jinglue.selfTrial then
    match s.pilot.jinglue.mark with
    | [o,h,id,_] => if o == h && o == s.owner &&
        (s.people[o]?).any (fun p => p.general == "msgs-2211-classic" && p.life == 0 && p.hand.contains id)
      then 1 else 0
    | _ => 0
  else 0

def jRetry (s : Frame) (c : Command) : Prop :=
  s.prompt = 4 ∧ c.kind = 5 ∧ jToken s = 1 ∧
    c.costs.headD 162 = s.pilot.jinglue.mark[2]?.getD 162

def jAnswer (s t : Frame) (c : Command) : Prop :=
  let id := c.costs.headD 162
  s.qing.eligible = false ∧ t.qing.eligible = false ∧ jToken s = 1 ∧ jToken t = 0 ∧
  t.pilot.jinglue.mark = [] ∧ Force s t s.count (s.activeHand.erase id ++ [id]) ∧
  s.owner = s.actor ∧ t.owner = s.owner ∧ t.phase = 4 ∧
  t.transfers = [⟨id,3+4*s.owner,1,false⟩,⟨id,1,3+4*s.owner,false⟩]

def jStable (s t : Frame) (c : Command) : Prop :=
  (c.kind = 4 ∨ s.keji = true ∨ s.prompt = 4 ∨ stage s = true) → ¬ Past s.turn t → jToken t = jToken s

def jCoexist (s t : Frame) : Prop :=
  (qStage s ∨ qStage t) → jToken s = 0 ∧ jToken t = 0

instance (s : Frame) (c : Command) : Decidable (jRetry s c) := by unfold jRetry; infer_instance

def Required (s t : Frame) (c : Command) : Prop :=
  qFields s = true ∧ qFields t = true ∧ qLedger s t c ∧ qInitial s t ∧
  jCoexist s t ∧
  if qStage s then qAnswer s t c
  else if qStage t then qOpen s t c
  else if jRetry s c then jAnswer s t c
  else LegacyRequired s t c ∧ qStable s t c ∧ ¬ (s.prompt = 4 ∧ s.count = 1 ∧ s.qing.initial = 1 ∧ s.qing.eligible = true) ∧ jStable s t c

/-- An active attack, including a converted slash, prevents using 克己
for the rest of this play phase. -/
def Remembers (s t : Frame) (c : Command) :=
  s.turn = t.turn →
    ("usedAttack" ∈ s.flags ∨ (c.kind = 2 ∧ Targeting.tag (Intent.effective c) = 1)) →
      "usedAttack" ∈ t.flags

instance (s t : Frame) (c : Command) : Decidable (LegacyRequired s t c) := by
  unfold LegacyRequired Offered Answered Past Ask Force; infer_instance
instance (s t : Frame) (c : Command) : Decidable (qOpen s t c) := by unfold qOpen; infer_instance
instance (s t : Frame) (c : Command) : Decidable (qAnswer s t c) := by unfold qAnswer Past; infer_instance
instance (s t : Frame) (c : Command) : Decidable (qLedger s t c) := by unfold qLedger; infer_instance
instance (s t : Frame) : Decidable (qInitial s t) := by unfold qInitial; infer_instance
instance (s t : Frame) (c : Command) : Decidable (qStable s t c) := by unfold qStable Past; infer_instance
instance (s t : Frame) (c : Command) : Decidable (jAnswer s t c) := by unfold jAnswer Force; infer_instance
instance (s t : Frame) (c : Command) : Decidable (jStable s t c) := by unfold jStable Past; infer_instance
instance (s t : Frame) : Decidable (jCoexist s t) := by unfold jCoexist; infer_instance
instance (s t : Frame) (c : Command) : Decidable (Required s t c) := by unfold Required; infer_instance
instance (s t : Frame) (c : Command) : Decidable (Remembers s t c) := by
  unfold Remembers; infer_instance

end OpenSha.Closing

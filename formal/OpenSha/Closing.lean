import OpenSha.RefundBook
import OpenSha.GiftPhase

namespace OpenSha.Closing
open Expr

/-- A query may offer a skip even when entering discard would have
    no compulsory payments. Edition zero keeps the original debt gate.
    1 advances, 2 requests a choice and 3 opens compulsory discard. -/
def closePlay := Expr.ite (Expr.eq (arg 2) 1)
  (Expr.ite (Expr.eq (arg 3) 1) 2 (Expr.ite (Expr.eq Rules.overflow 0) 1 2))
  (Expr.ite (Expr.eq Rules.overflow 0) 1 3)

theorem close_formula (hand hp skip edition : Int) :
    closePlay.eval [hand,hp,skip,edition] =
      if skip = 1 ∧ (edition = 1 ∨ 0 < max 0 (hand - max 0 hp)) then 2
      else if max 0 (hand - max 0 hp) = 0 then 1 else 3 := by
  change (if (if skip = 1 then (1:Int) else 0) = 1 then
    if (if edition = 1 then (1:Int) else 0) = 1 then (2:Int)
    else if (if max 0 (hand - max 0 hp) = 0 then (1:Int) else 0) = 1 then 1 else 2
    else if (if max 0 (hand - max 0 hp) = 0 then (1:Int) else 0) = 1 then 1 else 3) = _
  repeat' first | split | omega

def route (s : Frame) := closePlay.eval [s.activeHand.length,s.allowance,bit s.canSkip,s.ruleEdition]
def mayOffer (s : Frame) := s.canSkip && (s.ruleEdition == 1 || s.owed > 0)

theorem route_formula (s : Frame) : route s =
    if mayOffer s then 2 else if s.owed = 0 then 1 else 3 := by
  rw [route,close_formula]
  simp only [mayOffer,Frame.owed,Rules.discard_formula,Bool.and_eq_true,Bool.or_eq_true,
    beq_iff_eq,decide_eq_true_eq]
  by_cases can : s.canSkip <;> by_cases ed : s.ruleEdition = 1 <;>
    simp [bit,can,ed] <;> split <;> omega

theorem offer_without_debt {s : Frame} (edition : s.ruleEdition = 1) (can : s.canSkip) :
    route s = 2 := by simp [route_formula,mayOffer,can,edition]

theorem archived_route {s : Frame} (edition : s.ruleEdition = 0) :
    route s = if s.owed = 0 then 1 else if s.canSkip then 2 else 3 := by
  by_cases empty : s.owed = 0
  · simp [route_formula,mayOffer,edition,empty]
  · simp [route_formula,mayOffer,edition,empty,Nat.pos_of_ne_zero empty]

def receipt (s : Frame) (c : Command) :=
  if s.asking then s.phaseWindow.request ++ [s.actor,c.choice] else []

/-- A phase request may follow an explicit end, a skipped play phase or
    a turn boundary. A request cannot be issued inside a payment. -/
def phaseStep (s t : Frame) (c : Command) :=
  t.phaseWindow.answer == receipt s c &&
    (!s.asking || c.kind == 0 && c.actor == s.actor && c.choice < 2) &&
    (!t.asking || s.turn < t.turn || s.phase < 3 || c.kind == 4 && t.phaseWindow.request == s.skipRequest)

theorem chosen_branch {s t c} (h : phaseStep s t c) (asked : s.asking) :
    t.phaseWindow.answer = s.phaseWindow.request ++ [s.actor,c.choice] := by
  simp only [phaseStep,Bool.and_eq_true] at h
  simpa [receipt,asked] using h.1.1

/-- One phase may finish and several turns can elapse before the next
decision. Entering the end phase is already past the discard stage. -/
def Past (turn : Nat) (t : Frame) := turn < t.turn ∨ (turn = t.turn ∧ 4 < t.phase)
def Ask (s t : Frame) := t.turn = s.turn ∧ t.asking = true ∧ t.activeHand = s.activeHand ∧
  t.allowance = s.allowance ∧ t.activeHP = s.activeHP ∧ t.actor = s.actor ∧
  t.phaseWindow.request = s.skipRequest
def Force (s t : Frame) (n : Nat) (hand : List Nat) := t.turn = s.turn ∧ t.prompt = 4 ∧
  t.actor = s.actor ∧ t.activeHP = s.activeHP ∧ t.allowance = s.allowance ∧ t.activeHand = hand ∧ t.count = n

-- Before the compulsory countdown, the program may ask for a recipient
-- and an exact, ordered payment. No other action can reopen the play phase.
def donors (s : Frame) := (Gift.offersAtDiscard s).map Prod.fst
def ready (s : Frame) := !(donors s).isEmpty

/-- Require the currently entered, enabled rule for the physical loss.
    Callers establish which hand or equipment was actually lost. -/
def lossRule (s : Frame) (card : Option Nat) : Bool := Id.run do
  let some k := s.ruleAnswer? | return false
  if k.owner != s.actor then return false
  let .step (.automatic (.entered key)) :: .step (.automatic (.opened e anchor keys)) :: _ :=
      s.journal.reverse | return false
  return key == k && anchor == s.owner && e.actor == s.actor && keys.contains k &&
    e.point == (if card.isSome then "离开装备区后" else "失去最后手牌后") &&
    e.card == card && Ruleset.enabled s.book s.rulesView e false k

/-- A payment can consume the giver's last hand card or an equipped card.
    Its interrupt has to carry the exact transfer and the live rule cursor
    or a single earned equipment-loss receipt for the same seat. -/
def lossDecision (s : Frame) : Bool := Id.run do
  if s.phase != 4 || s.prompt != 2 || s.count != 2 || s.owner == s.actor || s.asking ||
      !s.pilot.tag.isEmpty || s.pilot.giftChoice?.isSome ||
      !(Gift.plan s).any (·.first == "reveal") then return false
  let some p := s.people[s.actor]? | return false
  let some m := s.transfers.getLast? | return false
  if p.life != 0 || m.bottom || m.dst != 3+4*s.owner then return false
  let equipped := m.src == 4+4*s.actor
  if s.ruleAnswer?.isNone then return equipped && p.returned && s.pilot.reward?.any fun w =>
    w.owner == s.actor && w.stage == "loss" && w.pending == 1 &&
      w.exits == [s.transfers.length-1] && w.menu == [3,0]
  if s.pilot.reward?.any (fun w => !w.stage.isEmpty) ||
      (!equipped && (m.src != 3+4*s.actor || !p.hand.isEmpty)) then return false
  return lossRule s (if equipped then some m.id else none)

def stage (s : Frame) := s.prompt == 2 && !s.asking && s.phase == 4 &&
  (Gift.requesting s || Gift.paying s || lossDecision s)

def left (s : Frame) :=
  ({s with actor := s.owner} : Frame).owed + Gift.extra s

def fixed (s t : Frame) := s.turn == t.turn && s.owner == t.owner && stage t &&
  t.transfers.isEmpty && t.people == s.people.map (fun p => {p with changes := [], edits := []})

def opens (s t : Frame) := fixed s t && Gift.requesting t &&
  t.actor == s.owner && t.count == (donors s).length + 1

def finish (s t : Frame) (cards : List Nat) :=
  match s.people[s.owner]? with
  | none => false
  | some p =>
    let receiving := {s with actor := s.owner, people := s.people.set s.owner {p with hand := cards}}
    let n := receiving.owed
    if n == 0 then (s.turn < t.turn || (s.turn == t.turn && t.phase > 4))
    else t.turn == s.turn && t.phase == 4 && t.actor == s.owner && t.prompt == 4 &&
      t.count == n && t.activeHand == cards && t.activeHP == p.hp

def respond (s t : Frame) (c : Command) : Bool := Id.run do
  let some p := s.people[s.owner]? | return false
  if lossDecision s then
    return c.kind == 0 && c.actor == s.actor && c.choice < 2 && !lossDecision t && finish s t p.hand
  let some w := s.pilot.giftChoice? | return false
  let offers := Gift.offersAtDiscard s
  if c.kind != 0 || offers.isEmpty || !Gift.valid s w then return false
  if Gift.requesting s then
    if s.actor != s.owner || s.count != offers.length + 1 then return false
    let some (i,_) := offers[c.choice]? | return c.choice == offers.length && finish s t s.activeHand
    return fixed s t && Gift.paying t && t.actor == i && Gift.start s t w i [] &&
      t.count == (Gift.materials s i).length
  let some n := offers.lookup s.actor | return false
  let some payer := s.people[s.actor]? | return false
  let some [id] := w.menu[c.choice]? | return false
  let cards := w.paid ++ [id]
  if !Gift.paying s || s.actor != w.other || cards.length > n then return false
  if cards.length < n then
    return fixed s t && Gift.paying t && t.actor == s.actor && Gift.start s t w s.actor cards &&
      t.count + cards.length == (Gift.materials s s.actor).length
  let moves := cards.flatMap (Gift.payment payer s.actor s.owner)
  if lossDecision t then
    return t.turn == s.turn && t.owner == s.owner && t.actor == s.actor && t.transfers == moves &&
      t.people[s.owner]?.any fun q => q.hp == p.hp && q.hand == p.hand ++ cards
  return t.transfers.take moves.length == moves && finish s t (p.hand ++ cards)

def Offered (s t : Frame) := opens s t = true ∧ stage t = true ∧ t.turn = s.turn ∧ left t = s.owed + Gift.reserved s
def Answered (s t : Frame) (c : Command) := respond s t c = true ∧
  (Past s.turn t ∨ (t.turn = s.turn ∧
    ((stage t = true ∧ left t < left s) ∨ (t.prompt = 4 ∧ t.count < left s))))

/-- The intervening choices may never be an arbitrary skill menu.
A single discard removes the selected card, keeping the order of the rest. -/
def LegacyRequired (s t : Frame) (c : Command) : Prop :=
  if c.kind = 4 then
    if ready s then Offered s t else if route s = 1 then Past s.turn t
    else if route s = 2 then Ask s t else Force s t s.owed s.activeHand
  else if s.asking then
    if c.choice = 0 ∨ s.owed = 0 then Past s.turn t else Force s t s.owed s.activeHand
  else if s.prompt = 4 then
    if s.count = 1 then Past s.turn t
    else Force s t (s.count-1) (s.activeHand.erase (c.costs.headD 162))
  else if stage s then Answered s t c
  else (Gift.phaseEvidence t && !Gift.paying t && !lossDecision t && (!Gift.requesting t ||
    ((s.turn < t.turn || s.phase < 3) && stage t && ready t && t.actor == t.owner &&
      t.count == (donors t).length + 1))) = true

-- A subscription is identified by the installed program, the live
-- holder and the effective skills at this decision boundary.
def grantFor (s : Frame) : Option (Nat × Refund.Program) :=
  s.people.zipIdx.findSome? fun (p,i) => do
    let a ← Refund.forOwner p.general
    guard (p.life == 0 && Intent.has s i p a.key)
    return (i,a)

def bonusDraw (s : Frame) :=
  (Refund.lookup s.refund.program).any Refund.draws

def refundStage (s : Frame) : Prop := 0 < s.refund.card
instance (s : Frame) : Decidable (refundStage s) := by unfold refundStage; infer_instance

def refundFields (s : Frame) : Bool :=
  let w := s.refund
  let owners := s.people.filter fun p => (Refund.forOwner p.general).isSome
  let sub := grantFor s
  let needs := sub.any fun (i,a) => Refund.eligible a i s.owner
  let available := sub.any fun (i,a) => s.turn != 0 && Refund.available a i s.owner w.used
  w.program == (sub.map (·.2.id)).getD 0 && w.owner == (sub.map (·.1+1)).getD 0 &&
  owners.length ≤ 1 && w.eligible == available && w.anchor ≤ s.revision+1 &&
  ((s.round != 0 && !owners.isEmpty) || w.used.isEmpty) &&
  w.used.all (· < s.people.length) && decide w.used.Nodup &&
  if w.card > 0 then
    w.anchor > 0 && s.prompt == 2 && s.phase == 4 && !s.asking && s.count == 2 &&
    w.initial == 1 && w.eligible && w.owner == s.actor+1 && s.discard.contains (w.card-1)
  else if s.prompt == 4 && needs then
    w.initial ≥ s.count && w.anchor > 0 && w.initial - s.count == s.revision+1 - w.anchor
  else w.initial == 0 && w.anchor == 0

def refundMoves (s t : Frame) : Bool :=
  let card := s.refund.card - 1
  let draws := t.transfers.filter fun m => m.src == 0 && m.dst == 3+4*s.actor
  let available := bonusDraw s && (!s.draw.isEmpty || !(s.discard.erase card).isEmpty)
  t.transfers.head? == some ⟨card,1,3+4*s.owner,false⟩ &&
  draws.length == (if available then 1 else 0) &&
  t.transfers.tail.all (fun m => !m.bottom && bonusDraw s && ((m.src == 1 && m.dst == 0) || (m.src == 0 && m.dst == 3+4*s.actor))) &&
  (s.people[s.owner]?).any (fun p =>
     t.activeHand == p.hand ++ [card] ++ (if s.owner == s.actor then draws.map Routing.Move.id else []))

def refundOpen (s t : Frame) (c : Command) : Prop :=
  s.prompt = 4 ∧ c.kind = 5 ∧ s.count = 1 ∧ s.refund.initial = 1 ∧ s.refund.eligible = true ∧
  t.turn = s.turn ∧ t.owner = s.owner ∧ t.refund.eligible = true ∧ t.refund.initial = 1 ∧
  t.refund.card = c.costs.headD 162 + 1 ∧ t.prompt = 2 ∧ t.phase = 4 ∧
  t.transfers = [⟨c.costs.headD 162,3+4*s.owner,1,false⟩] ∧
  ((t.people[s.owner]?).map Person.hand).getD [] = s.activeHand.erase (c.costs.headD 162) ∧
  t.refund.program = s.refund.program ∧ t.refund.owner = s.refund.owner ∧ t.refund.anchor = s.refund.anchor

def refundAnswer (s t : Frame) (c : Command) : Prop :=
  s.refund.eligible = true ∧ s.prompt = 2 ∧ s.phase = 4 ∧ c.kind = 0 ∧ t.refund.card = 0 ∧
  (if c.choice = 0 then t.turn = s.turn ∧ t.owner = s.owner ∧ t.actor = s.owner ∧ t.phase = 4 ∧ t.prompt = 4 ∧
    t.refund.eligible = false ∧ t.count = 1 + (if s.owner = s.actor ∧ (bonusDraw s && (!s.draw.isEmpty || !(s.discard.erase (s.refund.card-1)).isEmpty)) = true then 1 else 0) ∧
    refundMoves s t = true
   else c.choice = 1 ∧ Past s.turn t)

def refundLedger (s t : Frame) (c : Command) : Prop :=
  if s.round = t.round then t.refund.used = (if refundStage s ∧ c.choice = 0 then s.refund.used ++ [s.owner] else s.refund.used)
  else t.refund.used = []

def refundInitial (s t : Frame) : Prop :=
  (t.refund.eligible = true → t.prompt = 4 →
    t.refund.initial = (if s.prompt = 4 ∧ s.turn = t.turn then s.refund.initial else t.count)) ∧
  (t.prompt = 4 → t.refund.anchor ≠ 0 →
    if s.prompt = 4 ∧ s.turn = t.turn then
      t.refund.initial = s.refund.initial ∧ t.refund.anchor = s.refund.anchor
    else t.refund.initial = t.count ∧ t.refund.anchor = t.revision+1)

def refundStable (s t : Frame) (c : Command) : Prop :=
  (c.kind = 4 ∨ s.asking = true ∨ s.prompt = 4 ∨ stage s = true) → ¬ Past s.turn t → t.refund.eligible = s.refund.eligible

def Required (s t : Frame) (c : Command) : Prop :=
  refundFields s = true ∧ refundFields t = true ∧ refundLedger s t c ∧ refundInitial s t ∧
  phaseStep s t c = true ∧
  if refundStage s then refundAnswer s t c
  else if refundStage t then refundOpen s t c
  else LegacyRequired s t c ∧ refundStable s t c ∧ ¬ (s.prompt = 4 ∧ s.count = 1 ∧ s.refund.initial = 1 ∧ s.refund.eligible = true)

/-- A converted attack has the same effective face as a printed one.
    Recorded replies by the owner also count during the play phase. -/
def Remembers (s t : Frame) (c : Command) :=
  s.turn = t.turn →
    ("usedAttack" ∈ s.flags ∨ ((c.kind = 2 ∨
      (s.ruleEdition = 1 ∧ s.phase = 3 ∧ c.kind = 6 ∧ c.actor = s.owner)) ∧
        Targeting.tag (Intent.effective c) = 1)) →
      "usedAttack" ∈ t.flags

instance (s t : Frame) (c : Command) : Decidable (LegacyRequired s t c) := by
  unfold LegacyRequired Offered Answered Past Ask Force; infer_instance
instance (s t : Frame) (c : Command) : Decidable (refundOpen s t c) := by unfold refundOpen; infer_instance
instance (s t : Frame) (c : Command) : Decidable (refundAnswer s t c) := by unfold refundAnswer Past; infer_instance
instance (s t : Frame) (c : Command) : Decidable (refundLedger s t c) := by unfold refundLedger; infer_instance
instance (s t : Frame) : Decidable (refundInitial s t) := by unfold refundInitial; infer_instance
instance (s t : Frame) (c : Command) : Decidable (refundStable s t c) := by unfold refundStable Past; infer_instance
instance (s t : Frame) (c : Command) : Decidable (Required s t c) := by unfold Required; infer_instance
instance (s t : Frame) (c : Command) : Decidable (Remembers s t c) := by
  unfold Remembers; infer_instance

end OpenSha.Closing

namespace OpenSha.Refund
theorem exact_return {s t : Frame} (h : Closing.refundMoves s t) :
    t.transfers.head? = some ⟨s.refund.card-1,1,3+4*s.owner,false⟩ := by
  simp only [Closing.refundMoves,Bool.and_eq_true,beq_iff_eq] at h
  exact h.1.1.1

theorem batch_identity {s t : Frame} {c : Command} (h : Closing.refundOpen s t c) :
    s.count = 1 ∧ s.refund.initial = 1 ∧ t.refund.program = s.refund.program ∧
      t.refund.owner = s.refund.owner ∧ t.refund.anchor = s.refund.anchor := by
  obtain ⟨_,_,one,initial,_,_,_,_,_,_,_,_,_,_,same⟩ := h
  exact ⟨one,initial,same⟩

theorem live_grant {s : Frame} (valid : Closing.refundFields s) (asked : Closing.refundStage s) :
    ∃ a : Program, Closing.grantFor s = some (s.actor,a) ∧ s.refund.program = a.id ∧
      s.refund.owner = s.actor+1 ∧ available a s.actor s.owner s.refund.used = true ∧
      s.refund.initial = 1 ∧ s.refund.card-1 ∈ s.discard := by
  unfold Closing.refundStage at asked
  cases sub : Closing.grantFor s with
  | none =>
    simp [Closing.refundFields,sub,asked] at valid
    have zero := valid.1.1.1.1.1.1.1.2
    have positive := valid.2.1.2
    omega
  | some pair =>
    rcases pair with ⟨i,a⟩
    simp only [Closing.refundFields,sub,asked,if_true,Option.map_some,Option.getD_some,
      Option.any_some,Bool.and_eq_true,beq_iff_eq,List.contains_eq_mem] at valid
    obtain ⟨⟨⟨⟨⟨⟨⟨⟨id,owner⟩,_⟩,allowed⟩,_⟩,_⟩,_⟩,_⟩,⟨⟨⟨⟨_,initial⟩,eligible⟩,actor⟩,card⟩⟩ := valid
    have hi : i = s.actor := Nat.add_right_cancel (owner.symm.trans actor)
    subst i
    rw [eligible] at allowed
    have paid := allowed.symm
    simp only [Bool.and_eq_true] at paid
    exact ⟨a,rfl,id,actor,paid.2,initial,of_decide_eq_true card⟩

theorem accepted_return {s t : Frame} {c : Command} (step : Closing.Required s t c)
    (asked : Closing.refundStage s) (yes : c.choice = 0) (same : s.round = t.round) :
    t.transfers.head? = some ⟨s.refund.card-1,1,3+4*s.owner,false⟩ ∧
    t.refund.used = s.refund.used ++ [s.owner] ∧ t.refund.eligible = false ∧
    t.refund.card = 0 ∧ t.owner = s.owner ∧ t.prompt = 4 := by
  obtain ⟨_,_,credit,_,_,answer⟩ := step
  rw [if_pos asked] at answer
  unfold Closing.refundAnswer at answer
  rw [if_pos yes] at answer
  obtain ⟨_,_,_,_,cleared,_,actor,_,_,prompt,disabled,_,moves⟩ := answer
  simp [Closing.refundLedger,same,asked,yes] at credit
  exact ⟨exact_return moves,credit,disabled,cleared,actor,prompt⟩

theorem decline_free {s t : Frame} {c : Command} (step : Closing.Required s t c)
    (asked : Closing.refundStage s) (no : c.choice ≠ 0) :
    t.refund.used = (if s.round = t.round then s.refund.used else []) ∧ Closing.Past s.turn t := by
  obtain ⟨_,_,credit,_,_,answer⟩ := step
  rw [if_pos asked] at answer
  unfold Closing.refundAnswer at answer
  rw [if_neg no] at answer
  refine ⟨?_,answer.2.2.2.2.2.2⟩
  unfold Closing.refundLedger at credit
  split <;> simp_all only [if_true,if_false,and_false,not_false_eq_true]
end OpenSha.Refund

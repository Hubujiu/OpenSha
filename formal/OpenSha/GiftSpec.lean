import Std

namespace OpenSha.Gift

structure Plan where
  id : Nat
  version : String
  key : String
  trigger : String
  limit : String
  flag : String
  payment : String
  goal : Nat
  batch : Bool
  reward : String
  amount : Nat
  drawCap : Bool
  limitCap : Bool
  phase : String
  minimum : Nat
  first : String
  fromOwner : Bool
  count : Nat
  deriving Repr, DecidableEq

/-- Compute at most cap + 1 attainable sums per suffix. Every physical
    candidate is either consumed once or left out, even for equal ranks. -/
def reachable (cap : Nat) : List Nat → List Nat
  | [] => [0]
  | x :: xs =>
    let rest := reachable cap xs
    (List.range (cap+1)).filter fun k =>
      rest.contains k || (decide (x ≤ k) && rest.contains (k-x))

theorem attainable (cap : Nat) (xs : List Nat) (k : Nat) :
    k ∈ reachable cap xs ↔ k ≤ cap ∧ ∃ ys : List Nat, ys.Sublist xs ∧ ys.sum = k := by
  induction xs generalizing k with
  | nil => simp [reachable]; omega
  | cons x xs ih =>
    simp only [reachable,List.mem_filter,List.mem_range,Bool.or_eq_true,Bool.and_eq_true,
      decide_eq_true_eq,List.contains_iff_mem,ih]
    constructor
    · rintro ⟨h,⟨_,ys,sub,eq⟩|⟨hx,_,ys,sub,eq⟩⟩
      · exact ⟨by omega,ys,sub.cons x,eq⟩
      · exact ⟨by omega,x::ys,sub.cons₂ x,by rw [List.sum_cons]; omega⟩
    · rintro ⟨h,ys,sub,eq⟩
      refine ⟨by omega,?_⟩
      rcases List.sublist_cons_iff.mp sub with rest|⟨zs,rfl,hz⟩
      · exact Or.inl ⟨h,ys,rest,eq⟩
      · rw [List.sum_cons] at eq
        exact Or.inr ⟨by omega,by omega,zs,hz,by omega⟩

def possible (left : Nat) (ranks : List Nat) := (reachable left ranks).contains left
def usable (left rank : Nat) (others : List Nat) :=
  decide (rank ≤ left) && possible (left-rank) others

theorem prefix_possible (left rank : Nat) (others : List Nat) :
    usable left rank others ↔ ∃ ys : List Nat, ys.Sublist others ∧ rank + ys.sum = left := by
  simp only [usable,possible,Bool.and_eq_true,decide_eq_true_eq,List.contains_iff_mem,attainable]
  constructor
  · rintro ⟨_,_,ys,sub,eq⟩
    exact ⟨ys,sub,by omega⟩
  · rintro ⟨ys,sub,eq⟩
    exact ⟨by omega,by omega,ys,sub,by omega⟩

def opening (a : Plan) (cap : Nat) := if a.drawCap then cap else 0
def allowance (a : Plan) (cap : Nat) := if a.limitCap then cap else 0
theorem opening_cap (a : Plan) (cap : Nat) (h : a.drawCap) :
    opening a cap = cap := by simp [opening,h]
theorem hand_cap (a : Plan) (cap : Nat) (h : a.limitCap) :
    allowance a cap = cap := by simp [allowance,h]

def attacks (ids : List Nat) (tag : Nat → Nat) := ids.filter (fun id => tag id == 1)
theorem attack_cost {ids tag id} (h : id ∈ attacks ids tag) :
    id ∈ ids ∧ tag id = 1 := by simpa [attacks] using h

def credit (departed table played physical held : Bool) :=
  if departed then if table && played && physical then "reward" else "forget"
  else if held then "keep" else "forget"
theorem reward_scope {d t p r h} (ok : credit d t p r h = "reward") : d ∧ t ∧ p ∧ r := by
  cases d <;> cases h <;> simp [credit] at * <;> exact ok
theorem forget_departure (t p r h : Bool) : credit true t p r h ≠ "keep" := by
  cases t <;> cases p <;> cases r <;> simp [credit]

def visible (hand equipment : List Nat) : List (Option Nat) :=
  (if hand.isEmpty then [] else [none]) ++ equipment.map some
theorem hidden_index {hand equipment id} (h : some id ∈ visible hand equipment) : id ∈ equipment := by
  unfold visible at h
  split at h <;> simpa using h

def count (fixed hp size : Nat) :=
  if fixed == 0 then min hp size else if fixed ≤ size then fixed else 0
theorem gift_available (fixed hp size : Nat) : count fixed hp size ≤ size := by
  unfold count
  split
  · exact Nat.min_le_right _ _
  · split <;> omega

def reveal (hand : List Nat) := hand.map (fun id => ("reveal",id))
theorem reveal_all (hand : List Nat) : (reveal hand).map Prod.snd = hand := by
  simp [reveal,Function.comp_def]

def normalized (name : String) := if name == "火杀" || name == "雷杀" then "杀" else name
def eligible (sent held : List String) :=
  sent.filter (fun n => !(held.map normalized).contains (normalized n))
theorem absent_filter {sent held n} (h : n ∈ eligible sent held) :
    n ∈ sent ∧ normalized n ∉ held.map normalized := by simpa [eligible] using h
def refill (names : List String) (left : Nat) := (names.map normalized).eraseDups.length - left
theorem refill_bounded (names : List String) (left : Nat) :
    refill names left ≤ (names.map normalized).eraseDups.length := Nat.sub_le _ _

def recorded (turnSeat actor : Nat) (discard : Bool) := discard && actor == turnSeat
theorem discard_owner {s a d} (h : recorded s a d) : d ∧ a = s := by simpa [recorded] using h
def available (cards discarded : List Nat) := cards.filter discarded.contains
theorem return_member {cards discarded id} (h : id ∈ available cards discarded) :
    id ∈ cards ∧ id ∈ discarded := by simpa [available] using h
def mayUse (gift card : Nat) (asName : String) (materials : List Nat) :=
  gift == card && asName == "" && materials.isEmpty
theorem same_physical {gift card asName materials} (h : mayUse gift card asName materials) :
    gift = card ∧ asName = "" ∧ materials = [] := by
  simp [mayUse] at h
  exact ⟨h.1.1,h.1.2,h.2⟩

end OpenSha.Gift

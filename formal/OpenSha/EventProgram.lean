import Std
import Lean.Data.Json

namespace OpenSha.EventProgram

structure Branch where
  block : Nat
  index : Nat
  suits : List String
  yes : Nat
  no : Nat
  claimYes : Bool
  claimNo : Bool
  deriving Lean.FromJson, Lean.ToJson, Repr, DecidableEq

structure Plan where
  id : Nat
  key : String
  point : String
  needsSource : Bool
  needsMaterials : Bool
  unclaimed : Bool
  bonusFaces : List String
  bonus : Nat
  branches : List Branch
  deriving Lean.FromJson, Lean.ToJson, Repr, DecidableEq

def enabled (a : Plan) (source : Bool) (materials : Nat) (claimed : Bool) :=
  (!a.needsSource || source) && (!a.needsMaterials || materials > 0) && (!a.unclaimed || !claimed)

def matching (as : List Plan) (keys : List String) (point : String) :=
  as.filter fun a => a.point == point && keys.contains a.key

def listeners (as : List Plan) (keys : List String) (point : String) (source : Bool) (materials : Nat) (claimed : Bool) :=
  (matching as keys point).filter (fun a => enabled a source materials claimed)

theorem listener_iff {as : List Plan} {keys : List String} {point : String} {src : Bool} {n : Nat} {a : Plan} {claimed : Bool} :
    a ∈ listeners as keys point src n claimed ↔ a ∈ as ∧ a.point = point ∧ a.key ∈ keys ∧
      (a.needsSource = false ∨ src = true) ∧ (a.needsMaterials = false ∨ 0 < n) ∧
      (a.unclaimed = false ∨ claimed = false) := by
  simp [listeners,matching,enabled,and_assoc,and_left_comm,and_comm]

theorem requires_source {as : List Plan} {keys : List String} {point : String} {n : Nat} {a : Plan}
    {claimed : Bool} (requires : a.needsSource = true) : a ∉ listeners as keys point false n claimed := by
  simp [listener_iff,requires]

theorem requires_materials {as : List Plan} {keys : List String} {point : String} {src : Bool} {a : Plan}
    {claimed : Bool} (requires : a.needsMaterials = true) : a ∉ listeners as keys point src 0 claimed := by
  simp [listener_iff,requires]

theorem no_double_claim {as : List Plan} {keys : List String} {point : String} {src : Bool} {a : Plan}
    {n : Nat} (requires : a.unclaimed = true) : a ∉ listeners as keys point src n true := by
  simp [listener_iff,requires]

structure Closing where
  id : Nat
  tag : String
  owner : String
  draw : Nat
  flip : Bool
  deriving Repr, DecidableEq

def settlement (a : Closing) (accept : Bool) (available : Nat) : Nat × Bool :=
  if accept then (min a.draw available, a.flip) else (0,false)

theorem decline_quiet (a : Closing) (n : Nat) :
    settlement a false n = (0,false) := by rfl

theorem draw_bound (a : Closing) (n : Nat) (b : Bool) :
    (settlement a b n).1 ≤ n ∧ (settlement a b n).1 ≤ a.draw := by
  cases b <;> simp [settlement] <;> omega

-- The physical ledger guarantees a unique hand. Menu order is hand-major,
-- followed by living recipient order, excluding the chooser.
def giftPairs (hand living : List Nat) (owner given cap : Nat) : List (Nat × Nat) :=
  if given < cap then
    hand.flatMap fun card => (living.filter (· != owner)).map fun target => (card,target)
  else []

theorem gift_authority {hand living : List Nat} {owner given cap card target : Nat}
    (h : (card,target) ∈ giftPairs hand living owner given cap) :
    card ∈ hand ∧ target ∈ living ∧ target ≠ owner := by
  unfold giftPairs at h
  split at h
  · simp at h
    exact h
  · contradiction

theorem gift_remaining {hand living : List Nat} {owner given cap card target : Nat}
    (h : (card,target) ∈ giftPairs hand living owner given cap) :
    given + 1 ≤ cap ∧ cap - (given + 1) < cap - given := by
  unfold giftPairs at h
  split at h
  · omega
  · contradiction

def below (size hp cap : Nat) (bound : String) (fixed : Nat) : Bool :=
  decide (size < if bound == "maxHp" then cap else if bound == "hp" then hp else fixed)

theorem below_iff (size hp cap : Nat) :
    below size hp cap "maxHp" 0 = true ↔ size < cap := by simp [below]

def bundles (lo hi : Nat) : List Nat → List (List Nat)
  | [] => []
  | x :: xs =>
    (if lo = 1 then [[x]] else []) ++
    (if hi = 2 then xs.map (fun y => [x,y]) else []) ++ bundles lo hi xs

theorem bundled {lo hi : Nat} (bounds : 1 ≤ lo ∧ lo ≤ hi ∧ hi ≤ 2) {xs ids : List Nat}
    (distinct : xs.Nodup) (ok : ids ∈ bundles lo hi xs) :
    ids.Nodup ∧ ids ⊆ xs ∧ lo ≤ ids.length ∧ ids.length ≤ hi := by
  induction xs with
  | nil => simp [bundles] at ok
  | cons x xs ih =>
    obtain ⟨fresh,rest⟩ := List.nodup_cons.mp distinct
    simp only [bundles,List.mem_append] at ok
    rcases ok with (one | two) | tail
    · split at one
      · simp at one
        subst ids
        simp
        omega
      · simp at one
    · split at two
      · obtain ⟨y,mem,rfl⟩ := List.mem_map.mp two
        have ne : x ≠ y := by rintro rfl; exact fresh mem
        have part : [x,y] ⊆ x :: xs := by simp [mem]
        exact ⟨by simp [ne],part,by simp; omega,by simp; omega⟩
      · simp at two
    · obtain ⟨nd,sub,range⟩ := ih rest tail
      exact ⟨nd,fun i h => List.mem_cons_of_mem x (sub h),range⟩

def outcome (b : Branch) (suit : String) :=
  if b.suits.contains suit then (b.yes,b.claimYes) else (b.no,b.claimNo)

theorem outcome_matches (b : Branch) (suit : String) (ok : suit ∈ b.suits) :
    outcome b suit = (b.yes,b.claimYes) := by simp [outcome,ok]

theorem outcome_miss (b : Branch) (suit : String) (miss : suit ∉ b.suits) :
    outcome b suit = (b.no,b.claimNo) := by simp [outcome,miss]

def nextPoint (remaining : Nat) : Option Nat :=
  if remaining > 1 then some (remaining-1) else none

theorem point_decreases {a b : Nat} (h : nextPoint a = some b) :
    0 < b ∧ b < a ∧ b + 1 = a := by
  simp [nextPoint] at h
  omega

def turnBonus (as : List Plan) (flags : List String) (face : String) :=
  (as.map fun a => if flags.contains a.key && a.bonusFaces.contains face then a.bonus else 0).sum

theorem no_bonus_without_marks (as : List Plan) (face : String) : turnBonus as [] face = 0 := by
  induction as with
  | nil => simp [turnBonus]
  | cons a tl ih => simp [turnBonus] at ih ⊢; exact ih

theorem bonus_insensitive_to_duplicate (as : List Plan) (flags : List String) (face key : String) :
    turnBonus as (key::key::flags) face = turnBonus as (key::flags) face := by
  unfold turnBonus
  congr 1
  apply List.map_congr_left
  intro a _
  by_cases same : a.key = key <;> simp [same]

end OpenSha.EventProgram

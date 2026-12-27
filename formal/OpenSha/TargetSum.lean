import Lean

/-! Verify the subset budget used while constructing a target list.
Equal weights are individual seats, never an unlimited denomination. -/
namespace OpenSha.TargetSum
open Lean List

def sums : List Nat → List Nat
  | [] => [0]
  | n::ns =>
    let rest := sums ns
    rest ++ rest.map (n + ·)

theorem exact_sum (xs : List Nat) (k : Nat) :
    k ∈ sums xs ↔ ∃ ys, ys <+ xs ∧ ys.sum = k := by
  induction xs generalizing k with
  | nil => simp [sums,eq_comm]
  | cons n ns ih =>
    simp only [sums,List.mem_append,List.mem_map,ih]
    constructor
    · rintro (⟨ys,sub,rfl⟩ | ⟨_,⟨ys,sub,rfl⟩,rfl⟩)
      · exact ⟨ys,sub.cons _,rfl⟩
      · exact ⟨n::ys,sub.cons₂ _,by simp⟩
    · rintro ⟨ys,sub,rfl⟩
      rcases List.sublist_cons_iff.mp sub with h|⟨zs,rfl,h⟩
      · exact .inl ⟨ys,h,rfl⟩
      · exact .inr ⟨zs.sum,⟨zs,h,rfl⟩,by simp⟩

def canSelect (amount weight : Nat) (others : List Nat) :=
  weight ≤ amount && (sums others).contains (amount-weight)

theorem viable (amount weight : Nat) (others : List Nat) :
    canSelect amount weight others ↔ ∃ rest, rest <+ others ∧ weight + rest.sum = amount := by
  simp only [canSelect,Bool.and_eq_true,decide_eq_true_eq,List.contains_iff_mem,exact_sum]
  constructor
  · rintro ⟨_,rest,sub,_⟩
    exact ⟨rest,sub,by omega⟩
  · rintro ⟨rest,sub,_⟩
    exact ⟨by omega,rest,sub,by omega⟩

theorem no_reuse {xs : List Nat} {k : Nat} (member : k ∈ sums xs) :
    k ≤ xs.sum := by
  obtain ⟨ys,h,rfl⟩ := (exact_sum xs k).mp member
  clear member
  induction h with
  | slnil => simp
  | cons n h ih => rw [List.sum_cons]; omega
  | cons₂ n h ih => rw [List.sum_cons,List.sum_cons]; omega

structure Example where
  weights : List Nat
  possible : List Bool
  deriving FromJson

def verify (e : Example) :=
  e.weights.length ≤ 10 && e.weights.all (fun n => 0 < n && n ≤ 32) &&
    e.possible.length == e.weights.sum+2 &&
    let actual := sums e.weights
    e.possible.zipIdx.all fun (v,k) => v == actual.contains k

theorem marker_correct {e : Example} {v : Bool} {k : Nat}
    (ok : verify e) (inTable : (v,k) ∈ e.possible.zipIdx) :
    v ↔ ∃ ys, ys <+ e.weights ∧ ys.sum = k := by
  have correct := ((Bool.and_eq_true _ _).mp ok).2
  have entry := List.all_eq_true.mp correct _ inTable
  simp only [beq_iff_eq] at entry
  rw [entry,List.contains_iff_mem,exact_sum]

end OpenSha.TargetSum

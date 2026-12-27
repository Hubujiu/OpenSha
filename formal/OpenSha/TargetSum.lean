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

def offset : List Int → Int
  | [] => 0
  | x :: xs => min x 0 + offset xs

/-- The complement of each negative element has the same positive cost
as the absolute value of that element. A zero-weight seat remains optional. -/
theorem signed_sum (xs : List Int) (k : Int) :
    (∃ t ∈ sums (xs.map Int.natAbs), offset xs + (t : Int) = k) ↔
    ∃ ys, ys <+ xs ∧ ys.sum = k := by
  induction xs generalizing k with
  | nil => simp [offset,sums,eq_comm]
  | cons x xs ih =>
    simp only [List.map_cons,sums,List.mem_append,List.mem_map,offset]
    constructor
    · rintro ⟨t,h | ⟨n,h,rfl⟩,rfl⟩
      · obtain ⟨ys,sub,eq⟩ := (ih _).mp ⟨t,h,rfl⟩
        by_cases x < 0
        · exact ⟨x::ys,sub.cons₂ _,by rw [List.sum_cons]; omega⟩
        · exact ⟨ys,sub.cons _,by omega⟩
      · obtain ⟨ys,sub,eq⟩ := (ih _).mp ⟨n,h,rfl⟩
        by_cases x < 0
        · exact ⟨ys,sub.cons _,by omega⟩
        · exact ⟨x::ys,sub.cons₂ _,by rw [List.sum_cons]; omega⟩
    · rintro ⟨ys,sub,rfl⟩
      rcases List.sublist_cons_iff.mp sub with h|⟨zs,rfl,h⟩
      · obtain ⟨t,mem,eq⟩ := (ih _).mpr ⟨ys,h,rfl⟩
        by_cases x < 0
        · exact ⟨x.natAbs+t,.inr ⟨t,mem,rfl⟩,by omega⟩
        · exact ⟨t,.inl mem,by omega⟩
      · obtain ⟨t,mem,eq⟩ := (ih _).mpr ⟨zs,h,rfl⟩
        by_cases x < 0
        · exact ⟨t,.inl mem,by rw [List.sum_cons]; omega⟩
        · exact ⟨x.natAbs+t,.inr ⟨t,mem,rfl⟩,by rw [List.sum_cons]; omega⟩

structure Example where
  weights : List Int
  possible : List Bool
  deriving FromJson

def verify (e : Example) :=
  e.weights.length ≤ 10 && e.weights.all (fun n => n.natAbs ≤ 32) &&
    e.possible.length == (e.weights.map Int.natAbs).sum+2 &&
    let actual := sums (e.weights.map Int.natAbs)
    e.possible.zipIdx.all fun (v,k) => v == actual.contains k

theorem marker_correct {e : Example} {v : Bool} {k : Nat}
    (ok : verify e) (inTable : (v,k) ∈ e.possible.zipIdx) :
    v ↔ ∃ ys, ys <+ e.weights ∧ ys.sum = offset e.weights + (k : Int) := by
  have correct := ((Bool.and_eq_true _ _).mp ok).2
  have entry := List.all_eq_true.mp correct _ inTable
  simp only [beq_iff_eq] at entry
  rw [entry,List.contains_iff_mem,← signed_sum]
  constructor
  · exact fun h => ⟨k,h,rfl⟩
  · rintro ⟨t,h,eq⟩
    have same : t = k := by omega
    exact same ▸ h

end OpenSha.TargetSum

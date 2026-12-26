import OpenSha.Logic
import Lean.Data.Json

/-!
An occurrence is a pair of rule id and owner. A rule can be attached to
many seats. A seat can have many rules. Neither list positions nor captions
are identities. Both orders below are total even on an empty table.
-/
namespace OpenSha.Ruleset

structure Key where
  owner : Nat
  id : Nat
  deriving DecidableEq, Repr, Lean.FromJson, Lean.ToJson

structure Priority where
  layer : Nat   -- 0 general, 1 equipment, 2 card, 3 base
  priority : Int
  later : Bool
  deriving DecidableEq, Repr, Lean.FromJson, Lean.ToJson

abbrev Order := Key → Priority

structure Rank where
  a : Int
  b : Int
  c : Int
  d : Int
  e : Int
  f : Int
  deriving DecidableEq, Repr

def rank (m : Order) (anchor : Nat) (conflict : Bool) (x : Key) : Rank :=
  let p := m x
  let wrapped : Int := if x.owner < anchor then 1 else 0
  if conflict then ⟨p.layer,-p.priority,wrapped,x.owner,x.id,0⟩
  else ⟨if p.later then 1 else 0,wrapped,x.owner,p.layer,-p.priority,x.id⟩

def Rank.LE (x y : Rank) :=
  x.a < y.a ∨ x.a = y.a ∧
   (x.b < y.b ∨ x.b = y.b ∧
    (x.c < y.c ∨ x.c = y.c ∧
     (x.d < y.d ∨ x.d = y.d ∧
      (x.e < y.e ∨ x.e = y.e ∧ x.f ≤ y.f))))

theorem Rank.total (x y : Rank) : x.LE y ∨ y.LE x := by unfold LE; omega
theorem Rank.trans {x y z : Rank} (xy : x.LE y) (yz : y.LE z) : x.LE z := by
  unfold LE at *; omega
theorem Rank.antisymm {x y : Rank} (xy : x.LE y) (yx : y.LE x) : x = y := by
  cases x; cases y
  simp only [LE] at xy yx
  congr <;> omega

theorem rank_injective {m : Order} {first : Nat} {conflict : Bool} {x y : Key}
    (h : rank m first conflict x = rank m first conflict y) : x = y := by
  cases x; cases y
  cases conflict <;> simp only [rank, Bool.false_eq_true, if_false, if_true, Rank.mk.injEq] at h <;>
    congr <;> omega

open Expr in
def compareCode : Test :=
  .lt (arg 0) (arg 6) ⋎ .eq (arg 0) (arg 6) ⋏
  (.lt (arg 1) (arg 7) ⋎ .eq (arg 1) (arg 7) ⋏
  (.lt (arg 2) (arg 8) ⋎ .eq (arg 2) (arg 8) ⋏
  (.lt (arg 3) (arg 9) ⋎ .eq (arg 3) (arg 9) ⋏
  (.lt (arg 4) (arg 10) ⋎ .eq (arg 4) (arg 10) ⋏ .le (arg 5) (arg 11)))))

def earlier (x y : Rank) :=
  decide (compareCode.code.eval [x.a,x.b,x.c,x.d,x.e,x.f,y.a,y.b,y.c,y.d,y.e,y.f] = 1)

theorem earlier_iff (x y : Rank) : earlier x y = true ↔ x.LE y := by
  rw [earlier,decide_eq_true_eq,Test.correct]; rfl

def prior (m : Order) (a : Nat) (conflict : Bool) (x y : Key) :=
  earlier (rank m a conflict x) (rank m a conflict y)

def agenda (m : Order) (a : Nat) (conflict : Bool) (xs : List Key) :=
  xs.mergeSort (prior m a conflict)

theorem ordered (m : Order) (a : Nat) (c : Bool) (xs : List Key) :
    (agenda m a c xs).Pairwise (fun x y => prior m a c x y = true) := by
  apply List.sorted_mergeSort
  · intro x y z h g
    simp only [prior,earlier_iff] at *
    exact Rank.trans h g
  · intro x y
    simp only [Bool.or_eq_true,prior,earlier_iff]
    exact Rank.total _ _

theorem complete (m : Order) (a : Nat) (c : Bool) (xs : List Key) :
    (agenda m a c xs).Perm xs := List.mergeSort_perm _ _

theorem once_per_window (m : Order) (a : Nat) (c : Bool) {xs : List Key} (unique : xs.Nodup) :
    (agenda m a c xs).Nodup := (complete _ _ _ _).nodup_iff.mpr unique

theorem prior_antisymm {m : Order} {a : Nat} {c : Bool} {x y : Key}
    (xy : prior m a c x y = true) (yx : prior m a c y x = true) : x = y := by
  simp only [prior,earlier_iff] at xy yx
  exact rank_injective (Rank.antisymm xy yx)

private theorem same_sorted {m : Order} {a : Nat} {c : Bool} {xs ys : List Key}
    (p : xs.Perm ys) (u : xs.Pairwise (fun x y => prior m a c x y = true))
    (v : ys.Pairwise (fun x y => prior m a c x y = true)) : xs = ys := by
  induction xs generalizing ys with
  | nil => exact p.symm.eq_nil.symm
  | cons x xs ih =>
    cases ys with
    | nil => exact p.eq_nil
    | cons y ys =>
      obtain ⟨hu,tu⟩ := List.pairwise_cons.mp u
      obtain ⟨hv,tv⟩ := List.pairwise_cons.mp v
      have equal : x = y := by
        by_cases eq : x = y
        · exact eq
        have mid := (List.mem_cons.mp (p.mem_iff.mp (List.mem_cons_self (a:=x) (l:=xs)))).resolve_left eq
        have left := (List.mem_cons.mp (p.mem_iff.mpr (List.mem_cons_self (a:=y) (l:=ys)))).resolve_left (Ne.symm eq)
        exact prior_antisymm (hu _ left) (hv _ mid)
      subst y
      rw [ih p.cons_inv tu tv]

/-- The order of registration is not a hidden source of game semantics. -/
theorem registration_independent (m : Order) (a : Nat) (c : Bool) {xs ys : List Key}
    (p : xs.Perm ys) : agenda m a c xs = agenda m a c ys :=
  same_sorted ((complete _ _ _ _).trans (p.trans (complete _ _ _ _).symm))
    (ordered _ _ _ _) (ordered _ _ _ _)

theorem first_wins {m : Order} {a : Nat} {c : Bool} {xs : List Key} {x : Key}
    (top : (agenda m a c xs).head? = some x) :
    x ∈ xs ∧ ∀ y ∈ xs, prior m a c x y = true := by
  obtain ⟨tail,h⟩ := List.head?_eq_some_iff.mp top
  have path := complete m a c xs
  have ord := ordered m a c xs
  rw [h] at path ord
  refine ⟨path.mem_iff.mp (by simp),?_⟩
  intro y hy
  rcases List.mem_cons.mp (path.mem_iff.mpr hy) with rfl|rest
  · simp [prior,earlier_iff,Rank.LE]
  · exact (List.pairwise_cons.mp ord).1 y rest

theorem higher_source_wins {m : Order} {a : Nat} {xs : List Key} {x : Key}
    (top : (agenda m a true xs).head? = some x) :
    ∀ y ∈ xs, (m x).layer ≤ (m y).layer ∧
      ((m x).layer = (m y).layer → (m y).priority ≤ (m x).priority) := by
  intro y hy
  have h := (first_wins top).2 y hy
  simp only [prior,earlier_iff,rank,if_true,Rank.LE] at h
  omega

def seatBefore (anchor x y : Nat) :=
  (anchor ≤ x ∧ y < anchor) ∨ ((x < anchor ↔ y < anchor) ∧ x < y)

theorem execution_order {m : Order} {a : Nat} {x y : Key} (h : prior m a false x y = true) :
    ((m x).later = true → (m y).later = true) ∧
    ((m x).later = (m y).later →
      seatBefore a x.owner y.owner ∨ x.owner = y.owner ∧
        ((m x).layer < (m y).layer ∨ (m x).layer = (m y).layer ∧
          ((m y).priority < (m x).priority ∨
            (m x).priority = (m y).priority ∧ x.id ≤ y.id))) := by
  simp only [prior,earlier_iff,rank,Bool.false_eq_true,if_false,Rank.LE] at h
  unfold seatBefore
  cases hx : (m x).later <;> cases hy : (m y).later <;>
    by_cases sx : x.owner < a <;> by_cases sy : y.owner < a <;>
    simp [hx,hy,sx,sy] at h ⊢ <;> omega

end OpenSha.Ruleset

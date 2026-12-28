import Lean.Data.Json
import Std

namespace OpenSha.Query

structure Condition where
  fact : String
  allowed : List String
  deriving Lean.FromJson, Lean.ToJson, DecidableEq, Repr

structure Clause where
  id : Nat
  versionKey : String
  key : String
  point : String
  conditions : List Condition
  value : String
  announce : String
  deriving Lean.FromJson, Lean.ToJson, DecidableEq, Repr

abbrev Facts := List (String × String)

def holds (xs : Facts) (c : Condition) : Bool :=
  xs.any (fun p => p.1 == c.fact && c.allowed.contains p.2)

def eligible (keys : List String) (point : String) (xs : Facts) (c : Clause) : Bool :=
  c.point == point && keys.contains c.key && c.conditions.all (holds xs)

def run (rules : List Clause) (keys : List String) (point : String) (xs : Facts) :=
  rules.filter (eligible keys point xs)

theorem enabled_iff {rules : List Clause} {keys : List String} {pt : String} {xs : Facts} {c : Clause} :
    c ∈ run rules keys pt xs ↔ c ∈ rules ∧ c.point = pt ∧ c.key ∈ keys ∧
      ∀ cond ∈ c.conditions, ∃ p ∈ xs, p.1 = cond.fact ∧ p.2 ∈ cond.allowed := by
  simp [run,eligible,holds,List.all_eq_true,List.any_eq_true,and_assoc]

theorem authority {rules : List Clause} {keys : List String} {pt : String} {xs : Facts} {c : Clause}
    (ok : c ∈ run rules keys pt xs) : c.key ∈ keys := (enabled_iff.mp ok).2.2.1

theorem missing_fact {rules : List Clause} {keys : List String} {pt : String} {xs : Facts}
    {c : Clause} {cond : Condition} (requires : cond ∈ c.conditions)
    (absent : ∀ p ∈ xs, p.1 ≠ cond.fact) : c ∉ run rules keys pt xs := by
  intro ok
  obtain ⟨p,mem,eq,_⟩ := (enabled_iff.mp ok).2.2.2 cond requires
  exact absent p mem eq

theorem monotone_keys {rules : List Clause} {a b : List String} {pt : String} {xs : Facts}
    (sub : a ⊆ b) : run rules a pt xs ⊆ run rules b pt xs := by
  intro c h
  obtain ⟨mem,point,key,conditions⟩ := enabled_iff.mp h
  exact enabled_iff.mpr ⟨mem,point,sub key,conditions⟩

def responseCount (xs : List Clause) :=
  xs.foldl (fun n c => max n ((c.value.toNat?).getD 1)) 1

theorem response_bounded (xs : List Clause)
    (bounds : ∀ c ∈ xs, (c.value.toNat?).getD 1 ≤ 4) :
    1 ≤ responseCount xs ∧ responseCount xs ≤ 4 := by
  suffices ∀ n : Nat, 1 ≤ n → n ≤ 4 →
      let r := xs.foldl (fun x c => max x ((c.value.toNat?).getD 1)) n
      1 ≤ r ∧ r ≤ 4 from this 1 (by decide) (by decide)
  induction xs with
  | nil => intro n lo hi; exact ⟨lo,hi⟩
  | cons c cs ih =>
    intro n lo hi
    apply ih (fun d hd => bounds d (List.mem_cons_of_mem c hd))
    · exact Nat.le_trans lo (Nat.le_max_left _ _)
    · have h := bounds c (by simp)
      change max n ((c.value.toNat?).getD 1) ≤ 4
      omega

end OpenSha.Query

import Std

namespace OpenSha.Refund

structure Program where
  id : Nat
  version : String
  key : String
  kind : String
  scope : String
  width : Nat
  credit : Nat
  reward : Nat
  branch : String
  deriving Repr, DecidableEq

def closed (a : Program) :=
  2700001 ≤ a.id && a.id ≤ 2799999 && !a.version.isEmpty && !a.key.isEmpty &&
  a.kind == "afterDiscard" && ["any","owner","other"].contains a.scope &&
  a.width == 1 && a.credit == 1 && a.reward ≤ 1 && !a.branch.isEmpty

def eligible (a : Program) (i j : Nat) :=
  a.scope == "any" || (a.scope == "owner" && i == j) || (a.scope == "other" && i != j)
def available (a : Program) (i j : Nat) (used : List Nat) :=
  eligible a i j && !used.contains j
def complete (a : Program) (initial paid debt : Nat) :=
  initial == a.width && paid == initial && debt == 0
def draws (a : Program) := a.reward == 1
def owed (a : Program) (self stock : Bool) :=
  if draws a && self && stock then 2 else 1

theorem single_only {a : Program} {n k d : Nat} (ha : closed a) (h : complete a n k d) :
    n = 1 ∧ k = 1 ∧ d = 0 := by
  simp only [closed,Bool.and_eq_true,beq_iff_eq] at ha
  simp [complete,ha.1.1.1.2] at h
  exact ⟨h.1.1,h.1.2.trans h.1.1,h.2⟩
theorem multi_excluded {a : Program} {n k d : Nat} (ha : closed a) (large : 1 < n) :
    complete a n k d = false := by
  cases h : complete a n k d with
  | false => rfl
  | true => have := (single_only ha h).1; omega
theorem used_once (a : Program) (i j : Nat) (used : List Nat) :
    available a i j (used ++ [j]) = false := by simp [available]
theorem other_unchanged {a : Program} {i j k : Nat} (used : List Nat) (different : j ≠ k) :
    available a i j (used ++ [k]) = available a i j used := by
  simp [available,different, List.contains_eq_mem]
theorem debt_bounded (a : Program) (self stock : Bool) :
    0 < owed a self stock ∧ owed a self stock ≤ 2 := by unfold owed; split <;> decide
theorem no_card_no_bonus (a : Program) (self : Bool) : owed a self false = 1 := by simp [owed]
theorem receiver_only (a : Program) (stock : Bool) : owed a false stock = 1 := by simp [owed]
end OpenSha.Refund

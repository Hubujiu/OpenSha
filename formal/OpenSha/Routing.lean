import Lean.Data.Json
import OpenSha.Logic

namespace OpenSha.Routing
open Expr

/-- Locations 0..2 are draw pile, discard pile and processing area.
Seat i owns 3+4i (hand), 4+4i (equipment), 5+4i (delays), 6+4i (storage). -/
structure Move where
  id : Nat
  src : Nat
  dst : Nat
  bottom : Bool
  deriving Lean.FromJson, Lean.ToJson, DecidableEq, Repr

def kind (z : Nat) := if z < 3 then z else if z ≥ 43 then 7 else 3 + (z - 3) % 4

def path : Test :=
  (.eq (arg 0) 0 ⋏ (.eq (arg 1) 2 ⋎ .eq (arg 1) 3)) ⋎
  (.eq (arg 0) 1 ⋏ .eq (arg 1) 0) ⋎
  (.eq (arg 0) 2 ⋏ (.eq (arg 1) 0 ⋎ .eq (arg 1) 1 ⋎ (.le 3 (arg 1) ⋏ .le (arg 1) 5))) ⋎
  (.eq (arg 0) 3 ⋏ ((.le 1 (arg 1) ⋏ .le (arg 1) 3) ⋎ .eq (arg 1) 6)) ⋎
  (.eq (arg 0) 4 ⋏ .le 1 (arg 1) ⋏ .le (arg 1) 4) ⋎
  (.eq (arg 0) 5 ⋏ .le 1 (arg 1) ⋏ .le (arg 1) 3) ⋎
  (.eq (arg 0) 6 ⋏ (.eq (arg 1) 1 ⋎ .eq (arg 1) 2 ⋎ .eq (arg 1) 6))

def Path (a b : Int) : Prop :=
  (a = 0 ∧ (b = 2 ∨ b = 3)) ∨ (a = 1 ∧ b = 0) ∨
  (a = 2 ∧ (b = 0 ∨ b = 1 ∨ (3 ≤ b ∧ b ≤ 5))) ∨
  (a = 3 ∧ ((1 ≤ b ∧ b ≤ 3) ∨ b = 6)) ∨
  (a = 4 ∧ 1 ≤ b ∧ b ≤ 4) ∨ (a = 5 ∧ 1 ≤ b ∧ b ≤ 3) ∨
  (a = 6 ∧ (b = 1 ∨ b = 2 ∨ b = 6))

theorem path_iff (a b : Int) : path.code.eval [a,b] = 1 ↔ Path a b := by
  rw [Test.correct]; rfl

-- The position ledger checks source and destination only. The ordinary
-- path VM is unchanged. Kernel.deckOrder requires a scoped discard receipt.
def recovery (m : Move) := m.src = 1 ∧ kind m.dst = 3 ∧ m.bottom = false

-- An attachment is a separate physical zone. Only the processing area
-- can supply it. It never pays an action.
def attachment (n : Nat) (m : Move) : Prop :=
  (43 ≤ m.src ∧ m.src < 43+n ∧ (m.dst = 1 ∨ m.dst = 2)) ∨
  (43 ≤ m.dst ∧ m.dst < 43+n ∧
    m.src = 2)

instance (n : Nat) (m : Move) : Decidable (attachment n m) := by unfold attachment; infer_instance

-- The transition's inventory gate must authorize the one named physical
-- price. This is only a structural route, not independently legal payment.
def topPayment (m : Move) : Prop := m.dst = 0 ∧ (kind m.src = 3 ∨ kind m.src = 4) ∧ m.bottom = false

instance (m : Move) : Decidable (topPayment m) := by unfold topPayment; infer_instance

def valid (n : Nat) (b : Array Nat) (m : Move) : Bool :=
  b[m.id]? == some m.src && m.src != m.dst &&
  (decide (m.src < 3+4*n ∧ m.dst < 3+4*n) &&
   decide (path.code.eval [kind m.src, kind m.dst] = 1 ∨ (m.src = 1 ∧ kind m.dst = 3 ∧ m.bottom = false) ∨ topPayment m) ||
   decide (attachment n m))

def Legal (n : Nat) (b : Array Nat) (m : Move) : Prop :=
  b[m.id]? = some m.src ∧ m.src ≠ m.dst ∧ ((m.src < 3+4*n ∧ m.dst < 3+4*n ∧
    (Path (kind m.src) (kind m.dst) ∨ recovery m ∨ topPayment m)) ∨ attachment n m)

theorem valid_iff (n : Nat) (b : Array Nat) (m : Move) :
    valid n b m = true ↔ Legal n b m := by
  simp only [valid,Legal,recovery, Bool.or_eq_true, Bool.and_eq_true,beq_iff_eq,bne_iff_ne,decide_eq_true_eq,path_iff,and_assoc]

def run (n : Nat) : Array Nat → List Move → Option (Array Nat)
  | b, [] => some b
  | b, m :: ms => if valid n b m then run n (b.setIfInBounds m.id m.dst) ms else none

inductive Transfers (n : Nat) : Array Nat → List Move → Array Nat → Prop where
  | nil (b) : Transfers n b [] b
  | cons {a b : Array Nat} {m : Move} {ms : List Move} :
      Legal n a m → Transfers n (a.setIfInBounds m.id m.dst) ms b → Transfers n a (m :: ms) b

theorem run_iff {n : Nat} {a b : Array Nat} {ms : List Move} :
    run n a ms = some b ↔ Transfers n a ms b := by
  induction ms generalizing a with
  | nil =>
    constructor
    · intro h; exact Option.some.inj h ▸ Transfers.nil a
    · intro h; cases h; rfl
  | cons m ms ih =>
    constructor
    · rw [run]
      split
      · rename_i yes
        exact fun h => .cons ((valid_iff _ _ _).mp yes) (ih.mp h)
      · simp
    · intro h
      cases h with
      | cons legal rest => rw [run, if_pos ((valid_iff _ _ _).mpr legal)]; exact ih.mpr rest

theorem untouched {n i : Nat} {a b : Array Nat} {ms : List Move}
    (ok : Transfers n a ms b) (absent : i ∉ ms.map Move.id) : b[i]? = a[i]? := by
  induction ok with
  | nil => rfl
  | @cons a b m ms _ _ ih =>
    simp only [List.map_cons,List.mem_cons,not_or] at absent
    rw [ih absent.2,Array.getElem?_setIfInBounds,if_neg (Ne.symm absent.1)]

theorem first_move {n : Nat} {b : Array Nat} {m : Move}
    (ok : Legal n b m) :
    (b.setIfInBounds m.id m.dst)[m.id]? = some m.dst ∧
    ∀ i, i ≠ m.id → (b.setIfInBounds m.id m.dst)[i]? = b[i]? := by
  have range : m.id < b.size := by
    by_cases h : m.id < b.size
    · exact h
    · have := ok.1
      simp [Array.getElem?_eq_none (by omega : b.size ≤ m.id)] at this
  simp [Array.getElem?_setIfInBounds,range]
  intro i neq; simp [Ne.symm neq]

theorem no_double_spend {a b : Array Nat} {m : Move} {ms : List Move} {n : Nat}
    (ok : Transfers n a (m :: m :: ms) b) : False := by
  cases ok with
  | cons one rest =>
    cases rest with
    | cons two _ => exact one.2.1 (Option.some.inj (two.1.symm.trans (first_move one).1))

end OpenSha.Routing

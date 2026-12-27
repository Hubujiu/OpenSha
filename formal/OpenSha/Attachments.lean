import OpenSha.Routing

/-! Lab-only extended ledger. Physical card addresses 43..52 identify
attachments of either visibility, separate from a treasure's hidden storage. -/
namespace OpenSha.Attachments
open Expr Routing

def slot (s : Nat) := 43 + s
def present (n z : Nat) := z < 3 + 4*n || (43 ≤ z && z < slot n)
def owner (z : Nat) := if 43 ≤ z then z-43 else (z-3)/4
def zone (z : Nat) := if 43 ≤ z then 7 else kind z

theorem disjoint {n s : Nat} (players : n ≤ 10) (seat : s < n) :
    3 + 4*n ≤ slot s ∧ present n (slot s) ∧ owner (slot s) = s ∧ zone (slot s) = 7 := by
  simp [slot,present,owner,zone]; omega

def extra : Test :=
  (.eq (arg 0) 1 ⋏ .eq (arg 1) 3) ⋎
  (.eq (arg 0) 2 ⋏ .eq (arg 1) 7) ⋎
  (.eq (arg 0) 7 ⋏ (.eq (arg 1) 1 ⋎ .eq (arg 1) 2))

theorem extra_exact (a b : Int) :
    extra.code.eval [a,b] = 1 ↔
    (a = 1 ∧ b = 3) ∨ (a = 2 ∧ b = 7) ∨ (a = 7 ∧ (b = 1 ∨ b = 2)) := by
  rw [Test.correct]; rfl

/-- A selected attachment cannot enter a hand as a normal card. -/
theorem no_shortcut (b : Int) (h : path.code.eval [7,b] = 1 ∨ extra.code.eval [7,b] = 1) :
    b = 1 ∨ b = 2 := by
  rw [path_iff,extra_exact] at h
  unfold Path at h
  omega

def valid (n : Nat) (b : Array Nat) (m : Move) :=
  let a := zone m.src
  let z := zone m.dst
  b[m.id]? == some m.src && m.src != m.dst && present n m.src && present n m.dst &&
    decide (path.code.eval [a,z] = 1 ∨ extra.code.eval [a,z] = 1)

def run (n : Nat) : Array Nat → List Move → Option (Array Nat)
  | b, [] => some b
  | b, m::ms => if valid n b m then run n (b.setIfInBounds m.id m.dst) ms else none

theorem consumes {n : Nat} {a b : Array Nat} {m : Move} {ms : List Move}
    (h : run n a (m::ms) = some b) :
    a[m.id]? = some m.src ∧ m.src ≠ m.dst ∧ present n m.src ∧ present n m.dst ∧
    run n (a.setIfInBounds m.id m.dst) ms = some b := by
  rw [run] at h
  split at h
  · rename_i ok
    simp only [valid,Bool.and_eq_true,beq_iff_eq,bne_iff_ne] at ok
    exact ⟨ok.1.1.1.1,ok.1.1.1.2,ok.1.1.2,ok.1.2,h⟩
  · contradiction

theorem untouched {n i : Nat} {a b : Array Nat} {ms : List Move}
    (h : run n a ms = some b) (absent : i ∉ ms.map Move.id) : b[i]? = a[i]? := by
  induction ms generalizing a with
  | nil => simp [run] at h; subst b; rfl
  | cons m ms ih =>
    simp only [List.map_cons,List.mem_cons,not_or] at absent
    rw [ih (consumes h).2.2.2.2 absent.2,Array.getElem?_setIfInBounds,if_neg (Ne.symm absent.1)]

end OpenSha.Attachments

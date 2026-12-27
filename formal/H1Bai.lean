-- Local obligations for the face-up stage 3 adapter. No kernel registrations.
namespace H1Bai

def levy (remaining : Nat) := min 2 remaining

theorem levy_two {n : Nat} (h : 2 ≤ n) : levy n = 2 := by
  unfold levy
  omega

def taken (owner seat n : Nat) (accepted alive allowed : Bool) : Nat :=
  if accepted ∧ alive ∧ allowed ∧ seat ≠ owner ∧ 0 < n then 1 else 0

theorem take_exact (o s n : Nat) (a l p : Bool) :
    taken o s n a l p = 1 ↔ a ∧ l ∧ p ∧ s ≠ o ∧ 0 < n := by simp [taken]; intros; omega
theorem decline (o s n : Nat) (l p : Bool) : taken o s n false l p = 0 := by simp [taken]
theorem self (o n : Nat) (a l p : Bool) : taken o o n a l p = 0 := by simp [taken]
theorem conserved (o s n dst : Nat) (a l p : Bool) :
    (n - taken o s n a l p) + (dst + taken o s n a l p) = n + dst := by
  unfold taken
  split
  · next h => have hn := h.2.2.2.2; omega
  · omega

def drunken (owner source value : Nat) (slash spread : Bool) :=
  if owner = source ∧ slash ∧ !spread ∧ 0 < value then value + 1 else value

theorem wrong_source {o s : Nat} (h : o ≠ s) (v : Nat) (a b : Bool) :
    drunken o s v a b = v := by simp [drunken,h]
theorem spread_unchanged (o s v : Nat) (a : Bool) :
    drunken o s v a true = v := by simp [drunken]
theorem direct_bonus (o v : Nat) (h : 0 < v) :
    drunken o o v true false = v+1 := by simp [drunken,h]

end H1Bai

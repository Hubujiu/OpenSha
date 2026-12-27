import Std
namespace OpenSha.H4Batch2
def funded (point : Nat) (same : Bool) := point > 0 && !same
def charge (p : Nat) := min 2 (p+1)
def qualify (n : Nat) := n == 0 || n == 1
def honor (n : Nat) (other : Bool) := if other then n+1 else n
def awakens (n dead : Nat) (spent : Bool) := n >= 3 && dead > 0 && !spent
def refill (n : Nat) (retained : Bool) := if retained then 4-n else 0

theorem noEmptyCharge (same : Bool) : funded 0 same = false := by cases same <;> decide
theorem noRepeatFunding (p : Nat) : funded p true = false := by simp [funded]
theorem cap (p : Nat) : charge p ≤ 2 := by exact Nat.min_le_left ..
theorem notDelayed : qualify 2 = false := by decide
theorem selfUseUncounted (n : Nat) : honor n false = n := by rfl
theorem multiTargetOneUse (n : Nat) : honor n true = n+1 := by rfl
theorem noDeathNoAwaken (n : Nat) (spent : Bool) : awakens n 0 spent = false := by simp [awakens]
theorem noRepeatAwaken (n d : Nat) : awakens n d true = false := by simp [awakens]
theorem lostGiftNoRefill (n : Nat) : refill n false = 0 := by rfl
end OpenSha.H4Batch2

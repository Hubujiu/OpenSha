import Std
namespace Sima3602

def accepts (lost paid patients : Nat) : Prop :=
  lost = paid ∧ 0 < patients ∧ patients ≤ lost

theorem no_full (paid patients : Nat) : ¬ accepts 0 paid patients := by
  unfold accepts
  omega

theorem exact {lost paid n : Nat} (h : accepts lost paid n) : paid = lost ∧ n ≤ paid := by
  unfold accepts at h
  omega

theorem one_patient {x : Nat} (h : 0 < x) : accepts x x 1 := by
  unfold accepts
  omega

def result (hp cap : Int) (black : Bool) :=
  min cap (hp + 1) - if black then 1 else 0

theorem self_black {hp cap : Int} (h : hp < cap) : result hp cap true = hp := by
  simp [result]
  omega

theorem self_red {hp cap : Int} (h : hp < cap) : result hp cap false = hp + 1 := by
  simp [result]
  omega

theorem return_count {hand : Nat} (h : hand < 2) : hand + 1 = 1 ∨ hand + 1 = 2 := by omega

theorem exchange_balance (giver owner : Nat) :
    owner + (giver + 1) - (giver + 1) = owner ∧
    (giver + 1) - (giver + 1) + (giver + 1) = giver + 1 := by omega
end Sima3602

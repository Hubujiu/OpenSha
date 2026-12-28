import Std
namespace OpenSha.Msgs14393

def canReplace (spent : Bool) (own supply : Nat) := spent = false ∧ 0 < own ∧ own ≤ supply
theorem limited (n m : Nat) : ¬ canReplace true n m := by simp [canReplace]
theorem exact_supply {n m : Nat} (h : m < n) : ¬ canReplace false n m := by unfold canReplace; omega
def upper (hp : Nat) (names : List String) := hp + names.eraseDups.length
theorem shared_name (n : Nat) : upper n ["杀","杀"] = n+1 := by rfl
def eligible (used : Nat) (pending : List Nat) := used = 0 ∨ (used = 1 ∧ pending = [])
theorem extra_once (xs : List Nat) : ¬ eligible 2 xs := by simp [eligible]
theorem all_required (i : Nat) (xs : List Nat) : ¬ eligible 1 (i::xs) := by simp [eligible]
theorem complete : eligible 1 [] := by simp [eligible]
end OpenSha.Msgs14393

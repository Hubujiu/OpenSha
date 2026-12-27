import Std
namespace OpenSha.Msgs3776

def permitted (actor target damage : Nat) := actor ≠ target ∧ 0 < damage
theorem no_self (a n : Nat) : ¬ permitted a a n := by simp [permitted]
theorem no_zero (a b : Nat) : ¬ permitted a b 0 := by simp [permitted]

def inspect (viewer target : Nat) (hand : List Nat) := if viewer = target then hand else []
theorem private_view {v t : Nat} (h : v ≠ t) (cards : List Nat) :
    inspect v t cards = [] := by simp [inspect,h]
def overflow (hand exempt cap : Nat) := hand - (exempt + cap)
theorem ignores_new_heart (hand exempt cap : Nat) :
    overflow (hand+1) (exempt+1) cap = overflow hand exempt cap := by unfold overflow; omega

def post (owner holder pile hearts : Nat) := owner ≠ holder ∧ pile = 0 ∧ 0 < hearts
theorem no_duplicate (a t n k : Nat) : ¬ post a t (n+1) k := by simp [post]
def claim (slash : Bool) (remaining : Nat) := if slash then remaining-1 else remaining
theorem non_slash (n : Nat) : claim false n = n := rfl
theorem one_reward (n : Nat) : claim true (n+1) = n := by simp [claim]
theorem return_remainder (held claimed total : Nat) (h : held+claimed = total) :
    total-claimed = held := by omega
end OpenSha.Msgs3776

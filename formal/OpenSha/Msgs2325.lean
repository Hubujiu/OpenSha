import Std
namespace OpenSha.Msgs2325

def trial (black : Bool) (harm hp cap hand : Nat) :=
  if black then (hp,hand+harm) else (min cap (hp+1),hand)
theorem red_cap (n hp cap hand : Nat) : (trial false n hp cap hand).1 ≤ cap := by
  simp [trial]; omega
theorem black_amount (n hp cap hand : Nat) :
    trial true n hp cap hand = (hp,hand+n) := rfl

def gift (source target : Nat) := ((0 : Nat), source+target)
theorem all_hands (n m : Nat) : (gift n m).1 + (gift n m).2 = n+m := by simp [gift]
def pending (queue : List Nat) (seat : Nat) := queue.filter (· != seat)
theorem consume_once (q : List Nat) (s : Nat) : s ∉ pending q s := by simp [pending]
theorem other_turn {s t : Nat} (different : s ≠ t) (q : List Nat) :
    s ∈ pending q t ↔ s ∈ q := by simp [pending,different]

def summon (lord dying spent : Bool) := lord && dying && !spent
theorem lord_only (d u : Bool) : summon false d u = false := rfl
theorem limited (l d : Bool) : summon l d true = false := by simp [summon]
end OpenSha.Msgs2325

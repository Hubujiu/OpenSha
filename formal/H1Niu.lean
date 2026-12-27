-- Independent obligations for the stage-2 trial. The shared kernel is unchanged.
namespace H1Niu

structure Choice where
  owner : Nat
  target : Nat
  hp : Nat
  targetHP : Nat
  alive : Bool
  cursor : Nat

def hit (c : Choice) (current : Nat) (accept : Bool) : Nat :=
  if accept && c.alive && c.cursor == current && c.owner != c.target &&
      decide (c.hp ≤ c.targetHP) then 3 else 0

theorem exact (c : Choice) (n : Nat) (a : Bool) :
    hit c n a = 3 ↔ a = true ∧ c.alive = true ∧ c.cursor = n ∧
    c.owner ≠ c.target ∧ c.hp ≤ c.targetHP := by
  simp [hit, and_assoc]

theorem cancelled (c : Choice) (n : Nat) : hit c n false = 0 := by simp [hit]
theorem expired (c : Choice) (n : Nat) (h : c.cursor ≠ n) : hit c n true = 0 := by
  simp [hit, h]
theorem self_excluded (c : Choice) (h : c.owner = c.target) : hit c c.cursor true = 0 := by
  simp [hit, h]

def vine (amount : Nat) (fire equipped bypass : Bool) : Nat :=
  if amount > 0 ∧ fire ∧ !equipped ∧ !bypass then amount + 1 else amount

theorem post_shield_zero (f e b : Bool) : vine 0 f e b = 0 := by simp [vine]
theorem fire_bonus (n : Nat) (h : 0 < n) : vine n true false false = n+1 := by simp [vine,h]
theorem physical_priority (n : Nat) (f b : Bool) : vine n f true b = n := by simp [vine]
theorem bypassed (n : Nat) (f e : Bool) : vine n f e true = n := by simp [vine]

end H1Niu

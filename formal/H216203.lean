-- Arithmetic boundaries for the isolated Fort owner. No replay registration.
namespace H216203

def turnsRemoved (n i : Nat) : Nat := n - i - 1

theorem counter_effective (n i : Nat) (h : i < n) :
    turnsRemoved n i % 2 = 0 ↔ (n - i) % 2 = 1 := by
  unfold turnsRemoved
  omega

def gifted (n basic : Nat) (accept : Bool) : Nat :=
  if accept then n - basic else 0

theorem partition (n basic : Nat) (accept : Bool) (h : basic ≤ n) (k : n ≤ 3) :
    gifted n basic accept + (if accept then basic else n) = n ∧
    gifted n basic accept ≤ 3 := by
  cases accept <;> simp [gifted] <;> omega

theorem machines_distinct (first : Nat) :
    first ≠ (first + 4) % 8 := by omega

end H216203

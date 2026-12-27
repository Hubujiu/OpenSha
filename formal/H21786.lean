namespace H21786

-- One added target, never an independent recast target.
def targets (base : Nat) (extra : Bool) := base + (if extra then 1 else 0)

theorem chain_limit (n : Nat) (hn : n ≤ 2) (extra : Bool) :
    targets n extra ≤ 3 ∧ (targets n extra = 3 ↔ n = 2 ∧ extra = true) := by
  cases extra <;> simp [targets] <;> omega

def restored (hp cap : Int) := hp + max 0 (min 3 cap - hp)

theorem recovery (hp cap : Int) (ok : hp ≤ cap) :
    hp ≤ restored hp cap ∧ restored hp cap ≤ cap ∧
      (hp ≤ 0 → 0 < cap → restored hp cap = min 3 cap) := by
  unfold restored
  omega

def legal (used play dying : Bool) := !used && (play || dying)

theorem spent_excludes_both (play dying : Bool) :
    legal true play dying = false := by simp [legal]

end H21786

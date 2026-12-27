namespace H21893

-- The receipt fixes distance before HP loss. Full health consumes a point
-- even when healing cannot increase health.
def recover (hp cap gap : Nat) : Nat := if gap ≤ 1 then min cap (hp + 1) else hp

theorem point_bounds (hp cap gap : Nat) (h : hp ≤ cap) :
    hp ≤ recover hp cap gap ∧ recover hp cap gap ≤ cap ∧
    (recover hp cap gap = hp + 1 ↔ gap ≤ 1 ∧ hp < cap) := by
  unfold recover
  split <;> omega

def accepts (done amount point : Nat) : Prop := done + 1 = point ∧ point ≤ amount

theorem no_duplicate (done amount point : Nat) (ok : accepts done amount point) :
    done < point ∧ ¬ accepts point amount point := by
  unfold accepts at *
  omega

end H21893

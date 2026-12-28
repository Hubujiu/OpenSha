-- Local arithmetic obligations only. The engine replay checker has no H2 hooks yet.
namespace H2Pilot

def gap (base cost : Nat) := max 1 (base - cost)

theorem adjacent (base cost : Nat) : gap base cost = 1 ↔ base ≤ cost + 1 := by
  unfold gap
  omega

def award (pending damage : Nat) : Nat × Nat :=
  (0, if pending > 0 ∧ damage > 0 then 5 else 0)

theorem once (pending damage nextDamage : Nat) :
    (award (award pending damage).1 nextDamage).2 = 0 := by
  simp [award]

def face (hp : Nat) (dodge : Bool) := decide (hp = 1) && dodge

theorem exact (hp : Nat) (dodge : Bool) :
    face hp dodge = true ↔ hp = 1 ∧ dodge = true := by
  simp [face]

def tribute (n : Nat) : Nat × Bool := if n < 2 then (0,true) else (2,false)

theorem affordable (n : Nat) :
    (tribute n).1 ≤ n ∧ ((tribute n).2 = true ↔ n < 2) := by
  unfold tribute
  split <;> simp_all <;> omega
end H2Pilot

namespace H112C

def bonus (previous changed accepted : Bool) := if accepted then (if previous && changed then 2 else 1) else 0
theorem decline (p c : Bool) : bonus p c false = 0 := rfl
theorem ordinary (c : Bool) : bonus false c true = 1 := rfl
theorem same (p : Bool) : bonus p false true = 1 := by cases p <;> rfl
theorem switched : bonus true true true = 2 := rfl
def draw (live unused : Bool) (n : Nat) := if live && unused then n else 0
theorem spent (l : Bool) (n : Nat) : draw l false n = 0 := by simp [draw]
theorem expired (u : Bool) (n : Nat) : draw false u n = 0 := rfl

def penalty (prior current : Nat) (consecutive : Bool) := if consecutive ∧ prior = current then 1 else 0
theorem gap (a b : Nat) : penalty a b false = 0 := rfl
theorem changed (a b : Nat) (h : a ≠ b) : penalty a b true = 0 := by simp [penalty,h]
theorem repeated (a : Nat) : penalty a a true = 1 := by simp [penalty]
theorem skipped_order (top rest : List Nat) : top.reverse.reverse ++ rest = top ++ rest := by simp
end H112C

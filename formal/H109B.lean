namespace H109B

def enhanced (samePhase : Bool) (drawn : Nat) := samePhase || decide (drawn ≥ 2)
theorem permanent (p : Bool) (n : Nat) (h : n ≥ 2) :
    enhanced p n = true := by simp [enhanced,h]
theorem expire (n : Nat) (h : n < 2) : enhanced false n = false := by
  simp [enhanced, show ¬ n ≥ 2 by omega]

def awaken (already wounded source : Bool) := !already && wounded && source
theorem once (w s : Bool) : awaken true w s = false := rfl
theorem healthy (s : Bool) : awaken false false s = false := rfl

def aid (self : Bool) (ranks : List Nat) := !self && decide (ranks.sum = 13)
theorem excludeSelf (r : List Nat) : aid true r = false := rfl
theorem exact (r : List Nat) (h : aid false r = true) : r.sum = 13 := by
  simpa [aid] using h
theorem currentCap (base cap : Nat) : (base + cap) - base = cap := by omega
end H109B

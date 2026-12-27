namespace H23635

def refill (n : Nat) := min 3 (n + 1)
def cost (n : Nat) := if n > 0 then some (n - 1) else none

theorem capacity (n : Nat) : refill n ≤ 3 := by
  unfold refill
  omega

theorem empty : cost 0 = none := by decide

theorem payOnce (n after : Nat) (h : cost n = some after) : after + 1 = n := by
  unfold cost at h
  split at h
  · simp at h
    omega
  · contradiction

def draw (useCard settled : Bool) := useCard && settled

theorem noPlayOutDraw (settled : Bool) : draw false settled = false := by
  simp [draw]

theorem noEarlyDraw (useCard : Bool) : draw useCard false = false := by
  simp [draw]

end H23635

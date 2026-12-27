namespace H25366

def remaining (spent : Nat) := 6 - spent

theorem grantConsumesOne (spent : Nat) (h : spent < 6) :
    remaining (spent + 1) + 1 = remaining spent := by
  unfold remaining
  omega

theorem exhausted (spent : Nat) : remaining spent = 0 ↔ 6 ≤ spent := by
  unfold remaining
  omega

def ward (thunder : Bool) := !thunder
theorem thunderPasses : ward true = false := by decide

end H25366

namespace H23024

theorem onePerPoint (left done total : Nat) (h : left + done = total)
    (p : 0 < left) : left - 1 + (done + 1) = total := by omega

theorem noOverdraw (left done total : Nat) (h : left + done = total) :
    done ≤ total := by omega

def remember (previous face : Nat) (delayed : Bool) : Nat :=
  if delayed then previous else face

theorem delayedPreservesLast (first second delayed : Nat) :
    remember (remember first second false) delayed true = second := by
  simp [remember]

end H23024

namespace H23627

def owes (targets creditedKills : Nat) := targets - creditedKills

theorem oneLossPerNonkill (targets kills : Nat) (h : kills ≤ targets) :
    owes targets kills + kills = targets := by
  unfold owes
  omega

def suppress (sameTurn targeted locked : Bool) := sameTurn && targeted && !locked

theorem lockedSurvives (sameTurn targeted : Bool) :
    suppress sameTurn targeted true = false := by
  simp [suppress]

def strike (passed turnEnd : Bool) (n : Nat) : Prop :=
  passed = true ∧ turnEnd = true ∧ 0 < n ∧ n ≤ 3

theorem noEarlyReward (passed : Bool) (n : Nat) : ¬ strike passed false n := by
  simp [strike]

theorem oneToThree (passed turnEnd : Bool) (n : Nat) (h : strike passed turnEnd n) :
    n = 1 ∨ n = 2 ∨ n = 3 := by
  unfold strike at h
  omega

end H23627

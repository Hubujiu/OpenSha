namespace H23264

def inherited (owner phase paid actual grant now : Nat) : Prop :=
  owner = phase ∧ paid = 2 ∧ actual > 0 ∧ grant = now

theorem blocked (owner phase paid grant now : Nat) :
    ¬ inherited owner phase paid 0 grant now := by
  simp [inherited]

theorem expired (owner phase paid actual grant now : Nat) (later : grant < now) :
    ¬ inherited owner phase paid actual grant now := by
  unfold inherited
  omega

def unlimitedReach (grant diamond repeatInPhase : Bool) : Bool :=
  grant && (diamond || repeatInPhase)

theorem firstSlash (grant diamond : Bool) :
    unlimitedReach grant diamond false = (grant && diamond) := by
  simp [unlimitedReach]

end H23264

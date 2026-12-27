namespace OpenSha.Msgs2731

def supply (owner source : Nat) (black basic discarded : Bool) : Prop :=
  owner = source ∧ black ∧ basic ∧ discarded
theorem same_owner {o s b f d} (ok : supply o s b f d) : o = s := ok.1
theorem not_red (o s f d) : ¬supply o s false f d := by simp [supply]
theorem not_used (o s b f) : ¬supply o s b f false := by simp [supply]

def reward (damage : Nat) := if damage = 0 then 1 else 0
theorem miss_only (d) : reward d = 1 ↔ d = 0 := by simp [reward]

end OpenSha.Msgs2731

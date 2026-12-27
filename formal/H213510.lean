namespace H213510

def reward (n : Nat) := 2 * min 3 n

theorem identityCeiling (n : Nat) : reward n ≤ 6 := by
  unfold reward
  omega

def spare (hp shield amount : Nat) (used : Bool) : Prop :=
  used = false ∧ hp + shield ≤ amount

theorem once (hp shield amount : Nat) : ¬ spare hp shield amount true := by
  simp [spare]

end H213510

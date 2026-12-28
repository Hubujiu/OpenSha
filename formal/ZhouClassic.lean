namespace ZhouClassic

def receipt (owner defender receiver : Nat) (physical final ownAction live : Bool) : Prop :=
  owner ≠ defender ∧ receiver ≠ defender ∧ physical = true ∧ final = true ∧ ownAction = true ∧ live = true

def follow (owner defender receiver target : Nat) (physical final ownAction live paid : Bool) : Prop :=
  receipt owner defender receiver physical final ownAction live ∧ receiver ≠ owner ∧ target = receiver ∧ paid = true

theorem noDefenderGift (a d : Nat) (p f x l : Bool) : ¬ receipt a d d p f x l := by simp [receipt]
theorem noVirtual (a d r : Nat) (f x l : Bool) : ¬ receipt a d r false f x l := by simp [receipt]
theorem selfNoFollow (a d t : Nat) (p f x l cost : Bool) : ¬ follow a d a t p f x l cost := by simp [follow]
theorem noUnpaid (a d r t : Nat) (p f x l : Bool) : ¬ follow a d r t p f x l false := by simp [follow]
theorem exactRecipient {a d r t : Nat} {p f x l cost : Bool} (h : follow a d r t p f x l cost) : t = r := h.2.2.1
end ZhouClassic

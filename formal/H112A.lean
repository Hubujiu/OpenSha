namespace H112A

def counted (hand : List Nat) (fresh : Nat → Bool) := hand.filter (fun c => !fresh c)
theorem old_only (hand : List Nat) (fresh : Nat → Bool) (id : Nat)
    (h : id ∈ counted hand fresh) : id ∈ hand ∧ fresh id = false := by
  simpa [counted] using h
theorem next_turn (hand : List Nat) : counted hand (fun _ => false) = hand := by
  simp [counted]
theorem gain_basic (ids : List Nat) (basic : Nat → Bool) (id : Nat)
    (h : id ∈ ids.filter basic) : id ∈ ids ∧ basic id = true := List.mem_filter.mp h
theorem restore_order (ids : List Nat) : ids.reverse.reverse = ids := by simp
def pending (due : Nat) (skipped : Bool) := if skipped then due else 0
theorem carry (n : Nat) : pending n true = n := rfl
theorem once (n : Nat) : pending n false = 0 := rfl

end H112A

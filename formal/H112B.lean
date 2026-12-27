namespace H112B
def bonus (lord : Nat) (hands : List Nat) := (hands.filter (fun n => lord < n)).length
theorem tie (n : Nat) : bonus n [n] = 0 := by simp [bonus]
theorem none (n : Nat) : bonus n [] = 0 := rfl
def locked (used : Bool) (take : Bool) := used || take
theorem takeLocks (b : Bool) : locked b true = true := by simp [locked]
theorem discardPreserves (b : Bool) : locked b false = b := by simp [locked]
end H112B

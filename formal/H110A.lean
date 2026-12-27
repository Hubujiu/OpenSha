namespace H110A

def penalty (amount : Nat) := if amount > 0 then 1 else 0
def reward (requested missing : Nat) := min requested missing
def validSeats (a b c : Nat) := a ≠ b ∧ a ≠ c ∧ b ≠ c

theorem once_per_injury (n : Nat) (h : n > 0) : penalty n = 1 := by
  simp [penalty,h]
theorem no_damage : penalty 0 = 0 := rfl
theorem no_excess (n m : Nat) : reward n m ≤ m := Nat.min_le_right n m
theorem no_immediate_return (a b c : Nat) (h : validSeats a b c) : c ≠ a ∧ c ≠ b :=
  ⟨Ne.symm h.2.1, Ne.symm h.2.2⟩
theorem relay_preserves_count (a b c : Nat) :
    a + (b + 1 - 1) + (c + 1) = (a + 1) + b + c := by omega

def inherited (left right : Bool) (turn current : Nat) := left ≠ right ∧ turn = current
theorem same_colour (c : Bool) (t : Nat) : ¬ inherited c c t t := by simp [inherited]
theorem mixed (t : Nat) : inherited true false t t := by simp [inherited]
theorem expired (c d : Bool) (t u : Nat) (h : t < u) : ¬ inherited c d t u := by
  exact fun p => (Nat.ne_of_lt h) p.2

def phases (normal : List Nat) := 3 :: normal
theorem insert_one (normal : List Nat) : (phases normal).length = normal.length + 1 := rfl
theorem keep_normal (normal : List Nat) : (phases normal).tail = normal := rfl
def rescued (hp : Int) (cap factions : Nat) := hp + ((min cap factions : Nat) - hp)
theorem rescue_target (hp : Int) (cap factions : Nat) :
    rescued hp cap factions = (min cap factions : Nat) := by
  unfold rescued
  omega
theorem rescue_bound (hp : Int) (cap factions : Nat) :
    rescued hp cap factions ≤ cap := by
  rw [rescue_target]
  omega
theorem reverse_face (face : Bool) : (!face) ≠ face := by cases face <;> decide

end H110A

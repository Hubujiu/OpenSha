namespace H109A

def unanswerable (ordinal : Nat) := ordinal = 1
def bonus (ordinal : Nat) := if ordinal = 2 then 1 else 0
def saves (hp cap amount : Nat) := hp ≤ amount ∧ cap < 9
def direct (cap : Nat) := 9 ≤ cap
def quota (threats : Nat) := max 1 (3 - threats)

theorem first_only (n : Nat) (h : unanswerable n) : bonus n = 0 := by
  unfold unanswerable at h
  simp [bonus,h]
theorem second_bonus : bonus 2 = 1 := rfl
theorem later_normal (n : Nat) (h : n > 2) : bonus n = 0 := by
  simp [bonus,show n ≠ 2 by omega]

theorem cap_blocks_prevention (hp cap n : Nat) (h : direct cap) :
    ¬ saves hp cap n := by
  unfold direct at h
  unfold saves
  omega
theorem nonlethal (hp cap n : Nat) (h : n < hp) : ¬ saves hp cap n := by
  unfold saves
  omega
theorem not_clamped : saves 3 8 3 ∧ direct (8+3) := by
  unfold saves direct
  decide

theorem selected_same_colour (other : List Nat) (matchesColour : Nat → Bool)
    (id : Nat) (h : id ∈ other.filter matchesColour) :
    id ∈ other ∧ matchesColour id = true := List.mem_filter.mp h
theorem all_basics (hand : List Nat) (basic : Nat → Bool)
    (id : Nat) (owned : id ∈ hand) (valid : basic id = true) :
    id ∈ hand.filter basic := List.mem_filter.mpr ⟨owned,valid⟩
theorem retrieval_bounds (n : Nat) : 1 ≤ quota n ∧ quota n ≤ 3 := by
  unfold quota
  omega
theorem retrieval_floor (n : Nat) (h : n ≥ 2) : quota n = 1 := by
  unfold quota
  omega

end H109A

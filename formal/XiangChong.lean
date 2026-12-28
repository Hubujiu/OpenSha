namespace XiangChong

-- One compensated single-card loss per other turn.
def eligible (owner actor now previous count : Nat) :=
  owner ≠ actor ∧ previous ≠ now ∧ count = 1

theorem no_repeat (owner actor now n : Nat) : ¬ eligible owner actor now now n := by
  simp [eligible]

theorem no_bundle (owner actor now last n : Nat) (h : n ≠ 1) :
    ¬ eligible owner actor now last n := by simp [eligible,h]

-- Pilot ruling: each successful compensation adds one obligation, settled
-- at the next preparation up to the remaining number of available cards.
def payment (owed cards : Nat) := min owed cards
theorem pay_exact (owed cards : Nat) (h : owed ≤ cards) :
    payment owed cards = owed := Nat.min_eq_left h
theorem bounded (owed cards : Nat) : payment owed cards ≤ cards := Nat.min_le_right _ _

inductive Exchange where | give | place
  deriving DecidableEq
def spend (used : List Exchange) (choice : Exchange) :=
  if choice ∈ used then none else some (choice :: used)
theorem independent :
    spend [.give] .place = some [.place,.give] ∧
    spend [.place] .give = some [.give,.place] ∧
    spend [.give,.place] .give = none ∧ spend [.place,.give] .place = none := by decide

end XiangChong

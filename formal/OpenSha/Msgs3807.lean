namespace OpenSha.Msgs3807

def eligible (round : Nat) (last : Option Nat) (owner patient helper : Nat) : Prop :=
  last ≠ some round ∧ owner ≠ helper ∧ patient ≠ helper

theorem one_per_round (r a b c : Nat) : ¬eligible r (some r) a b c := by
  simp [eligible]

theorem exclude_patient (r a b : Nat) (last : Option Nat) :
    ¬eligible r last a b b := by simp [eligible]

def virtualPeach (suits : List (Fin 4)) (allowed : Bool) : Prop :=
  suits.length = 4 ∧ suits.Nodup ∧ allowed = true

theorem duplicate (x : Fin 4) (xs : List (Fin 4)) (allowed : Bool) :
    ¬virtualPeach (x :: x :: xs) allowed := by simp [virtualPeach]

theorem barred (xs : List (Fin 4)) : ¬virtualPeach xs false := by
  simp [virtualPeach]

def record (names : List Nat) (next : Nat) := (names ++ [next]).take 2
theorem stable (a b c : Nat) : record [a,b] c = [a,b] := rfl
theorem bound (xs : List Nat) (next : Nat) : (record xs next).length ≤ 2 := by
  simp [record]
  exact Nat.min_le_left _ _

end OpenSha.Msgs3807
